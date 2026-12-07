import { Check, ChevronDown, ExternalLink, RefreshCw } from "lucide-react";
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
  hideAiToggle?: boolean;
}

function isDisconnectedOrExpiredError(error: string | null): boolean {
  if (!error) return false;
  return /not connected|expired|invalid|revoked/i.test(error);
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
  hideAiToggle = false,
}: ReportOptionsProps) {
  const showDisconnectedState =
    githubConnected === false || isDisconnectedOrExpiredError(githubError);

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5 space-y-2.5">
      <div className="space-y-1.5">
        <span className="block text-[11px] font-medium text-zinc-400">
          Output
        </span>
        <div className="grid grid-cols-2 gap-0.5 rounded-md border border-zinc-800 bg-zinc-900 p-0.5">
          <button
            type="button"
            onClick={() => onToggleGithubIssue(false)}
            className={`h-7 rounded-[5px] px-2 text-[11px] font-medium transition-colors ${
              !createGithubIssue
                ? "border border-zinc-700 bg-zinc-800 text-zinc-100"
                : "border border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            BugSnap Only
          </button>
          <button
            type="button"
            onClick={() => onToggleGithubIssue(true)}
            className={`h-7 rounded-[5px] px-2 text-[11px] font-medium transition-colors ${
              createGithubIssue
                ? "border border-zinc-700 bg-zinc-800 text-zinc-100"
                : "border border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            BugSnap + GitHub
          </button>
        </div>
      </div>

      {createGithubIssue ? (
        <div className="space-y-1.5">
          {githubLoading ? (
            <p className="text-[11px] text-zinc-400">
              Checking GitHub connection…
            </p>
          ) : showDisconnectedState ? (
            <div className="flex flex-col gap-2 rounded-md border border-zinc-800 bg-zinc-900/60 px-2.5 py-2">
              <p className="text-[11px] leading-snug text-zinc-400">
                {githubError || "GitHub not connected"}
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onConnectGithub}
                  className="inline-flex h-6 items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-2 text-[11px] font-medium text-zinc-100 transition-colors hover:bg-zinc-700"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  Connect GitHub
                </button>
                <button
                  type="button"
                  onClick={onRefreshGithub}
                  title="Refresh GitHub connection"
                  aria-label="Refresh GitHub connection"
                  className="inline-flex h-6 items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-2 text-[11px] text-zinc-300 transition-colors hover:border-zinc-700 hover:text-zinc-100"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Refresh
                </button>
              </div>
            </div>
          ) : githubError ? (
            <div className="flex items-center justify-between gap-2 rounded-md border border-zinc-800 bg-zinc-900/60 px-2.5 py-2">
              <p className="text-[11px] text-red-400">{githubError}</p>
              <button
                type="button"
                onClick={onRefreshGithub}
                className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-2 text-[11px] text-zinc-300 transition-colors hover:border-zinc-700 hover:text-zinc-100"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : (
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-400">
                Repository
              </label>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <select
                    value={selectedRepo}
                    onChange={(e) => onSelectRepo(e.target.value)}
                    className={selectClass}
                  >
                    {githubRepos.length === 0 ? (
                      <option value="" className="bg-zinc-950 text-zinc-400">
                        No repositories found
                      </option>
                    ) : (
                      githubRepos.map((repo) => (
                        <option
                          key={repo.id}
                          value={repo.full_name}
                          className="bg-zinc-950 text-zinc-100"
                        >
                          {repo.full_name}
                        </option>
                      ))
                    )}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                    aria-hidden="true"
                  />
                </div>
                <button
                  type="button"
                  onClick={onRefreshGithub}
                  title="Refresh repositories"
                  aria-label="Refresh repositories"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {!hideAiToggle ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={generateAiReport}
          onClick={() => onToggleAiReport(!generateAiReport)}
          className={`flex w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-left transition-colors ${
            generateAiReport
              ? "border-zinc-700 bg-zinc-900/80 text-zinc-100"
              : "border-zinc-800 bg-zinc-900/40 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
          }`}
        >
          <span
            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
              generateAiReport
                ? "border-zinc-100 bg-zinc-100 text-zinc-950"
                : "border-zinc-700 bg-zinc-950 text-transparent"
            }`}
          >
            <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
          </span>
          <span className="text-xs font-medium">Auto-draft AI bug report</span>
        </button>
      ) : null}
    </div>
  );
}
