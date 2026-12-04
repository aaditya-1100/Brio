"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  FileText,
  LogOut,
  ShieldCheck,
  Trash2,
} from "lucide-react";

import { useDashboard } from "@/components/layout/dashboard-context";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { ApiError, api } from "@/lib/api";
import type { DeletionPreview, WorkspaceDeletionAction } from "@/lib/types";

export default function AccountSettingsPage() {
  const router = useRouter();
  const { user, workspaces, refreshUser } = useDashboard();
  const [fullName, setFullName] = useState("");
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletionPreview, setDeletionPreview] =
    useState<DeletionPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [workspaceActions, setWorkspaceActions] = useState<
    Record<string, { action: "transfer" | "delete"; new_owner_id: string }>
  >({});
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setFullName(user?.full_name ?? "");
    if (typeof user?.marketing_opt_in === "boolean") {
      setMarketingOptIn(user.marketing_opt_in);
    }
  }, [user]);

  const isDirty = fullName.trim() !== (user?.full_name ?? "").trim();

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!isDirty) return;
    setSaving(true);
    setSaved(false);
    setMessage(null);
    setError(null);
    try {
      await api.updateMe({ full_name: fullName.trim() });
      await refreshUser();
      setSaved(true);
      setMessage("Account profile updated.");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to update profile."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveMarketing(nextValue: boolean) {
    setMarketingOptIn(nextValue);
    setSavingPrefs(true);
    setMessage(null);
    setError(null);
    try {
      await api.updateMe({ marketing_opt_in: nextValue });
      await refreshUser();
      setMessage(
        nextValue
          ? "Marketing communications enabled."
          : "Marketing communications disabled."
      );
    } catch (err) {
      setMarketingOptIn(!nextValue);
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to update marketing preferences."
      );
    } finally {
      setSavingPrefs(false);
    }
  }

  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await api.logout();
    } finally {
      window.location.assign("/login");
    }
  }

  async function openDeleteModal() {
    setDeletePassword("");
    setDeleteConfirmText("");
    setDeleteError(null);
    setDeleteDialogOpen(true);
    setLoadingPreview(true);
    try {
      const preview = await api.getDeletionPreview();
      setDeletionPreview(preview);
      const initialActions: Record<
        string,
        { action: "transfer" | "delete"; new_owner_id: string }
      > = {};
      for (const ws of preview.owned_shared_workspaces) {
        initialActions[ws.id] = {
          action: "transfer",
          new_owner_id: ws.members[0]?.user_id || "",
        };
      }
      setWorkspaceActions(initialActions);
    } catch (err) {
      setDeleteError(
        err instanceof ApiError
          ? err.message
          : "Unable to load workspace impact preview."
      );
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleDeleteAccount() {
    if (deleteConfirmText.trim() !== "DELETE" || !deletePassword) return;
    setDeleting(true);
    setDeleteError(null);

    const actionsPayload: WorkspaceDeletionAction[] = Object.entries(
      workspaceActions
    ).map(([workspace_id, cfg]) => ({
      workspace_id,
      action: cfg.action,
      new_owner_id: cfg.action === "transfer" ? cfg.new_owner_id : undefined,
    }));

    try {
      await api.deleteMe({
        password: deletePassword,
        confirmation: deleteConfirmText.trim(),
        workspace_actions: actionsPayload,
      });
      if (typeof window !== "undefined") {
        window.localStorage.clear();
        window.sessionStorage.clear();
      }
      setDeleteDialogOpen(false);
      router.push("/account-deleted");
      router.refresh();
    } catch (err) {
      setDeleteError(
        err instanceof ApiError
          ? err.message
          : "Account deletion failed. Your account was not deleted — please try again."
      );
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="Account Settings"
        description="Manage your personal profile, preferences, legal policies, and account data."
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
          <CardTitle>Profile</CardTitle>
          <CardDescription>
            Your name and email associated with BugSnap.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveProfile} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="fullName">Full name</Label>
              <Input
                id="fullName"
                name="fullName"
                autoComplete="name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setSaved(false);
                  setError(null);
                }}
                placeholder="Your name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">Email address</Label>
              <Input id="email" value={user?.email || ""} disabled />
            </div>
            <div className="flex justify-end pt-1">
              <Button type="submit" size="sm" disabled={saving || !isDirty}>
                {saving
                  ? "Saving..."
                  : saved && !isDirty
                    ? "Saved"
                    : "Save Profile"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="surface-elevated">
        <CardHeader>
          <CardTitle>Communication &amp; Marketing Preferences</CardTitle>
          <CardDescription>
            Control whether BugSnap may send you product updates and marketing
            emails. Essential security and transactional emails are always sent
            when needed.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-md border border-border bg-background/60 px-3.5 py-3 transition-colors hover:border-white/[0.16]">
            <div className="space-y-0.5">
              <div className="text-[13px] font-medium text-foreground">
                Product updates &amp; marketing emails
              </div>
              <div className="text-xs text-muted-foreground">
                Status:{" "}
                <span className="font-medium text-foreground">
                  {marketingOptIn ? "Opted in" : "Opted out"}
                </span>{" "}
                · You can withdraw consent at any time.
              </div>
            </div>
            <input
              type="checkbox"
              checked={marketingOptIn}
              disabled={savingPrefs}
              onChange={(e) => handleSaveMarketing(e.target.checked)}
              aria-label="Product updates and marketing emails"
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-border bg-card accent-[#5E6AD2] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </label>
        </CardContent>
      </Card>

      <Card className="surface-elevated">
        <CardHeader>
          <CardTitle>General, Security &amp; Legal</CardTitle>
          <CardDescription>
            Session status, workspace overview, and legal policies.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-[13px]">
          <div className="flex items-center justify-between rounded-md border border-border bg-background/60 px-3.5 py-2.5">
            <div>
              <div className="font-medium text-foreground">
                Workspaces joined
              </div>
              <div className="font-mono text-[11px] tabular-nums text-muted-foreground">
                {workspaces.length} active workspace
                {workspaces.length === 1 ? "" : "s"}
              </div>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              JWT Authenticated
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-background/60 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Legal policies
                {user?.legal_policy_version ? (
                  <span className="font-mono tabular-nums">
                    {" "}
                    (accepted v{user.legal_policy_version})
                  </span>
                ) : (
                  ""
                )}
              </span>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <Link
                href="/terms"
                className="text-foreground underline underline-offset-4 transition-colors hover:text-white"
              >
                Terms of Service
              </Link>
              <Link
                href="/privacy"
                className="text-foreground underline underline-offset-4 transition-colors hover:text-white"
              >
                Privacy Policy
              </Link>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <div>
              <div className="text-[13px] font-medium text-foreground">
                Sign out
              </div>
              <div className="text-xs text-muted-foreground">
                End your current browser session on this device.
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSignOut}
              disabled={signingOut}
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              {signingOut ? "Signing out..." : "Sign out"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="surface-elevated border-red-500/25">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-red-400">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            Danger Zone
          </CardTitle>
          <CardDescription>
            Permanently delete your BugSnap account and all owned data.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="text-[13px] font-medium text-foreground">
              Delete account
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Permanently deletes your profile, consent logs, solo workspaces,
              comments, GitHub OAuth credentials, and uploaded screenshots. If
              you own shared workspaces, you can transfer ownership before
              deleting.
            </p>
          </div>
          <Button
            variant="destructive"
            size="sm"
            className="shrink-0"
            onClick={openDeleteModal}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete Account
          </Button>
        </CardContent>
      </Card>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-red-400">
              Permanently delete your account?
            </DialogTitle>
            <DialogDescription>
              This action is <strong>irreversible</strong>. It will permanently
              delete your account ({user?.email}), revoke active sessions,
              revoke and delete connected GitHub OAuth tokens, and remove your
              personal data and uploaded screenshots. Server access logs may be
              retained briefly for security auditing.
            </DialogDescription>
          </DialogHeader>

          {deleteError ? (
            <div
              role="alert"
              className="rounded-md border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-400"
            >
              {deleteError}
            </div>
          ) : null}

          {loadingPreview ? (
            <p className="text-xs text-muted-foreground">
              Checking owned workspaces and data…
            </p>
          ) : deletionPreview ? (
            <div className="space-y-3 text-xs">
              <div className="space-y-1 rounded-md border border-border bg-background/70 p-3 text-muted-foreground">
                <div className="flex items-center justify-between">
                  <span>Solo owned workspaces to delete</span>
                  <strong className="font-mono tabular-nums text-foreground">
                    {deletionPreview.owned_solo_workspaces_count}
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span>Reports / attachments in owned workspaces</span>
                  <strong className="font-mono tabular-nums text-foreground">
                    {deletionPreview.reports_count} reports,{" "}
                    {deletionPreview.attachments_count} attachments
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span>GitHub OAuth connections to revoke</span>
                  <strong className="font-mono tabular-nums text-foreground">
                    {deletionPreview.github_connections_count}
                  </strong>
                </div>
              </div>

              {deletionPreview.owned_shared_workspaces.length > 0 ? (
                <div className="space-y-2 rounded-md border border-amber-500/25 bg-amber-500/5 p-3">
                  <div className="font-medium text-amber-300">
                    Shared workspaces you own
                  </div>
                  <p className="text-muted-foreground">
                    Choose whether to transfer ownership to a teammate or delete
                    each shared workspace:
                  </p>
                  {deletionPreview.owned_shared_workspaces.map((ws) => {
                    const current = workspaceActions[ws.id] || {
                      action: "transfer" as const,
                      new_owner_id: ws.members[0]?.user_id || "",
                    };
                    return (
                      <div
                        key={ws.id}
                        className="space-y-2 rounded-md border border-border bg-background/70 p-2.5"
                      >
                        <div className="font-medium text-foreground">
                          {ws.name}
                        </div>
                        <div className="flex flex-wrap gap-3">
                          <label className="flex cursor-pointer items-center gap-1.5 text-foreground">
                            <input
                              type="radio"
                              name={`ws-${ws.id}`}
                              checked={current.action === "transfer"}
                              className="accent-[#5E6AD2]"
                              onChange={() =>
                                setWorkspaceActions((prev) => ({
                                  ...prev,
                                  [ws.id]: {
                                    action: "transfer",
                                    new_owner_id:
                                      current.new_owner_id ||
                                      ws.members[0]?.user_id ||
                                      "",
                                  },
                                }))
                              }
                            />
                            Transfer ownership
                          </label>
                          <label className="flex cursor-pointer items-center gap-1.5 text-red-400">
                            <input
                              type="radio"
                              name={`ws-${ws.id}`}
                              checked={current.action === "delete"}
                              className="accent-red-500"
                              onChange={() =>
                                setWorkspaceActions((prev) => ({
                                  ...prev,
                                  [ws.id]: {
                                    ...current,
                                    action: "delete",
                                  },
                                }))
                              }
                            />
                            Delete workspace &amp; all its data
                          </label>
                        </div>
                        {current.action === "transfer" ? (
                          <select
                            aria-label={`New owner for ${ws.name}`}
                            value={current.new_owner_id}
                            onChange={(e) =>
                              setWorkspaceActions((prev) => ({
                                ...prev,
                                [ws.id]: {
                                  action: "transfer",
                                  new_owner_id: e.target.value,
                                },
                              }))
                            }
                            className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                          >
                            {ws.members.map((m) => (
                              <option key={m.user_id} value={m.user_id}>
                                {m.full_name
                                  ? `${m.full_name} (${m.email})`
                                  : m.email}{" "}
                                [{m.role}]
                              </option>
                            ))}
                          </select>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="deletePassword">Current password</Label>
              <PasswordInput
                id="deletePassword"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Re-enter your password"
                autoComplete="current-password"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="deleteConfirm">
                Type <span className="font-mono text-foreground">DELETE</span>{" "}
                to confirm
              </Label>
              <Input
                id="deleteConfirm"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                autoComplete="off"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeleteDialogOpen(false)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={
                deleteConfirmText.trim() !== "DELETE" ||
                !deletePassword ||
                deleting ||
                loadingPreview
              }
              onClick={handleDeleteAccount}
            >
              {deleting ? "Deleting account…" : "Permanently Delete Account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
