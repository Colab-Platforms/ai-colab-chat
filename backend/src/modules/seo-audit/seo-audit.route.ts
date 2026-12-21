import { Router, type Response } from "express";
import type { Prisma } from "@prisma/client";
import prisma from "@root/prisma.js";
import Joi from "joi";
import { auth } from "@/middlewares/authMiddleware.js";
import { sendResponse } from "@/utils/responseUtils.js";
import { answerSeoAgentQuestion, buildSeoAgentEvidence, createSeoAgentContext, readSeoAgentContext, type AuditEvidence, type SeoAgentTurn } from "./seo-audit.agent.js";
import { explainRenderedSeoAudit, explainSeoAudit, explainSeoSiteAudit } from "./seo-audit.ai.js";
import { SeoFetchError } from "./seo-audit.fetch.js";
import { ApiError } from "@/utils/ApiError.js";
import { getSeoGithubPr, previewSeoGithubPr, publishSeoGithubPr } from "./seo-audit.github.js";
import { metadataFields } from "./seo-audit.github-metadata.js";
import { renderSeoReport, type SavedSeoReport } from "./seo-audit.export.js";
import { runSeoAudit } from "./seo-audit.runner.js";
import type { SeoAuditProgress } from "./seo-audit.progress.js";

const input = Joi.object({
  url: Joi.string().trim().max(2048).required(),
  mode: Joi.string().valid("page", "site", "rendered", "expanded").default("page"),
  question: Joi.string().trim().max(2_400),
});
const followUpInput = Joi.object({
  context: Joi.string().max(150_000).required(),
  question: Joi.string().trim().max(2_400).required(),
  history: Joi.array().max(8).items(Joi.object({
    role: Joi.string().valid("user", "assistant").required(),
    content: Joi.string().trim().max(1_600).required(),
  })).default([]),
});
const agentInput = Joi.object({
  url: Joi.string().trim().max(2048).required(),
  prompt: Joi.string().trim().max(2_400).required(),
  question: Joi.string().trim().max(2_400).required(),
});
const questionInput = Joi.object({ question: Joi.string().trim().max(2_400).required() });
const idInput = Joi.number().integer().min(1).max(2_147_483_647).required();
const activeUsers = new Set<number>();
const activeDiscussions = new Set<number>();
const cooldown = new Set<number>();
let renderBusy = false;
const router = Router();
const signedIn = auth("USER", "ADMIN", "SUPERADMIN");
const summaryFields = { id: true, url: true, createdAt: true } as const;
const conversationFields = { ...summaryFields, report: true, activity: true, turns: true } as const;
const toJson = (value: object): Prisma.InputJsonValue => JSON.parse(JSON.stringify(value));

const streamEvent = (res: Response, event: object) => {
  if (!res.destroyed && !res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`);
};

router.post(["/", "/agent"], signedIn, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const agent = req.path === "/agent" || req.path === "/agent/";
  const { error, value } = (agent ? agentInput : input).validate(req.body ?? {});
  if (error || !value.url) {
    sendResponse(res, false, null, "Enter a public website URL.", 400);
    return;
  }

  const userId = req.user!.id;
  const mode = agent ? "expanded" : value.mode;
  const rendering = mode === "rendered" || mode === "expanded";
  if (activeUsers.size >= 4 || activeUsers.has(userId) || cooldown.has(userId) || (rendering && renderBusy)) {
    sendResponse(res, false, null, "Please wait a few seconds before running another audit.", 429);
    return;
  }

  const allowedHosts = (process.env.SEO_AUDIT_ALLOWED_HOSTS ?? "").split(",")
    .map((host) => host.trim().toLowerCase().replace(/\.$/, "")).filter(Boolean);
  activeUsers.add(userId);
  if (rendering) renderBusy = true;
  const activity = new Map<SeoAuditProgress["step"], SeoAuditProgress>();
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  const onProgress = (progress: SeoAuditProgress) => {
    activity.set(progress.step, progress);
    streamEvent(res, { type: "progress", progress });
  };
  try {
    if (agent) {
      res.set({
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
      });
      res.flushHeaders();
      heartbeat = setInterval(() => {
        if (!res.destroyed && !res.writableEnded) res.write(": keep-alive\n\n");
      }, 10_000).unref();
    }
    const result = await runSeoAudit({ url: value.url, mode, allowedHosts, chromePath: process.env.SEO_AUDIT_CHROME_PATH }, agent ? onProgress : undefined);
    if (agent) onProgress({ step: "answer", status: "running" });
    const ai = "contexts" in result
      ? await explainSeoSiteAudit(result.report, result.contexts, value.question)
      : result.mode === "rendered"
        ? await explainRenderedSeoAudit(result.report, result.pageContext, value.question)
        : await explainSeoAudit(result.report, result.pageContext, value.question);
    const report = { ...result.report, mode: result.mode, ai };
    if (!agent) {
      const agentContext = value.question ? createSeoAgentContext(userId, result) : undefined;
      sendResponse(res, true, { ...report, agentContext }, "SEO audit completed");
      return;
    }
    const answer = ai?.answer || ai?.overview;
    onProgress({
      step: "answer", status: answer ? "complete" : "partial",
      detail: answer ? undefined : "Verified findings available",
    });
    const conversation = await prisma.seoAuditConversation.create({
      data: {
        userId, url: report.finalUrl, report: toJson(report),
        evidence: toJson(buildSeoAgentEvidence(result)), activity: toJson([...activity.values()]),
        turns: toJson([
          { role: "user", content: value.prompt },
          { role: "assistant", content: answer || "I finished checking the site. The verified findings are available below." },
        ]),
      },
      select: conversationFields,
    });
    streamEvent(res, { type: "complete", conversation });
  } catch (error) {
    const message = error instanceof SeoFetchError ? error.message : "The audit could not be completed. Try again.";
    if (agent && res.headersSent) streamEvent(res, { type: "error", message });
    else sendResponse(res, false, null, message, error instanceof SeoFetchError ? error.statusCode : 502);
  } finally {
    clearInterval(heartbeat);
    if (agent && res.headersSent && !res.destroyed && !res.writableEnded) res.end();
    activeUsers.delete(userId);
    if (rendering) renderBusy = false;
    cooldown.add(userId);
    setTimeout(() => cooldown.delete(userId), 5_000).unref();
  }
});

router.get("/history", signedIn, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { error, value: before } = idInput.optional().validate(req.query.before);
  if (error) {
    sendResponse(res, false, null, "Invalid history position.", 400);
    return;
  }
  const items = await prisma.seoAuditConversation.findMany({
    where: { userId: req.user!.id, id: before === undefined ? undefined : { lt: before } },
    orderBy: { id: "desc" }, take: 21, select: summaryFields,
  });
  sendResponse(res, true, { items: items.slice(0, 20), next: items.length > 20 ? items[19].id : null });
});

router.get("/history/:id", signedIn, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { error, value: id } = idInput.validate(req.params.id);
  const conversation = error ? null : await prisma.seoAuditConversation.findFirst({
    where: { id, userId: req.user!.id }, select: conversationFields,
  });
  if (conversation) sendResponse(res, true, conversation);
  else sendResponse(res, false, null, "Audit conversation not found.", 404);
});

const prPreviewInput = Joi.object({
  repo: Joi.string().pattern(/^[a-zA-Z0-9][\w-]*\/(?!\.{1,2}$)[a-zA-Z0-9_.-]+$/).max(140).required(),
  branch: Joi.string().trim().max(200).required(),
  path: Joi.string().max(500).required(),
  pageIndex: Joi.number().integer().min(0).max(14).required(),
  field: Joi.string().valid(...Object.keys(metadataFields)).required(),
  value: Joi.string().trim().max(300).required(),
});
const prApprovalInput = Joi.object({ approval: Joi.string().max(6000).required() });

router.route("/history/:id/github-pr")
  .get(signedIn, async (req, res) => {
    await respondToGithubPr(res, req.params.id, (id) => getSeoGithubPr(req.user!.id, id));
  })
  .post(signedIn, async (req, res) => {
    await respondToGithubPr(res, req.params.id, (id) => {
      const { error, value } = prApprovalInput.validate(req.body ?? {});
      if (error) throw new ApiError("Review a preview before opening the draft PR.", 400);
      return publishSeoGithubPr(req.user!.id, id, value.approval);
    });
  });

router.post("/history/:id/github-pr/preview", signedIn, async (req, res) => {
  await respondToGithubPr(res, req.params.id, (id) => {
    const { error, value } = prPreviewInput.validate(req.body ?? {});
    if (error) throw new ApiError("Choose a repository, branch, page and metadata value.", 400);
    return previewSeoGithubPr(req.user!.id, id, value);
  });
});

async function respondToGithubPr(res: Response, rawId: unknown, action: (id: number) => Promise<unknown>) {
  res.set("Cache-Control", "no-store");
  try {
    const { error, value: id } = idInput.validate(rawId);
    if (error) throw new ApiError("Invalid audit conversation.", 400);
    sendResponse(res, true, await action(id));
  } catch (error) {
    if (error instanceof ApiError) {
      sendResponse(res, false, null, error.message, error.statusCode === 401 ? 403 : error.statusCode);
    } else {
      console.error("[seo-audit] GitHub PR operation failed", error);
      sendResponse(res, false, null, "Could not complete the GitHub request. Try again.", 500);
    }
  }
}

router.get("/history/:id/export", signedIn, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { error, value: id } = idInput.validate(req.params.id);
  const format = req.query.format;
  if (error || (format !== "pdf" && format !== "docx")) {
    sendResponse(res, false, null, "Choose PDF or Word for a saved audit.", 400);
    return;
  }

  const conversation = await prisma.seoAuditConversation.findFirst({
    where: { id, userId: req.user!.id }, select: { report: true, createdAt: true },
  });
  if (!conversation) {
    sendResponse(res, false, null, "Audit conversation not found.", 404);
    return;
  }

  try {
    const file = await renderSeoReport(conversation.report as unknown as SavedSeoReport, conversation.createdAt, format);
    res.attachment(file.filename).type(file.mimeType).set("Access-Control-Expose-Headers", "Content-Disposition").send(file.bytes);
  } catch (error) {
    console.error("[seo-audit] Report export failed", { id, format, error });
    sendResponse(res, false, null, "Could not generate this report. Try downloading it again.", 500);
  }
});

router.post("/history/:id/follow-up", signedIn, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { error, value } = questionInput.validate(req.body ?? {});
  const { error: invalidId, value: id } = idInput.validate(req.params.id);
  if (error || invalidId) {
    sendResponse(res, false, null, "Enter a question about a saved audit.", 400);
    return;
  }
  const userId = req.user!.id;
  if (activeDiscussions.size >= 4 || activeDiscussions.has(userId)) {
    sendResponse(res, false, null, "An answer is still being prepared. Try again in a moment.", 429);
    return;
  }
  activeDiscussions.add(userId);
  try {
    const conversation = await prisma.seoAuditConversation.findFirst({
      where: { id, userId }, select: { evidence: true, turns: true, version: true },
    });
    if (!conversation) {
      sendResponse(res, false, null, "Audit conversation not found.", 404);
      return;
    }
    const turns = conversation.turns as unknown as SeoAgentTurn[];
    const history = turns.slice(-8).map((turn) => ({ ...turn, content: turn.content.slice(0, 1_600) }));
    const answer = await answerSeoAgentQuestion(conversation.evidence as unknown as AuditEvidence, value.question, history);
    if (!answer) {
      sendResponse(res, false, null, "The SEO Agent is unavailable right now. Your audit results are still available.", 503);
      return;
    }
    const updated = await prisma.seoAuditConversation.updateMany({
      where: { id, userId, version: conversation.version },
      data: {
        turns: toJson([...turns, { role: "user", content: value.question }, { role: "assistant", content: answer }]),
        version: { increment: 1 },
      },
    });
    if (updated.count) sendResponse(res, true, { answer });
    else sendResponse(res, false, null, "This conversation changed. Reopen it and resend your question.", 409);
  } finally {
    activeDiscussions.delete(userId);
  }
});

router.post("/follow-up", auth("USER", "ADMIN", "SUPERADMIN"), async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { error, value } = followUpInput.validate(req.body ?? {});
  if (error) {
    sendResponse(res, false, null, "Enter a question about an active audit.", 400);
    return;
  }

  const userId = req.user!.id;
  if (activeDiscussions.size >= 4 || activeDiscussions.has(userId)) {
    sendResponse(res, false, null, "An answer is still being prepared. Try again in a moment.", 429);
    return;
  }
  activeDiscussions.add(userId);
  try {
    const audit = readSeoAgentContext(userId, value.context);
    const answer = await answerSeoAgentQuestion(audit, value.question, value.history as SeoAgentTurn[]);
    if (answer) sendResponse(res, true, { answer }, "SEO follow-up answered");
    else sendResponse(res, false, null, "The SEO Agent is unavailable right now. Your audit results are still available.", 503);
  } catch (error) {
    if (error instanceof SeoFetchError) sendResponse(res, false, null, error.message, error.statusCode);
    else sendResponse(res, false, null, "The SEO Agent could not answer this question.", 502);
  } finally {
    activeDiscussions.delete(userId);
  }
});

export default router;
