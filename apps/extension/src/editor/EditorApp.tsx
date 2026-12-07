import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ExternalLink,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

import {
  ExtensionApiError,
  exportReportToGitHub,
  fetchGitHubConnections,
  fetchGitHubRepos,
  fetchProjects,
  fetchWorkspaces,
  generateAiReport,
  markAiReportReviewed,
  submitBugReport,
} from "../lib/api";
import { collectBrowserMetadata } from "../lib/metadata";
import {
  deletePendingRecording,
  getPendingRecording,
  type PendingVideoRecording,
} from "../lib/recording-store";
import {
  clearAllExtensionCache,
  clearAuthSession,
  clearPendingCapture,
  getAuthSession,
  getCachedSidepanelData,
  getPendingCapture,
  getSelectionPrefs,
  setCachedGitHub,
  setCachedProjects,
  setCachedWorkspaces,
  setSelectionPrefs,
  WEB_APP_URL,
} from "../lib/storage";
import {
  AnnotationEditor,
  type AnnotationEditorHandle,
} from "../sidepanel/components/AnnotationEditor";
import { ReportOptions } from "../sidepanel/components/ReportOptions";
import { SuccessCard } from "../sidepanel/components/SuccessCard";
import type { CaptureContext, GitHubRepo, Project, Workspace } from "../types";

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

export default function EditorApp() {
  const editorRef = useRef<AnnotationEditorHandle | null>(null);
  const isVideoReviewMode =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("mode") === "video-review";

  const [loading, setLoading] = useState(true);
  const [capture, setCapture] = useState<CaptureContext | null>(null);
  const [videoReview, setVideoReview] = useState<PendingVideoRecording | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoCurrentTime, setVideoCurrentTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [videoMuted, setVideoMuted] = useState(true);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [uploadedVideoUrls, setUploadedVideoUrls] = useState<{
    videoUrl: string;
    posterUrl: string;
  } | null>(null);
  const [apiUrl, setApiUrl] = useState("");
  const [token, setToken] = useState<string | null>(null);

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [projectId, setProjectId] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState("medium");
  const [submitting, setSubmitting] = useState(false);
  const [submitStep, setSubmitStep] = useState<"uploading" | "saving" | "ai" | "github" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [generateAiReportEnabled, setGenerateAiReportEnabled] = useState(true);
  const [createGithubIssue, setCreateGithubIssue] = useState(false);
  const [githubConnected, setGithubConnected] = useState<boolean | null>(null);
  const [githubLoading, setGithubLoading] = useState(false);
  const [githubError, setGithubError] = useState<string | null>(null);
  const [githubRepos, setGithubRepos] = useState<GitHubRepo[]>([]);
  const [selectedRepo, setSelectedRepo] = useState("");
  const [repoByProject, setRepoByProject] = useState<Record<string, string>>({});

  const [createdReportId, setCreatedReportId] = useState<string | null>(null);
  const [createdReportUrl, setCreatedReportUrl] = useState<string | null>(null);
  const [aiDone, setAiDone] = useState(false);
  const [githubDone, setGithubDone] = useState(false);
  const [githubIssueUrl, setGithubIssueUrl] = useState<string | null>(null);
  const [githubIssueNumber, setGithubIssueNumber] = useState<number | null>(null);
  const [completed, setCompleted] = useState(false);

  async function syncGitHub(
    currentApiUrl: string,
    currentToken: string,
    wsId: string,
    projId: string,
    repoMap: Record<string, string>
  ) {
    if (!wsId) return;
    setGithubLoading(true);
    setGithubError(null);
    try {
      const conns = await fetchGitHubConnections(currentApiUrl, currentToken, wsId);
      const connected = conns.length > 0;
      setGithubConnected(connected);
      if (connected) {
        const repos = await fetchGitHubRepos(currentApiUrl, currentToken, wsId);
        setGithubRepos(repos);
        await setCachedGitHub(wsId, true, repos);
        const saved = projId ? repoMap[projId] : undefined;
        const validSaved = saved && repos.some((r) => r.full_name === saved);
        setSelectedRepo(validSaved ? saved : repos[0]?.full_name || "");
      } else {
        setGithubRepos([]);
        setSelectedRepo("");
        await setCachedGitHub(wsId, false, []);
      }
    } catch (err) {
      if (err instanceof ExtensionApiError && (err.status === 401 || err.status === 403)) {
        await clearAuthSession();
        await clearAllExtensionCache();
        setToken(null);
      }
      setGithubError(
        err instanceof Error ? err.message : "Failed to load GitHub status."
      );
    } finally {
      setGithubLoading(false);
    }
  }

  async function syncWorkspacesAndProjects(
    currentApiUrl: string,
    currentToken: string,
    preferredWsId?: string,
    preferredProjId?: string,
    repoMap: Record<string, string> = {}
  ) {
    const wsList = await fetchWorkspaces(currentApiUrl, currentToken);
    setWorkspaces(wsList);
    await setCachedWorkspaces(wsList);
    const chosenWs =
      wsList.find((w) => w.id === preferredWsId)?.id || wsList[0]?.id || "";
    setWorkspaceId(chosenWs);
    if (chosenWs) {
      const projList = await fetchProjects(currentApiUrl, currentToken, chosenWs);
      setProjects(projList);
      await setCachedProjects(chosenWs, projList);
      const chosenProj =
        projList.find((p) => p.id === preferredProjId)?.id ||
        projList[0]?.id ||
        "";
      setProjectId(chosenProj);
      await syncGitHub(currentApiUrl, currentToken, chosenWs, chosenProj, repoMap);
    } else {
      setProjects([]);
      setProjectId("");
    }
  }

  useEffect(() => {
    if (!videoReview?.videoBlob) {
      setVideoPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(videoReview.videoBlob);
    setVideoPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [videoReview]);

  useEffect(() => {
    async function init() {
      const [pending, pendingRecording, session, prefs, cached] = await Promise.all([
        isVideoReviewMode ? Promise.resolve(null) : getPendingCapture(),
        isVideoReviewMode ? getPendingRecording().catch(() => null) : Promise.resolve(null),
        getAuthSession(),
        getSelectionPrefs(),
        getCachedSidepanelData(),
      ]);

      setCapture(pending);
      setVideoReview(pendingRecording);
      setApiUrl(session.apiUrl);
      setToken(session.token);
      setGenerateAiReportEnabled(prefs.generateAiReport);
      setCreateGithubIssue(prefs.createGithubIssue);
      setRepoByProject(prefs.githubRepoByProject);

      const preferredWs = pendingRecording?.workspaceId ?? prefs.workspaceId ?? undefined;
      const preferredProj = pendingRecording?.projectId ?? prefs.projectId ?? undefined;

      if (cached.workspaces.length > 0) {
        setWorkspaces(cached.workspaces);
        const wsId =
          cached.workspaces.find((w) => w.id === preferredWs)?.id ||
          cached.workspaces[0]?.id ||
          "";
        if (wsId) {
          setWorkspaceId(wsId);
          const cachedProjs = cached.projectsByWs[wsId] ?? [];
          if (cachedProjs.length > 0) {
            setProjects(cachedProjs);
            const pId =
              cachedProjs.find((p) => p.id === preferredProj)?.id ||
              cachedProjs[0]?.id ||
              "";
            setProjectId(pId);
          }
          const cachedGh = cached.githubByWs[wsId];
          if (cachedGh) {
            setGithubConnected(cachedGh.connected);
            setGithubRepos(cachedGh.repos);
          }
        }
      }

      if (pendingRecording) {
        setTitle(pendingRecording.title || defaultVideoTitle(pendingRecording.pageUrl));
      } else if (pending) {
        setTitle(
          pending.pageTitle
            ? `Bug on ${pending.pageTitle.slice(0, 80)}`
            : "Visual bug report"
        );
      }

      if (session.token) {
        try {
          await syncWorkspacesAndProjects(
            session.apiUrl,
            session.token,
            preferredWs,
            preferredProj,
            prefs.githubRepoByProject
          );
        } catch (err) {
          if (err instanceof ExtensionApiError && (err.status === 401 || err.status === 403)) {
            await clearAuthSession();
            await clearAllExtensionCache();
            setToken(null);
          }
          setError(
            "Session expired. Please sign in from the Brio side panel."
          );
        }
      }
      setLoading(false);
    }
    init();
  }, []);

  async function handleWorkspaceChange(newWsId: string) {
    setWorkspaceId(newWsId);
    setProjects([]);
    setProjectId("");
    await setSelectionPrefs({ workspaceId: newWsId, projectId: "" });
    if (!token || !newWsId) return;
    try {
      const projList = await fetchProjects(apiUrl, token, newWsId);
      setProjects(projList);
      await setCachedProjects(newWsId, projList);
      const firstProj = projList[0]?.id || "";
      setProjectId(firstProj);
      await setSelectionPrefs({ projectId: firstProj });
      await syncGitHub(apiUrl, token, newWsId, firstProj, repoByProject);
    } catch (err) {
      if (err instanceof ExtensionApiError && (err.status === 401 || err.status === 403)) {
        await clearAuthSession();
        await clearAllExtensionCache();
        setToken(null);
      }
      setError("Failed to load projects for selected workspace.");
    }
  }

  async function runSubmitPipeline() {
    if (!token || !workspaceId || !projectId) {
      setError("Missing workspace/project or auth session.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      let reportId = createdReportId;
      let reportUrl = createdReportUrl;

      if (!reportId) {
        if (isVideoReviewMode) {
          if (!videoReview) {
            setError("Missing recorded video data.");
            setSubmitting(false);
            return;
          }
          const base = apiUrl.replace(/\/+$/, "");
          let mediaUrls = uploadedVideoUrls;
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
          const width = typeof env.width === "number" && env.width > 0 ? env.width : 0;
          const height = typeof env.height === "number" && env.height > 0 ? env.height : 0;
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

          const repRes = await fetch(`${base}/api/workspaces/${workspaceId}/reports`, {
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
          });
          if (!repRes.ok) {
            const errData = await repRes.json().catch(() => ({}));
            throw new Error(
              errData?.detail || `Failed to save video report (${repRes.status})`
            );
          }
          const created = (await repRes.json()) as { id: string };
          reportId = created.id;
          reportUrl = `${WEB_APP_URL}/workspaces/${workspaceId}/reports/${created.id}`;
          setCreatedReportId(reportId);
          setCreatedReportUrl(reportUrl);
          await deletePendingRecording().catch(() => {});
        } else {
          if (!capture || !editorRef.current) {
            setError("Missing capture data.");
            setSubmitting(false);
            return;
          }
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
          reportUrl = `${WEB_APP_URL}/workspaces/${workspaceId}/reports/${created.id}`;
          setCreatedReportId(reportId);
          setCreatedReportUrl(reportUrl);
          await clearPendingCapture();
        }
      }

      if (!isVideoReviewMode && generateAiReportEnabled && !aiDone) {
        setSubmitStep("ai");
        await generateAiReport(apiUrl, token, workspaceId, reportId);
        setAiDone(true);
      }

      if (createGithubIssue && selectedRepo && !githubDone) {
        setSubmitStep("github");
        if (!isVideoReviewMode && generateAiReportEnabled) {
          await markAiReportReviewed(apiUrl, token, workspaceId, reportId);
        }
        const gh = await exportReportToGitHub(
          apiUrl,
          token,
          workspaceId,
          reportId,
          selectedRepo
        );
        setGithubIssueUrl(gh.github_issue_url ?? null);
        setGithubIssueNumber(gh.github_issue_number ?? null);
        setGithubDone(true);
      }

      setCompleted(true);
    } catch (err) {
      if (err instanceof ExtensionApiError && (err.status === 401 || err.status === 403)) {
        await clearAuthSession();
        await clearAllExtensionCache();
        setToken(null);
      }
      setError(
        err instanceof ExtensionApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : "Failed to submit report. Please retry."
      );
    } finally {
      setSubmitting(false);
      setSubmitStep(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await runSubmitPipeline();
  }

  const inputClass =
    "h-8 w-full rounded-md border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground transition-colors hover:border-white/[0.16] focus-visible:border-ring/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";
  const selectClass =
    "h-8 w-full appearance-none rounded-md border border-border bg-background px-2.5 pr-7 text-xs text-foreground transition-colors hover:border-white/[0.16] focus-visible:border-ring/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-[13px] text-muted-foreground">
        Loading Brio Editor…
      </div>
    );
  }

  if (!capture && !videoReview && !createdReportId) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6 text-center">
        <div className="surface-elevated max-w-sm rounded-lg border border-border p-5">
          <p className="text-[13px] font-medium text-foreground">
            {isVideoReviewMode
              ? "No pending screen recording found."
              : "No pending screenshot capture found."}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {isVideoReviewMode
              ? "Open the Brio side panel and record a tab first."
              : "Open the Brio side panel and capture or snip a page first."}
          </p>
        </div>
      </div>
    );
  }

  if (completed && createdReportUrl) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md">
          <SuccessCard
            reportUrl={createdReportUrl}
            reportId={createdReportId}
            workspaceId={workspaceId}
            apiUrl={apiUrl}
            token={token}
            githubIssueUrl={githubIssueUrl}
            githubIssueNumber={githubIssueNumber}
            mediaType={isVideoReviewMode ? "video" : "screenshot"}
            onNewCapture={() => window.close()}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground lg:h-screen lg:overflow-hidden">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-card px-4 sm:px-5">
        <div className="flex items-center gap-2">
          <img
            src="/logo-icon.png"
            alt="Brio"
            width={22}
            height={22}
            className="h-[22px] w-[22px] shrink-0 object-contain invert dark:invert-0"
          />
          <span className="text-[13px] font-semibold tracking-tight text-foreground">
            Brio
          </span>
          <span className="font-mono text-[11px] text-muted-foreground">
            {isVideoReviewMode ? "/ video review" : "/ editor"}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            if (isVideoReviewMode) {
              void deletePendingRecording().catch(() => {});
            }
            window.close();
          }}
          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-secondary/70 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          {isVideoReviewMode ? "Discard / Retake" : "Discard"}
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <main className="flex min-h-0 flex-1 flex-col bg-background p-3.5 sm:p-4">
          {isVideoReviewMode && videoReview && videoPreviewUrl ? (
            <div className="flex h-full flex-col gap-3">
              {(() => {
                const effectiveDuration =
                  Number.isFinite(videoDuration) && videoDuration > 0
                    ? videoDuration
                    : videoReview.durationMs > 0
                      ? videoReview.durationMs / 1000
                      : 0;
                const toggleVideoPlay = () => {
                  const v = videoRef.current;
                  if (!v) return;
                  if (v.paused) {
                    setVideoError(null);
                    if (v.ended) {
                      v.currentTime = 0;
                      setVideoCurrentTime(0);
                    }
                    v.play().catch((err: unknown) => {
                      const msg = err instanceof Error ? err.message : "Playback failed";
                      setVideoError(`Unable to play video: ${msg}`);
                      setVideoPlaying(false);
                    });
                  } else {
                    v.pause();
                  }
                };
                return (
                  <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card">
                    <div className="flex min-h-0 flex-1 items-center justify-center bg-black">
                      <video
                        ref={videoRef}
                        src={videoPreviewUrl}
                        muted={videoMuted}
                        playsInline
                        preload="auto"
                        onClick={toggleVideoPlay}
                        onPlay={() => {
                          setVideoError(null);
                          setVideoPlaying(true);
                        }}
                        onPause={() => setVideoPlaying(false)}
                        onEnded={() => setVideoPlaying(false)}
                        onLoadedMetadata={(e) => {
                          const d = e.currentTarget.duration;
                          if (Number.isFinite(d) && d > 0) setVideoDuration(d);
                        }}
                        onDurationChange={(e) => {
                          const d = e.currentTarget.duration;
                          if (Number.isFinite(d) && d > 0) setVideoDuration(d);
                        }}
                        onTimeUpdate={(e) => {
                          const t = e.currentTarget.currentTime;
                          if (Number.isFinite(t)) setVideoCurrentTime(t);
                        }}
                        onError={(e) => {
                          const mediaErr = e.currentTarget.error;
                          const code = mediaErr?.code ?? "unknown";
                          const message = mediaErr?.message || "Failed to decode recording.";
                          setVideoError(`Video error (code ${code}): ${message}`);
                          setVideoPlaying(false);
                        }}
                        className="h-full max-h-[calc(100vh-200px)] w-full cursor-pointer object-contain"
                      />
                    </div>
                    {videoError ? (
                      <div className="border-t border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs text-red-400">
                        {videoError}
                      </div>
                    ) : null}
                    <div className="space-y-2 border-t border-border bg-card px-3.5 py-2.5">
                      <input
                        type="range"
                        min={0}
                        max={effectiveDuration > 0 ? effectiveDuration : Math.max(videoCurrentTime, 1)}
                        step={0.05}
                        value={Math.min(
                          videoCurrentTime,
                          effectiveDuration > 0 ? effectiveDuration : Math.max(videoCurrentTime, 1)
                        )}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (!Number.isFinite(val)) return;
                          const clamped =
                            effectiveDuration > 0
                              ? Math.min(Math.max(0, val), effectiveDuration)
                              : Math.max(0, val);
                          if (videoRef.current && videoRef.current.readyState >= 1) {
                            videoRef.current.currentTime = clamped;
                          }
                          setVideoCurrentTime(clamped);
                        }}
                        className="h-1.5 w-full cursor-pointer accent-[#5E6AD2]"
                        aria-label="Seek recording"
                      />
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={toggleVideoPlay}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-secondary text-foreground hover:bg-secondary/80"
                            aria-label={videoPlaying ? "Pause" : "Play"}
                          >
                            {videoPlaying ? (
                              <Pause className="h-3.5 w-3.5" />
                            ) : (
                              <Play className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <span className="font-mono tabular-nums text-foreground">
                            {formatDurationMmSs(videoCurrentTime * 1000)} /{" "}
                            {formatDurationMmSs(effectiveDuration * 1000)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const next = !videoMuted;
                              setVideoMuted(next);
                              if (videoRef.current) videoRef.current.muted = next;
                            }}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-secondary text-foreground hover:bg-secondary/80"
                            aria-label={videoMuted ? "Unmute" : "Mute"}
                          >
                            {videoMuted ? (
                              <VolumeX className="h-3.5 w-3.5" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => videoRef.current?.requestFullscreen?.()}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-secondary text-foreground hover:bg-secondary/80"
                            aria-label="Fullscreen"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                <span className="rounded border border-border bg-card px-2.5 py-1 text-foreground/90">
                  Duration: {formatDurationMmSs(videoReview.durationMs)}
                </span>
                <span className="rounded border border-border bg-card px-2.5 py-1 text-foreground/90">
                  {(videoReview.videoBlob.size / (1024 * 1024)).toFixed(2)} MB
                </span>
                <span className="rounded border border-border bg-card px-2.5 py-1 text-foreground/90">
                  Debug logs:{" "}
                  {videoReview.telemetry.console.length +
                    videoReview.telemetry.network.length}
                </span>
                <span className="rounded border border-border bg-card px-2.5 py-1 text-foreground/90">
                  Actions: {videoReview.telemetry.actions.length}
                </span>
              </div>
            </div>
          ) : capture ? (
            <AnnotationEditor
              ref={editorRef}
              imageDataUrl={capture.dataUrl}
            />
          ) : null}
        </main>

        <aside className="w-full shrink-0 overflow-y-auto border-t border-border bg-card p-4 sm:p-5 lg:w-[340px] lg:border-l lg:border-t-0">
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="border-b border-border pb-3">
              <h2 className="text-[13px] font-medium text-foreground">
                Bug Details
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Add context before sending to your Brio workspace.
              </p>
            </div>

            {error ? (
              <div
                role="alert"
                className="space-y-2 rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive"
              >
                <p>{error}</p>
                {createdReportId && createdReportUrl ? (
                  <div className="flex items-center gap-2 pt-1">
                    <a
                      href={createdReportUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-7 items-center gap-1 rounded border border-border bg-background px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-secondary"
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      Open Saved Report
                    </a>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void runSubmitPipeline()}
                      className="inline-flex h-7 items-center gap-1 rounded bg-foreground px-2.5 text-[11px] font-medium text-background transition-colors hover:bg-white/90 disabled:opacity-50"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      Retry
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2.5">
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
                      const nextProj = e.target.value;
                      setProjectId(nextProj);
                      void setSelectionPrefs({ projectId: nextProj });
                      const saved = repoByProject[nextProj];
                      if (saved && githubRepos.some((r) => r.full_name === saved)) {
                        setSelectedRepo(saved);
                      }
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
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what you expected vs what actually happened…"
                className="w-full rounded-md border border-border bg-background px-2.5 py-2 text-xs text-foreground placeholder:text-muted-foreground transition-colors hover:border-white/[0.16] focus-visible:border-ring/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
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

            {capture ? (
              <div className="space-y-1 rounded-md border border-border bg-background p-2.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                <div className="truncate text-foreground/90">
                  URL: {capture.pageUrl || "N/A"}
                </div>
                <div>
                  Viewport: {capture.viewportInfo.width}×
                  {capture.viewportInfo.height} · Console errors:{" "}
                  {capture.consoleErrors.length}
                </div>
              </div>
            ) : videoReview ? (
              <div className="space-y-1 rounded-md border border-border bg-background p-2.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                <div className="truncate text-foreground/90">
                  URL: {videoReview.pageUrl || "N/A"}
                </div>
                <div>
                  Viewport: {String(videoReview.telemetry.env?.viewport || "N/A")} · Browser:{" "}
                  {String(videoReview.telemetry.env?.browser || "Chrome")}
                </div>
              </div>
            ) : null}

            <ReportOptions
              generateAiReport={isVideoReviewMode ? false : generateAiReportEnabled}
              onToggleAiReport={(val) => {
                setGenerateAiReportEnabled(val);
                void setSelectionPrefs({ generateAiReport: val });
              }}
              createGithubIssue={createGithubIssue}
              onToggleGithubIssue={(val) => {
                setCreateGithubIssue(val);
                void setSelectionPrefs({ createGithubIssue: val });
              }}
              githubConnected={githubConnected}
              githubLoading={githubLoading}
              githubError={githubError}
              githubRepos={githubRepos}
              selectedRepo={selectedRepo}
              onSelectRepo={(repo) => {
                setSelectedRepo(repo);
                if (projectId) {
                  const nextMap = { ...repoByProject, [projectId]: repo };
                  setRepoByProject(nextMap);
                  void setSelectionPrefs({ githubRepoByProject: nextMap });
                }
              }}
              onConnectGithub={() => {
                const url = workspaceId
                  ? `${WEB_APP_URL}/workspaces/${workspaceId}/settings`
                  : WEB_APP_URL;
                window.open(url, "_blank", "noreferrer");
              }}
              onRefreshGithub={() => {
                if (token && workspaceId) {
                  void syncGitHub(apiUrl, token, workspaceId, projectId, repoByProject);
                }
              }}
              selectClass={selectClass}
              hideAiToggle={isVideoReviewMode}
            />

            <button
              type="submit"
              disabled={
                submitting ||
                !projectId ||
                (createGithubIssue && !selectedRepo)
              }
              className="sheen-top inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-foreground text-[13px] font-medium text-background transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {submitting
                ? submitStep === "uploading"
                  ? "Uploading Video…"
                  : submitStep === "ai"
                    ? "Generating AI Report…"
                    : submitStep === "github"
                      ? "Creating GitHub Issue…"
                      : "Saving Report…"
                : createGithubIssue
                  ? isVideoReviewMode
                    ? "Submit & Create Issue"
                    : "Create GitHub Issue"
                  : isVideoReviewMode
                    ? "Submit Video Report"
                    : generateAiReportEnabled
                      ? "Send & Draft AI Report"
                      : "Send Report"}
            </button>
            {createGithubIssue && !selectedRepo ? (
              <p className="text-center text-[11px] text-zinc-400">
                Select a GitHub repository to create an issue.
              </p>
            ) : null}

            <div className="flex items-center justify-center gap-1.5 pb-4 text-[11px] text-muted-foreground">
              <ShieldCheck
                className="h-3.5 w-3.5 text-emerald-400"
                aria-hidden="true"
              />
              Redactions are permanently baked in before upload.
            </div>
          </form>
        </aside>
      </div>
    </div>
  );
}
