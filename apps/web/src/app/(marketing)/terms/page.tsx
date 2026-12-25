import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms of Service governing your use of Brio.",
  alternates: {
    canonical: "/terms",
  },
  openGraph: {
    title: "Terms of Service | Brio",
    description: "Terms of Service governing your use of Brio.",
    url: "/terms",
    siteName: "Brio",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "Brio Terms of Service",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Terms of Service | Brio",
    description: "Terms of Service governing your use of Brio.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Brio Terms of Service",
      },
    ],
  },
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-16">
      <div className="mb-8 space-y-2 border-b border-border pb-6">
        <p className="font-mono text-[11px] text-[#5E6AD2]">Legal</p>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-foreground sm:text-3xl">
          Terms of Service
        </h1>
        <p className="font-mono text-xs tabular-nums text-muted-foreground">
          Effective date: November 28, 2026 · Version 2026-11-28
        </p>
      </div>

      <div className="divide-y divide-border text-[13px] leading-relaxed text-muted-foreground">
        <section className="space-y-2 py-5 first:pt-0">
          <h2 className="text-sm font-medium text-foreground">
            1. Acceptance of Terms
          </h2>
          <p>
            By creating a Brio account or using the Brio web application,
            API, or Chrome extension, you agree to be bound by these Terms of
            Service and our{" "}
            <Link
              href="/privacy"
              className="text-foreground underline underline-offset-4 transition-colors hover:text-white"
            >
              Privacy Policy
            </Link>
            . If you do not agree, do not create an account or use the service.
          </p>
        </section>

        <section className="space-y-2 py-5">
          <h2 className="text-sm font-medium text-foreground">
            2. Accounts &amp; Security
          </h2>
          <p>
            You are responsible for maintaining the confidentiality of your
            account credentials and for all activity under your account. You
            must provide accurate registration information and notify us
            promptly if you suspect unauthorized access.
          </p>
        </section>

        <section className="space-y-2 py-5">
          <h2 className="text-sm font-medium text-foreground">
            3. Workspaces &amp; User Content
          </h2>
          <p>
            You retain ownership of the bug reports, screenshots, annotations,
            comments, and metadata you upload to Brio. You grant Brio a
            limited license to host, process, and display that content solely to
            provide and improve the service (including optional AI-assisted
            report structuring and GitHub issue export when initiated by you).
          </p>
        </section>

        <section className="space-y-2 py-5">
          <h2 className="text-sm font-medium text-foreground">
            4. Acceptable Use
          </h2>
          <p>
            You agree not to upload malicious payloads, attempt unauthorized
            access to other workspaces, bypass rate limits, or use Brio to
            store or distribute unlawful content or unredacted sensitive
            credentials belonging to third parties without authorization.
          </p>
        </section>

        <section className="space-y-2 py-5">
          <h2 className="text-sm font-medium text-foreground">
            5. Account Termination &amp; Deletion
          </h2>
          <p>
            You may permanently delete your account at any time from{" "}
            <Link
              href="/account"
              className="text-foreground underline underline-offset-4 transition-colors hover:text-white"
            >
              Account Settings
            </Link>
            . Deleting your account permanently removes your profile, owned
            workspaces, projects, reports, comments, and uploaded attachments.
          </p>
        </section>

        <section className="space-y-2 py-5 last:pb-0">
          <h2 className="text-sm font-medium text-foreground">
            6. Disclaimer &amp; Limitation of Liability
          </h2>
          <p>
            Brio is provided &ldquo;as is&rdquo; without warranties of any
            kind. To the maximum extent permitted by law, Brio shall not be
            liable for indirect, incidental, or consequential damages arising
            from your use of the service.
          </p>
        </section>
      </div>
    </div>
  );
}
