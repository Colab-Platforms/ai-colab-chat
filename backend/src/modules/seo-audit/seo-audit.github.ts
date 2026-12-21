import { createHash, createHmac } from "node:crypto";
import jwt from "jsonwebtoken";
import prisma from "@root/prisma.js";
import { ApiError } from "@/utils/ApiError.js";
import { githubJson, githubRequest, GithubHttpError } from "../github/github.api.js";
import { getInstallationToken, getPermissionState, getUserToken } from "../github/github.app.js";
import { buildMetadataPatch, validateSeoSourcePath, type MetadataField } from "./seo-audit.github-metadata.js";
import type { SavedSeoReport } from "./seo-audit.export.js";

interface PreviewInput {
  repo: string;
  branch: string;
  path: string;
  pageIndex: number;
  field: MetadataField;
  value: string;
}

interface ApprovedPatch extends PreviewInput {
  auditId: number;
  installationId: string;
  baseSha: string;
  contentHash: string;
}

interface GitRef { object: { sha: string } }
interface GitCommit { tree: { sha: string }; parents: { sha: string }[] }
interface GitTree { tree: { path: string; sha: string; mode: string; type: string }[] }
interface PullRequest { number: number; html_url: string; state: string }
const audience = "seo-github-pr";
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
const branchRef = (repo: string, branch: string) => `${repo}/git/ref/heads/${encodeURIComponent(branch)}`;

async function getRepository(userId: number, fullName: string) {
  const connection = await prisma.githubConnection.findUnique({ where: { userId } });
  if (!connection?.isActive) throw new ApiError("Connect GitHub to continue.", 403);
  const repo = `/repos/${fullName}`;
  await githubJson(repo, { token: await getInstallationToken(connection.installationId) });
  const token = await getUserToken(connection);
  const access = await githubJson<{ archived: boolean; permissions?: { push?: boolean; maintain?: boolean; admin?: boolean } }>(repo, { token });
  if (access?.archived || !(access?.permissions?.push || access?.permissions?.maintain || access?.permissions?.admin)) {
    throw new ApiError("Choose a repository where your GitHub account has write access.", 403);
  }
  return { repo, token, installationId: connection.installationId };
}

async function readSource(repo: string, token: string, path: string, sha: string) {
  const file = await githubJson<{ type: string; size: number; encoding: string; content?: string }>(
    `${repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${sha}`, { token },
  );
  if (file?.type !== "file" || file.size > 100_000 || file.encoding !== "base64" || !file.content) {
    throw new ApiError("Choose a readable Next.js page source file under 100 KB.", 422);
  }
  return Buffer.from(file.content, "base64").toString("utf8");
}

async function sourceFileMode(repo: string, token: string, path: string, treeSha: string) {
  const segments = path.split("/");
  for (const [index, segment] of segments.entries()) {
    const { tree } = await githubJson<GitTree>(`${repo}/git/trees/${treeSha}`, { token });
    const entry = tree.find(({ path }) => path === segment);
    if (index === segments.length - 1 && entry?.type === "blob"
      && (entry.mode === "100644" || entry.mode === "100755")) return entry.mode;
    if (entry?.type !== "tree") break;
    treeSha = entry.sha;
  }
  throw new ApiError("Choose a regular source file tracked by Git.", 422);
}

export async function previewSeoGithubPr(userId: number, auditId: number, input: PreviewInput) {
  const audit = await prisma.seoAuditConversation.findFirst({ where: { id: auditId, userId }, select: { report: true } });
  if (!audit) throw new ApiError("Audit conversation not found.", 404);
  const report = audit.report as unknown as SavedSeoReport;
  const page = report.pages[input.pageIndex];
  if (!page?.findings.some(({ id, status }) => status === "issue" && id === input.field)) {
    throw new ApiError("Select a metadata issue found on an audited page.", 400);
  }
  validateSeoSourcePath(page.finalUrl, input.path);
  const { repo, token, installationId } = await getRepository(userId, input.repo);
  const baseSha = (await githubJson<GitRef>(branchRef(repo, input.branch), { token })).object.sha;
  const source = await readSource(repo, token, input.path, baseSha);
  const { content, ...diff } = buildMetadataPatch(source, input.path, input.field, input.value);
  const patch: ApprovedPatch = { ...input, auditId, installationId, baseSha, contentHash: digest(content) };
  const approval = jwt.sign(patch, process.env.JWT_SECRET!, { algorithm: "HS256", subject: String(userId), audience, expiresIn: "30m" });
  return { ...diff, approval, repo: input.repo, branch: input.branch, path: input.path, page: page.finalUrl };
}

export async function getSeoGithubPr(userId: number, auditId: number) {
  const audit = await prisma.seoAuditConversation.findFirst({ where: { id: auditId, userId }, select: { githubPr: true } });
  if (!audit) throw new ApiError("Audit conversation not found.", 404);
  return audit.githubPr;
}

export async function publishSeoGithubPr(userId: number, auditId: number, approval: string) {
  let patch: ApprovedPatch;
  try {
    patch = jwt.verify(approval, process.env.JWT_SECRET!, {
      algorithms: ["HS256"], subject: String(userId), audience,
    }) as unknown as ApprovedPatch;
    if (patch.auditId !== auditId) throw new Error();
  } catch {
    throw new ApiError("This preview expired or belongs to another audit. Generate a new preview.", 409);
  }

  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM "SeoAuditConversation" WHERE id = ${auditId} AND "userId" = ${userId} FOR UPDATE`;
    if (!locked.length) throw new ApiError("Audit conversation not found.", 404);
    const audit = await tx.seoAuditConversation.findUniqueOrThrow({ where: { id: auditId }, select: { githubPr: true } });
    if (audit.githubPr) return audit.githubPr;

    const { repo, token, installationId } = await getRepository(userId, patch.repo);
    if (patch.installationId !== installationId) throw new ApiError("Your GitHub connection changed. Preview the fix again.", 409);
    const branchKey = createHmac("sha256", process.env.JWT_SECRET!)
      .update(JSON.stringify([userId, auditId, patch.repo.toLowerCase(), patch.branch, patch.baseSha, patch.path, patch.contentHash]))
      .digest("hex").slice(0, 24);
    const head = `colab/seo-${auditId}-${branchKey}`;
    const owner = patch.repo.split("/")[0];
    const query = new URLSearchParams({ head: `${owner}:${head}`, base: patch.branch, state: "all" });
    let [pr] = await githubJson<PullRequest[]>(`${repo}/pulls?${query}`, { token });
    if (!pr) {
      const { installation } = await getPermissionState(installationId);
      if (installation.pull_requests !== "write" || installation.contents !== "write") {
        throw new ApiError("Grant the GitHub App Contents and Pull requests write permissions, then retry.", 403);
      }
      const current = await githubJson<GitRef>(branchRef(repo, patch.branch), { token });
      if (current.object.sha !== patch.baseSha) throw new ApiError("The base branch changed. Review a fresh preview before opening the PR.", 409);

      const source = await readSource(repo, token, patch.path, patch.baseSha);
      const { content } = buildMetadataPatch(source, patch.path, patch.field, patch.value);
      if (digest(content) !== patch.contentHash) throw new ApiError("The proposed change no longer matches the preview.", 409);
      const base = await githubJson<GitCommit>(`${repo}/git/commits/${patch.baseSha}`, { token });
      const mode = await sourceFileMode(repo, token, patch.path, base.tree.sha);
      const tree = await githubJson<{ sha: string }>(`${repo}/git/trees`, {
        token, method: "POST", body: { base_tree: base.tree.sha, tree: [{ path: patch.path, mode, type: "blob", content }] },
      });
      const existing = await githubRequest<GitRef>(branchRef(repo, head), { token, allowStatuses: [404] });
      if (existing) {
        const commit = await githubJson<GitCommit>(`${repo}/git/commits/${existing.object.sha}`, { token });
        if (commit.tree.sha !== tree.sha || commit.parents.length !== 1 || commit.parents[0].sha !== patch.baseSha) {
          throw new ApiError("The SEO branch changed on GitHub. Review it before retrying.", 409);
        }
      } else {
        const commit = await githubJson<{ sha: string }>(`${repo}/git/commits`, {
          token, method: "POST", body: { tree: tree.sha, parents: [patch.baseSha], message: "Fix audited page metadata" },
        });
        await githubJson(`${repo}/git/refs`, { token, method: "POST", body: { ref: `refs/heads/${head}`, sha: commit.sha } });
      }
      try {
        pr = await githubJson<PullRequest>(`${repo}/pulls`, {
          token, method: "POST", body: {
            title: "Fix audited page metadata", head, base: patch.branch, draft: true,
            body: `Updates one metadata field (${patch.field}) from Colab SEO audit #${auditId}. Review the diff and verify the published page after deployment.`,
          },
        });
      } catch (error) {
        if (error instanceof GithubHttpError && error.githubStatus === 403) {
          throw new ApiError("GitHub denied PR creation. Check the app's Pull requests write permission and repository rules, then retry.", 403);
        }
        throw error;
      }
    }
    const result = { url: pr.html_url, number: pr.number, repo: patch.repo };
    await tx.seoAuditConversation.update({ where: { id: auditId }, data: { githubPr: result } });
    return result;
  }, { timeout: 120_000 });
}
