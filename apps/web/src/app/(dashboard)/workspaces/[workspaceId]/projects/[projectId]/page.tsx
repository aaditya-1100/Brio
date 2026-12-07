"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Bug, ChevronRight, ExternalLink, Film, Play } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import type { Project, Report } from "@/lib/types";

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

export default function ProjectDetailPage() {
  const { workspaceId, projectId } = useParams<{
    workspaceId: string;
    projectId: string;
  }>();

  const [project, setProject] = useState<Project | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api.getProjects(workspaceId),
      api.getReports(workspaceId, { project_id: projectId }),
    ])
      .then(([projects, reportsRes]) => {
        if (!active) return;
        setProject(projects.find((p) => p.id === projectId) ?? null);
        setReports(reportsRes.items);
        setTotal(reportsRes.total);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, projectId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-5">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 text-xs text-muted-foreground"
      >
        <Link
          href={`/workspaces/${workspaceId}/projects`}
          className="transition-colors hover:text-foreground"
        >
          Projects
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate font-medium text-foreground">
          {project?.name || "Project"}
        </span>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="truncate text-lg font-semibold tracking-tight text-foreground">
              {project?.name || "Project"}
            </h1>
            {project ? (
              <Badge variant={project.is_active ? "success" : "secondary"}>
                {project.is_active ? "Active" : "Archived"}
              </Badge>
            ) : null}
          </div>
          {project?.url ? (
            <div className="truncate font-mono text-xs text-muted-foreground">
              {project.url}
            </div>
          ) : null}
          {project?.description ? (
            <p className="text-sm text-muted-foreground">{project.description}</p>
          ) : null}
        </div>
        <div className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
          {total} {total === 1 ? "report" : "reports"}
        </div>
      </div>

      {reports.length === 0 ? (
        <EmptyState
          icon={Bug}
          title="No reports in this project yet"
          description="Bug reports captured for this project will appear here."
        />
      ) : (
        <div className="surface-elevated divide-y divide-border overflow-hidden rounded-lg">
          {reports.map((report) => (
            <Link
              key={report.id}
              href={`/workspaces/${workspaceId}/reports/${report.id}`}
              prefetch={true}
              className="flex flex-col justify-between gap-3 px-4 py-3 transition-colors hover:bg-secondary/60 focus-visible:bg-secondary/60 focus-visible:outline-none sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    STATUS_DOT[report.status] || "bg-zinc-500"
                  }`}
                  aria-hidden="true"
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
