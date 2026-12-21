import assert from "node:assert/strict";
import { test } from "node:test";
import jwt from "jsonwebtoken";
import { createSeoAgentContext, readSeoAgentContext } from "./seo-audit.agent.js";
import { auditHtml } from "./seo-audit.service.js";

test("binds follow-up evidence to the audit owner and keeps source HTML out of the token", () => {
  const originalSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "seo-agent-test-secret";
  try {
    const { findings, pageContext } = auditHtml("<title>Example</title><h1>Example website</h1>");
    const result = {
      mode: "page" as const,
      report: { requestedUrl: "https://example.com/?ignored=1", finalUrl: "https://example.com/", statusCode: 200, findings },
      pageContext,
    };
    const token = createSeoAgentContext(10, result);
    const evidence = readSeoAgentContext(10, token);
    assert.equal(evidence.hostname, "example.com");
    assert.equal(evidence.pages[0].heading, "Example website");
    assert.equal(evidence.pages[0].path, "/");
    assert.doesNotMatch(JSON.stringify(evidence), /ignored=1|<h1>/);
    assert.throws(() => readSeoAgentContext(11, token), { statusCode: 403 });
    const parts = token.split(".");
    const changedToken = [parts[0], Buffer.from(JSON.stringify({ sub: "11" })).toString("base64url"), parts[2]].join(".");
    assert.throws(() => readSeoAgentContext(11, changedToken), { statusCode: 403 });

    const expired = jwt.sign({ audit: evidence }, process.env.JWT_SECRET, {
      subject: "10", audience: "colab-seo-agent", expiresIn: -1,
    });
    assert.throws(() => readSeoAgentContext(10, expired), { statusCode: 410 });
  } finally {
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  }
});
