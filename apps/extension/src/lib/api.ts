import type {
  BrowserMetadata,
  ConsoleErrorEntry,
  GitHubConnection,
  GitHubRepo,
  Project,
  ReportResult,
  ViewportMetadata,
  Workspace,
} from "../types";
import { WEB_APP_URL } from "./storage";

export class ExtensionApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "ExtensionApiError";
  }
}

async function apiFetch<T>(
  baseUrl: string,
  path: string,
  token: string | null,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (!(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, "")}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = String(data.detail);
    } catch {
      // ignore
    }
    throw new ExtensionApiError(res.status, detail);
  }

  return res.json() as Promise<T>;
}

export async function loginExtension(
  baseUrl: string,
  email: string,
  password: string
): Promise<{ access_token: string; user: { email: string; full_name: string | null } }> {
  return apiFetch(baseUrl, "/api/auth/login", null, {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function registerExtension(
  baseUrl: string,
  email: string,
  password: string,
  fullName?: string,
  consent?: {
    terms_accepted: boolean;
    privacy_accepted: boolean;
    marketing_opt_in?: boolean;
  }
): Promise<{ access_token: string; user: { email: string; full_name: string | null } }> {
  return apiFetch(baseUrl, "/api/auth/register", null, {
    method: "POST",
    body: JSON.stringify({
      email,
      password,
      full_name: fullName || undefined,
      terms_accepted: consent?.terms_accepted ?? false,
      privacy_accepted: consent?.privacy_accepted ?? false,
      marketing_opt_in: consent?.marketing_opt_in ?? false,
    }),
  });
}

export async function createWorkspaceExtension(
  baseUrl: string,
  token: string,
  name: string
): Promise<Workspace> {
  return apiFetch(baseUrl, "/api/workspaces", token, {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export async function createProjectExtension(
  baseUrl: string,
  token: string,
  workspaceId: string,
  name: string
): Promise<Project> {
  return apiFetch(baseUrl, `/api/workspaces/${workspaceId}/projects`, token, {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export async function fetchWorkspaces(
  baseUrl: string,
  token: string
): Promise<Workspace[]> {
  return apiFetch(baseUrl, "/api/workspaces", token);
}

export async function fetchProjects(
  baseUrl: string,
  token: string,
  workspaceId: string
): Promise<Project[]> {
  return apiFetch(baseUrl, `/api/workspaces/${workspaceId}/projects`, token);
}

export async function submitBugReport(params: {
  baseUrl: string;
  token: string;
  workspaceId: string;
  projectId: string;
  title: string;
  description: string;
  severity: string;
  pageUrl: string;
  browserInfo: BrowserMetadata;
  viewportInfo: ViewportMetadata;
  consoleErrors: ConsoleErrorEntry[];
  screenshotBlob: Blob;
}): Promise<{ id: string }> {
  const report = await apiFetch<{ id: string }>(
    params.baseUrl,
    `/api/workspaces/${params.workspaceId}/reports`,
    params.token,
    {
      method: "POST",
      body: JSON.stringify({
        project_id: params.projectId,
        title: params.title,
        description: params.description,
        severity: params.severity,
        page_url: params.pageUrl,
        browser_info: params.browserInfo,
        viewport_info: params.viewportInfo,
        console_errors: params.consoleErrors,
      }),
    }
  );

  const form = new FormData();
  form.append("file", params.screenshotBlob, "screenshot.webp");
  form.append("content_type_label", "screenshot");

  await apiFetch(
    params.baseUrl,
    `/api/workspaces/${params.workspaceId}/reports/${report.id}/attachments`,
    params.token,
    {
      method: "POST",
      body: form,
    }
  );

  return report;
}

export async function generateAiReport(
  baseUrl: string,
  token: string,
  workspaceId: string,
  reportId: string
): Promise<ReportResult> {
  return apiFetch<ReportResult>(
    baseUrl,
    `/api/workspaces/${workspaceId}/reports/${reportId}/ai/generate`,
    token,
    { method: "POST" }
  );
}

export async function markAiReportReviewed(
  baseUrl: string,
  token: string,
  workspaceId: string,
  reportId: string
): Promise<ReportResult> {
  return apiFetch<ReportResult>(
    baseUrl,
    `/api/workspaces/${workspaceId}/reports/${reportId}/ai/review`,
    token,
    {
      method: "PATCH",
      body: JSON.stringify({ reviewed: true }),
    }
  );
}

export async function fetchGitHubConnections(
  baseUrl: string,
  token: string,
  workspaceId: string
): Promise<GitHubConnection[]> {
  return apiFetch<GitHubConnection[]>(
    baseUrl,
    `/api/github/connections?workspace_id=${encodeURIComponent(workspaceId)}`,
    token
  );
}

export async function fetchGitHubRepos(
  baseUrl: string,
  token: string,
  workspaceId: string
): Promise<GitHubRepo[]> {
  return apiFetch<GitHubRepo[]>(
    baseUrl,
    `/api/github/repos?workspace_id=${encodeURIComponent(workspaceId)}`,
    token
  );
}

export async function exportReportToGitHub(
  baseUrl: string,
  token: string,
  workspaceId: string,
  reportId: string,
  repoFullName: string
): Promise<ReportResult> {
  return apiFetch<ReportResult>(
    baseUrl,
    `/api/workspaces/${workspaceId}/reports/${reportId}/github/export`,
    token,
    {
      method: "POST",
      body: JSON.stringify({
        repo_full_name: repoFullName,
        include_screenshot_link: true,
      }),
    }
  );
}

export async function createOrGetPublicShareLink(
  baseUrl: string,
  token: string,
  workspaceId: string,
  reportId: string
): Promise<string> {
  const report = await apiFetch<ReportResult & { share_token?: string | null }>(
    baseUrl,
    `/api/workspaces/${workspaceId}/reports/${reportId}/share`,
    token,
    { method: "POST" }
  );
  if (!report.share_token) {
    throw new ExtensionApiError(500, "Share token missing in response");
  }
  return `${WEB_APP_URL}/share/${report.share_token}`;
}
