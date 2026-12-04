"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Settings, User as UserIcon } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";
import type { User } from "@/lib/types";

export function UserNav({ user }: { user: User | null }) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  if (!user) {
    return null;
  }

  const initials =
    user.full_name
      ?.split(" ")
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) ||
    user.email.slice(0, 2).toUpperCase();

  async function handleLogout() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await api.logout();
    } finally {
      window.location.assign("/login");
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-2.5 rounded-md p-1.5 text-left transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <Avatar className="h-7 w-7 border-border">
            <AvatarFallback className="bg-secondary text-[11px] text-foreground">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="hidden min-w-0 flex-1 flex-col md:flex">
            <span className="truncate text-[13px] font-medium leading-tight text-foreground">
              {user?.full_name || "Account"}
            </span>
            <span className="truncate text-[11px] leading-tight text-muted-foreground">
              {user?.email || ""}
            </span>
          </div>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          <div className="flex flex-col space-y-0.5">
            <span className="text-[13px] font-medium text-foreground">
              {user?.full_name || "Signed in"}
            </span>
            <span className="truncate text-[11px] font-normal text-muted-foreground">
              {user?.email}
            </span>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/dashboard")}>
          <UserIcon
            className="h-3.5 w-3.5 text-muted-foreground"
            aria-hidden="true"
          />
          Dashboard
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/account")}>
          <Settings
            className="h-3.5 w-3.5 text-muted-foreground"
            aria-hidden="true"
          />
          Account Settings
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={handleLogout}
          disabled={signingOut}
          className="text-red-400 focus:text-red-300"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          {signingOut ? "Signing out..." : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
