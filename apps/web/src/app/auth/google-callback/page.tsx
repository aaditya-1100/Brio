"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function GoogleCallbackInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = searchParams.get("code");
    const err = searchParams.get("error");
    const nextParam = searchParams.get("next");
    const safeNext =
      nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
        ? nextParam
        : "/dashboard";

    if (err) {
      router.replace(`/login?error=${encodeURIComponent(err)}`);
      return;
    }

    if (!code) {
      router.replace("/login?error=Missing%20Google%20authorization%20code");
      return;
    }

    let cancelled = false;

    async function exchangeCode() {
      try {
        const res = await fetch("/api/auth/google/exchange", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          const msg = data?.detail ? String(data.detail) : "Google sign-in failed";
          if (!cancelled) {
            router.replace(`/login?error=${encodeURIComponent(msg)}`);
          }
          return;
        }
        if (!cancelled) {
          router.replace(safeNext);
          router.refresh();
        }
      } catch {
        if (!cancelled) {
          setError("Unable to complete Google sign-in. Please try again.");
        }
      }
    }

    void exchangeCode();
    return () => {
      cancelled = true;
    };
  }, [router, searchParams]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6 text-center">
        {error ? (
          <p className="text-xs text-red-400">{error}</p>
        ) : (
          <p className="text-sm text-muted-foreground">Completing Google sign-in…</p>
        )}
      </div>
    </div>
  );
}

export default function GoogleCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background p-4">
          <p className="text-sm text-muted-foreground">Completing Google sign-in…</p>
        </div>
      }
    >
      <GoogleCallbackInner />
    </Suspense>
  );
}
