"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Bug, ExternalLink, Film, Play, Search, X } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api } from "@/lib/api";
import type { Report } from "@/lib/types";

const STATUS_LABELS: Record<string, string> = {
  new: "New",
  triaged: "Triaged",
  in_progress: "In Progress",
  resolved: "Resolved",
  closed: "Closed",
};

const STATUS_DOT: Record<string, string> = {
  new: "bg-[#5E6AD2]",
  triaged: "bg-amber-400",
  in_progress: "bg-sky-400",
  resolved: "bg-emerald-400",
  closed: "bg-zinc-500",
};

const SEVERITY_VARIANT: Record<
  string,
  "destructive" | "warning" | "secondary" | "default"
> = {
  critical: "destructive",
  high: "warning",
  medium: "default",
  low: "secondary",
  unknown: "secondary",
};

function ReportsListContent() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectIdFilter = searchParams.get("project_id") || "";
  const [reports, setReports] = useState<Report[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getReports(workspaceId, {
        search: debouncedSearch || undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
        severity: severityFilter !== "all" ? severityFilter : undefined,
        project_id: projectIdFilter || undefined,
      })
      .then((res) => {
        if (!active) return;
        setReports(res.items);
        setTotal(res.total);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, debouncedSearch, statusFilter, severityFilter, projectIdFilter]);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        title="Bug Reports"
        description={`${total} captured report${total === 1 ? "" : "s"} in this workspace.`}
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            aria-label="Search bug reports"
            placeholder="Search by title, description, or URL…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-36" aria-label="Filter by status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="new">New</SelectItem>
            <SelectItem value="triaged">Triaged</SelectItem>
            <SelectItem value="in_progress">In Progress</SelectItem>
            <SelectItem value="resolved">Resolved</SelectItem>
            <SelectItem value="closed">Closed</SelectItem>
          </SelectContent>
        </Select>
        <Select value={severityFilter} onValueChange={setSeverityFilter}>
          <SelectTrigger className="w-36" aria-label="Filter by severity">
            <SelectValue placeholder="Severity" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All severities</SelectItem>
            <SelectItem value="critical">Critical</SelectItem>
            <SelectItem value="high">High</SelectItem>
            <SelectItem value="medium">Medium</SelectItem>
            <SelectItem value="low">Low</SelectItem>
            <SelectItem value="unknown">Unknown</SelectItem>
          </SelectContent>
        </Select>
        {projectIdFilter ? (
          <button
            type="button"
            onClick={() => router.push(`/workspaces/${workspaceId}/reports`)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-secondary px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary/80"
          >
            <span>Filtered by project</span>
            <X className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : reports.length === 0 ? (
        <EmptyState
          icon={Bug}
          title="No bug reports found"
          description="Capture a screenshot with the BugSnap Chrome extension or adjust your filters."
        />
      ) : (
        <div className="surface-elevated divide-y divide-border overflow-hidden rounded-lg border border-border">
          {reports.map((report) => (
            <Link
              key={report.id}
              href={`/workspaces/${workspaceId}/reports/${report.id}`}
              className="flex flex-col justify-between gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[report.status] || "bg-zinc-500"}`}
                />
                {report.media_type === "video" || report.video_url ? (
                  <div className="relative h-9 w-14 shrink-0 overflow-hidden rounded border border-border bg-black">
                    {report.poster_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={report.poster_url}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-secondary/40 text-muted-foreground">
                        <Film className="h-3.5 w-3.5" aria-hidden="true" />
                      </div>
                    )}
                    <span className="absolute bottom-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-white">
                      <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                    </span>
                  </div>
                ) : null}
                <span className="hidden shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground sm:inline">
                  {report.id.slice(0, 6).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[13px] font-medium text-foreground">
                      {report.title}
                    </span>
                    {report.github_issue_url ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
                        <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                        #{report.github_issue_number}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                    <span className="max-w-md truncate">
                      {report.page_url || "No URL"}
                    </span>
                    <span className="text-white/20">·</span>
                    <span>
                      {new Date(report.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 pl-5 sm:pl-0">
                <Badge
                  variant={SEVERITY_VARIANT[report.severity] || "secondary"}
                  className="capitalize"
                >
                  {report.severity}
                </Badge>
                <Badge variant="outline">
                  {STATUS_LABELS[report.status] || report.status}
                </Badge>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ReportsListPage() {
  return (
    <Suspense fallback={<LoadingSkeleton rows={4} />}>
      <ReportsListContent />
    </Suspense>
  );
}
