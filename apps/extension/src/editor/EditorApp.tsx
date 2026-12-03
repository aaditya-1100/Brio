import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, Send, ShieldCheck, X } from "lucide-react";

import {
  ExtensionApiError,
  fetchProjects,
  fetchWorkspaces,
  submitBugReport,
} from "../lib/api";
import {
  clearPendingCapture,
  getAuthSession,
  getPendingCapture,
  getSelectionPrefs,
  setSelectionPrefs,
} from "../lib/storage";
import {
  AnnotationEditor,
  type AnnotationEditorHandle,
} from "../sidepanel/components/AnnotationEditor";
import type { CaptureContext, Project, Workspace } from "../types";

export default function EditorApp() {
  const editorRef = useRef<AnnotationEditorHandle | null>(null);

  const [loading, setLoading] = useState(true);
  const [capture, setCapture] = useState<CaptureContext | null>(null);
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
  const [error, setError] = useState<string | null>(null);
  const [createdReportId, setCreatedReportId] = useState<string | null>(null);

  async function syncWorkspacesAndProjects(
    currentApiUrl: string,
    currentToken: string,
    preferredWsId?: string,
    preferredProjId?: string
  ) {
    const wsList = await fetchWorkspaces(currentApiUrl, currentToken);
    setWorkspaces(wsList);
    const chosenWs =
      wsList.find((w) => w.id === preferredWsId)?.id || wsList[0]?.id || "";
    setWorkspaceId(chosenWs);
    if (chosenWs) {
      const projList = await fetchProjects(currentApiUrl, currentToken, chosenWs);
      setProjects(projList);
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
    async function init() {
      const [pending, session, prefs] = await Promise.all([
        getPendingCapture(),
        getAuthSession(),
        getSelectionPrefs(),
      ]);

      setCapture(pending);
      setApiUrl(session.apiUrl);
      setToken(session.token);

      if (pending) {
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
            prefs.workspaceId ?? undefined,
            prefs.projectId ?? undefined
          );
        } catch {
          setError(
            "Session expired. Please sign in from the BugSnap side panel."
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
      const firstProj = projList[0]?.id || "";
      setProjectId(firstProj);
      await setSelectionPrefs({ projectId: firstProj });
    } catch {
      setError("Failed to load projects for selected workspace.");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!capture || !token || !workspaceId || !projectId || !editorRef.current) {
      setError("Missing workspace/project or capture data.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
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
      await clearPendingCapture();
      setCreatedReportId(created.id);
    } catch (err) {
      setError(
        err instanceof ExtensionApiError
          ? err.message
          : "Failed to submit report. Please retry."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    "h-8 w-full rounded-md border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground transition-colors hover:border-white/[0.16] focus-visible:border-ring/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";
  const selectClass =
    "h-8 w-full appearance-none rounded-md border border-border bg-background px-2.5 pr-7 text-xs text-foreground transition-colors hover:border-white/[0.16] focus-visible:border-ring/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-[13px] text-muted-foreground">
        Loading BugSnap Editor…
      </div>
    );
  }

  if (!capture && !createdReportId) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6 text-center">
        <div className="surface-elevated max-w-sm rounded-lg border border-border p-5">
          <p className="text-[13px] font-medium text-foreground">
            No pending screenshot capture found.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Open the BugSnap side panel and capture or snip a page first.
          </p>
        </div>
      </div>
    );
  }

  if (createdReportId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="surface-elevated w-full max-w-md rounded-lg border border-border p-6 text-center">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-md border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-base font-medium text-foreground">
            Report submitted
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Your annotated &amp; redacted screenshot is saved in BugSnap.
          </p>
          <p className="mt-3 rounded-md border border-border bg-background px-3 py-2 font-mono text-xs tabular-nums text-foreground">
            ID: {createdReportId}
          </p>
          <button
            type="button"
            onClick={() => window.close()}
            className="sheen-top mt-5 h-9 w-full rounded-md bg-foreground text-[13px] font-medium text-background transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            Close Editor Tab
          </button>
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
            alt="BugSnap"
            width={22}
            height={22}
            className="h-[22px] w-[22px] shrink-0 object-contain invert dark:invert-0"
          />
          <span className="text-[13px] font-semibold tracking-tight text-foreground">
            BugSnap
          </span>
          <span className="font-mono text-[11px] text-muted-foreground">
            / editor
          </span>
        </div>
        <button
          type="button"
          onClick={() => window.close()}
          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-secondary/70 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Discard
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <main className="flex min-h-0 flex-1 flex-col bg-background p-3.5 sm:p-4">
          {capture ? (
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
                Add context before sending to your BugSnap workspace.
              </p>
            </div>

            {error ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive"
              >
                {error}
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
            ) : null}

            <button
              type="submit"
              disabled={submitting || !projectId}
              className="sheen-top inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-foreground text-[13px] font-medium text-background transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {submitting ? "Submitting…" : "Send Report"}
            </button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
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
