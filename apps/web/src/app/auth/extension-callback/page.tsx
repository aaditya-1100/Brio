"use client";

import { useEffect, useState } from "react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function ExtensionCallbackPage() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get("error");
    if (err) {
      setError(err);
    }
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="surface-elevated w-full max-w-sm border-border">
        <CardHeader className="space-y-1 p-5 pb-3">
          <CardTitle className="text-base font-medium tracking-tight text-foreground">
            {error ? "Sign-in failed" : "Signed in to BugSnap"}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5 pt-0 text-[13px] text-muted-foreground">
          {error
            ? error
            : "Signed in to BugSnap — you can close this tab."}
        </CardContent>
      </Card>
    </div>
  );
}
