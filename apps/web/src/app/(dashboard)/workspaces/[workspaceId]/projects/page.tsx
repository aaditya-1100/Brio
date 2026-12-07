"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { FolderKanban, Plus } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { api } from "@/lib/api";
import type { Project } from "@/lib/types";

export default function ProjectsListPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getProjects(workspaceId)
      .then(setProjects)
      .finally(() => setLoading(false));
  }, [workspaceId]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Projects"
        description="Websites and applications tracked in this workspace."
        actions={
          <Button size="sm" asChild>
            <Link href={`/workspaces/${workspaceId}/projects/new`}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New project
            </Link>
          </Button>
        }
      />

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects in this workspace"
          description="Add your first website or app to start organizing bug reports."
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
          {projects.map((p) => (
            <Link
              key={p.id}
              href={`/workspaces/${workspaceId}/reports?project_id=${p.id}`}
              prefetch={true}
              className="block rounded-lg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <Card className="surface-elevated h-full cursor-pointer transition-colors hover:border-white/[0.16] hover:bg-secondary/60">
                <CardContent className="flex items-start justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium text-foreground">
                      {p.name}
                    </div>
                    {p.url ? (
                      <div className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                        {p.url}
                      </div>
                    ) : null}
                    {p.description ? (
                      <p className="mt-2 text-xs text-muted-foreground">
                        {p.description}
                      </p>
                    ) : null}
                  </div>
                  <Badge variant={p.is_active ? "success" : "secondary"}>
                    {p.is_active ? "Active" : "Archived"}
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
