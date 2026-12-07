"use client";

import Link from "next/link";
import { ArrowRight, Bug, ExternalLink, FolderKanban, Layers, Plus } from "lucide-react";

import { useDashboard } from "@/components/layout/dashboard-context";
import { RELEASES_URL } from "@/components/marketing/extension-download-modal";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function DashboardPage() {
  const { workspaces } = useDashboard();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Dashboard"
        description="Manage your workspaces, projects, and captured bug reports."
        actions={
          <Button asChild size="sm">
            <Link href="/workspaces/new">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New workspace
            </Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="surface-elevated">
          <CardHeader className="pb-1.5">
            <CardTitle className="text-[11px] font-medium text-muted-foreground">
              Workspaces
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-mono text-2xl font-semibold tabular-nums text-foreground">
              {workspaces.length}
            </div>
          </CardContent>
        </Card>
        <Card className="surface-elevated">
          <CardHeader className="pb-1.5">
            <CardTitle className="text-[11px] font-medium text-muted-foreground">
              Active Plan
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold capitalize text-foreground">
              {workspaces[0]?.plan || "Free"}
            </div>
          </CardContent>
        </Card>
        {workspaces[0] ? (
          <Link
            href={`/workspaces/${workspaces[0].id}/reports`}
            prefetch={true}
            className="block rounded-lg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <Card className="surface-elevated h-full cursor-pointer transition-colors hover:border-white/[0.16] hover:bg-secondary/60">
              <CardHeader className="pb-1.5">
                <CardTitle className="text-[11px] font-medium text-muted-foreground">
                  Quick Access
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground">
                  <span>Open latest reports</span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                </div>
              </CardContent>
            </Card>
          </Link>
        ) : (
          <Card className="surface-elevated">
            <CardHeader className="pb-1.5">
              <CardTitle className="text-[11px] font-medium text-muted-foreground">
                Quick Access
              </CardTitle>
            </CardHeader>
            <CardContent>
              <span className="text-[13px] text-muted-foreground">
                No workspace yet
              </span>
            </CardContent>
          </Card>
        )}
      </div>

      {workspaces.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="Create your first workspace"
          description="Workspaces organize your projects, team members, and bug reports in one isolated space."
          action={
            <Button asChild size="sm">
              <Link href="/workspaces/new">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Create workspace
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          <h2 className="text-xs font-medium text-muted-foreground">
            Your workspaces
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {workspaces.map((ws) => (
              <Link
                key={ws.id}
                href={`/workspaces/${ws.id}`}
                prefetch={true}
                className="block rounded-lg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <Card className="surface-elevated cursor-pointer transition-colors hover:border-white/[0.16] hover:bg-secondary/60">
                  <CardContent className="flex items-center justify-between p-4">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-foreground">
                        {ws.name}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                        /{ws.slug}
                      </div>
                    </div>
                    <Badge variant="secondary" className="capitalize">
                      {ws.plan}
                    </Badge>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      )}

      <Card className="surface-elevated">
        <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-foreground sheen-top">
              <Bug className="h-4 w-4 text-[#5E6AD2]" aria-hidden="true" />
            </div>
            <div>
              <div className="text-[13px] font-medium text-foreground">
                BugSnap Capture Chrome Extension
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Capture screenshots or record tab videos with debug logs, then
                send directly to BugSnap or GitHub.
              </p>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground/80">
                Load unpacked from GitHub · Sign in directly in the extension
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <a
                href={RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                Install for Chrome
                <ExternalLink className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
              </a>
            </Button>
            {workspaces[0] ? (
              <Button variant="outline" size="sm" asChild>
                <Link href={`/workspaces/${workspaces[0].id}/projects`}>
                  <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                  View projects
                </Link>
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
