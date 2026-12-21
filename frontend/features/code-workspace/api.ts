import api from "@/lib/api";
import type { AppliedCodeSeo, CodeProjectDto, CodeProjectSummaryDto, CodeSeoChange, CodeSeoCheck, CodeSeoProposal, CodeVersionDto } from "./types";

// REST calls for backend/src/modules/code-workspace (mounted at /api/code-projects).
// All responses use the app-wide { status, data, message } envelope.

export const codeWorkspaceApi = {
  listProjects: () =>
    api.get<{ data: CodeProjectSummaryDto[] }>("/code-projects").then((r) => r.data.data),

  getProject: (id: number) =>
    api.get<{ data: CodeProjectDto }>(`/code-projects/${id}`).then((r) => r.data.data),

  getSeoChecks: (id: number) =>
    api.get<{ data: CodeSeoCheck[] }>(`/code-projects/${id}/seo`).then((r) => r.data.data),

  proposeSeo: (id: number) =>
    api.post<{ data: CodeSeoProposal }>(`/code-projects/${id}/seo/proposal`).then((r) => r.data.data),

  applySeo: (id: number, revision: string, changes: Pick<CodeSeoChange, "id" | "after">[]) =>
    api.put<{ data: AppliedCodeSeo }>(`/code-projects/${id}/seo`, { revision, changes }).then((r) => r.data.data),

  renameProject: (id: number, title: string) => api.patch(`/code-projects/${id}`, { title }),

  saveFile: (id: number, path: string, content: string) =>
    api.put(`/code-projects/${id}/files`, { path, content }),

  deleteFile: (id: number, path: string) => api.post(`/code-projects/${id}/files/delete`, { path }),

  renameFile: (id: number, from: string, to: string) =>
    api.post(`/code-projects/${id}/files/rename`, { from, to }),

  listVersions: (id: number) =>
    api.get<{ data: CodeVersionDto[] }>(`/code-projects/${id}/versions`).then((r) => r.data.data),

  restoreVersion: (id: number, version: number) =>
    api
      .post<{ data: CodeProjectDto }>(`/code-projects/${id}/versions/${version}/restore`)
      .then((r) => r.data.data),
};
