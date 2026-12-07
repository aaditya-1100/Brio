"use client";

import { VideoReportInspector } from "@/components/reports/video-report-inspector";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  Check,
  ExternalLink,
  FileText,
  Github,
  MessageSquare,
  Share2,
  Trash2,
} from "lucide-react";

import { LoadingSkeleton } from "@/components/shared/loading";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { API_BASE_URL, ApiError, api } from "@/lib/api";
import type { Comment, Report, ReportSeverity, ReportStatus } from "@/lib/types";

export default function ReportDetailPage() {
  const { workspaceId, reportId } = useParams<{
    workspaceId: string;
    reportId: string;
  }>();

  const [report, setReport] = useState<Report | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [repos, setRepos] = useState<{ id: number; full_name: string }[]>([]);
  const [selectedRepo, setSelectedRepo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Editable report fields
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [observed, setObserved] = useState("");
  const [expected, setExpected] = useState("");
  const [steps, setSteps] = useState("");
  const [severity, setSeverity] = useState<ReportSeverity>("unknown");
  const [commentText, setCommentText] = useState("");

  const [aiLoading, setAiLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  function syncForm(r: Report) {
    setTitle(r.title);
    setDescription(r.description || "");
    setObserved(r.observed_behavior || "");
    setExpected(r.expected_behavior || "");
    setSteps(r.reproduction_steps || "");
    setSeverity(r.severity);
  }

  useEffect(() => {
    Promise.all([
      api.getReport(workspaceId, reportId),
      api.getComments(workspaceId, reportId),
      api.getGitHubRepos(workspaceId).catch(() => []),
    ])
      .then(([r, c, repoList]) => {
        setReport(r);
        syncForm(r);
        setComments(c);
        setRepos(repoList);
        if (repoList[0]) setSelectedRepo(repoList[0].full_name);
      })
      .catch((err) => {
        setError(
          err instanceof ApiError ? err.message : "Failed to load report"
        );
      })
      .finally(() => setLoading(false));
  }, [workspaceId, reportId]);

  async function handleStatusChange(newStatus: ReportStatus) {
    if (!report) return;
    setError(null);
    try {
      const updated = await api.updateReportStatus(
        workspaceId,
        report.id,
        newStatus
      );
      setReport(updated);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to update status"
      );
    }
  }

  async function handleSaveReport(e: React.FormEvent) {
    e.preventDefault();
    if (!report) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await api.updateReport(workspaceId, report.id, {
        title,
        description,
        observed_behavior: observed,
        expected_behavior: expected,
        reproduction_steps: steps,
        severity,
      });
      setReport(updated);
      setNotice("Report changes saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save report");
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateAI() {
    if (!report) return;
    setAiLoading(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await api.generateAIReport(workspaceId, report.id);
      setReport(updated);
      syncForm(updated);
      setNotice(
        "AI draft generated. Please review and approve before exporting."
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "AI generation failed");
    } finally {
      setAiLoading(false);
    }
  }

  async function handleApproveReview() {
    if (!report) return;
    setError(null);
    try {
      const updated = await api.markAIReviewed(workspaceId, report.id, true);
      setReport(updated);
      setNotice("AI report approved for export.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Approval failed");
    }
  }

  async function handleShare() {
    if (!report) return;
    setError(null);
    try {
      const updated = await api.generateShareLink(workspaceId, report.id);
      setReport(updated);
      if (updated.share_token) {
        const shareUrl = `${window.location.origin}/share/${updated.share_token}`;
        await navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to create share link"
      );
    }
  }

  async function handleExportGitHub() {
    if (!report || !selectedRepo) return;
    setExporting(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await api.exportToGitHub(
        workspaceId,
        report.id,
        selectedRepo
      );
      setReport(updated);
      setNotice("GitHub issue created.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "GitHub export failed");
    } finally {
      setExporting(false);
    }
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!report || !commentText.trim()) return;
    try {
      const created = await api.addComment(
        workspaceId,
        report.id,
        commentText.trim()
      );
      setComments((prev) => [...prev, created]);
      setCommentText("");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to post comment"
      );
    }
  }

  async function handleDeleteComment(commentId: string) {
    if (!report) return;
    try {
      await api.deleteComment(workspaceId, report.id, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to delete comment"
      );
    }
  }

  if (loading) return <LoadingSkeleton rows={5} />;
  if (!report) {
    return error ? (
      <div
        role="alert"
        className="rounded-md border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-400"
      >
        {error}
      </div>
    ) : (
      <div className="text-[13px] text-muted-foreground">Report not found.</div>
    );
  }

  const missingInfo =
    (report.ai_generated_content?.missing_information as
      | string[]
      | undefined) || [];

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        title={report.title}
        description={report.page_url || "Captured bug report"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={report.status}
              onValueChange={(v) => handleStatusChange(v as ReportStatus)}
            >
              <SelectTrigger className="w-36" aria-label="Report status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="new">New</SelectItem>
                <SelectItem value="triaged">Triaged</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
                <SelectItem value="closed">Closed</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={handleShare}>
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copied ? "Copied link" : "Share link"}
            </Button>
            <Button size="sm" onClick={handleGenerateAI} disabled={aiLoading}>
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              {aiLoading
                ? "Generating…"
                : report.ai_generated_content
                  ? "Regenerate AI"
                  : "Generate AI Report"}
            </Button>
          </div>
        }
      />

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-400"
        >
          {error}
        </div>
      ) : null}
      {notice ? (
        <div
          role="status"
          className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400"
        >
          {notice}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          {(report.media_type === "video" ||
            Boolean(report.video_url) ||
            report.attachments.length > 0) ? (
            <Card className="surface-elevated">
              <CardHeader className="pb-3">
                <CardTitle>
                  {report.media_type === "video" || report.video_url
                    ? "Screen Recording & Telemetry"
                    : "Screenshot Evidence"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {report.media_type === "video" || report.video_url ? (
                  report.video_url ? (
                    <VideoReportInspector
                      videoUrl={report.video_url}
                      posterUrl={report.poster_url}
                      durationMs={report.duration_ms}
                      telemetry={report.telemetry}
                      description={report.description}
                      pageUrl={report.page_url}
                      browserInfo={report.browser_info}
                      viewportInfo={report.viewport_info}
                    />
                  ) : (
                    <div className="rounded-md border border-border bg-background/60 p-4 text-xs text-muted-foreground">
                      Video recording unavailable.
                    </div>
                  )
                ) : (
                  report.attachments.map((att) => {
                  const targetUrl = att.signed_url || att.file_path;
                  const src = targetUrl.startsWith("http")
                    ? targetUrl
                    : `${API_BASE_URL}${targetUrl}`;
                  return (
                    <a
                      key={att.id}
                      href={src}
                      target="_blank"
                      rel="noreferrer"
                      className="block overflow-hidden rounded-md border border-border bg-background transition-colors hover:border-white/[0.16]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={src}
                        alt={att.file_name}
                        className="max-h-[440px] w-full bg-background object-contain"
                      />
                    </a>
                  );
                })
                )}
              </CardContent>
            </Card>
          ) : null}

          <Card className="surface-elevated">
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle>Report Details</CardTitle>
                  <CardDescription>
                    All fields are editable. AI drafts require human review.
                  </CardDescription>
                </div>
                {report.ai_generated_content ? (
                  <Badge variant={report.ai_reviewed ? "success" : "warning"}>
                    {report.ai_reviewed ? "AI Reviewed" : "Needs Review"}
                  </Badge>
                ) : null}
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveReport} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="report-title">Title</Label>
                  <Input
                    id="report-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="report-description">Description</Label>
                  <Textarea
                    id="report-description"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="report-observed">Observed Behavior</Label>
                    <Textarea
                      id="report-observed"
                      rows={3}
                      value={observed}
                      onChange={(e) => setObserved(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="report-expected">Expected Behavior</Label>
                    <Textarea
                      id="report-expected"
                      rows={3}
                      value={expected}
                      onChange={(e) => setExpected(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="report-steps">Reproduction Steps</Label>
                  <Textarea
                    id="report-steps"
                    rows={4}
                    value={steps}
                    onChange={(e) => setSteps(e.target.value)}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <Select
                    value={severity}
                    onValueChange={(v) => setSeverity(v as ReportSeverity)}
                  >
                    <SelectTrigger className="w-40" aria-label="Severity">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="critical">Critical</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="unknown">Unknown</SelectItem>
                    </SelectContent>
                  </Select>
                  <div className="flex items-center gap-2">
                    {report.ai_generated_content && !report.ai_reviewed ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleApproveReview}
                      >
                        Approve AI Draft
                      </Button>
                    ) : null}
                    <Button type="submit" size="sm" disabled={saving}>
                      {saving ? "Saving…" : "Save Changes"}
                    </Button>
                  </div>
                </div>
              </form>

              {missingInfo.length > 0 ? (
                <div className="mt-4 rounded-md border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-300">
                  <div className="font-medium">Missing Information</div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {missingInfo.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card className="surface-elevated">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                Comments ({comments.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3.5">
              <form onSubmit={handleAddComment} className="flex gap-2">
                <Input
                  aria-label="Add a comment"
                  placeholder="Add a comment…"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                />
                <Button type="submit" size="sm">
                  Post
                </Button>
              </form>
              <div className="space-y-2">
                {comments.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start justify-between gap-2 rounded-md border border-border bg-background/60 p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-medium text-foreground">
                          {c.author_name || c.author_email}
                        </span>
                        <span className="text-white/20">·</span>
                        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                          {new Date(c.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1 text-[13px] text-foreground/90">
                        {c.content}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Delete comment"
                      className="h-7 w-7 shrink-0 text-muted-foreground hover:text-red-400"
                      onClick={() => handleDeleteComment(c.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5 lg:col-span-4">
          <Card className="surface-elevated">
            <CardHeader className="pb-3">
              <CardTitle>Metadata</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Report ID</span>
                <span className="font-mono text-[11px] tabular-nums text-foreground">
                  {report.id.slice(0, 8).toUpperCase()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Status</span>
                <Badge variant="outline" className="capitalize">
                  {report.status.replace("_", " ")}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Severity</span>
                <Badge variant="secondary" className="capitalize">
                  {report.severity}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Created</span>
                <span className="font-mono text-[11px] tabular-nums text-foreground">
                  {new Date(report.created_at).toLocaleDateString()}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="surface-elevated">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2">
                <Github className="h-4 w-4" aria-hidden="true" />
                GitHub Export
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {report.github_issue_url ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      Exported to GitHub
                    </span>
                    <a
                      href={report.github_issue_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary px-2.5 py-1 font-mono text-[11px] font-medium text-foreground transition-colors hover:border-white/[0.16] hover:bg-white/[0.06]"
                    >
                      <Github className="h-3 w-3" aria-hidden="true" />
                      <span>GitHub Issue #{report.github_issue_number}</span>
                      <ExternalLink className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              ) : repos.length === 0 ? (
                <p className="text-muted-foreground">
                  Connect GitHub in Workspace Settings to export issues.
                </p>
              ) : (
                <>
                  <Select value={selectedRepo} onValueChange={setSelectedRepo}>
                    <SelectTrigger aria-label="Select GitHub repository">
                      <SelectValue placeholder="Select repository" />
                    </SelectTrigger>
                    <SelectContent>
                      {repos.map((r) => (
                        <SelectItem key={r.id} value={r.full_name}>
                          {r.full_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    className="w-full"
                    disabled={
                      exporting ||
                      (Boolean(report.ai_generated_content) &&
                        !report.ai_reviewed)
                    }
                    onClick={handleExportGitHub}
                  >
                    {exporting ? "Exporting…" : "Create GitHub Issue"}
                  </Button>
                  {report.ai_generated_content && !report.ai_reviewed ? (
                    <p className="text-[11px] text-amber-400">
                      Approve the AI draft before exporting.
                    </p>
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>

          <Card className="surface-elevated">
            <CardHeader className="pb-3">
              <CardTitle>Technical Context</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div>
                <div className="text-[11px] text-muted-foreground">URL</div>
                <div className="mt-0.5 break-all font-mono text-[11px] text-foreground">
                  {report.page_url || "N/A"}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground">
                  Viewport
                </div>
                <div className="mt-0.5 font-mono text-[11px] tabular-nums text-foreground">
                  {report.viewport_info && Object.keys(report.viewport_info).length > 0
                    ? report.viewport_info.width && report.viewport_info.height
                      ? `${report.viewport_info.width}×${report.viewport_info.height}`
                      : JSON.stringify(report.viewport_info)
                    : report.telemetry?.env?.viewport
                      ? String(report.telemetry.env.viewport)
                      : "{}"}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground">Browser</div>
                <div className="mt-0.5 break-all font-mono text-[11px] text-foreground">
                  {String(
                    report.browser_info?.userAgent ||
                      report.telemetry?.env?.user_agent ||
                      report.telemetry?.env?.browser ||
                      "N/A"
                  )}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground">
                  Console Errors
                </div>
                <div className="mt-0.5 font-mono text-[11px] tabular-nums text-foreground">
                  {report.console_errors?.length ||
                    report.telemetry?.console?.filter((c) =>
                      ["error", "pageerror", "unhandledrejection"].includes(
                        String(c.level)
                      )
                    ).length ||
                    0}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
