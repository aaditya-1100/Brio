"use client";

import { VideoReportInspector } from "@/components/reports/video-report-inspector";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { useParams } from "next/navigation";

import { LoadingSkeleton } from "@/components/shared/loading";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { API_BASE_URL, api } from "@/lib/api";
import type { PublicReport } from "@/lib/types";

export default function SharedReportPage() {
  const { shareToken } = useParams<{ shareToken: string }>();
  const [report, setReport] = useState<PublicReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getSharedReport(shareToken)
      .then(setReport)
      .catch(() => setReport(null))
      .finally(() => setLoading(false));
  }, [shareToken]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="mx-auto max-w-4xl p-8">
          <LoadingSkeleton rows={4} />
        </div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <Card className="surface-elevated max-w-md border-border">
          <CardContent className="p-6 text-center text-[13px] text-muted-foreground">
            This shared report link is invalid or expired.
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="glass-chrome sticky top-0 z-30 border-b border-border">
        <div className="mx-auto flex h-12 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 text-[13px] font-semibold tracking-tight text-foreground"
          >
            <Logo size={22} />
            <span className="font-mono text-[11px] font-normal text-muted-foreground">
              / shared report
            </span>
          </Link>
          <div className="flex items-center gap-1.5">
            <Badge variant="secondary" className="capitalize">
              {report.severity}
            </Badge>
            <Badge variant="outline" className="capitalize">
              {report.status.replace("_", " ")}
            </Badge>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6">
        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {report.title}
        </h1>

        {report.media_type === "video" && report.video_url ? (
          <VideoReportInspector
            videoUrl={report.video_url}
            posterUrl={report.poster_url}
            durationMs={report.duration_ms}
            telemetry={report.telemetry}
            description={report.description}
            pageUrl={report.page_url}
            browserInfo={report.browser_info}
            viewportInfo={report.viewport_info}
          />
        ) : (
          report.attachments.map((att) => {
          const src = att.signed_url.startsWith("http")
            ? att.signed_url
            : `${API_BASE_URL}${att.signed_url}`;
          return (
            <Card key={att.id} className="surface-elevated overflow-hidden">
              <CardContent className="p-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt="Bug report screenshot"
                  className="max-h-[480px] w-full rounded bg-background object-contain"
                />
              </CardContent>
            </Card>
          );
        })
        )}

        <Card className="surface-elevated">
          <CardHeader className="pb-3">
            <CardTitle>Report Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-[13px] leading-relaxed text-foreground/90">
            {report.description ? (
              <div>
                <div className="text-[11px] font-medium text-muted-foreground">
                  Description
                </div>
                <p className="mt-1 whitespace-pre-wrap">{report.description}</p>
              </div>
            ) : null}
            {report.observed_behavior ? (
              <div>
                <div className="text-[11px] font-medium text-muted-foreground">
                  Observed
                </div>
                <p className="mt-1 whitespace-pre-wrap">
                  {report.observed_behavior}
                </p>
              </div>
            ) : null}
            {report.expected_behavior ? (
              <div>
                <div className="text-[11px] font-medium text-muted-foreground">
                  Expected
                </div>
                <p className="mt-1 whitespace-pre-wrap">
                  {report.expected_behavior}
                </p>
              </div>
            ) : null}
            {report.reproduction_steps ? (
              <div>
                <div className="text-[11px] font-medium text-muted-foreground">
                  Reproduction Steps
                </div>
                <p className="mt-1 whitespace-pre-wrap">
                  {report.reproduction_steps}
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </main>

      <footer className="mx-auto max-w-4xl px-4 pb-10 pt-2 sm:px-6">
        <div className="border-t border-border pt-4 text-center">
          <a
            href="https://bugsnap-flow.vercel.app"
            target="_blank"
            rel="noreferrer"
            className="text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Captured with BugSnap →
          </a>
        </div>
      </footer>
    </div>
  );
}
