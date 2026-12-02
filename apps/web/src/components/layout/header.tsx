"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Menu } from "lucide-react";

import type { User } from "@/lib/types";
import { UserNav } from "./user-nav";

interface HeaderProps {
  title?: string;
  user: User | null;
  onOpenMobileMenu?: () => void;
}

export function Header({
  title = "Workspace",
  user,
  onOpenMobileMenu,
}: HeaderProps) {
  const router = useRouter();

  return (
    <header className="glass-chrome sticky top-0 z-30 flex h-12 shrink-0 items-center justify-between border-b border-border px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        {onOpenMobileMenu ? (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation"
            className="rounded-md border border-border bg-card p-1.5 text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring md:hidden"
          >
            <Menu className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}

        <div className="flex items-center gap-0.5 rounded-md border border-border bg-card p-0.5">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Go back"
            title="Go back"
            className="rounded-[4px] p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => router.forward()}
            aria-label="Go forward"
            title="Go forward"
            className="rounded-[4px] p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <span className="truncate text-[13px] font-medium text-foreground">
          {title}
        </span>
      </div>

      <div className="flex items-center gap-3 md:hidden">
        <UserNav user={user} />
      </div>
    </header>
  );
}
