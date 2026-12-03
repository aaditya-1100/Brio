import type { CaptureContext, GitHubRepo, Project, Workspace } from "../types";

const KEYS = {
  TOKEN: "bugsnap_ext_token",
  API_URL: "bugsnap_ext_api_url",
  USER_EMAIL: "bugsnap_ext_user_email",
  WORKSPACE_ID: "bugsnap_ext_workspace_id",
  PROJECT_ID: "bugsnap_ext_project_id",
  CONSOLE_CONSENT: "bugsnap_ext_console_consent",
  GENERATE_AI_REPORT: "bugsnap_ext_generate_ai_report",
  CREATE_GITHUB_ISSUE: "bugsnap_ext_create_github_issue",
  GITHUB_REPO_BY_PROJECT: "bugsnap_ext_github_repo_by_project",
  PENDING_CAPTURE: "bugsnap_pending_capture",
  CACHE_WORKSPACES: "bugsnap_cache_workspaces",
  CACHE_PROJECTS_BY_WS: "bugsnap_cache_projects_by_ws",
  CACHE_GITHUB_BY_WS: "bugsnap_cache_github_by_ws",
} as const;

export const DEFAULT_API_URL = "https://bugsnap-api-sandy.vercel.app";
export const WEB_APP_URL = "https://bugsnap-flow.vercel.app";

export async function getAuthSession(): Promise<{
  token: string | null;
  email: string | null;
  apiUrl: string;
}> {
  const res = await chrome.storage.local.get([
    KEYS.TOKEN,
    KEYS.USER_EMAIL,
    KEYS.API_URL,
  ]);
  return {
    token: (res[KEYS.TOKEN] as string) || null,
    email: (res[KEYS.USER_EMAIL] as string) || null,
    apiUrl: (res[KEYS.API_URL] as string) || DEFAULT_API_URL,
  };
}

export async function setAuthSession(
  token: string,
  email: string,
  apiUrl: string
): Promise<void> {
  await chrome.storage.local.set({
    [KEYS.TOKEN]: token,
    [KEYS.USER_EMAIL]: email,
    [KEYS.API_URL]: apiUrl,
  });
}

export async function clearAuthSession(): Promise<void> {
  await chrome.storage.local.remove([KEYS.TOKEN, KEYS.USER_EMAIL]);
}

export async function getSelectionPrefs(): Promise<{
  workspaceId: string | null;
  projectId: string | null;
  consoleConsent: boolean;
  generateAiReport: boolean;
  createGithubIssue: boolean;
  githubRepoByProject: Record<string, string>;
}> {
  const res = await chrome.storage.local.get([
    KEYS.WORKSPACE_ID,
    KEYS.PROJECT_ID,
    KEYS.CONSOLE_CONSENT,
    KEYS.GENERATE_AI_REPORT,
    KEYS.CREATE_GITHUB_ISSUE,
    KEYS.GITHUB_REPO_BY_PROJECT,
  ]);
  return {
    workspaceId: (res[KEYS.WORKSPACE_ID] as string) || null,
    projectId: (res[KEYS.PROJECT_ID] as string) || null,
    consoleConsent: Boolean(res[KEYS.CONSOLE_CONSENT]),
    generateAiReport: Boolean(res[KEYS.GENERATE_AI_REPORT]),
    createGithubIssue: Boolean(res[KEYS.CREATE_GITHUB_ISSUE]),
    githubRepoByProject:
      (res[KEYS.GITHUB_REPO_BY_PROJECT] as Record<string, string>) || {},
  };
}

export async function setSelectionPrefs(prefs: {
  workspaceId?: string | null;
  projectId?: string | null;
  consoleConsent?: boolean;
  generateAiReport?: boolean;
  createGithubIssue?: boolean;
  githubRepoByProject?: Record<string, string>;
}): Promise<void> {
  const toSet: Record<string, unknown> = {};
  if (prefs.workspaceId !== undefined) toSet[KEYS.WORKSPACE_ID] = prefs.workspaceId;
  if (prefs.projectId !== undefined) toSet[KEYS.PROJECT_ID] = prefs.projectId;
  if (prefs.consoleConsent !== undefined) toSet[KEYS.CONSOLE_CONSENT] = prefs.consoleConsent;
  if (prefs.generateAiReport !== undefined) toSet[KEYS.GENERATE_AI_REPORT] = prefs.generateAiReport;
  if (prefs.createGithubIssue !== undefined) toSet[KEYS.CREATE_GITHUB_ISSUE] = prefs.createGithubIssue;
  if (prefs.githubRepoByProject !== undefined) toSet[KEYS.GITHUB_REPO_BY_PROJECT] = prefs.githubRepoByProject;
  await chrome.storage.local.set(toSet);
}

export async function savePendingCapture(capture: CaptureContext): Promise<void> {
  await chrome.storage.local.set({ [KEYS.PENDING_CAPTURE]: capture });
}

export async function getPendingCapture(): Promise<CaptureContext | null> {
  const res = await chrome.storage.local.get([KEYS.PENDING_CAPTURE]);
  return (res[KEYS.PENDING_CAPTURE] as CaptureContext) || null;
}

export async function clearPendingCapture(): Promise<void> {
  await chrome.storage.local.remove([KEYS.PENDING_CAPTURE]);
}

export interface CachedGitHubState {
  connected: boolean;
  repos: GitHubRepo[];
}

export async function getCachedSidepanelData(): Promise<{
  workspaces: Workspace[];
  projectsByWs: Record<string, Project[]>;
  githubByWs: Record<string, CachedGitHubState>;
}> {
  const res = await chrome.storage.local.get([
    KEYS.CACHE_WORKSPACES,
    KEYS.CACHE_PROJECTS_BY_WS,
    KEYS.CACHE_GITHUB_BY_WS,
  ]);
  return {
    workspaces: (res[KEYS.CACHE_WORKSPACES] as Workspace[]) || [],
    projectsByWs:
      (res[KEYS.CACHE_PROJECTS_BY_WS] as Record<string, Project[]>) || {},
    githubByWs:
      (res[KEYS.CACHE_GITHUB_BY_WS] as Record<string, CachedGitHubState>) || {},
  };
}

export async function setCachedWorkspaces(workspaces: Workspace[]): Promise<void> {
  await chrome.storage.local.set({ [KEYS.CACHE_WORKSPACES]: workspaces });
}

export async function setCachedProjects(
  workspaceId: string,
  projects: Project[]
): Promise<void> {
  const res = await chrome.storage.local.get([KEYS.CACHE_PROJECTS_BY_WS]);
  const existing =
    (res[KEYS.CACHE_PROJECTS_BY_WS] as Record<string, Project[]>) || {};
  await chrome.storage.local.set({
    [KEYS.CACHE_PROJECTS_BY_WS]: { ...existing, [workspaceId]: projects },
  });
}

export async function setCachedGitHub(
  workspaceId: string,
  connected: boolean,
  repos: GitHubRepo[]
): Promise<void> {
  const res = await chrome.storage.local.get([KEYS.CACHE_GITHUB_BY_WS]);
  const existing =
    (res[KEYS.CACHE_GITHUB_BY_WS] as Record<string, CachedGitHubState>) || {};
  await chrome.storage.local.set({
    [KEYS.CACHE_GITHUB_BY_WS]: {
      ...existing,
      [workspaceId]: { connected, repos },
    },
  });
}

export async function clearAllExtensionCache(): Promise<void> {
  await chrome.storage.local.remove([
    KEYS.CACHE_WORKSPACES,
    KEYS.CACHE_PROJECTS_BY_WS,
    KEYS.CACHE_GITHUB_BY_WS,
    KEYS.WORKSPACE_ID,
    KEYS.PROJECT_ID,
    KEYS.GITHUB_REPO_BY_PROJECT,
  ]);
}
