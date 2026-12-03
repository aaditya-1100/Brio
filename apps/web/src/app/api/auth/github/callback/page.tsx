"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Github } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { api, ApiError } from "@/lib/api";

function GitHubCallbackInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = searchParams.get("code");
    const state = searchParams.get("state");
    if (!code || !state) {
      setError("Missing GitHub OAuth parameters.");
      return;
    }

    api
      .completeGitHubCallback({ code, state })
      .then((res) => {
        router.replace(`/workspaces/${res.workspace_id}/settings?github=connected`);
      })
      .catch((err) => {
        setError(
          err instanceof ApiError ? err.message : "GitHub connection failed."
        );
      });
  }, [searchParams, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="surface-elevated w-full max-w-sm border-border">
        <CardContent className="flex flex-col items-center gap-3 p-6 text-center">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-secondary text-foreground sheen-top">
            <Github className="h-4 w-4" aria-hidden="true" />
          </div>
          {error ? (
            <div
              role="alert"
              className="w-full rounded-md border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-400"
            >
              {error}
            </div>
          ) : (
            <p className="text-[13px] text-muted-foreground">
              Connecting GitHub to your BugSnap workspace…
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function GitHubCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background p-6 text-[13px] text-muted-foreground">
          Loading…
        </div>
      }
    >
      <GitHubCallbackInner />
    </Suspense>
  );
}
