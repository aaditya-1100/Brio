"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { FolderKanban, Plus, Settings } from "lucide-react";

import { useDashboard } from "@/components/layout/dashboard-context";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function WorkspaceDetailPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const { workspaces, projectsByWorkspace, loadProjects } = useDashboard();
  const workspace = workspaces.find((w) => w.id === workspaceId) ?? null;
  const cachedProjects = projectsByWorkspace[workspaceId];
  const [loading, setLoading] = useState(!cachedProjects);

  useEffect(() => {
    let active = true;
    loadProjects(workspaceId)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, loadProjects]);

  const projects = cachedProjects ?? [];

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title={workspace?.name || "Workspace"}
        description={workspace ? `Plan: ${workspace.plan}` : undefined}
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/workspaces/${workspaceId}/settings`}>
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                Settings
              </Link>
            </Button>
            <Button size="sm" asChild>
              <Link href={`/workspaces/${workspaceId}/projects/new`}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New project
              </Link>
            </Button>
          </>
        }
      />

      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Create a project for the website or web app you want to collect bug reports for."
          action={
            <Button size="sm" asChild>
              <Link href={`/workspaces/${workspaceId}/projects/new`}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Create project
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {projects.map((project) => (
            <Link
              key={project.id}
              href={`/workspaces/${workspaceId}/reports?project_id=${project.id}`}
              prefetch={true}
              className="block rounded-lg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <Card className="surface-elevated h-full cursor-pointer transition-colors hover:border-white/[0.16] hover:bg-secondary/60">
                <CardContent className="flex items-start justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium text-foreground">
                      {project.name}
                    </div>
                    {project.url ? (
                      <div className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                        {project.url}
                      </div>
                    ) : null}
                    {project.description ? (
                      <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                        {project.description}
                      </p>
                    ) : null}
                  </div>
                  <Badge variant={project.is_active ? "success" : "secondary"}>
                    {project.is_active ? "Active" : "Archived"}
                  </Badge>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
