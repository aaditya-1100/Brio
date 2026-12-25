"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

function hasCsrfCookie(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((part) => {
    const trimmed = part.trim();
    if (!trimmed.startsWith("bugsnap_csrf=")) return false;
    return trimmed.slice("bugsnap_csrf=".length).length > 0;
  });
}

export function HeaderAuthActions() {
  const [isSignedIn, setIsSignedIn] = useState(false);

  useEffect(() => {
    setIsSignedIn(hasCsrfCookie());
  }, []);

  if (isSignedIn) {
    return (
      <Button size="sm" asChild>
        <Link href="/dashboard">Dashboard</Link>
      </Button>
    );
  }

  return (
    <>
      <Button variant="ghost" size="sm" asChild>
        <Link href="/login">Sign in</Link>
      </Button>
      <Button size="sm" asChild>
        <Link href="/signup">Get started</Link>
      </Button>
    </>
  );
}
