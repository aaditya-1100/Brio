"use client";

import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Github, Trash2, UserPlus } from "lucide-react";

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
import { ApiError, api } from "@/lib/api";
import type { Workspace, WorkspaceMember } from "@/lib/types";

export default function WorkspaceSettingsPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const searchParams = useSearchParams();
  const githubJustConnected = searchParams.get("github") === "connected";
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [ghConnections, setGhConnections] = useState<
    { id: string; github_username: string; connected_at: string }[]
  >([]);
  const [name, setName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"admin" | "member">("member");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.getWorkspace(workspaceId),
      api.getMembers(workspaceId),
      api.getGitHubConnections(workspaceId).catch(() => []),
    ])
      .then(([ws, mems, conns]) => {
        setWorkspace(ws);
        setName(ws.name);
        setMembers(mems);
        setGhConnections(conns);
      })
      .finally(() => setLoading(false));
  }, [workspaceId]);

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const updated = await api.updateWorkspace(workspaceId, { name });
      setWorkspace(updated);
      setMessage("Workspace name updated.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Update failed.");
    }
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const member = await api.inviteMember(workspaceId, {
        email: inviteEmail,
        role: inviteRole,
      });
      setMembers((prev) => [...prev, member]);
      setInviteEmail("");
      setMessage("Member added to workspace.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Invite failed.");
    }
  }

  async function handleRemove(userId: string) {
    setError(null);
    try {
      await api.removeMember(workspaceId, userId);
      setMembers((prev) => prev.filter((m) => m.user_id !== userId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Remove failed.");
    }
  }

  async function handleConnectGitHub() {
    setError(null);
    try {
      const { url } = await api.getGitHubAuthUrl(workspaceId);
      window.location.href = url;
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "GitHub OAuth is not configured on the server."
      );
    }
  }

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Workspace settings"
        description={workspace ? `Slug: /${workspace.slug}` : undefined}
      />

      {message ? (
        <div
          role="status"
          className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400"
        >
          {message}
        </div>
      ) : null}
      {error ? (
        <div
          role="alert"
          className="rounded-md border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-400"
        >
          {error}
        </div>
      ) : null}

      <Card className="surface-elevated">
        <CardHeader>
          <CardTitle>General</CardTitle>
          <CardDescription>
            Update your workspace display name.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveName} className="flex items-end gap-2.5">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="wsName">Workspace name</Label>
              <Input
                id="wsName"
                name="wsName"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <Button type="submit" size="sm">
              Save
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="surface-elevated">
        <CardHeader>
          <CardTitle>Members</CardTitle>
          <CardDescription>
            Invite registered users to collaborate in this workspace.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleInvite} className="flex flex-wrap gap-2">
            <Input
              type="email"
              name="inviteEmail"
              aria-label="Teammate email"
              placeholder="teammate@company.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="min-w-[200px] flex-1"
              required
            />
            <Select
              value={inviteRole}
              onValueChange={(v) => setInviteRole(v as "admin" | "member")}
            >
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="member">Member</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
            <Button type="submit" size="sm">
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Add
            </Button>
          </form>

          <div className="divide-y divide-border rounded-md border border-border bg-background/50">
            {members.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 px-3 py-2 text-[13px]"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium text-foreground">
                    {m.full_name || m.email}
                  </div>
                  <div className="truncate font-mono text-[11px] text-muted-foreground">
                    {m.email}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge variant="secondary" className="capitalize">
                    {m.role}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${m.full_name || m.email}`}
                    className="h-7 w-7 text-muted-foreground hover:text-red-400"
                    onClick={() => handleRemove(m.user_id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="surface-elevated">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Github className="h-4 w-4" aria-hidden="true" />
            GitHub Integration
          </CardTitle>
          <CardDescription>
            Connect GitHub to export reviewed bug reports directly as issues.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {githubJustConnected ? (
            <div
              role="status"
              className="flex items-center gap-2 rounded-md border border-border bg-secondary/70 px-3 py-2 text-xs text-foreground"
            >
              <Github className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span>GitHub connected — return to the BugSnap extension and click Refresh.</span>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {ghConnections.length > 0 ? (
              <div className="text-[13px] text-muted-foreground">
                Connected as{" "}
                <span className="font-mono font-medium text-foreground">
                  @{ghConnections[0].github_username}
                </span>
              </div>
            ) : (
              <div className="text-xs text-muted-foreground">
                No GitHub account connected yet.
              </div>
            )}
            <Button variant="outline" size="sm" onClick={handleConnectGitHub}>
              <Github className="h-3.5 w-3.5" aria-hidden="true" />
              {ghConnections.length > 0 ? "Reconnect GitHub" : "Connect GitHub"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
