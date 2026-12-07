import type { Metadata } from "next";

import { IntentLandingPage } from "@/components/marketing/intent-landing-page";

const TITLE = "Brio vs Jam.dev — Free Jam.dev Alternative for GitHub Issues";
const DESCRIPTION =
  "Compare Brio and Jam.dev for developer bug reporting. Brio is a free Chrome extension and web workspace built for indie devs and student teams who want 1-click GitHub Issues without per-seat pricing.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: "/vs/jam",
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/vs/jam",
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

export default function VsJamPage() {
  return (
    <IntentLandingPage
      eyebrow="Comparison · Brio vs Jam.dev"
      h1="Brio vs Jam.dev: Free Jam.dev Alternative for GitHub Issues"
      directAnswer="Brio is a free Jam.dev alternative designed specifically for indie developers, open-source maintainers, and student teams using GitHub Issues. Unlike paid enterprise QA suites, Brio gives you annotated screenshots, tab video recording, console and network logs, and 1-click GitHub Issue export for $0."
      comparisonHeading="How does Brio compare to Jam.dev?"
      comparisonSubheading="An honest breakdown of Jam.dev's paid enterprise QA suite versus Brio's free, GitHub-native workflow."
      comparisonHeaders={["Feature", "Brio", "Jam.dev"]}
      comparisonRows={[
        {
          feature: "Pricing & team seats",
          brio: "Free ($0, no per-seat paywall)",
          competitorA: "Free tier with limits; paid plans from $14+/user/mo",
        },
        {
          feature: "Primary workflow",
          brio: "GitHub-native (1-click GitHub Issues in sidepanel)",
          competitorA: "Multi-tracker suite (Jira, Linear, Asana, Slack, etc.)",
        },
        {
          feature: "Screenshot & PII redaction",
          brio: "Annotated screenshots + local canvas pixelation",
          competitorA: "Screenshots + annotations",
        },
        {
          feature: "Tab video & telemetry",
          brio: "Active-tab video + console errors & network requests",
          competitorA: "Tab video, instant replay + console & network logs",
        },
        {
          feature: "Privacy model",
          brio: "On-demand activeTab capture only (no background replay)",
          competitorA: "Supports background instant replay buffer",
        },
      ]}
      workflowHeading="Switch from manual bug reports to Brio in 3 steps"
      workflowSteps={[
        {
          step: "01",
          title: "Capture on demand",
          description:
            "Open the Brio Chrome sidepanel to snip a screenshot, pixelate sensitive tokens locally, or record your active tab.",
        },
        {
          step: "02",
          title: "Review AI draft & logs",
          description:
            "Brio pairs your visual capture with console errors and network request metadata into a structured bug report.",
        },
        {
          step: "03",
          title: "Export to GitHub Issues",
          description:
            "Create the GitHub Issue directly from the sidepanel with one click—no tab switching or paid seat required.",
        },
      ]}
      faqs={[
        {
          question: "Is Brio really a free alternative to Jam.dev?",
          answer:
            "Yes. Brio is free for developers and student teams, with no per-seat paywall for capturing screenshots, tab video, console logs, or exporting 1-click GitHub Issues.",
        },
        {
          question: "When should I choose Jam.dev vs Brio?",
          answer:
            "Choose Jam.dev if your organization needs native Jira, Linear, or enterprise compliance integrations and background instant replay. Choose Brio if your team ships on GitHub Issues and wants a fast, free, privacy-first Chrome extension.",
        },
        {
          question: "Does Brio capture console and network logs like Jam.dev?",
          answer:
            "Yes. Brio captures JavaScript console errors, console logs, network request metadata, browser version, viewport size, and page URL whenever you capture a screenshot or tab video.",
        },
      ]}
      ctaHeading="Ready for a free GitHub-native Jam.dev alternative?"
      ctaDescription="Install the Brio Chrome extension and ship your first 1-click GitHub Issue in under 60 seconds."
    />
  );
}
