"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { ApiError, api } from "@/lib/api";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError("Missing or invalid password reset token.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      await api.resetPassword({ token, new_password: newPassword });
      setSuccess(true);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to reset password. The link may have expired."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="surface-elevated border-border">
      <CardHeader className="space-y-1 p-5 pb-4">
        <CardTitle className="text-base font-medium tracking-tight text-foreground">
          Set a new password
        </CardTitle>
        <CardDescription className="text-[13px] text-muted-foreground">
          Choose a strong password for your BugSnap account.
        </CardDescription>
      </CardHeader>
      {success ? (
        <CardContent className="space-y-4 px-5 pb-5 pt-0">
          <div
            role="status"
            className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-400"
          >
            Your password has been reset. You can now sign in with your new
            password.
          </div>
          <Button asChild className="w-full">
            <Link href="/login">Sign in</Link>
          </Button>
        </CardContent>
      ) : (
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-3.5 px-5 pb-4 pt-0">
            {error ? (
              <div
                role="alert"
                className="rounded-md border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-400"
              >
                {error}
              </div>
            ) : null}
            {!token ? (
              <div
                role="alert"
                className="rounded-md border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-400"
              >
                This reset link is missing a token. Please request a new one.
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="new-password">New password</Label>
              <PasswordInput
                id="new-password"
                name="new-password"
                autoComplete="new-password"
                placeholder="Min. 8 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-password">Confirm password</Label>
              <PasswordInput
                id="confirm-password"
                name="confirm-password"
                autoComplete="new-password"
                placeholder="Re-enter password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-3 px-5 pb-5 pt-1">
            <Button
              type="submit"
              className="w-full"
              disabled={loading || !token}
            >
              {loading ? "Resetting…" : "Reset password"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              <Link
                href="/forgot-password"
                className="text-foreground underline-offset-4 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                Request a new reset link
              </Link>
            </p>
          </CardFooter>
        </form>
      )}
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
