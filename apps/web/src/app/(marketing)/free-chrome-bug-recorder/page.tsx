import type { Metadata } from "next";

import { IntentLandingPage } from "@/components/marketing/intent-landing-page";

const TITLE =
  "Free Chrome Tab Bug Video Recorder with Console & Network Telemetry";
const DESCRIPTION =
  "Record browser tab bug videos in Chrome for free with automatic JavaScript console logs, network requests, and 1-click GitHub Issues export using Brio.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: "/free-chrome-bug-recorder",
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/free-chrome-bug-recorder",
    siteName: "Brio",
    type: "website",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: TITLE }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/og-image.png"],
  },
};

export default function FreeChromeBugRecorderPage() {
  return (
    <IntentLandingPage
      eyebrow="Tab Video + Telemetry"
      h1="Free Chrome Tab Bug Video Recorder with Console & Network Logs"
      directAnswer="Brio is a free Chrome tab video recorder built for developers who need more than a silent screen recording. When you record a bug in your active tab, Brio automatically captures JavaScript console errors and network request telemetry alongside your video and exports straight to GitHub Issues."
      comparisonHeading="Tab bug video: Brio vs generic screen recorders"
      comparisonSubheading="Why developer-focused tab recording beats Loom or OS screen capture for debugging."
      comparisonHeaders={["Capability", "Brio", "Loom / OS Screen Recorder"]}
      comparisonRows={[
        {
          feature: "Cost & recording limits",
          brio: "Free for indie devs & student teams",
          competitorA: "Free tier capped at 5-minute / 25-video limits",
        },
        {
          feature: "Console & network logs",
          brio: "Captured automatically with timestamps",
          competitorA: "Not captured",
        },
        {
          feature: "GitHub Issues export",
          brio: "1-click issue creation with report link",
          competitorA: "Manual link copy-paste",
        },
        {
          feature: "Privacy & permissions",
          brio: "On-demand activeTab capture only",
          competitorA: "Full-screen or desktop recording risk",
        },
      ]}
      workflowHeading="Record a bug video with telemetry in 3 steps"
      workflowSteps={[
        {
          step: "01",
          title: "Start tab recording",
          description:
            "Open the Brio sidepanel on the tab you want to debug and click Record Tab.",
        },
        {
          step: "02",
          title: "Reproduce the bug",
          description:
            "Walk through the failing flow while Brio records the tab video, console errors, and network requests.",
        },
        {
          step: "03",
          title: "Review & share or export",
          description:
            "Inspect the video and logs in the Brio review editor, copy a shareable link, or create a GitHub Issue.",
        },
      ]}
      faqs={[
        {
          question: "Does Brio record my whole desktop or only the active tab?",
          answer:
            "Brio uses Chrome's activeTab and tabCapture permissions on demand to record only the tab you explicitly choose, protecting your other windows and tabs.",
        },
        {
          question: "Are console and network logs synced with the video?",
          answer:
            "Yes. JavaScript console errors, console logs, and network request metadata captured during your recording are saved alongside the video in your Brio report.",
        },
        {
          question: "Can I share a recorded bug video without a GitHub repo?",
          answer:
            "Yes. Every Brio report generates a workspace link and optional revocable public share link so teammates can watch the video and inspect logs in their browser.",
        },
      ]}
      ctaHeading="Record your next bug with full debug context"
      ctaDescription="Get Brio for Chrome free—capture tab video, console logs, and network telemetry in one place."
    />
  );
}
