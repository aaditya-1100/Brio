import { useState } from "react";
import { Check, CheckCircle2, Copy, ExternalLink } from "lucide-react";

interface SuccessCardProps {
  reportUrl: string;
  githubIssueUrl: string | null;
  githubIssueNumber: number | null;
  onNewCapture: () => void;
}

export function SuccessCard({
  reportUrl,
  githubIssueUrl,
  githubIssueNumber,
  onNewCapture,
}: SuccessCardProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(reportUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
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
        Your screenshot and context are saved to BugSnap.
      </p>

      <div className="mt-4 space-y-2">
        <div className="flex gap-1.5">
          <a
            href={reportUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Open BugSnap Report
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
            {copied ? "Copied" : "Copy Link"}
          </button>
        </div>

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
