import type {
  Comment,
  DeletionPreview,
  Project,
  PublicReport,
  Report,
  ReportListResponse,
  ReportStatus,
  TokenResponse,
  User,
  Workspace,
  WorkspaceDeletionAction,
  WorkspaceMember,
} from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const CSRF_COOKIE_NAME = "bugsnap_csrf";
const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function getCookieValue(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  for (const part of document.cookie.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export class BugSnapAPI {
  private baseUrl: string;
  private token?: string;

  constructor(
    baseUrl = typeof window !== "undefined" ? "" : API_BASE_URL,
    token?: string
  ) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.token = token;
  }

  private async request<T>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    const method = (options.method || "GET").toUpperCase();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string> | undefined),
    };
    if (this.token) {
      headers["Authorization"] = `Bearer ${this.token}`;
    } else if (UNSAFE_METHODS.has(method)) {
      const csrf = getCookieValue(CSRF_COOKIE_NAME);
      if (csrf) {
        headers["X-CSRF-Token"] = csrf;
      }
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      credentials: "include",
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
      throw new ApiError(res.status, detail);
    }

    if (res.status === 204) {
      return undefined as T;
    }

    return res.json() as Promise<T>;
  }

  async register(data: {
    email: string;
    password: string;
    full_name?: string;
    terms_accepted: boolean;
    privacy_accepted: boolean;
    marketing_opt_in?: boolean;
  }): Promise<TokenResponse> {
    return this.request<TokenResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async login(data: {
    email: string;
    password: string;
  }): Promise<TokenResponse> {
    return this.request<TokenResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async logout(): Promise<void> {
    try {
      const headers: Record<string, string> = {};
      const csrfToken = getCookieValue(CSRF_COOKIE_NAME);
      if (csrfToken) {
        headers["X-CSRF-Token"] = csrfToken;
      }
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        headers,
      });
    } catch {
      // Ignore network errors; local session is cleared by the route handler / redirect.
    }
  }

  async forgotPassword(email: string): Promise<{ message: string }> {
    return this.request<{ message: string }>("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  }

  async resetPassword(data: {
    token: string;
    new_password: string;
  }): Promise<{ message: string }> {
    return this.request<{ message: string }>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async getMe(): Promise<User> {
    return this.request<User>("/api/auth/me");
  }

  async updateMe(data: {
    full_name?: string;
    marketing_opt_in?: boolean;
  }): Promise<User> {
    return this.request<User>("/api/auth/me", {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  async getDeletionPreview(): Promise<DeletionPreview> {
    return this.request<DeletionPreview>("/api/auth/me/deletion-preview");
  }

  async acceptLegal(data: {
    terms_accepted: boolean;
    privacy_accepted: boolean;
    policy_version?: string;
  }): Promise<User> {
    return this.request<User>("/api/auth/me/accept-legal", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async deleteMe(data: {
    password: string;
    confirmation: string;
    workspace_actions?: WorkspaceDeletionAction[];
  }): Promise<void> {
    await this.request<void>("/api/auth/me", {
      method: "DELETE",
      body: JSON.stringify(data),
    });
  }

  async getWorkspaces(): Promise<Workspace[]> {
    return this.request<Workspace[]>("/api/workspaces");
  }

  async getWorkspace(workspaceId: string): Promise<Workspace> {
    return this.request<Workspace>(`/api/workspaces/${workspaceId}`);
  }

  async createWorkspace(data: {
    name: string;
    slug?: string;
  }): Promise<Workspace> {
    return this.request<Workspace>("/api/workspaces", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async updateWorkspace(
    workspaceId: string,
    data: { name?: string }
  ): Promise<Workspace> {
    return this.request<Workspace>(`/api/workspaces/${workspaceId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  async getMembers(workspaceId: string): Promise<WorkspaceMember[]> {
    return this.request<WorkspaceMember[]>(
      `/api/workspaces/${workspaceId}/members`
    );
  }

  async inviteMember(
    workspaceId: string,
    data: { email: string; role: "admin" | "member" }
  ): Promise<WorkspaceMember> {
    return this.request<WorkspaceMember>(
      `/api/workspaces/${workspaceId}/members`,
      {
        method: "POST",
        body: JSON.stringify(data),
      }
    );
  }

  async removeMember(workspaceId: string, userId: string): Promise<void> {
    return this.request<void>(
      `/api/workspaces/${workspaceId}/members/${userId}`,
      { method: "DELETE" }
    );
  }

  async getProjects(workspaceId: string): Promise<Project[]> {
    return this.request<Project[]>(`/api/workspaces/${workspaceId}/projects`);
  }

  async createProject(
    workspaceId: string,
    data: { name: string; description?: string; url?: string }
  ): Promise<Project> {
    return this.request<Project>(`/api/workspaces/${workspaceId}/projects`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async getReports(
    workspaceId: string,
    params?: {
      status?: string;
      severity?: string;
      project_id?: string;
      search?: string;
      page?: number;
    }
  ): Promise<ReportListResponse> {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.severity) query.set("severity", params.severity);
    if (params?.project_id) query.set("project_id", params.project_id);
    if (params?.search) query.set("search", params.search);
    if (params?.page) query.set("page", String(params.page));
    const qs = query.toString();
    return this.request<ReportListResponse>(
      `/api/workspaces/${workspaceId}/reports${qs ? `?${qs}` : ""}`
    );
  }

  async getReport(workspaceId: string, reportId: string): Promise<Report> {
    return this.request<Report>(
      `/api/workspaces/${workspaceId}/reports/${reportId}`
    );
  }

  async updateReport(
    workspaceId: string,
    reportId: string,
    data: Partial<
      Pick<
        Report,
        | "title"
        | "description"
        | "observed_behavior"
        | "expected_behavior"
        | "reproduction_steps"
        | "severity"
        | "status"
      >
    >
  ): Promise<Report> {
    return this.request<Report>(
      `/api/workspaces/${workspaceId}/reports/${reportId}`,
      { method: "PATCH", body: JSON.stringify(data) }
    );
  }

  async updateReportStatus(
    workspaceId: string,
    reportId: string,
    status: ReportStatus
  ): Promise<Report> {
    return this.request<Report>(
      `/api/workspaces/${workspaceId}/reports/${reportId}/status`,
      { method: "PATCH", body: JSON.stringify({ status }) }
    );
  }

  async generateShareLink(
    workspaceId: string,
    reportId: string
  ): Promise<Report> {
    return this.request<Report>(
      `/api/workspaces/${workspaceId}/reports/${reportId}/share`,
      { method: "POST" }
    );
  }

  async getSharedReport(shareToken: string): Promise<PublicReport> {
    return this.request<PublicReport>(`/api/share/${shareToken}`);
  }

  async getComments(workspaceId: string, reportId: string): Promise<Comment[]> {
    return this.request<Comment[]>(
      `/api/workspaces/${workspaceId}/reports/${reportId}/comments`
    );
  }

  async addComment(
    workspaceId: string,
    reportId: string,
    content: string
  ): Promise<Comment> {
    return this.request<Comment>(
      `/api/workspaces/${workspaceId}/reports/${reportId}/comments`,
      { method: "POST", body: JSON.stringify({ content }) }
    );
  }

  async deleteComment(
    workspaceId: string,
    reportId: string,
    commentId: string
  ): Promise<void> {
    return this.request<void>(
      `/api/workspaces/${workspaceId}/reports/${reportId}/comments/${commentId}`,
      { method: "DELETE" }
    );
  }

  async generateAIReport(
    workspaceId: string,
    reportId: string
  ): Promise<Report> {
    return this.request<Report>(
      `/api/workspaces/${workspaceId}/reports/${reportId}/ai/generate`,
      { method: "POST" }
    );
  }

  async markAIReviewed(
    workspaceId: string,
    reportId: string,
    reviewed = true
  ): Promise<Report> {
    return this.request<Report>(
      `/api/workspaces/${workspaceId}/reports/${reportId}/ai/review`,
      { method: "PATCH", body: JSON.stringify({ reviewed }) }
    );
  }

  async getGitHubAuthUrl(workspaceId: string): Promise<{ url: string }> {
    return this.request<{ url: string }>(
      `/api/github/auth-url?workspace_id=${workspaceId}`
    );
  }

  async completeGitHubCallback(data: {
    code: string;
    state?: string;
    workspace_id?: string;
  }): Promise<{ connected: boolean; github_username: string; workspace_id: string }> {
    return this.request("/api/github/callback", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async getGitHubConnections(
    workspaceId: string
  ): Promise<{ id: string; github_username: string; connected_at: string }[]> {
    return this.request(`/api/github/connections?workspace_id=${workspaceId}`);
  }

  async getGitHubRepos(
    workspaceId: string
  ): Promise<
    { id: number; full_name: string; private: boolean; html_url: string }[]
  > {
    return this.request(`/api/github/repos?workspace_id=${workspaceId}`);
  }

  async exportToGitHub(
    workspaceId: string,
    reportId: string,
    repoFullName: string
  ): Promise<Report> {
    return this.request<Report>(
      `/api/workspaces/${workspaceId}/reports/${reportId}/github/export`,
      {
        method: "POST",
        body: JSON.stringify({
          repo_full_name: repoFullName,
          include_screenshot_link: true,
        }),
      }
    );
  }
}

export const api = new BugSnapAPI();
