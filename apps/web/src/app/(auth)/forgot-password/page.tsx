"use client";

import { useState } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, api } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.forgotPassword(email);
      setSubmitted(true);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to process request. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="surface-elevated border-border">
      <CardHeader className="space-y-1 p-5 pb-4">
        <CardTitle className="text-base font-medium tracking-tight text-foreground">
          Reset your password
        </CardTitle>
        <CardDescription className="text-[13px] text-muted-foreground">
          Enter your email address and we&apos;ll send you a reset link.
        </CardDescription>
      </CardHeader>
      {submitted ? (
        <CardContent className="space-y-4 px-5 pb-5 pt-0">
          <div
            role="status"
            className="rounded-md border border-border bg-secondary/40 px-3 py-2.5 text-xs text-foreground"
          >
            If an account with that email exists, a password reset link has been
            sent. Please check your inbox.
          </div>
          <Button asChild variant="outline" className="w-full">
            <Link href="/login">Back to sign in</Link>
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
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                spellCheck={false}
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-3 px-5 pb-5 pt-1">
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Sending…" : "Send reset link"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Remembered your password?{" "}
              <Link
                href="/login"
                className="text-foreground underline-offset-4 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                Sign in
              </Link>
            </p>
          </CardFooter>
        </form>
      )}
    </Card>
  );
}
