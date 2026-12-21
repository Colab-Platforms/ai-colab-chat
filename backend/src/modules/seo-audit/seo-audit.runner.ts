import { fork } from "node:child_process";
import { SeoFetchError } from "./seo-audit.fetch.js";
import type { SeoWorkerReply, SeoWorkerRequest, SeoWorkerResult } from "./seo-audit.worker.js";
import type { ReportSeoProgress } from "./seo-audit.progress.js";

export async function runSeoAudit(input: SeoWorkerRequest, onProgress?: ReportSeoProgress): Promise<SeoWorkerResult> {
  const development = import.meta.url.endsWith(".ts");
  const entry = new URL(development ? "./seo-audit.worker.ts" : "./seo-audit.worker.js", import.meta.url);
  // Only browser installation, locale and temporary-directory settings reach the worker.
  const env: NodeJS.ProcessEnv = {};
  if (input.mode === "rendered" || input.mode === "expanded") {
    for (const name of ["HOME", "USERPROFILE", "LOCALAPPDATA", "SystemRoot", "WINDIR", "TEMP", "TMP", "TMPDIR", "LANG", "PUPPETEER_CACHE_DIR"]) {
      if (process.env[name]) env[name] = process.env[name];
    }
  }
  const worker = fork(entry, {
    env,
    execArgv: development ? ["--import", import.meta.resolve("tsx")] : [],
    stdio: ["ignore", "ignore", "ignore", "ipc"],
  });
  const unavailable = () => new SeoFetchError("The SEO audit worker could not complete the request.", 502);
  let deadline: ReturnType<typeof setTimeout> | undefined;

  try {
    return await new Promise<SeoWorkerResult>((resolve, reject) => {
      const timeout = { page: 10_000, rendered: 25_000, site: 25_000, expanded: 58_000 };
      deadline = setTimeout(() => reject(new SeoFetchError("The SEO audit timed out.", 504)), timeout[input.mode]);
      worker.once("error", () => reject(unavailable()));
      worker.once("exit", () => reject(unavailable()));
      worker.on("message", (reply: SeoWorkerReply) => {
        if ("progress" in reply) onProgress?.(reply.progress);
        else if ("report" in reply) resolve(reply);
        else reject(new SeoFetchError(reply.error, reply.statusCode));
      });
      worker.send(input, (error) => {
        if (error) reject(unavailable());
      });
    });
  } finally {
    clearTimeout(deadline);
    worker.kill();
  }
}
