import type { Metadata } from "next";

import { IntentLandingPage } from "@/components/marketing/intent-landing-page";

const TITLE = "Chrome Extension for 1-Click GitHub Bug Reports with Console Logs";
const DESCRIPTION =
  "Create structured GitHub Issues directly from Chrome in one click. Brio attaches annotated screenshots, tab video, console errors, and network logs automatically.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: "/github-bug-reporter",
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/github-bug-reporter",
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

export default function GithubBugReporterPage() {
  return (
    <IntentLandingPage
      eyebrow="GitHub Issues Workflow"
      h1="Chrome Extension to Create GitHub Issues from Browser Bugs"
      directAnswer="Brio is a free Chrome extension that turns browser bugs into 1-click GitHub Issues without leaving your tab. Every issue includes your annotated screenshot or tab video, JavaScript console errors, network request metadata, and AI-formatted reproduction steps."
      comparisonHeading="GitHub Issue reporting: Brio vs manual workflow"
      comparisonSubheading="Stop copying DevTools errors and dragging screenshots into GitHub markdown."
      comparisonHeaders={["Step", "With Brio", "Manual GitHub Issue"]}
      comparisonRows={[
        {
          feature: "Screenshot & PII redaction",
          brio: "Built-in snip + local canvas pixelation",
          competitorA: "OS screenshot + separate image editor",
        },
        {
          feature: "Console & network logs",
          brio: "Attached automatically on capture",
          competitorA: "Manual DevTools copy-paste",
        },
        {
          feature: "Reproduction steps",
          brio: "AI-structured draft ready to edit",
          competitorA: "Written from scratch every time",
        },
        {
          feature: "Issue creation",
          brio: "1-click export from Chrome sidepanel",
          competitorA: "Switch tabs, upload media, paste logs",
        },
      ]}
      workflowHeading="How to file a GitHub Issue from Chrome in 3 steps"
      workflowSteps={[
        {
          step: "01",
          title: "Connect GitHub once",
          description:
            "Authorize GitHub OAuth in your Brio workspace and pick your default repository.",
        },
        {
          step: "02",
          title: "Capture & redact in Chrome",
          description:
            "Snip the buggy UI or record the tab. Pixelate sensitive emails or API keys locally before upload.",
        },
        {
          step: "03",
          title: "Submit to GitHub in 1 click",
          description:
            "Toggle Brio + GitHub in the sidepanel to publish the issue with screenshot, video link, and console logs.",
        },
      ]}
      faqs={[
        {
          question: "Can Brio create GitHub Issues in private repositories?",
          answer:
            "Yes. Once you connect your GitHub account via OAuth, you can select any public or private repository you have access to when exporting a bug report.",
        },
        {
          question: "What gets included in the generated GitHub Issue?",
          answer:
            "Each GitHub Issue includes the title, AI-structured summary and reproduction steps, annotated screenshot or video report link, browser/viewport metadata, and captured console or network errors.",
        },
        {
          question: "Do I have to leave the page I am testing?",
          answer:
            "No. Everything happens inside the Brio Chrome sidepanel and editor tab, so you can file the GitHub Issue and keep testing immediately.",
        },
      ]}
      ctaHeading="Turn browser bugs into GitHub Issues in seconds"
      ctaDescription="Install Brio for Chrome and connect your GitHub repository for free."
    />
  );
}
