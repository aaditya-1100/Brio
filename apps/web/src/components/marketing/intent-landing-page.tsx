import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ExtensionDownloadModal } from "@/components/marketing/extension-download-modal";
import {
  ComparisonTable,
  FaqSection,
  type ComparisonRow,
} from "@/components/marketing/geo-sections";
import { type FaqItem } from "@/components/seo/json-ld";

export interface WorkflowStepItem {
  step: string;
  title: string;
  description: string;
}

export interface IntentPageProps {
  eyebrow: string;
  h1: string;
  directAnswer: string;
  comparisonHeading: string;
  comparisonSubheading: string;
  comparisonHeaders: [string, string, string] | [string, string, string, string];
  comparisonRows: readonly ComparisonRow[];
  workflowHeading: string;
  workflowSteps: readonly WorkflowStepItem[];
  faqs: readonly FaqItem[];
  ctaHeading: string;
  ctaDescription: string;
}

export function IntentLandingPage({
  eyebrow,
  h1,
  directAnswer,
  comparisonHeading,
  comparisonSubheading,
  comparisonHeaders,
  comparisonRows,
  workflowHeading,
  workflowSteps,
  faqs,
  ctaHeading,
  ctaDescription,
}: IntentPageProps) {
  return (
    <div className="relative overflow-x-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-24 h-[420px] bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(94,106,210,0.16),transparent_70%)]"
      />
      <div className="relative mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <section className="mx-auto max-w-3xl text-center">
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#5E6AD2]">
            {eyebrow}
          </p>
          <h1 className="mt-2 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-5xl lg:leading-[1.08]">
            {h1}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl rounded-lg border border-border bg-card/60 px-4 py-3 text-pretty text-sm leading-relaxed text-foreground/90 sm:mt-5 sm:text-[15px]">
            {directAnswer}
          </p>

          <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:mt-8 sm:flex-row">
            <Button size="lg" className="w-full sm:w-auto" asChild>
              <Link href="/signup">
                Start free
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
            <ExtensionDownloadModal className="w-full sm:w-auto" />
          </div>
        </section>

        <ComparisonTable
          heading={comparisonHeading}
          subheading={comparisonSubheading}
          headers={comparisonHeaders}
          rows={comparisonRows}
        />

        <section className="mt-14 sm:mt-20">
          <h2 className="text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {workflowHeading}
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            {workflowSteps.map((item) => (
              <div
                key={item.step}
                className="surface-elevated rounded-xl border border-border p-5"
              >
                <div className="font-mono text-[11px] text-[#5E6AD2]">
                  Step {item.step}
                </div>
                <h3 className="mt-2 text-sm font-medium text-foreground">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        <FaqSection faqs={faqs} />

        <section className="surface-elevated mt-14 rounded-xl border border-border p-6 text-center sm:mt-20 sm:p-8">
          <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {ctaHeading}
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-[13px] leading-relaxed text-muted-foreground">
            {ctaDescription}
          </p>
          <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button size="lg" className="w-full sm:w-auto" asChild>
              <Link href="/signup">
                Create free Brio account
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
            <ExtensionDownloadModal className="w-full sm:w-auto" />
          </div>
        </section>
      </div>
    </div>
  );
}
