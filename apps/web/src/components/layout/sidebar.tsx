"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bug,
  Check,
  ChevronsUpDown,
  FolderKanban,
  LayoutDashboard,
  Plus,
  Settings,
  UserCog,
  X,
} from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { User, Workspace } from "@/lib/types";
import { UserNav } from "./user-nav";

interface SidebarProps {
  workspaces: Workspace[];
  activeWorkspaceId?: string;
  user: User | null;
  onNavigate?: () => void;
}

export function Sidebar({
  workspaces,
  activeWorkspaceId,
  user,
  onNavigate,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const currentWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0];

  const navItems = [
    {
      label: "Dashboard",
      href: "/dashboard",
      icon: LayoutDashboard,
      active: pathname === "/dashboard",
    },
    ...(currentWorkspace
      ? [
          {
            label: "Reports",
            href: `/workspaces/${currentWorkspace.id}/reports`,
            icon: Bug,
            active: pathname.includes("/reports"),
          },
          {
            label: "Projects",
            href: `/workspaces/${currentWorkspace.id}/projects`,
            icon: FolderKanban,
            active: pathname.includes("/projects"),
          },
          {
            label: "Workspace Settings",
            href: `/workspaces/${currentWorkspace.id}/settings`,
            icon: Settings,
            active: pathname.includes(
              `/workspaces/${currentWorkspace.id}/settings`
            ),
          },
        ]
      : []),
    {
      label: "Account Settings",
      href: "/account",
      icon: UserCog,
      active: pathname === "/account",
    },
  ];

  return (
    <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-border bg-card">
      <div className="flex h-12 items-center justify-between border-b border-border px-3.5">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-icon.png"
            alt="BugSnap"
            width={22}
            height={22}
            className="h-[22px] w-[22px] rounded bg-white object-contain p-0.5"
          />
          <span className="text-[13px] font-semibold tracking-tight text-foreground">
            BugSnap
          </span>
        </Link>
        {onNavigate ? (
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Close navigation"
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring md:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="p-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex h-8 w-full items-center justify-between rounded-md border border-border bg-secondary/70 px-2.5 text-left text-[13px] font-medium text-foreground shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] transition-colors hover:border-white/[0.16] hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <span className="truncate">
                {currentWorkspace ? currentWorkspace.name : "Select workspace"}
              </span>
              <ChevronsUpDown
                className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-52" align="start">
            <DropdownMenuLabel>
              Workspaces ({workspaces.length})
            </DropdownMenuLabel>
            {workspaces.map((ws) => {
              const selected = currentWorkspace?.id === ws.id;
              return (
                <DropdownMenuItem
                  key={ws.id}
                  onClick={() => {
                    router.push(`/workspaces/${ws.id}`);
                    onNavigate?.();
                  }}
                  className="flex items-center justify-between"
                >
                  <span className="truncate">{ws.name}</span>
                  {selected ? (
                    <Check
                      className="h-3.5 w-3.5 shrink-0 text-foreground"
                      aria-hidden="true"
                    />
                  ) : null}
                </DropdownMenuItem>
              );
            })}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => {
                router.push("/workspaces/new");
                onNavigate?.();
              }}
            >
              <Plus
                className="h-3.5 w-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              New workspace
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={true}
              onClick={onNavigate}
              className={cn(
                "relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                item.active
                  ? "bg-secondary text-foreground sheen-top"
                  : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
              )}
            >
              {item.active ? (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-[#5E6AD2]"
                />
              ) : null}
              <Icon
                className={cn(
                  "h-3.5 w-3.5 shrink-0",
                  item.active ? "text-foreground" : "text-muted-foreground"
                )}
                aria-hidden="true"
              />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto border-t border-border p-2.5">
        <UserNav user={user} />
      </div>
    </aside>
  );
}
