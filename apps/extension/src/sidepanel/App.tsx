import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronDown,
  Crop,
  Eye,
  EyeOff,
  LogOut,
  Pause,
  Play,
  Send,
  ShieldCheck,
  Square,
  Trash2,
  Video,
} from "lucide-react";

import {
  ExtensionApiError,
  createProjectExtension,
  createWorkspaceExtension,
  exportReportToGitHub,
  fetchGitHubConnections,
  fetchGitHubRepos,
  fetchProjects,
  fetchWorkspaces,
  generateAiReport,
  loginExtension,
  markAiReportReviewed,
  registerExtension,
  submitBugReport,
} from "../lib/api";
import {
  collectBrowserMetadata,
  getActiveTabPageContext,
} from "../lib/metadata";
import {
  cropDataUrlToRegion,
  injectedRegionSelector,
  type SelectedRegion,
} from "../lib/region-selector";
import {
  clearAllExtensionCache,
  clearAuthSession,
  DEFAULT_API_URL,
  getAuthSession,
  getCachedSidepanelData,
  getSelectionPrefs,
  savePendingCapture,
  setAuthSession,
  setCachedGitHub,
  setCachedProjects,
  setCachedWorkspaces,
  setSelectionPrefs,
  WEB_APP_URL,
} from "../lib/storage";
import {
  deletePendingRecording,
  getPendingRecording,
  savePendingRecording,
  type PendingVideoRecording,
} from "../lib/recording-store";
import type { CaptureContext, GitHubRepo, Project, Workspace } from "../types";
import {
  AnnotationEditor,
  type AnnotationEditorHandle,
} from "./components/AnnotationEditor";
import { ReportOptions } from "./components/ReportOptions";
import { SuccessCard } from "./components/SuccessCard";

type ViewState = "loading" | "login" | "capture" | "edit" | "video-review" | "success";

function defaultVideoTitle(pageUrl: string): string {
  try {
    const host = new URL(pageUrl).hostname;
    return host ? `Video bug on ${host}` : "Video bug report";
  } catch {
    return "Video bug report";
  }
}

function formatDurationMmSs(durationMs: number): string {
  const totalSec = Math.max(0, Math.round(durationMs / 1000));
  return `${String(Math.floor(totalSec / 60)).padStart(2, "0")}:${String(totalSec % 60).padStart(2, "0")}`;
}

async function extractPosterFromVideoBlob(videoBlob: Blob): Promise<Blob> {
  const url = URL.createObjectURL(videoBlob);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Failed to load recorded video."));
    });
    video.currentTime =
      Number.isFinite(video.duration) && video.duration > 0
        ? Math.min(0.5, video.duration / 2)
        : 0;
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
      window.setTimeout(resolve, 400);
    });
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Poster export failed."))),
        "image/png"
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function App() {
  const editorRef = useRef<AnnotationEditorHandle | null>(null);

  const [view, setView] = useState<ViewState>("loading");
  const [recordingState, setRecordingState] = useState<{
    isRecording: boolean;
    isPaused: boolean;
    elapsedMs: number;
    maxDurationMs: number;
  }>({ isRecording: false, isPaused: false, elapsedMs: 0, maxDurationMs: 90000 });

  useEffect(() => {
    if (view !== "capture") return;
    let active = true;
    const poll = () => {
      chrome.runtime
        .sendMessage({ type: "GET_RECORDING_STATE" })
        .then((res) => {
          if (active && res && typeof res.isRecording === "boolean") {
            setRecordingState({
              isRecording: res.isRecording,
              isPaused: !!res.isPaused,
              elapsedMs: Number(res.elapsedMs || 0),
              maxDurationMs: Number(res.maxDurationMs || 90000),
            });
          }
        })
        .catch(() => {});
    };
    poll();
    const id = window.setInterval(poll, 1000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [view]);
  const [apiUrl, setApiUrl] = useState(DEFAULT_API_URL);
  const [token, setToken] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  // Login / Signup form
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Workspace / project selection
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [consoleConsent, setConsoleConsent] = useState(false);

  // Capture & report form
  const [capture, setCapture] = useState<CaptureContext | null>(null);
  const [videoReview, setVideoReview] = useState<PendingVideoRecording | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [uploadedVideoUrls, setUploadedVideoUrls] = useState<{
    videoUrl: string;
    posterUrl: string;
  } | null>(null);
  const [lastMediaType, setLastMediaType] = useState<"screenshot" | "video">("screenshot");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState("medium");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitStep, setSubmitStep] = useState<"uploading" | "saving" | "ai" | "github" | null>(null);
  const [createdReportId, setCreatedReportId] = useState<string | null>(null);
  const [createdReportUrl, setCreatedReportUrl] = useState<string | null>(null);
  const [aiDone, setAiDone] = useState(false);
  const [githubDone, setGithubDone] = useState(false);
  const [githubIssueUrl, setGithubIssueUrl] = useState<string | null>(null);
  const [githubIssueNumber, setGithubIssueNumber] = useState<number | null>(null);

  // Toggles & GitHub repo state
  const [generateAiReportEnabled, setGenerateAiReportEnabled] = useState(false);
  const [createGithubIssueEnabled, setCreateGithubIssueEnabled] = useState(false);
  const [githubRepoByProject, setGithubRepoByProject] = useState<Record<string, string>>({});
  const [githubConnected, setGithubConnected] = useState<boolean | null>(null);
  const [githubLoading, setGithubLoading] = useState(false);
  const [githubError, setGithubError] = useState<string | null>(null);
  const [githubRepos, setGithubRepos] = useState<GitHubRepo[]>([]);
  const [selectedRepo, setSelectedRepo] = useState("");

  async function syncWorkspacesAndProjects(
    currentApiUrl: string,
    currentToken: string,
    preferredWsId?: string,
    preferredProjId?: string
  ) {
    const wsList = await fetchWorkspaces(currentApiUrl, currentToken);
    setWorkspaces(wsList);
    void setCachedWorkspaces(wsList);
    const chosenWs =
      wsList.find((w) => w.id === preferredWsId)?.id || wsList[0]?.id || "";
    setWorkspaceId(chosenWs);
    if (chosenWs) {
      const projList = await fetchProjects(currentApiUrl, currentToken, chosenWs);
      setProjects(projList);
      void setCachedProjects(chosenWs, projList);
      const chosenProj =
        projList.find((p) => p.id === preferredProjId)?.id ||
        projList[0]?.id ||
        "";
      setProjectId(chosenProj);
    } else {
      setProjects([]);
      setProjectId("");
    }
  }

  useEffect(() => {
    return () => {
      if (videoPreviewUrl) {
        URL.revokeObjectURL(videoPreviewUrl);
      }
    };
  }, [videoPreviewUrl]);

  function enterVideoReview(pending: PendingVideoRecording) {
    const nextUrl = URL.createObjectURL(pending.videoBlob);
    setVideoReview(pending);
    setVideoPreviewUrl(nextUrl);
    setUploadedVideoUrls(null);
    setLastMediaType("video");
    setTitle(defaultVideoTitle(pending.pageUrl));
    setDescription("");
    setSeverity("medium");
    setCreatedReportId(null);
    setCreatedReportUrl(null);
    setAiDone(false);
    setGithubDone(false);
    setGithubIssueUrl(null);
    setGithubIssueNumber(null);
    setSubmitError(null);
    setSubmitStep(null);
    setView("video-review");
  }

  function discardVideoReview() {
    setVideoReview(null);
    setVideoPreviewUrl(null);
    setUploadedVideoUrls(null);
    setCreatedReportId(null);
    setCreatedReportUrl(null);
    setAiDone(false);
    setGithubDone(false);
    setGithubIssueUrl(null);
    setGithubIssueNumber(null);
    setSubmitError(null);
    setSubmitStep(null);
    void deletePendingRecording().catch(() => {});
    setView("capture");
  }

  useEffect(() => {
    const onMessage = (message: { type?: string }) => {
      if (message?.type !== "RECORDING_READY_FOR_REVIEW") return;
      void getPendingRecording()
        .then((pending) => {
          if (pending) {
            enterVideoReview(pending);
          }
        })
        .catch(() => {});
    };
    chrome.runtime.onMessage.addListener(onMessage);
    return () => {
      chrome.runtime.onMessage.removeListener(onMessage);
    };
  }, []);

  useEffect(() => {
    async function init() {
      const [session, prefs, cached, pendingRecording] = await Promise.all([
        getAuthSession(),
        getSelectionPrefs(),
        getCachedSidepanelData(),
        getPendingRecording().catch(() => null),
      ]);
      setApiUrl(session.apiUrl);
      setConsoleConsent(prefs.consoleConsent);
      setGenerateAiReportEnabled(prefs.generateAiReport);
      setCreateGithubIssueEnabled(prefs.createGithubIssue);
      setGithubRepoByProject(prefs.githubRepoByProject);

      if (!session.token) {
        setView("login");
        return;
      }

      setToken(session.token);
      setUserEmail(session.email);

      const hasCachedWorkspaces = cached.workspaces.length > 0;
      if (hasCachedWorkspaces) {
        setWorkspaces(cached.workspaces);
        const chosenWs =
          cached.workspaces.find((w) => w.id === prefs.workspaceId)?.id ||
          cached.workspaces[0]?.id ||
          "";
        setWorkspaceId(chosenWs);

        const cachedProjects = chosenWs ? cached.projectsByWs[chosenWs] || [] : [];
        setProjects(cachedProjects);
        const chosenProj =
          cachedProjects.find((p) => p.id === prefs.projectId)?.id ||
          cachedProjects[0]?.id ||
          "";
        setProjectId(chosenProj);

        const cachedGh = chosenWs ? cached.githubByWs[chosenWs] : undefined;
        if (cachedGh) {
          setGithubConnected(cachedGh.connected);
          setGithubRepos(cachedGh.repos);
          const savedRepo = chosenProj ? prefs.githubRepoByProject[chosenProj] : "";
          const match = cachedGh.repos.find((r) => r.full_name === savedRepo);
          setSelectedRepo(match ? match.full_name : cachedGh.repos[0]?.full_name || "");
        }
        if (pendingRecording) {
          enterVideoReview(pendingRecording);
        } else {
          setView("capture");
        }
      }

      try {
        await syncWorkspacesAndProjects(
          session.apiUrl,
          session.token,
          prefs.workspaceId ?? undefined,
          prefs.projectId ?? undefined
        );
        if (!hasCachedWorkspaces) {
          if (pendingRecording) {
            enterVideoReview(pendingRecording);
          } else {
            setView("capture");
          }
        }
      } catch (err) {
        const isAuthFailure =
          err instanceof ExtensionApiError &&
          (err.status === 401 || err.status === 403);
        if (isAuthFailure) {
          await Promise.all([clearAuthSession(), clearAllExtensionCache()]);
          setToken(null);
          setWorkspaces([]);
          setProjects([]);
          setWorkspaceId("");
          setProjectId("");
          setGithubConnected(null);
          setGithubRepos([]);
          setSelectedRepo("");
          setAuthError("Session expired. Please sign in again.");
          setView("login");
        } else {
          setSubmitError(
            err instanceof Error
              ? err.message
              : "Could not refresh workspaces. Using cached session."
          );
          if (!hasCachedWorkspaces) {
            setView("capture");
          }
        }
      }
    }
    init();
  }, []);

  useEffect(() => {
    if (!token || (view !== "capture" && view !== "edit")) return;
    const onFocusOrVisible = () => {
      if (document.visibilityState === "hidden") return;
      void syncWorkspacesAndProjects(apiUrl, token, workspaceId, projectId).catch(
        () => {}
      );
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);
    return () => {
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [apiUrl, token, view, workspaceId, projectId]);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);

    if (authMode === "signup") {
      if (password.length < 8) {
        setAuthError("Password must be at least 8 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setAuthError("Passwords do not match.");
        return;
      }
      if (!termsAccepted || !privacyAccepted) {
        setAuthError("Please accept the Terms of Service and Privacy Policy.");
        return;
      }
    }

    setAuthLoading(true);
    try {
      const res =
        authMode === "signup"
          ? await registerExtension(apiUrl, email, password, fullName.trim(), {
              terms_accepted: termsAccepted,
              privacy_accepted: privacyAccepted,
              marketing_opt_in: marketingOptIn,
            })
          : await loginExtension(apiUrl, email.trim(), password);

      await completeAuthSession(res);
    } catch (err) {
      setAuthError(
        err instanceof ExtensionApiError
          ? err.message
          : `Cannot reach BugSnap API at ${apiUrl}. Make sure the backend server is running.`
      );
    } finally {
      setAuthLoading(false);
    }
  }

  async function completeAuthSession(res: {
    access_token: string;
    user: { email: string };
  }) {
    await setAuthSession(res.access_token, res.user.email, apiUrl);
    setToken(res.access_token);
    setUserEmail(res.user.email);

    let wsList = await fetchWorkspaces(apiUrl, res.access_token);
    if (wsList.length === 0) {
      const defaultWs = await createWorkspaceExtension(
        apiUrl,
        res.access_token,
        "My Workspace"
      );
      wsList = [defaultWs];
    }
    setWorkspaces(wsList);
    const firstWs = wsList[0].id;
    setWorkspaceId(firstWs);

    let projList = await fetchProjects(apiUrl, res.access_token, firstWs);
    if (projList.length === 0) {
      const defaultProj = await createProjectExtension(
        apiUrl,
        res.access_token,
        firstWs,
        "Default Project"
      );
      projList = [defaultProj];
    }
    setProjects(projList);
    setProjectId(projList[0].id);
    setView("capture");
  }

  async function handleGoogleAuth() {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const authUrl = `${apiUrl.replace(/\/+$/, "")}/api/auth/google/start?source=extension`;
      const width = 500;
      const height = 640;
      let left: number | undefined;
      let top: number | undefined;
      try {
        const currentWin = await chrome.windows.getCurrent();
        if (
          typeof currentWin.left === "number" &&
          typeof currentWin.top === "number" &&
          typeof currentWin.width === "number" &&
          typeof currentWin.height === "number"
        ) {
          left = Math.round(currentWin.left + (currentWin.width - width) / 2);
          top = Math.round(currentWin.top + (currentWin.height - height) / 2);
        }
      } catch {
        // Ignore window bounds lookup errors
      }

      const createdWindow = await chrome.windows.create({
        url: authUrl,
        type: "popup",
        width,
        height,
        focused: true,
        ...(typeof left === "number" && typeof top === "number" ? { left, top } : {}),
      });
      const popupWindowId = createdWindow?.id;
      const authTabId = createdWindow?.tabs?.[0]?.id;
      if (authTabId === undefined) {
        if (popupWindowId !== undefined) {
          void chrome.windows.remove(popupWindowId).catch(() => {});
        }
        throw new Error("Could not open Google sign-in popup.");
      }

      const code = await new Promise<string>((resolve, reject) => {
        const cleanup = () => {
          chrome.tabs.onUpdated.removeListener(onUpdated);
          chrome.tabs.onRemoved.removeListener(onTabRemoved);
          chrome.windows.onRemoved.removeListener(onWindowRemoved);
        };

        const closePopup = () => {
          if (popupWindowId !== undefined) {
            void chrome.windows.remove(popupWindowId).catch(() => {
              void chrome.tabs.remove(authTabId).catch(() => {});
            });
          } else {
            void chrome.tabs.remove(authTabId).catch(() => {});
          }
        };

        const onUpdated = (
          tabId: number,
          changeInfo: chrome.tabs.TabChangeInfo
        ) => {
          if (tabId !== authTabId || !changeInfo.url) return;
          try {
            const parsed = new URL(changeInfo.url);
            if (!parsed.pathname.endsWith("/auth/extension-callback")) return;
            const errParam = parsed.searchParams.get("error");
            const codeParam = parsed.searchParams.get("code");
            cleanup();
            closePopup();
            if (errParam) {
              reject(new Error(errParam));
            } else if (codeParam) {
              resolve(codeParam);
            } else {
              reject(new Error("Missing authorization code."));
            }
          } catch {
            // Ignore non-URL updates
          }
        };

        const onTabRemoved = (tabId: number) => {
          if (tabId !== authTabId) return;
          cleanup();
          reject(new Error("Google sign-in was cancelled."));
        };

        const onWindowRemoved = (windowId: number) => {
          if (popupWindowId === undefined || windowId !== popupWindowId) return;
          cleanup();
          reject(new Error("Google sign-in was cancelled."));
        };

        chrome.tabs.onUpdated.addListener(onUpdated);
        chrome.tabs.onRemoved.addListener(onTabRemoved);
        chrome.windows.onRemoved.addListener(onWindowRemoved);
      });

      const exchangeRes = await fetch(
        `${apiUrl.replace(/\/+$/, "")}/api/auth/google/exchange`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        }
      );
      if (!exchangeRes.ok) {
        const errBody = await exchangeRes.json().catch(() => ({}));
        throw new Error(errBody.detail || "Failed to complete Google sign-in.");
      }
      const data = await exchangeRes.json();
      await completeAuthSession(data);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Google sign-in failed."
      );
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    await Promise.all([clearAuthSession(), clearAllExtensionCache()]);
    setToken(null);
    setUserEmail(null);
    setWorkspaces([]);
    setProjects([]);
    setWorkspaceId("");
    setProjectId("");
    setGithubConnected(null);
    setGithubRepos([]);
    setSelectedRepo("");
    setCapture(null);
    setView("login");
  }

  async function handleWorkspaceChange(newWsId: string) {
    setWorkspaceId(newWsId);
    setProjects([]);
    setProjectId("");
    await setSelectionPrefs({ workspaceId: newWsId, projectId: "" });
    if (!token || !newWsId) return;
    try {
      const projList = await fetchProjects(apiUrl, token, newWsId);
      setProjects(projList);
      void setCachedProjects(newWsId, projList);
      const firstProj = projList[0]?.id || "";
      setProjectId(firstProj);
      await setSelectionPrefs({ projectId: firstProj });
    } catch {
      setSubmitError("Failed to load projects for selected workspace.");
    }
  }

  async function handleCapture(mode: "full" | "region" = "full") {
    setSubmitError(null);
    try {
      const [activeTab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (
        !activeTab?.id ||
        (activeTab.url &&
          (activeTab.url.startsWith("chrome://") ||
            activeTab.url.startsWith("edge://") ||
            activeTab.url.startsWith("chrome-extension://")))
      ) {
        setSubmitError(
          "Browser system pages (chrome://) cannot be captured. Switch to a regular website tab and try again."
        );
        return;
      }

      let region: SelectedRegion | null = null;
      if (mode === "region") {
        const [selectionResult] = await chrome.scripting.executeScript({
          target: { tabId: activeTab.id },
          func: injectedRegionSelector,
        });
        region = (selectionResult?.result as SelectedRegion | null) ?? null;
        if (!region) {
          // User pressed Esc or cancelled selection
          return;
        }
      }

      let dataUrl = await chrome.tabs.captureVisibleTab(
        chrome.windows.WINDOW_ID_CURRENT,
        { format: "png" }
      );
      if (region) {
        dataUrl = await cropDataUrlToRegion(dataUrl, region);
      }

      const ctx = await getActiveTabPageContext(consoleConsent);
      const nextCapture: CaptureContext = {
        dataUrl,
        pageUrl: ctx.pageUrl,
        pageTitle: ctx.pageTitle,
        capturedAt: new Date().toISOString(),
        browserInfo: collectBrowserMetadata(),
        viewportInfo: ctx.viewportInfo,
        consoleErrors: ctx.consoleErrors,
      };
      await savePendingCapture(nextCapture);
      await chrome.tabs.create({
        url: chrome.runtime.getURL("editor.html"),
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Unable to capture this tab (restricted browser page)."
      );
    }
  }

  async function refreshGitHubStatus(wsId = workspaceId, authToken = token) {
    if (!authToken || !wsId) return;
    setGithubLoading(true);
    setGithubError(null);
    try {
      const conns = await fetchGitHubConnections(apiUrl, authToken, wsId);
      if (conns.length === 0) {
        setGithubConnected(false);
        setGithubRepos([]);
        setSelectedRepo("");
        void setCachedGitHub(wsId, false, []);
        return;
      }
      setGithubConnected(true);
      const repos = await fetchGitHubRepos(apiUrl, authToken, wsId);
      setGithubRepos(repos);
      void setCachedGitHub(wsId, true, repos);
      const savedRepo = projectId ? githubRepoByProject[projectId] : "";
      const match = repos.find((r) => r.full_name === savedRepo);
      setSelectedRepo(match ? match.full_name : repos[0]?.full_name || "");
    } catch (err) {
      setGithubError(
        err instanceof ExtensionApiError
          ? err.message
          : "Failed to check GitHub status."
      );
    } finally {
      setGithubLoading(false);
    }
  }

  useEffect(() => {
    if (
      createGithubIssueEnabled &&
      token &&
      workspaceId &&
      (view === "edit" || view === "video-review")
    ) {
      void refreshGitHubStatus(workspaceId, token);
    }
  }, [createGithubIssueEnabled, workspaceId, token, view]);

  useEffect(() => {
    if (!projectId || githubRepos.length === 0) return;
    const savedRepo = githubRepoByProject[projectId];
    const match = githubRepos.find((r) => r.full_name === savedRepo);
    setSelectedRepo(match ? match.full_name : githubRepos[0]?.full_name || "");
  }, [projectId, githubRepos]);

  async function runSubmitPipeline() {
    if (!capture || !token || !workspaceId || !projectId || !editorRef.current) {
      setSubmitError("Please select a workspace and project first.");
      return;
    }

    setSubmitError(null);
    setSubmitting(true);
    try {
      let reportId = createdReportId;
      if (!reportId) {
        setSubmitStep("saving");
        const blob = await editorRef.current.exportWebPBlob();
        const created = await submitBugReport({
          baseUrl: apiUrl,
          token,
          workspaceId,
          projectId,
          title: title.trim() || "Visual bug report",
          description: description.trim(),
          severity,
          pageUrl: capture.pageUrl,
          browserInfo: capture.browserInfo,
          viewportInfo: capture.viewportInfo,
          consoleErrors: capture.consoleErrors,
          screenshotBlob: blob,
        });
        reportId = created.id;
        setCreatedReportId(reportId);
        setCreatedReportUrl(
          `${WEB_APP_URL}/workspaces/${workspaceId}/reports/${reportId}`
        );
      }

      if (generateAiReportEnabled && !aiDone) {
        setSubmitStep("ai");
        await generateAiReport(apiUrl, token, workspaceId, reportId);
        if (createGithubIssueEnabled && selectedRepo) {
          await markAiReportReviewed(apiUrl, token, workspaceId, reportId);
        }
        setAiDone(true);
      }

      if (createGithubIssueEnabled && selectedRepo && !githubDone) {
        setSubmitStep("github");
        const exported = await exportReportToGitHub(
          apiUrl,
          token,
          workspaceId,
          reportId,
          selectedRepo
        );
        setGithubIssueUrl(exported.github_issue_url ?? null);
        setGithubIssueNumber(exported.github_issue_number ?? null);
        setGithubDone(true);
      }

      setLastMediaType("screenshot");
      setSubmitStep(null);
      setView("success");
    } catch (err) {
      setSubmitStep(null);
      setSubmitError(
        err instanceof ExtensionApiError
          ? err.message
          : "Failed to submit report. Please retry."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await runSubmitPipeline();
  }

  async function runVideoSubmitPipeline() {
    if (!videoReview || !token || !workspaceId || !projectId) {
      setSubmitError("Please select a workspace and project first.");
      return;
    }

    setSubmitError(null);
    setSubmitting(true);
    const base = apiUrl.replace(/\/+$/, "");
    try {
      let mediaUrls = uploadedVideoUrls;
      let reportId = createdReportId;

      if (!reportId) {
        if (!mediaUrls) {
          setSubmitStep("uploading");
          const urlRes = await fetch(`${base}/api/reports/upload-urls`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              video_content_type: "video/webm",
              video_size_bytes: videoReview.videoBlob.size,
              poster_content_type: "image/png",
            }),
          });
          if (!urlRes.ok) {
            const errData = await urlRes.json().catch(() => ({}));
            throw new Error(
              errData?.detail || `Failed to prepare video upload (${urlRes.status})`
            );
          }
          const uploadData = (await urlRes.json()) as {
            video_upload_url: string;
            video_public_url: string;
            poster_upload_url: string;
            poster_public_url: string;
          };

          const [videoPut, posterPut] = await Promise.all([
            fetch(uploadData.video_upload_url, {
              method: "PUT",
              headers: { "Content-Type": "video/webm" },
              body: videoReview.videoBlob,
            }),
            fetch(uploadData.poster_upload_url, {
              method: "PUT",
              headers: { "Content-Type": "image/png" },
              body: videoReview.posterBlob,
            }),
          ]);

          if (!videoPut.ok) {
            throw new Error(`Video upload failed (${videoPut.status})`);
          }
          if (!posterPut.ok) {
            throw new Error(`Poster upload failed (${posterPut.status})`);
          }

          mediaUrls = {
            videoUrl: uploadData.video_public_url,
            posterUrl: uploadData.poster_public_url,
          };
          setUploadedVideoUrls(mediaUrls);
        }

        setSubmitStep("saving");
        const env = videoReview.telemetry.env || {};
        const browserMeta = collectBrowserMetadata();
        const width =
          typeof env.width === "number" && env.width > 0 ? env.width : 0;
        const height =
          typeof env.height === "number" && env.height > 0 ? env.height : 0;
        const dpr =
          typeof env.devicePixelRatio === "number" && env.devicePixelRatio > 0
            ? env.devicePixelRatio
            : 1;
        const viewportInfo =
          width > 0 && height > 0
            ? { width, height, devicePixelRatio: dpr }
            : typeof env.viewport === "string" && env.viewport.includes("x")
              ? (() => {
                  const [wStr, hStr] = env.viewport.split("x");
                  const w = Number(wStr) || 0;
                  const h = Number(hStr) || 0;
                  return w > 0 && h > 0 ? { width: w, height: h, devicePixelRatio: dpr } : {};
                })()
              : {};
        const browserInfo = {
          userAgent: String(env.userAgent || env.user_agent || browserMeta.userAgent),
          platform: String(env.platform || env.os || browserMeta.platform),
          language: String(env.language || browserMeta.language),
        };
        const consoleErrors = videoReview.telemetry.console
          .filter((c) =>
            ["error", "pageerror", "unhandledrejection"].includes(String(c.level))
          )
          .map((c) => ({
            message: String(c.message || "Console error"),
            source: typeof c.source === "string" ? c.source : undefined,
            line: typeof c.line === "number" ? c.line : undefined,
            timestamp: Date.now(),
          }));

        const repRes = await fetch(
          `${base}/api/workspaces/${workspaceId}/reports`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              project_id: projectId,
              title: title.trim() || defaultVideoTitle(videoReview.pageUrl),
              description: description.trim() || undefined,
              severity,
              page_url: videoReview.pageUrl || undefined,
              browser_info: browserInfo,
              viewport_info: viewportInfo,
              console_errors: consoleErrors,
              media_type: "video",
              duration_ms: videoReview.durationMs,
              video_url: mediaUrls.videoUrl,
              poster_url: mediaUrls.posterUrl,
              telemetry: videoReview.telemetry,
            }),
          }
        );
        if (!repRes.ok) {
          const errData = await repRes.json().catch(() => ({}));
          throw new Error(
            errData?.detail || `Failed to save video report (${repRes.status})`
          );
        }
        const created = (await repRes.json()) as { id: string };
        reportId = created.id;
        setCreatedReportId(reportId);
        setCreatedReportUrl(
          `${WEB_APP_URL}/workspaces/${workspaceId}/reports/${reportId}`
        );
      }

      if (createGithubIssueEnabled && selectedRepo && !githubDone) {
        setSubmitStep("github");
        const exported = await exportReportToGitHub(
          apiUrl,
          token,
          workspaceId,
          reportId,
          selectedRepo
        );
        setGithubIssueUrl(exported.github_issue_url ?? null);
        setGithubIssueNumber(exported.github_issue_number ?? null);
        setGithubDone(true);
      }

      void deletePendingRecording().catch(() => {});
      setLastMediaType("video");
      setSubmitStep(null);
      setView("success");
    } catch (err) {
      setSubmitStep(null);
      setSubmitError(
        err instanceof ExtensionApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Failed to submit video report. Please retry."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVideoSubmit(e: React.FormEvent) {
    e.preventDefault();
    await runVideoSubmitPipeline();
  }

  const inputClass =
    "h-8 w-full rounded-md border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground transition-colors hover:border-white/[0.16] focus-visible:border-ring/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";
  const selectClass =
    "h-8 w-full appearance-none rounded-md border border-border bg-background px-2.5 pr-7 text-xs text-foreground transition-colors hover:border-white/[0.16] focus-visible:border-ring/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-11 shrink-0 items-center justify-between border-b border-border bg-card px-3.5">
        <div className="flex items-center gap-2">
          <img
            src="/logo-icon.png"
            alt="BugSnap"
            width={22}
            height={22}
            className="h-[22px] w-[22px] shrink-0 object-contain invert dark:invert-0"
          />
          <span className="text-[13px] font-semibold tracking-tight text-foreground">
            BugSnap
          </span>
        </div>
        {userEmail && view !== "login" ? (
          <button
            type="button"
            onClick={handleLogout}
            title={`Signed in as ${userEmail} (Sign out)`}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <LogOut className="h-3 w-3" aria-hidden="true" />
            Sign out
          </button>
        ) : null}
      </header>

      <div className="flex flex-1 flex-col p-3.5">
        {view === "loading" ? (
          <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
            Loading BugSnap…
          </div>
        ) : null}

        {view === "login" ? (
          <form
            onSubmit={handleAuthSubmit}
            className="surface-elevated mt-1 space-y-3 rounded-lg border border-border p-4"
          >
            <div>
              <h1 className="text-[13px] font-medium text-foreground">
                {authMode === "login"
                  ? "Sign in to BugSnap"
                  : "Create BugSnap account"}
              </h1>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {authMode === "login"
                  ? "Connect the extension to your BugSnap account."
                  : "Sign up and start capturing bugs in seconds."}
              </p>
            </div>

            {authError ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-2 text-xs text-destructive"
              >
                {authError}
              </div>
            ) : null}

            {authMode === "signup" ? (
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">
                  Full name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  className={inputClass}
                />
              </div>
            ) : null}

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-muted-foreground">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className={inputClass}
                required
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium text-muted-foreground">
                  Password
                </label>
                {authMode === "login" ? (
                  <button
                    type="button"
                    onClick={() =>
                      void chrome.tabs.create({
                        url: "https://bugsnap-flow.vercel.app/forgot-password",
                      })
                    }
                    className="text-[10px] font-medium text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
                  >
                    Forgot password?
                  </button>
                ) : null}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    authMode === "signup"
                      ? "Min. 8 characters"
                      : "Enter your password"
                  }
                  className={`${inputClass} pr-8`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {showPassword ? (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {authMode === "signup" ? (
              <>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Confirm password
                  </label>
                  <input
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className={inputClass}
                    required
                  />
                </div>
                <div className="space-y-1.5 rounded-md border border-border bg-background/60 p-2.5 text-[11px] text-muted-foreground">
                  <label className="flex cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(e) => setTermsAccepted(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#5E6AD2]"
                    />
                    <span>
                      I agree to the{" "}
                      <a
                        href="https://bugsnap-flow.vercel.app/terms"
                        target="_blank"
                        rel="noreferrer"
                        className="text-foreground underline underline-offset-2"
                      >
                        Terms of Service
                      </a>
                      <span className="text-destructive"> *</span>
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      checked={privacyAccepted}
                      onChange={(e) => setPrivacyAccepted(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#5E6AD2]"
                    />
                    <span>
                      I have read and understood the{" "}
                      <a
                        href="https://bugsnap-flow.vercel.app/privacy"
                        target="_blank"
                        rel="noreferrer"
                        className="text-foreground underline underline-offset-2"
                      >
                        Privacy Policy
                      </a>
                      .<span className="text-destructive"> *</span>
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      checked={marketingOptIn}
                      onChange={(e) => setMarketingOptIn(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#5E6AD2]"
                    />
                    <span>
                      I agree to receive product updates, announcements and
                      occasional marketing emails from Bugsnap.
                    </span>
                  </label>
                </div>
              </>
            ) : null}

            <button
              type="submit"
              disabled={authLoading}
              className="sheen-top h-8 w-full rounded-md bg-foreground text-xs font-medium text-background transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
            >
              {authLoading
                ? authMode === "login"
                  ? "Signing in…"
                  : "Creating account…"
                : authMode === "login"
                  ? "Sign in"
                  : "Create account"}
            </button>

            <button
              type="button"
              disabled={authLoading}
              onClick={handleGoogleAuth}
              className="flex w-full items-center justify-center gap-2 rounded-md border border-border bg-secondary/40 px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary/70 disabled:opacity-50"
            >
              <svg aria-hidden="true" className="h-3.5 w-3.5" viewBox="0 0 24 24">
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  fill="#4285F4"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  fill="#EA4335"
                />
              </svg>
              Continue with Google
            </button>

            <p className="text-center text-xs text-muted-foreground">
              {authMode === "login" ? (
                <>
                  New to BugSnap?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("signup");
                      setAuthError(null);
                    }}
                    className="text-foreground underline-offset-4 hover:underline"
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("login");
                      setAuthError(null);
                    }}
                    className="text-foreground underline-offset-4 hover:underline"
                  >
                    Sign in
                  </button>
                </>
              )}
            </p>

            <div className="flex items-center justify-center gap-2 pt-1 text-[11px] text-muted-foreground">
              <span>
                API:{" "}
                {(() => {
                  try {
                    return new URL(apiUrl).host;
                  } catch {
                    return apiUrl;
                  }
                })()}
              </span>
              {apiUrl !== DEFAULT_API_URL ? (
                <button
                  type="button"
                  onClick={() => {
                    setApiUrl(DEFAULT_API_URL);
                    void chrome.storage?.local?.remove("bugsnap_ext_api_url");
                  }}
                  className="text-foreground underline underline-offset-2 hover:opacity-80"
                >
                  Reset to prod
                </button>
              ) : null}
            </div>
          </form>
        ) : null}

        {view === "capture" ? (
          <div className="flex flex-1 flex-col gap-3">
            {submitError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive"
              >
                <AlertCircle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{submitError}</span>
              </div>
            ) : null}

            <div className="surface-elevated rounded-lg border border-border p-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-foreground sheen-top">
                  <Camera
                    className="h-4 w-4 text-[#5E6AD2]"
                    aria-hidden="true"
                  />
                </div>
                <div>
                  <h1 className="text-[13px] font-medium text-foreground">
                    Capture screenshot
                  </h1>
                  <p className="text-[11px] text-muted-foreground">
                    Opens full-screen editor for annotation &amp; redaction.
                  </p>
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-2 gap-1.5 rounded-md border border-border bg-background p-1">
                <button
                  type="button"
                  onClick={() => handleCapture("region")}
                  className="sheen-top inline-flex h-8 items-center justify-center gap-1.5 rounded-[5px] bg-[#5E6AD2] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#5E6AD2]/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <Crop className="h-3.5 w-3.5" aria-hidden="true" />
                  Snip Area
                </button>
                <button
                  type="button"
                  onClick={() => handleCapture("full")}
                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[5px] bg-secondary/70 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  Viewport
                </button>
              </div>
            </div>

            <div className="surface-elevated rounded-lg border border-border p-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-foreground sheen-top">
                  <Video className="h-4 w-4 text-[#EF4444]" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-[13px] font-medium text-foreground">
                    Record Tab
                  </h2>
                  <p className="text-[11px] text-muted-foreground">
                    Silent video + logs · max 90s
                  </p>
                </div>
              </div>

              {recordingState.isRecording ? (
                <div className="mt-3 flex items-center justify-between gap-2 rounded-md border border-border bg-background p-2">
                  <div className="flex items-center gap-2 text-xs font-medium tabular-nums">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        recordingState.isPaused ? "bg-amber-500" : "bg-red-500 animate-pulse"
                      }`}
                    />
                    <span>
                      {String(Math.floor(recordingState.elapsedMs / 60000)).padStart(2, "0")}:
                      {String(Math.floor((recordingState.elapsedMs % 60000) / 1000)).padStart(2, "0")}
                      {" / 01:30"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        chrome.runtime.sendMessage({
                          type: recordingState.isPaused ? "RESUME_RECORDING" : "PAUSE_RECORDING",
                        })
                      }
                      className="inline-flex h-7 items-center gap-1 rounded bg-secondary px-2 text-[11px] text-foreground hover:bg-secondary/80"
                    >
                      {recordingState.isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => chrome.runtime.sendMessage({ type: "STOP_RECORDING" })}
                      className="inline-flex h-7 items-center gap-1 rounded bg-[#5E6AD2] px-2.5 text-[11px] font-medium text-white hover:bg-[#5E6AD2]/90"
                    >
                      <Square className="h-3 w-3" />
                      Stop &amp; Save
                    </button>
                    <button
                      type="button"
                      onClick={() => chrome.runtime.sendMessage({ type: "DISCARD_RECORDING" })}
                      className="inline-flex h-7 items-center rounded bg-secondary px-2 text-[11px] text-muted-foreground hover:text-destructive"
                      title="Discard recording"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    setSubmitError(null);
                    let activeToken = token;
                    if (!activeToken) {
                      const session = await getAuthSession();
                      if (session.token) {
                        activeToken = session.token;
                        setToken(session.token);
                        setUserEmail(session.email);
                        setApiUrl(session.apiUrl);
                      }
                    }
                    if (!activeToken) {
                      setAuthError("Session expired. Please sign in again.");
                      setView("login");
                      return;
                    }
                    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                    if (!tab?.id) {
                      setSubmitError("No active tab found.");
                      return;
                    }
                    const tabUrl = tab.url || "";
                    if (
                      !tabUrl ||
                      tabUrl.startsWith("chrome://") ||
                      tabUrl.startsWith("chrome-error://") ||
                      tabUrl.startsWith("edge://") ||
                      tabUrl.startsWith("about:") ||
                      tabUrl.startsWith("chrome-extension://") ||
                      tabUrl.startsWith("https://chromewebstore.google.com") ||
                      tabUrl.startsWith("https://chrome.google.com/webstore")
                    ) {
                      setSubmitError("Switch to a regular website tab to record");
                      return;
                    }
                    const prefs = await getSelectionPrefs();
                    const browserMeta = collectBrowserMetadata();
                    const pageCtx = await getActiveTabPageContext(consoleConsent).catch(() => null);
                    const vpWidth = pageCtx?.viewportInfo?.width || tab.width || 0;
                    const vpHeight = pageCtx?.viewportInfo?.height || tab.height || 0;
                    const vpDpr = pageCtx?.viewportInfo?.devicePixelRatio || 1;
                    const env = {
                      url: pageCtx?.pageUrl || tabUrl,
                      browser: navigator.userAgent.includes("Edg/") ? "Edge" : "Chrome",
                      os: browserMeta.platform,
                      platform: browserMeta.platform,
                      language: browserMeta.language,
                      width: vpWidth,
                      height: vpHeight,
                      devicePixelRatio: vpDpr,
                      viewport: `${vpWidth}x${vpHeight}`,
                      user_agent: browserMeta.userAgent,
                      userAgent: browserMeta.userAgent,
                    };
                    const titleText = tab.title ? `Recording: ${tab.title.slice(0, 80)}` : "Screen Recording Bug Report";
                    const res = await chrome.runtime.sendMessage({
                      type: "START_TAB_RECORDING",
                      tabId: tab.id,
                      workspaceId: prefs.workspaceId,
                      projectId: prefs.projectId,
                      apiUrl,
                      token: activeToken,
                      pageUrl: tabUrl,
                      title: titleText,
                      env,
                    });
                    if (!res?.ok) {
                      const errMsg = String(res?.error || "");
                      if (errMsg.includes("Extension has not been invoked")) {
                        try {
                          const stream = await navigator.mediaDevices.getDisplayMedia({
                            video: { displaySurface: "browser" } as MediaTrackConstraints,
                            audio: false,
                            preferCurrentTab: true,
                            selfBrowserSurface: "include",
                          } as DisplayMediaStreamOptions);
                          const mimeType =
                            ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((t) =>
                              MediaRecorder.isTypeSupported(t)
                            ) || "";
                          const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
                          const chunks: Blob[] = [];
                          const startedAt = Date.now();
                          recorder.ondataavailable = (ev) => {
                            if (ev.data && ev.data.size > 0) chunks.push(ev.data);
                          };
                          const stopTimer = window.setTimeout(() => {
                            if (recorder.state !== "inactive") recorder.stop();
                          }, 90000);
                          stream.getVideoTracks()[0]?.addEventListener("ended", () => {
                            if (recorder.state !== "inactive") recorder.stop();
                          });
                          recorder.onstop = async () => {
                            window.clearTimeout(stopTimer);
                            stream.getTracks().forEach((t) => t.stop());
                            const durationMs = Math.max(500, Date.now() - startedAt);
                            const videoBlob = new Blob(chunks, { type: recorder.mimeType || "video/webm" });
                            try {
                              const [posterBlob, ctx] = await Promise.all([
                                extractPosterFromVideoBlob(videoBlob),
                                getActiveTabPageContext(consoleConsent).catch(() => null),
                              ]);
                              const consoleLogs = (ctx?.consoleErrors ?? []).map((entry) => ({
                                ...entry,
                                level: "error",
                                tMs: 0,
                              }));
                              await savePendingRecording({
                                videoBlob,
                                posterBlob,
                                durationMs,
                                pageUrl: ctx?.pageUrl || tabUrl,
                                title: titleText,
                                workspaceId: prefs.workspaceId || workspaceId || null,
                                projectId: prefs.projectId || projectId || null,
                                telemetry: {
                                  env,
                                  console: consoleLogs,
                                  network: [],
                                  actions: [],
                                },
                                createdAt: Date.now(),
                              });
                              await chrome.tabs.create({
                                url: chrome.runtime.getURL("editor.html?mode=video-review"),
                                active: true,
                              });
                            } catch (e) {
                              setSubmitError(
                                e instanceof Error ? e.message : "Failed to prepare recording for review."
                              );
                            }
                          };
                          recorder.start(1000);
                          return;
                        } catch (fallbackErr) {
                          setSubmitError(
                            fallbackErr instanceof Error ? fallbackErr.message : "Failed to start tab recording."
                          );
                          return;
                        }
                      }
                      setSubmitError(errMsg || "Failed to start tab recording.");
                      return;
                    }
                    window.close();
                  }}
                  className="mt-3.5 sheen-top inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-[5px] bg-secondary px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <Video className="h-3.5 w-3.5 text-[#EF4444]" aria-hidden="true" />
                  Record Tab
                </button>
              )}
            </div>

            <label className="surface-elevated flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 text-xs transition-colors hover:border-white/[0.14]">
              <input
                type="checkbox"
                checked={consoleConsent}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setConsoleConsent(checked);
                  setSelectionPrefs({ consoleConsent: checked });
                }}
                className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#5E6AD2]"
              />
              <div>
                <div className="text-xs font-medium text-foreground">
                  Include JavaScript console errors
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                  Opt-in only. Captures uncaught errors/rejections—never
                  cookies, storage, or network bodies.
                </p>
              </div>
            </label>

            <div className="mt-auto flex items-center justify-between rounded-md border border-border bg-card px-2.5 py-2 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 truncate">
                <ShieldCheck
                  className="h-3.5 w-3.5 shrink-0 text-emerald-400"
                  aria-hidden="true"
                />
                <span className="truncate">{userEmail}</span>
              </span>
              <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                on-demand
              </span>
            </div>
          </div>
        ) : null}

        {view === "edit" && capture ? (
          <form onSubmit={handleSubmit} className="space-y-3">
            {submitError ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive"
              >
                {submitError}
              </div>
            ) : null}

            <AnnotationEditor ref={editorRef} imageDataUrl={capture.dataUrl} />

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Workspace
                  </label>
                  {token ? (
                    <button
                      type="button"
                      onClick={() =>
                        void syncWorkspacesAndProjects(
                          apiUrl,
                          token,
                          workspaceId,
                          projectId
                        ).catch(() => {})
                      }
                      className="text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                      title="Refresh workspaces and projects"
                    >
                      Refresh
                    </button>
                  ) : null}
                </div>
                <div className="relative">
                  <select
                    value={workspaceId}
                    onChange={(e) => handleWorkspaceChange(e.target.value)}
                    className={selectClass}
                    required
                  >
                    {workspaces.map((w) => (
                      <option
                        key={w.id}
                        value={w.id}
                        className="bg-card text-foreground"
                      >
                        {w.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">
                  Project
                </label>
                <div className="relative">
                  <select
                    value={projectId}
                    onChange={(e) => {
                      setProjectId(e.target.value);
                      setSelectionPrefs({ projectId: e.target.value });
                    }}
                    className={selectClass}
                    required
                  >
                    {projects.length === 0 ? (
                      <option value="" className="bg-card text-foreground">
                        No projects
                      </option>
                    ) : (
                      projects.map((p) => (
                        <option
                          key={p.id}
                          value={p.id}
                          className="bg-card text-foreground"
                        >
                          {p.name}
                        </option>
                      ))
                    )}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                </div>
              </div>
            </div>

            <ReportOptions
              generateAiReport={generateAiReportEnabled}
              onToggleAiReport={(val) => {
                setGenerateAiReportEnabled(val);
                void setSelectionPrefs({ generateAiReport: val });
              }}
              createGithubIssue={createGithubIssueEnabled}
              onToggleGithubIssue={(val) => {
                setCreateGithubIssueEnabled(val);
                void setSelectionPrefs({ createGithubIssue: val });
              }}
              githubConnected={githubConnected}
              githubLoading={githubLoading}
              githubError={githubError}
              githubRepos={githubRepos}
              selectedRepo={selectedRepo}
              onSelectRepo={(repoFullName) => {
                setSelectedRepo(repoFullName);
                if (projectId) {
                  const next = { ...githubRepoByProject, [projectId]: repoFullName };
                  setGithubRepoByProject(next);
                  void setSelectionPrefs({ githubRepoByProject: next });
                }
              }}
              onConnectGithub={() => {
                const targetUrl = workspaceId
                  ? `${WEB_APP_URL}/workspaces/${workspaceId}/settings`
                  : `${WEB_APP_URL}/dashboard`;
                chrome.tabs.create({ url: targetUrl });
              }}
              onRefreshGithub={() => {
                void refreshGitHubStatus();
              }}
              selectClass={selectClass}
            />

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-muted-foreground">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={inputClass}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-muted-foreground">
                What happened? (optional)
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what you expected vs what happened…"
                className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground transition-colors hover:border-white/[0.16] focus-visible:border-ring/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-muted-foreground">
                Severity
              </label>
              <div className="relative">
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className={selectClass}
                >
                  <option value="critical" className="bg-card text-foreground">
                    Critical
                  </option>
                  <option value="high" className="bg-card text-foreground">
                    High
                  </option>
                  <option value="medium" className="bg-card text-foreground">
                    Medium
                  </option>
                  <option value="low" className="bg-card text-foreground">
                    Low
                  </option>
                  <option value="unknown" className="bg-card text-foreground">
                    Unknown
                  </option>
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
              </div>
            </div>

            <div className="rounded-md border border-border bg-card p-2.5 font-mono text-[11px] tabular-nums text-muted-foreground">
              <div className="truncate text-foreground/90">
                URL: {capture.pageUrl || "N/A"}
              </div>
              <div className="mt-0.5">
                Viewport: {capture.viewportInfo.width}×
                {capture.viewportInfo.height} · Console errors:{" "}
                {capture.consoleErrors.length}
              </div>
            </div>

            {submitting && submitStep ? (
              <div className="rounded-md border border-border bg-card px-2.5 py-1.5 text-[11px] text-muted-foreground">
                {submitStep === "saving"
                  ? "Saving report..."
                  : submitStep === "ai"
                    ? "Generating AI report..."
                    : "Creating GitHub issue..."}
              </div>
            ) : null}

            {submitError && createdReportId && createdReportUrl ? (
              <div className="flex items-center justify-between gap-2 rounded-md border border-red-500/30 bg-red-500/10 px-2.5 py-2 text-[11px]">
                <a
                  href={createdReportUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-foreground underline underline-offset-2 hover:text-white"
                >
                  Open saved BugSnap report
                </a>
                <button
                  type="button"
                  onClick={() => void runSubmitPipeline()}
                  disabled={submitting}
                  className="rounded border border-border bg-background px-2 py-1 font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-50"
                >
                  Retry
                </button>
              </div>
            ) : null}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setView("capture")}
                className="h-8 flex-1 rounded-md border border-border bg-card text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                Retake
              </button>
              <button
                type="submit"
                disabled={submitting || !projectId}
                className="sheen-top inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md bg-foreground text-xs font-medium text-background transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                {submitting
                  ? "Working…"
                  : createGithubIssueEnabled
                    ? "Save & Create GitHub Issue"
                    : generateAiReportEnabled
                      ? "Save & Generate AI Report"
                      : "Save Report"}
              </button>
            </div>
          </form>
        ) : null}

        {view === "video-review" && videoReview && videoPreviewUrl ? (
          <form onSubmit={handleVideoSubmit} className="space-y-3">
            {submitError ? (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive"
              >
                <span className="min-w-0 flex-1">{submitError}</span>
                <button
                  type="button"
                  onClick={() => void runVideoSubmitPipeline()}
                  disabled={submitting}
                  className="shrink-0 rounded border border-border bg-background px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-50"
                >
                  Retry
                </button>
              </div>
            ) : null}

            <div className="overflow-hidden rounded-lg border border-border bg-black">
              <video
                src={videoPreviewUrl}
                controls
                muted
                playsInline
                className="max-h-52 w-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] tabular-nums text-muted-foreground">
              <span className="rounded border border-border bg-card px-2 py-0.5 text-foreground/90">
                Duration: {formatDurationMmSs(videoReview.durationMs)}
              </span>
              <span className="rounded border border-border bg-card px-2 py-0.5 text-foreground/90">
                {(videoReview.videoBlob.size / (1024 * 1024)).toFixed(2)} MB
              </span>
              <span className="rounded border border-border bg-card px-2 py-0.5 text-foreground/90">
                Debug logs:{" "}
                {videoReview.telemetry.console.length +
                  videoReview.telemetry.network.length}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Workspace
                  </label>
                  {token ? (
                    <button
                      type="button"
                      onClick={() =>
                        void syncWorkspacesAndProjects(
                          apiUrl,
                          token,
                          workspaceId,
                          projectId
                        ).catch(() => {})
                      }
                      className="text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                      title="Refresh workspaces and projects"
                    >
                      Refresh
                    </button>
                  ) : null}
                </div>
                <div className="relative">
                  <select
                    value={workspaceId}
                    onChange={(e) => handleWorkspaceChange(e.target.value)}
                    className={selectClass}
                    required
                  >
                    {workspaces.map((w) => (
                      <option
                        key={w.id}
                        value={w.id}
                        className="bg-card text-foreground"
                      >
                        {w.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">
                  Project
                </label>
                <div className="relative">
                  <select
                    value={projectId}
                    onChange={(e) => {
                      setProjectId(e.target.value);
                      setSelectionPrefs({ projectId: e.target.value });
                    }}
                    className={selectClass}
                    required
                  >
                    {projects.length === 0 ? (
                      <option value="" className="bg-card text-foreground">
                        No projects
                      </option>
                    ) : (
                      projects.map((p) => (
                        <option
                          key={p.id}
                          value={p.id}
                          className="bg-card text-foreground"
                        >
                          {p.name}
                        </option>
                      ))
                    )}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                </div>
              </div>
            </div>

            <ReportOptions
              generateAiReport={false}
              onToggleAiReport={() => {}}
              createGithubIssue={createGithubIssueEnabled}
              onToggleGithubIssue={(val) => {
                setCreateGithubIssueEnabled(val);
                void setSelectionPrefs({ createGithubIssue: val });
              }}
              githubConnected={githubConnected}
              githubLoading={githubLoading}
              githubError={githubError}
              githubRepos={githubRepos}
              selectedRepo={selectedRepo}
              onSelectRepo={(repoFullName) => {
                setSelectedRepo(repoFullName);
                if (projectId) {
                  const next = { ...githubRepoByProject, [projectId]: repoFullName };
                  setGithubRepoByProject(next);
                  void setSelectionPrefs({ githubRepoByProject: next });
                }
              }}
              onConnectGithub={() => {
                const targetUrl = workspaceId
                  ? `${WEB_APP_URL}/workspaces/${workspaceId}/settings`
                  : `${WEB_APP_URL}/dashboard`;
                chrome.tabs.create({ url: targetUrl });
              }}
              onRefreshGithub={() => {
                void refreshGitHubStatus();
              }}
              selectClass={selectClass}
              hideAiToggle
            />

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-muted-foreground">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={inputClass}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-muted-foreground">
                Description (optional)
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what you expected vs what happened…"
                className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground transition-colors hover:border-white/[0.16] focus-visible:border-ring/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>

            {submitting && submitStep ? (
              <div className="rounded-md border border-border bg-card px-2.5 py-1.5 text-[11px] text-muted-foreground">
                {submitStep === "uploading"
                  ? "Uploading video..."
                  : submitStep === "saving"
                    ? "Saving report..."
                    : "Creating GitHub issue..."}
              </div>
            ) : null}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={discardVideoReview}
                disabled={submitting}
                className="h-8 flex-1 rounded-md border border-border bg-card text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
              >
                Discard / Retake
              </button>
              <button
                type="submit"
                disabled={submitting || !projectId}
                className="sheen-top inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md bg-foreground text-xs font-medium text-background transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                {submitting
                  ? "Working…"
                  : createGithubIssueEnabled
                    ? "Submit & Create Issue"
                    : "Submit"}
              </button>
            </div>
          </form>
        ) : null}

        {view === "success" && createdReportUrl ? (
          <SuccessCard
            reportUrl={createdReportUrl}
            reportId={createdReportId}
            workspaceId={workspaceId}
            apiUrl={apiUrl}
            token={token}
            githubIssueUrl={githubIssueUrl}
            githubIssueNumber={githubIssueNumber}
            mediaType={lastMediaType}
            onNewCapture={() => {
              setCapture(null);
              setVideoReview(null);
              setVideoPreviewUrl(null);
              setUploadedVideoUrls(null);
              void deletePendingRecording().catch(() => {});
              setCreatedReportId(null);
              setCreatedReportUrl(null);
              setAiDone(false);
              setGithubDone(false);
              setGithubIssueUrl(null);
              setGithubIssueNumber(null);
              setSubmitError(null);
              setTitle("");
              setDescription("");
              setView("capture");
            }}
          />
        ) : null}
        {view !== "login" && apiUrl !== DEFAULT_API_URL ? (
          <div className="mt-3 flex items-center justify-center gap-2 border-t border-border pt-2.5 text-[11px] text-muted-foreground">
            <span>
              API:{" "}
              {(() => {
                try {
                  return new URL(apiUrl).host;
                } catch {
                  return apiUrl;
                }
              })()}
            </span>
            <button
              type="button"
              onClick={() => {
                setApiUrl(DEFAULT_API_URL);
                void chrome.storage?.local?.remove("bugsnap_ext_api_url");
              }}
              className="text-foreground underline underline-offset-2 hover:opacity-80"
            >
              Reset to prod
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
