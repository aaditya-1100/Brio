"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { GoogleAuthButton } from "@/components/auth/google-auth-button";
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
import { PasswordInput } from "@/components/ui/password-input";
import { ApiError, api } from "@/lib/api";

export default function SignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!termsAccepted || !privacyAccepted) {
      setError(
        "Please accept the Terms of Service and Privacy Policy to continue."
      );
      return;
    }

    setLoading(true);
    try {
      await api.register({
        email,
        password,
        full_name: fullName.trim() || undefined,
        terms_accepted: termsAccepted,
        privacy_accepted: privacyAccepted,
        marketing_opt_in: marketingOptIn,
      });
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to create account. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="surface-elevated border-border">
      <CardHeader className="space-y-1 p-5 pb-4">
        <CardTitle className="text-base font-medium tracking-tight text-foreground">
          Create your account
        </CardTitle>
        <CardDescription className="text-[13px] text-muted-foreground">
          Start capturing clean, developer-ready bug reports in minutes.
        </CardDescription>
      </CardHeader>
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
            <Label htmlFor="fullName">Full name</Label>
            <Input
              id="fullName"
              name="fullName"
              autoComplete="name"
              placeholder="Your full name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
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
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="new-password"
              placeholder="Min. 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirmPassword">Confirm password</Label>
            <PasswordInput
              id="confirmPassword"
              name="confirmPassword"
              autoComplete="new-password"
              placeholder="Re-enter password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2 rounded-md border border-border bg-background/60 p-3 text-xs text-foreground">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-border bg-card accent-[#5E6AD2] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              <span className="leading-relaxed text-muted-foreground">
                I agree to the{" "}
                <Link
                  href="/terms"
                  target="_blank"
                  className="text-foreground underline underline-offset-4 transition-colors hover:text-white"
                >
                  Terms of Service
                </Link>
                .<span className="text-red-400"> *</span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={privacyAccepted}
                onChange={(e) => setPrivacyAccepted(e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-border bg-card accent-[#5E6AD2] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              <span className="leading-relaxed text-muted-foreground">
                I have read and understood the{" "}
                <Link
                  href="/privacy"
                  target="_blank"
                  className="text-foreground underline underline-offset-4 transition-colors hover:text-white"
                >
                  Privacy Policy
                </Link>
                .<span className="text-red-400"> *</span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={marketingOptIn}
                onChange={(e) => setMarketingOptIn(e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-border bg-card accent-[#5E6AD2] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              <span className="leading-relaxed text-muted-foreground">
                I agree to receive product updates, announcements and occasional
                marketing emails from Bugsnap.{" "}
                <Link
                  href="/privacy#marketing"
                  target="_blank"
                  className="text-foreground/80 underline underline-offset-4 transition-colors hover:text-foreground"
                >
                  Learn more
                </Link>
              </span>
            </label>
          </div>
        </CardContent>
        <CardFooter className="flex flex-col gap-3 px-5 pb-5 pt-1">
          <Button
            type="submit"
            className="w-full"
            disabled={loading || !termsAccepted || !privacyAccepted}
          >
            {loading ? "Creating account…" : "Create account"}
          </Button>
          <div className="relative w-full py-1">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-[11px] uppercase">
              <span className="bg-card px-2 text-muted-foreground">or</span>
            </div>
          </div>
          <GoogleAuthButton disabled={loading} />
          <p className="text-center text-xs text-muted-foreground">
            Already have an account?{" "}
            <Link
              href="/login"
              className="text-foreground underline-offset-4 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              Sign in
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
