import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service — BugSnap",
  description: "Terms of Service governing your use of BugSnap.",
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <div className="mb-10 space-y-2 border-b border-[#2f3336] pb-8">
        <p className="text-xs font-medium uppercase tracking-wider text-[#71767b]">
          Legal
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-white">
          Terms of Service
        </h1>
        <p className="text-sm text-[#71767b]">
          Effective date: November 28, 2026 &middot; Version 2026-11-28
        </p>
      </div>

      <div className="space-y-8 text-sm leading-relaxed text-[#e7e9ea]/90">
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">
            1. Acceptance of Terms
          </h2>
          <p>
            By creating a BugSnap account or using the BugSnap web application,
            API, or Chrome extension, you agree to be bound by these Terms of
            Service and our{" "}
            <Link
              href="/privacy"
              className="text-white underline underline-offset-4 hover:text-zinc-300"
            >
              Privacy Policy
            </Link>
            . If you do not agree, do not create an account or use the service.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">
            2. Accounts &amp; Security
          </h2>
          <p>
            You are responsible for maintaining the confidentiality of your
            account credentials and for all activity under your account. You
            must provide accurate registration information and notify us
            promptly if you suspect unauthorized access.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">
            3. Workspaces &amp; User Content
          </h2>
          <p>
            You retain ownership of the bug reports, screenshots, annotations,
            comments, and metadata you upload to BugSnap. You grant BugSnap a
            limited license to host, process, and display that content solely to
            provide and improve the service (including optional AI-assisted
            report structuring and GitHub issue export when initiated by you).
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">
            4. Acceptable Use
          </h2>
          <p>
            You agree not to upload malicious payloads, attempt unauthorized
            access to other workspaces, bypass rate limits, or use BugSnap to
            store or distribute unlawful content or unredacted sensitive
            credentials belonging to third parties without authorization.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">
            5. Account Termination &amp; Deletion
          </h2>
          <p>
            You may permanently delete your account at any time from{" "}
            <Link
              href="/account"
              className="text-white underline underline-offset-4 hover:text-zinc-300"
            >
              Account Settings
            </Link>
            . Deleting your account permanently removes your profile, owned
            workspaces, projects, reports, comments, and uploaded attachments.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">
            6. Disclaimer &amp; Limitation of Liability
          </h2>
          <p>
            BugSnap is provided &ldquo;as is&rdquo; without warranties of any
            kind. To the maximum extent permitted by law, BugSnap shall not be
            liable for indirect, incidental, or consequential damages arising
            from your use of the service.
          </p>
        </section>
      </div>
    </div>
  );
}
