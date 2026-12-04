"use client";

import { useState } from "react";
import { Download, ExternalLink } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const RELEASES_URL =
  "https://github.com/aaditya-1100/Bugsnap/releases/latest";

// Toggle on once approved in Chrome Web Store; Edge Add-ons is live
export const CHROME_STORE_URL: string | null = null;
export const EDGE_STORE_URL: string =
  process.env.NEXT_PUBLIC_EDGE_STORE_URL ||
  "https://microsoftedge.microsoft.com/addons/detail/jknjdbnoegdelnjfllnpghamnkkfnoek";

const INSTALL_STEPS = [
  {
    step: "01",
    text: (
      <>
        Download &amp; unzip{" "}
        <code className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-foreground">
          bugsnap-extension-store.zip
        </code>
      </>
    ),
  },
  {
    step: "02",
    text: (
      <>
        Open{" "}
        <code className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-foreground">
          chrome://extensions
        </code>{" "}
        and enable <span className="text-foreground">Developer mode</span>
      </>
    ),
  },
  {
    step: "03",
    text: (
      <>
        Click <span className="text-foreground">Load unpacked</span> and select
        the unzipped folder
      </>
    ),
  },
];

interface ExtensionDownloadModalProps {
  label?: string;
  variant?: "default" | "outline" | "secondary" | "ghost";
  size?: "default" | "sm" | "lg";
  className?: string;
}

export function ExtensionDownloadModal({
  label = "Download extension",
  variant = "outline",
  size = "lg",
  className,
}: ExtensionDownloadModalProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant={variant}
          size={size}
          className={className ? `group ${className}` : "group"}
        >
          <Download
            className="h-3.5 w-3.5 transition-transform duration-200 ease-out group-hover:translate-y-0.5"
            aria-hidden="true"
          />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="surface-elevated max-w-md border-border bg-card text-foreground">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold tracking-tight">
            Install BugSnap Extension
          </DialogTitle>
          <DialogDescription className="text-[13px] text-muted-foreground">
            Load the unpacked Manifest V3 extension in under 60 seconds.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-1">
          <ol className="space-y-2.5">
            {INSTALL_STEPS.map((item) => (
              <li
                key={item.step}
                className="flex items-start gap-3 rounded-lg border border-border bg-background/60 px-3 py-2.5 text-[13px] text-muted-foreground"
              >
                <span className="mt-0.5 font-mono text-[11px] tabular-nums text-foreground">
                  {item.step}
                </span>
                <span className="leading-relaxed">{item.text}</span>
              </li>
            ))}
          </ol>

          <div className="flex flex-col gap-2.5 pt-1">
            {CHROME_STORE_URL ? (
              <Button size="lg" className="w-full" asChild>
                <a href={CHROME_STORE_URL} target="_blank" rel="noreferrer">
                  Install from Chrome Web Store
                  <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
                </a>
              </Button>
            ) : null}
            {EDGE_STORE_URL ? (
              <Button
                size="lg"
                variant={CHROME_STORE_URL ? "outline" : "default"}
                className="w-full"
                asChild
              >
                <a
                  href={EDGE_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Install from Edge Add-ons
                  <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
                </a>
              </Button>
            ) : null}
            <Button
              size="lg"
              variant={CHROME_STORE_URL || EDGE_STORE_URL ? "outline" : "default"}
              className="w-full"
              asChild
            >
              <a href={RELEASES_URL} target="_blank" rel="noreferrer">
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download latest release
                <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
              </a>
            </Button>
            <p className="text-center font-mono text-[11px] text-muted-foreground">
              Chrome · Brave · Arc · Edge
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
