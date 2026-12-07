import Link from "next/link";
import { cookies } from "next/headers";
import { Logo } from "@/components/ui/logo";

import { Button } from "@/components/ui/button";
import { ExtensionDownloadModal } from "@/components/marketing/extension-download-modal";
import { isJwtStructurallyValidAndUnexpired } from "@/lib/auth-cookie";

export default async function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const sessionToken =
    cookieStore.get("bugsnap_session")?.value ||
    cookieStore.get("bugsnap_token")?.value ||
    "";
  const isSignedIn = Boolean(
    sessionToken && isJwtStructurallyValidAndUnexpired(sessionToken)
  );

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="glass-chrome sticky top-0 z-40 border-b border-border">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center rounded-md focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <Logo size={24} />
          </Link>

          <nav
            aria-label="Primary"
            className="flex items-center gap-6 text-[13px] text-muted-foreground"
          >
            <Link
              href="/#workflow"
              className="hidden transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:inline-block"
            >
              Workflow
            </Link>
            <Link
              href="/#security"
              className="hidden transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:inline-block"
            >
              Privacy
            </Link>
            <Link
              href="https://github.com/aaditya-1100/Bugsnap"
              target="_blank"
              rel="noreferrer"
              className="hidden transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:inline-block"
            >
              GitHub
            </Link>
            <div className="flex items-center gap-2">
              <ExtensionDownloadModal
                label="Extension"
                variant="ghost"
                size="sm"
                className="hidden sm:inline-flex"
              />
              {isSignedIn ? (
                <Button size="sm" asChild>
                  <Link href="/dashboard">Dashboard</Link>
                </Button>
              ) : (
                <>
                  <Button variant="ghost" size="sm" asChild>
                    <Link href="/login">Sign in</Link>
                  </Button>
                  <Button size="sm" asChild>
                    <Link href="/signup">Get started</Link>
                  </Button>
                </>
              )}
            </div>
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-border bg-background">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <Logo size={20} />
                <span className="text-[13px] font-semibold text-foreground">
                  Brio
                </span>
              </div>
              <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
                Free Chrome bug reporter and web workspace for developers &amp;
                student teams. Capture screenshots, tab video, console logs, and
                network telemetry into 1-click GitHub Issues.
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-medium text-foreground">Product</div>
              <ul className="space-y-1.5 text-muted-foreground">
                <li>
                  <Link
                    href="/#workflow"
                    className="transition-colors hover:text-foreground"
                  >
                    Workflow
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#security"
                    className="transition-colors hover:text-foreground"
                  >
                    Privacy &amp; Redaction
                  </Link>
                </li>
                <li>
                  <Link
                    href="/vs/jam"
                    className="transition-colors hover:text-foreground"
                  >
                    Brio vs Jam.dev
                  </Link>
                </li>
                <li>
                  <Link
                    href="/github-bug-reporter"
                    className="transition-colors hover:text-foreground"
                  >
                    GitHub Bug Reporter
                  </Link>
                </li>
                <li>
                  <Link
                    href="/free-chrome-bug-recorder"
                    className="transition-colors hover:text-foreground"
                  >
                    Chrome Bug Recorder
                  </Link>
                </li>
                <li>
                  <Link
                    href="/dashboard"
                    className="transition-colors hover:text-foreground"
                  >
                    Dashboard
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-medium text-foreground">Developers</div>
              <ul className="space-y-1.5 text-muted-foreground">
                <li>
                  <Link
                    href="https://github.com/aaditya-1100/Bugsnap"
                    target="_blank"
                    rel="noreferrer"
                    className="transition-colors hover:text-foreground"
                  >
                    GitHub Repository
                  </Link>
                </li>
                <li>
                  <Link
                    href="/signup"
                    className="transition-colors hover:text-foreground"
                  >
                    Create Account
                  </Link>
                </li>
                <li>
                  <Link
                    href="/login"
                    className="transition-colors hover:text-foreground"
                  >
                    Sign In
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-medium text-foreground">
                Legal &amp; Security
              </div>
              <ul className="space-y-1.5 text-muted-foreground">
                <li>
                  <Link
                    href="/terms"
                    className="transition-colors hover:text-foreground"
                  >
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link
                    href="/privacy"
                    className="transition-colors hover:text-foreground"
                  >
                    Privacy Policy
                  </Link>
                </li>
                <li>Client-side pixelation before upload</li>
                <li>Encrypted GitHub OAuth tokens</li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row">
            <p>&copy; {new Date().getFullYear()} Brio. All rights reserved.</p>
            <p>Built for developers who ship.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
