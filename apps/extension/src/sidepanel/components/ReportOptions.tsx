import { ChevronDown, ExternalLink, RefreshCw } from "lucide-react";
import type { GitHubRepo } from "../../types";

interface ReportOptionsProps {
  generateAiReport: boolean;
  onToggleAiReport: (val: boolean) => void;
  createGithubIssue: boolean;
  onToggleGithubIssue: (val: boolean) => void;
  githubConnected: boolean | null;
  githubLoading: boolean;
  githubError: string | null;
  githubRepos: GitHubRepo[];
  selectedRepo: string;
  onSelectRepo: (repoFullName: string) => void;
  onConnectGithub: () => void;
  onRefreshGithub: () => void;
  selectClass: string;
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between rounded-md border border-border bg-card px-2.5 py-1.5 transition-colors hover:border-white/[0.16]">
      <span className="text-xs font-medium text-foreground">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
          checked
            ? "border-foreground bg-foreground"
            : "border-border bg-background"
        }`}
      >
        <span
          className={`inline-block h-3 w-3 rounded-full transition-transform ${
            checked
              ? "translate-x-3.5 bg-background"
              : "translate-x-0.5 bg-muted-foreground"
          }`}
        />
      </button>
    </label>
  );
}

export function ReportOptions({
  generateAiReport,
  onToggleAiReport,
  createGithubIssue,
  onToggleGithubIssue,
  githubConnected,
  githubLoading,
  githubError,
  githubRepos,
  selectedRepo,
  onSelectRepo,
  onConnectGithub,
  onRefreshGithub,
  selectClass,
}: ReportOptionsProps) {
  return (
    <div className="space-y-1.5">
      <ToggleRow
        label="Generate AI Report"
        checked={generateAiReport}
        onChange={onToggleAiReport}
      />
      <ToggleRow
        label="Create GitHub Issue"
        checked={createGithubIssue}
        onChange={onToggleGithubIssue}
      />

      {createGithubIssue ? (
        <div className="rounded-md border border-border bg-card p-2.5 space-y-1.5">
          {githubLoading ? (
            <p className="text-[11px] text-muted-foreground">
              Checking GitHub connection…
            </p>
          ) : githubError ? (
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-red-400">{githubError}</p>
              <button
                type="button"
                onClick={onRefreshGithub}
                className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-border bg-background px-2 text-[11px] text-foreground transition-colors hover:bg-secondary"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Refresh
              </button>
            </div>
          ) : githubConnected === false ? (
            <div className="space-y-2">
              <p className="text-[11px] text-muted-foreground">
                GitHub is not connected to this workspace.
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onConnectGithub}
                  className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md bg-foreground px-2.5 text-[11px] font-medium text-background transition-colors hover:bg-white/90"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  Connect GitHub
                </button>
                <button
                  type="button"
                  onClick={onRefreshGithub}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-[11px] font-medium text-foreground transition-colors hover:bg-secondary"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Refresh
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-muted-foreground">
                Repository
              </label>
              <div className="relative">
                <select
                  value={selectedRepo}
                  onChange={(e) => onSelectRepo(e.target.value)}
                  className={selectClass}
                >
                  {githubRepos.length === 0 ? (
                    <option value="" className="bg-card text-muted-foreground">
                      No repositories found
                    </option>
                  ) : (
                    githubRepos.map((repo) => (
                      <option
                        key={repo.id}
                        value={repo.full_name}
                        className="bg-card text-foreground"
                      >
                        {repo.full_name}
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
          )}
        </div>
      ) : null}
    </div>
  );
}
