import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Brio collects, uses, protects, and deletes your data.",
  alternates: {
    canonical: "/privacy",
  },
  openGraph: {
    title: "Privacy Policy | Brio",
    description: "How Brio collects, uses, protects, and deletes your data.",
    url: "/privacy",
    siteName: "Brio",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "Brio Privacy Policy",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Privacy Policy | Brio",
    description: "How Brio collects, uses, protects, and deletes your data.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Brio Privacy Policy",
      },
    ],
  },
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-16">
      <div className="mb-8 space-y-2 border-b border-border pb-6">
        <p className="font-mono text-[11px] text-[#5E6AD2]">Legal</p>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-foreground sm:text-3xl">
          Privacy Policy
        </h1>
        <p className="font-mono text-xs tabular-nums text-muted-foreground">
          Effective date: November 28, 2026 · Version 2026-11-28
        </p>
      </div>

      <div className="divide-y divide-border text-[13px] leading-relaxed text-muted-foreground">
        <section className="space-y-2 py-5 first:pt-0">
          <h2 className="text-sm font-medium text-foreground">
            1. Data We Collect
          </h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong className="font-medium text-foreground">
                Account data:
              </strong>{" "}
              Email address, optional full name, hashed password, and immutable
              consent records (Terms, Privacy, and Marketing opt-in/opt-out
              timestamps and policy version).
            </li>
            <li>
              <strong className="font-medium text-foreground">
                Bug report data:
              </strong>{" "}
              Screenshots you capture, annotations, page URLs, viewport/browser
              metadata, and console error logs you choose to submit.
            </li>
            <li>
              <strong className="font-medium text-foreground">
                Integrations:
              </strong>{" "}
              Encrypted GitHub OAuth tokens when you explicitly connect a
              workspace to GitHub.
            </li>
          </ul>
        </section>

        <section className="space-y-2 py-5">
          <h2 className="text-sm font-medium text-foreground">
            2. Privacy Controls &amp; Client-Side Redaction
          </h2>
          <p>
            The Brio Chrome extension captures tabs only on explicit user
            action (
            <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px] text-foreground">
              activeTab
            </code>
            ) and provides client-side pixelation/redaction before upload.
            Uploaded images are re-encoded server-side to strip EXIF metadata
            and served via short-lived signed URLs from private storage.
          </p>
        </section>

        <section className="space-y-2 py-5">
          <h2 className="text-sm font-medium text-foreground">
            3. Subprocessors &amp; Third-Party Services
          </h2>
          <p>
            Brio uses Supabase (PostgreSQL &amp; private object storage),
            Vercel (application hosting), Google Gemini (only when you trigger
            AI bug report generation), and GitHub (only when you export an
            issue).
          </p>
        </section>

        <section id="marketing" className="scroll-mt-20 space-y-2 py-5">
          <h2 className="text-sm font-medium text-foreground">
            4. Marketing Preferences
          </h2>
          <p>
            Marketing communications are strictly opt-in. You can opt in or opt
            out at any time in{" "}
            <Link
              href="/account"
              className="text-foreground underline underline-offset-4 transition-colors hover:text-white"
            >
              Account Settings
            </Link>
            . Every preference change is recorded in an immutable consent log.
          </p>
        </section>

        <section className="space-y-2 py-5 last:pb-0">
          <h2 className="text-sm font-medium text-foreground">
            5. Data Retention &amp; Complete Account Deletion
          </h2>
          <p>
            You may delete your account at any time in{" "}
            <Link
              href="/account"
              className="text-foreground underline underline-offset-4 transition-colors hover:text-white"
            >
              Account Settings
            </Link>
            . Account deletion permanently erases your user record, consent
            records, owned workspaces, projects, reports, comments, and stored
            attachment files, and revokes your active session token.
          </p>
        </section>
      </div>
    </div>
  );
}
