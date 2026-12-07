import { useEffect, useState } from "react";
import { Check, CheckCircle2, Copy, ExternalLink, Loader2, Share2 } from "lucide-react";
import { createOrGetPublicShareLink } from "../../lib/api";

interface SuccessCardProps {
  reportUrl: string;
  reportId?: string | null;
  workspaceId?: string;
  apiUrl?: string;
  token?: string | null;
  githubIssueUrl: string | null;
  githubIssueNumber: number | null;
  mediaType?: "screenshot" | "video";
  onNewCapture: () => void;
}

export function SuccessCard({
  reportUrl,
  reportId,
  workspaceId,
  apiUrl,
  token,
  githubIssueUrl,
  githubIssueNumber,
  mediaType = "screenshot",
  onNewCapture,
}: SuccessCardProps) {
  const [autoCopied, setAutoCopied] = useState(false);
  const [copied, setCopied] = useState(false);
  const [publicShareUrl, setPublicShareUrl] = useState<string | null>(null);
  const [publicCopied, setPublicCopied] = useState(false);
  const [publicLoading, setPublicLoading] = useState(false);
  const [publicError, setPublicError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!reportUrl || !navigator.clipboard?.writeText) {
      setAutoCopied(false);
      return;
    }
    navigator.clipboard
      .writeText(reportUrl)
      .then(() => {
        if (active) setAutoCopied(true);
      })
      .catch(() => {
        if (active) setAutoCopied(false);
      });
    return () => {
      active = false;
    };
  }, [reportUrl]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(reportUrl);
      setAutoCopied(true);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleCopyPublicShare() {
    if (!apiUrl || !token || !workspaceId || !reportId) return;
    setPublicError(null);
    setPublicLoading(true);
    try {
      const shareUrl =
        publicShareUrl ??
        (await createOrGetPublicShareLink(apiUrl, token, workspaceId, reportId));
      setPublicShareUrl(shareUrl);
      await navigator.clipboard.writeText(shareUrl);
      setPublicCopied(true);
      setTimeout(() => setPublicCopied(false), 2000);
    } catch (err) {
      setPublicError(
        err instanceof Error ? err.message : "Failed to create public share link"
      );
    } finally {
      setPublicLoading(false);
    }
  }

  return (
    <div className="surface-elevated mt-6 rounded-lg border border-border p-5 text-center">
      <div className="mx-auto mb-2.5 flex h-9 w-9 items-center justify-center rounded-md border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
      </div>
      <h2 className="text-[13px] font-medium text-foreground">
        Report submitted
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        {mediaType === "video"
          ? "Your video recording and debug logs are saved to BugSnap."
          : "Your screenshot and context are saved to BugSnap."}
      </p>

      <div className="mt-2.5 flex justify-center">
        {autoCopied ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-400">
            <Check className="h-3 w-3" aria-hidden="true" />
            Link copied to clipboard
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            Ready to share
          </span>
        )}
      </div>

      <div className="mt-4 space-y-2">
        <div className="flex gap-1.5">
          <a
            href={reportUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Open Report
          </a>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            title="Copy report link"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copied ? "Copied!" : "Copy Link"}
          </button>
        </div>

        {apiUrl && token && workspaceId && reportId ? (
          <div>
            <button
              type="button"
              onClick={handleCopyPublicShare}
              disabled={publicLoading}
              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-60"
              title="Copy public share link"
            >
              {publicLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : publicCopied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {publicCopied ? "Public Link Copied!" : "Copy Public Share Link"}
            </button>
            {publicError ? (
              <p className="mt-1 text-[11px] text-red-400">{publicError}</p>
            ) : null}
          </div>
        ) : null}

        {githubIssueUrl ? (
          <a
            href={githubIssueUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Open GitHub Issue {githubIssueNumber ? `#${githubIssueNumber}` : ""}
          </a>
        ) : null}

        <button
          type="button"
          onClick={onNewCapture}
          className="sheen-top h-8 w-full rounded-md bg-foreground text-xs font-medium text-background transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          New Capture
        </button>
      </div>
    </div>
  );
}
