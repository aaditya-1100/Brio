import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  EyeOff,
  Github,
  Link2,
  Lock,
  MousePointerClick,
  ScanText,
  ShieldCheck,
  Terminal,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { ExtensionDownloadModal } from "@/components/marketing/extension-download-modal";
import {
  ComparisonTable,
  FaqSection,
  type ComparisonRow,
} from "@/components/marketing/geo-sections";
import { JsonLd, type FaqItem } from "@/components/seo/json-ld";

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://brio-flow.vercel.app"
).replace(/\/$/, "");

const GITHUB_REPO_URL = "https://github.com/aaditya-1100/Brio";

const SOFTWARE_APP_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Brio",
  alternateName: [
    "Brio Bug Reporter",
    "Brio Visual Bug Reporter",
    "Brio — Visual Bug Reporter & 1-Click GitHub Issue Creator",
  ],
  applicationCategory: "DeveloperApplication",
  operatingSystem: "Chrome, Web",
  softwareVersion: "0.1.0",
  url: SITE_URL,
  downloadUrl: `${GITHUB_REPO_URL}/releases/latest`,
  screenshot: `${SITE_URL}/og-image.png`,
  description:
    "Brio bug reporter is a free Chrome extension for GitHub bug reporting. Capture visual bugs to GitHub Issues with annotated screenshots, browser tab video, console logs, and network telemetry.",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  featureList: [
    "Annotated full-tab and region screenshots",
    "Client-side PII redaction and pixelation before upload",
    "Browser tab video recording with synchronized console and network telemetry",
    "AI-structured bug report generation",
    "1-click GitHub Issue creation directly from the Chrome sidepanel",
    "Workspace, project, and revocable public share links",
  ],
  sameAs: [GITHUB_REPO_URL],
};

const ORGANIZATION_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Brio",
  alternateName: "Brio Bug Reporter",
  url: SITE_URL,
  logo: `${SITE_URL}/icon-512.png`,
  sameAs: [GITHUB_REPO_URL],
};

const WEBSITE_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Brio — Visual Bug Reporter & 1-Click GitHub Issue Creator",
  alternateName: "Brio Bug Reporter",
  url: SITE_URL,
};

const HOMEPAGE_COMPARISON_ROWS: ComparisonRow[] = [
  {
    feature: "Price & free tier",
    brio: "Free ($0, no per-seat paywall)",
    competitorA: "Limited free tier; paid plans from $14+/user/mo",
    competitorB: "Loom free tier capped at 5 min / 25 videos",
  },
  {
    feature: "1-click GitHub Issues",
    brio: "Native in Chrome sidepanel",
    competitorA: "Requires workspace sync / paid tier for full flow",
    competitorB: "Manual copy-paste into GitHub",
  },
  {
    feature: "Console & network telemetry",
    brio: "Automatic errors, console logs & network requests",
    competitorA: "Automatic console & network logs",
    competitorB: "None (video/image only)",
  },
  {
    feature: "Screenshot & video capture",
    brio: "Annotated screenshots + tab video + local redaction",
    competitorA: "Screenshots, tab video & instant replay",
    competitorB: "Video + separate OS screenshot tool",
  },
  {
    feature: "Setup time",
    brio: "Under 60 seconds (Chrome + GitHub OAuth)",
    competitorA: "2–5 minutes + team seat onboarding",
    competitorB: "Multiple tools to stitch together",
  },
];

const HOMEPAGE_FAQS: FaqItem[] = [
  {
    question: "How much does Brio cost?",
    answer:
      "Brio is free to use for individual developers, indie teams, and student projects, with no per-seat paywall for capturing screenshots, tab video, console logs, or exporting 1-click GitHub Issues.",
  },
  {
    question: "How do I install the Brio Chrome extension?",
    answer:
      "Click Download extension on the homepage, unzip the release archive, open chrome://extensions with Developer mode enabled, and click Load unpacked to add Brio to Chrome, Brave, or Arc in under 60 seconds.",
  },
  {
    question: "What debug telemetry does Brio capture automatically?",
    answer:
      "When you trigger a screenshot or tab recording, Brio attaches JavaScript console errors, console logs, network request metadata, viewport dimensions, browser version, and page URL alongside your media.",
  },
  {
    question: "How does 1-click GitHub Issues export work?",
    answer:
      "Connect your GitHub account once via OAuth in your Brio workspace. After capturing a bug in the Chrome sidepanel, toggle GitHub export, pick your repository, and Brio creates a formatted GitHub Issue with your screenshot, video link, reproduction steps, and logs.",
  },
  {
    question: "How does Brio protect sensitive user data?",
    answer:
      "Brio captures only on explicit user action via activeTab permissions, never runs silent background session replay, and lets you pixelate emails, API keys, or tokens locally in your browser canvas before anything is uploaded.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    icon: EyeOff,
    title: "Capture & Redact",
    description:
      "Snip any region or capture the full viewport in Chrome. Draw crisp arrows and pixelate emails, keys, or PII locally before upload.",
    meta: "Canvas pixelation baked locally",
  },
  {
    step: "02",
    icon: ScanText,
    title: "AI Report in Sidepanel",
    description:
      "Generate a structured, editable bug report from your screenshot and console errors without leaving the tab you're testing.",
    meta: "Structured draft in seconds",
  },
  {
    step: "03",
    icon: Github,
    title: "Create GitHub Issue Directly",
    description:
      "Open the GitHub Issue straight from the Chrome extension—no tab switching. Use the web dashboard for history, team triage, and share links.",
    meta: "Direct extension sync + web triage",
  },
];

const PRIVACY_PILLARS = [
  {
    icon: Lock,
    title: "Client-side redaction",
    description:
      "Sensitive regions are pixelated in your browser canvas before bytes ever leave your machine.",
  },
  {
    icon: ShieldCheck,
    title: "No silent session replay",
    description:
      "Capture runs only when you trigger it. Never collects background cookies, passwords, or localStorage.",
  },
  {
    icon: Link2,
    title: "Least-privilege permissions",
    description:
      "On-demand active-tab capture and scoped workspace share links you can revoke or expire anytime.",
  },
];

export default function LandingPage() {
  return (
    <div className="relative overflow-x-hidden">
      <JsonLd data={SOFTWARE_APP_SCHEMA} />
      <JsonLd data={ORGANIZATION_SCHEMA} />
      <JsonLd data={WEBSITE_SCHEMA} />
      {/* Subtle Linear-style indigo top atmospheric glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-24 h-[520px] bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(94,106,210,0.18),transparent_70%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#5E6AD2]/40 to-transparent"
      />

      <div className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-20 lg:px-8">
        {/* Hero */}
        <section className="mx-auto max-w-3xl text-center">
          <p className="mb-3 font-mono text-[11px] uppercase tracking-wider text-[#5E6AD2]">
            Brio Bug Reporter · Chrome Extension for GitHub Bug Reporting
          </p>
          <h1 className="text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-6xl lg:leading-[1.06]">
            Capture visual bugs to GitHub Issues in one click.
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-pretty text-sm leading-relaxed text-muted-foreground sm:mt-5 sm:text-base">
            Brio is a free visual bug reporter and Chrome extension for GitHub
            bug reporting. Snip annotated screenshots, record tab video, and
            attach console and network logs directly to GitHub Issues—built for
            indie developers, small teams, and student builders.
          </p>

          <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:mt-8 sm:flex-row">
            <Button
              size="lg"
              className="group w-full cursor-pointer transition-all duration-200 ease-out hover:-translate-y-0.5 hover:bg-zinc-200 hover:shadow-[0_0_24px_rgba(255,255,255,0.18)] active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-auto"
              asChild
            >
              <Link href="/signup">
                Start free
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform duration-200 ease-out group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>
            </Button>
            <ExtensionDownloadModal className="w-full cursor-pointer transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-white/40 hover:bg-white/[0.06] hover:text-white active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-auto" />
          </div>
          <p className="mt-3 font-mono text-[11px] text-muted-foreground">
            Chrome · Brave · Arc · Edge
          </p>
        </section>

        {/* Product Preview Frame */}
        <section aria-label="Brio product preview" className="mt-10 sm:mt-16">
          <div className="surface-elevated overflow-hidden rounded-xl border border-border transition-colors duration-300 hover:border-white/[0.16]">
            {/* Window Chrome */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-background/80 px-4 py-2.5">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
              </div>

              <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                <span>brio-flow.vercel.app</span>
                <span className="text-white/20">/</span>
                <span>reports</span>
                <span className="text-white/20">/</span>
                <span className="text-foreground">BR-104</span>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-400">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                />
                <span>GitHub #42 synced</span>
              </div>
            </div>

            {/* Split Workspace Preview */}
            <div className="grid divide-y divide-border lg:grid-cols-12 lg:divide-x lg:divide-y-0">
              {/* Left: Annotated & Redacted Screenshot Canvas */}
              <div className="flex flex-col justify-between bg-background/60 p-4 sm:p-5 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                    <span>viewport 1440×900</span>
                    <span className="text-white/20">·</span>
                    <span>Chrome 130</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded border border-border bg-secondary px-2 py-0.5 font-mono text-[10px] text-foreground">
                      <EyeOff className="h-3 w-3 text-[#5E6AD2]" aria-hidden="true" />
                      2 redactions baked
                    </span>
                    <span className="inline-flex items-center gap-1 rounded border border-border bg-secondary px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                      <MousePointerClick className="h-3 w-3" aria-hidden="true" />
                      1 annotation
                    </span>
                  </div>
                </div>

                {/* Mocked Captured UI Surface */}
                <div className="relative my-4 rounded-lg border border-border bg-card p-5">
                  <div className="flex items-center justify-between border-b border-border pb-3">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-20 rounded bg-white/10" />
                      <span className="h-2.5 w-12 rounded bg-white/5" />
                    </div>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      /checkout
                    </span>
                  </div>

                  <div className="mt-4 space-y-3">
                    {/* Redacted PII Row */}
                    <div className="flex items-center justify-between rounded-md border border-border bg-background/70 px-3 py-2 transition-colors duration-150 hover:border-white/[0.15] hover:bg-white/[0.02]">
                      <span className="text-[11px] text-muted-foreground">
                        Customer
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          aria-label="Redacted email"
                          className="inline-block h-3.5 w-32 rounded-sm bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.16)_0px,rgba(255,255,255,0.16)_4px,rgba(255,255,255,0.05)_4px,rgba(255,255,255,0.05)_8px)]"
                        />
                        <span className="font-mono text-[10px] text-muted-foreground">
                          pixelated
                        </span>
                      </div>
                    </div>

                    {/* Redacted Payment Row */}
                    <div className="flex items-center justify-between rounded-md border border-border bg-background/70 px-3 py-2 transition-colors duration-150 hover:border-white/[0.15] hover:bg-white/[0.02]">
                      <span className="text-[11px] text-muted-foreground">
                        Token
                      </span>
                      <span
                        aria-label="Redacted token"
                        className="inline-block h-3.5 w-24 rounded-sm bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.16)_0px,rgba(255,255,255,0.16)_4px,rgba(255,255,255,0.05)_4px,rgba(255,255,255,0.05)_8px)]"
                      />
                    </div>

                    {/* Annotated Faulty Control */}
                    <div className="relative pt-1">
                      <div className="inline-flex items-center gap-2 rounded-md border border-[#5E6AD2] bg-[#5E6AD2]/15 px-3 py-1.5 text-xs font-medium text-foreground shadow-[0_0_0_3px_rgba(94,106,210,0.12)] transition-all duration-150 hover:border-white/[0.25] hover:bg-[#5E6AD2]/25">
                        <span>Complete Checkout</span>
                        <span className="rounded bg-[#5E6AD2] px-1.5 py-0.5 font-mono text-[10px] text-white">
                          unresponsive
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Console Error Strip */}
                <div className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 font-mono text-[11px] text-muted-foreground transition-colors duration-150 hover:border-white/[0.15] hover:bg-white/[0.02]">
                  <Terminal
                    className="h-3.5 w-3.5 shrink-0 text-amber-400"
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    TypeError: Cannot read properties of undefined at{" "}
                    <span className="text-foreground">checkout.ts:42</span>
                  </span>
                </div>
              </div>

              {/* Right: AI-Structured Draft & Export */}
              <div className="flex flex-col justify-between bg-card p-4 sm:p-5 lg:col-span-5">
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-border pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-medium text-foreground">
                        AI-Structured Draft
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded border border-border bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground">
                      <CheckCircle2
                        className="h-3 w-3 text-emerald-400"
                        aria-hidden="true"
                      />
                      Reviewed
                    </span>
                  </div>

                  <div className="space-y-3 text-[13px]">
                    <div>
                      <div className="text-[11px] font-medium text-muted-foreground">
                        Observed behavior
                      </div>
                      <p className="mt-1 leading-relaxed text-foreground">
                        Clicking &ldquo;Complete Checkout&rdquo; throws an
                        uncaught TypeError and leaves the submit button stuck in
                        a disabled state.
                      </p>
                    </div>

                    <div>
                      <div className="text-[11px] font-medium text-muted-foreground">
                        Steps to reproduce
                      </div>
                      <ol className="mt-1 list-decimal space-y-1 pl-4 text-xs text-muted-foreground">
                        <li>Navigate to /checkout with an active cart</li>
                        <li>Click Complete Checkout on Chrome 130</li>
                      </ol>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px] tabular-nums">
                      <div className="rounded-md border border-border bg-background/60 px-2.5 py-1.5 transition-colors duration-150 hover:border-white/[0.15] hover:bg-white/[0.02]">
                        <div className="text-[10px] text-muted-foreground">
                          Severity
                        </div>
                        <div className="mt-0.5 text-amber-400">High</div>
                      </div>
                      <div className="rounded-md border border-border bg-background/60 px-2.5 py-1.5 transition-colors duration-150 hover:border-white/[0.15] hover:bg-white/[0.02]">
                        <div className="text-[10px] text-muted-foreground">
                          Share link
                        </div>
                        <div className="mt-0.5 text-foreground">Active</div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between rounded-md border border-border bg-secondary/80 px-3 py-2 text-xs sheen-top transition-colors duration-150 hover:border-white/[0.15] hover:bg-white/[0.04]">
                  <div className="flex items-center gap-2 text-foreground">
                    <Github className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="font-medium">Issue #42 created</span>
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    app/issues/42
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3-Step Workflow Bento */}
        <section id="workflow" className="mt-14 sm:mt-24">
          <div className="mb-6 flex flex-col justify-between gap-2 sm:mb-8 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                How do I capture browser bugs with console and network logs for
                GitHub Issues?
              </h2>
              <p className="mt-1.5 max-w-2xl text-[14px] text-muted-foreground">
                No background session replay tax. No tab-switching overhead.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="group relative overflow-hidden surface-elevated flex flex-col justify-between rounded-xl border border-border p-5 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-white/[0.16] hover:bg-[#13151A] hover:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.65)]"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_at_top,rgba(94,106,210,0.12),transparent_70%)] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                  />
                  <div className="relative">
                    <div className="mb-4 flex items-center justify-between">
                      <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-secondary text-foreground sheen-top transition-colors duration-200 group-hover:border-[#5E6AD2]/40 group-hover:bg-[#5E6AD2]/10 group-hover:text-white">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-muted-foreground transition-colors duration-200 group-hover:text-foreground">
                        {item.step}
                      </span>
                    </div>
                    <h3 className="text-sm font-medium text-foreground">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                  <div className="relative mt-5 border-t border-border pt-3 font-mono text-[11px] text-muted-foreground transition-colors duration-200 group-hover:text-foreground/80">
                    {item.meta}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Privacy-First Callout Strip */}
        <section id="security" className="mt-12 sm:mt-20">
          <div className="surface-elevated overflow-hidden rounded-xl border border-border transition-colors duration-300 hover:border-white/[0.16]">
            <div className="grid grid-cols-1 divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0">
              {PRIVACY_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.title}
                    className="group p-5 transition-colors duration-200 hover:bg-white/[0.025]"
                  >
                    <div className="mb-2.5 flex items-center gap-2">
                      <Icon
                        className="h-4 w-4 text-[#5E6AD2] transition-colors duration-200 group-hover:text-[#F7F8F8]"
                        aria-hidden="true"
                      />
                      <h3 className="text-[13px] font-medium text-foreground">
                        {pillar.title}
                      </h3>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {pillar.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Structured Comparison Table */}
        <ComparisonTable
          heading="Why choose Brio over paid QA suites for indie devs and student teams?"
          subheading="Compare Brio against Jam.dev and manual Loom + screenshot workflows across cost, GitHub integration, and telemetry."
          headers={[
            "Capability",
            "Brio",
            "Jam.dev",
            "Loom + Manual Screenshots",
          ]}
          rows={HOMEPAGE_COMPARISON_ROWS}
        />

        {/* Visible FAQ Section + FAQPage JSON-LD */}
        <FaqSection faqs={HOMEPAGE_FAQS} />

        {/* Internal Links to Intent Guides */}
        <section aria-label="Explore Brio workflows" className="mt-12 sm:mt-16">
          <div className="grid gap-3 sm:grid-cols-3">
            <Link
              href="/vs/jam"
              className="surface-elevated group rounded-xl border border-border p-4 transition-colors hover:border-white/[0.16]"
            >
              <div className="text-[13px] font-medium text-foreground group-hover:text-white">
                Brio vs Jam.dev →
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Free GitHub-native alternative to paid QA suites.
              </p>
            </Link>
            <Link
              href="/github-bug-reporter"
              className="surface-elevated group rounded-xl border border-border p-4 transition-colors hover:border-white/[0.16]"
            >
              <div className="text-[13px] font-medium text-foreground group-hover:text-white">
                GitHub Bug Reporter →
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Create GitHub Issues from Chrome with console logs.
              </p>
            </Link>
            <Link
              href="/free-chrome-bug-recorder"
              className="surface-elevated group rounded-xl border border-border p-4 transition-colors hover:border-white/[0.16]"
            >
              <div className="text-[13px] font-medium text-foreground group-hover:text-white">
                Free Chrome Bug Recorder →
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Record tab video with console &amp; network telemetry.
              </p>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
