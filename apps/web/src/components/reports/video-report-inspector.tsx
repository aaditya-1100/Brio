"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Maximize2,
  Pause,
  Play,
  Terminal,
  Globe,
  MousePointerClick,
} from "lucide-react";
import type { TelemetryData } from "@/lib/types";

interface VideoReportInspectorProps {
  videoUrl: string;
  posterUrl?: string | null;
  durationMs?: number | null;
  telemetry?: TelemetryData | null;
  description?: string | null;
  pageUrl?: string | null;
  browserInfo?: Record<string, unknown>;
  viewportInfo?: Record<string, unknown>;
}

function fmtTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function VideoReportInspector({
  videoUrl,
  posterUrl,
  durationMs,
  telemetry,
  description,
  pageUrl,
  browserInfo,
  viewportInfo,
}: VideoReportInspectorProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState((durationMs || 0) / 1000);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);
  const [videoError, setVideoError] = useState<string | null>(null);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration((durationMs || 0) / 1000);
    setVideoError(null);
  }, [videoUrl, durationMs]);

  const effectiveDuration =
    Number.isFinite(duration) && duration > 0
      ? duration
      : durationMs && durationMs > 0
        ? durationMs / 1000
        : 0;

  const [activeTab, setActiveTab] = useState<"console" | "network" | "steps">("console");
  const [consoleFilter, setConsoleFilter] = useState<"all" | "errors" | "warnings">("all");
  const [networkFilter, setNetworkFilter] = useState<"all" | "failed">("all");

  const consoleLogs = useMemo(() => telemetry?.console ?? [], [telemetry]);
  const networkLogs = useMemo(() => telemetry?.network ?? [], [telemetry]);
  const actions = useMemo(() => telemetry?.actions ?? [], [telemetry]);
  const env = telemetry?.env ?? {};

  const errorCount = useMemo(
    () =>
      consoleLogs.filter((c) =>
        ["error", "pageerror", "unhandledrejection"].includes(c.level)
      ).length,
    [consoleLogs]
  );

  const failedNetworkCount = useMemo(
    () => networkLogs.filter((n) => n.failed || n.status === 0 || n.status >= 400).length,
    [networkLogs]
  );

  const errorMarkers = useMemo(() => {
    if (!effectiveDuration || effectiveDuration <= 0) return [];
    const points: number[] = [];
    for (const c of consoleLogs) {
      if (["error", "pageerror", "unhandledrejection"].includes(c.level)) {
        points.push((c.tMs || 0) / 1000);
      }
    }
    for (const n of networkLogs) {
      if (n.failed || n.status === 0 || n.status >= 400) {
        points.push((n.tMs || 0) / 1000);
      }
    }
    return points
      .map((sec) => Math.min(100, Math.max(0, (sec / effectiveDuration) * 100)))
      .slice(0, 60);
  }, [consoleLogs, networkLogs, effectiveDuration]);

  const filteredConsole = useMemo(() => {
    if (consoleFilter === "errors") {
      return consoleLogs.filter((c) =>
        ["error", "pageerror", "unhandledrejection"].includes(c.level)
      );
    }
    if (consoleFilter === "warnings") {
      return consoleLogs.filter((c) => c.level === "warn");
    }
    return consoleLogs;
  }, [consoleLogs, consoleFilter]);

  const filteredNetwork = useMemo(() => {
    if (networkFilter === "failed") {
      return networkLogs.filter((n) => n.failed || n.status === 0 || n.status >= 400);
    }
    return networkLogs;
  }, [networkLogs, networkFilter]);

  const playVideo = () => {
    const v = videoRef.current;
    if (!v) return;
    setVideoError(null);
    if (v.ended) {
      v.currentTime = 0;
      setCurrentTime(0);
    }
    v.play().catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : "Playback failed";
      setVideoError(`Unable to play video: ${msg}`);
      setIsPlaying(false);
    });
  };

  const seekTo = (tMs: number) => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(tMs)) return;
    const target = Math.max(0, tMs / 1000);
    const clamped = effectiveDuration > 0 ? Math.min(target, effectiveDuration) : target;
    if (v.readyState >= 1) {
      v.currentTime = clamped;
    }
    setCurrentTime(clamped);
    if (v.paused) {
      playVideo();
    }
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      playVideo();
    } else {
      v.pause();
    }
  };

  const cycleSpeed = () => {
    const next: 1 | 1.5 | 2 = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(next);
    if (videoRef.current) {
      videoRef.current.playbackRate = next;
    }
  };

  const currentMs = currentTime * 1000;
  const activeConsoleIdx = useMemo(() => {
    let idx = -1;
    filteredConsole.forEach((c, i) => {
      if ((c.tMs || 0) <= currentMs) idx = i;
    });
    return idx;
  }, [filteredConsole, currentMs]);

  const activeNetworkIdx = useMemo(() => {
    let idx = -1;
    filteredNetwork.forEach((n, i) => {
      if ((n.tMs || 0) <= currentMs) idx = i;
    });
    return idx;
  }, [filteredNetwork, currentMs]);

  const activeActionIdx = useMemo(() => {
    let idx = -1;
    actions.forEach((a, i) => {
      if ((a.tMs || 0) <= currentMs) idx = i;
    });
    return idx;
  }, [actions, currentMs]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left - Video Player & Description */}
      <div className="space-y-4 lg:col-span-6 xl:col-span-7">
        <div className="surface-elevated overflow-hidden rounded-xl border border-border bg-card">
          <div className="relative bg-black">
            <video
              ref={videoRef}
              src={videoUrl}
              poster={posterUrl || undefined}
              playsInline
              preload="auto"
              onClick={togglePlay}
              onPlay={() => {
                setVideoError(null);
                setIsPlaying(true);
              }}
              onPause={() => setIsPlaying(false)}
              onEnded={() => setIsPlaying(false)}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                const d = v.duration;
                if (Number.isFinite(d) && d > 0) {
                  setDuration(d);
                } else if (v.seekable.length > 0) {
                  const sEnd = v.seekable.end(v.seekable.length - 1);
                  if (Number.isFinite(sEnd) && sEnd > 0) setDuration(sEnd);
                }
              }}
              onDurationChange={(e) => {
                const v = e.currentTarget;
                const d = v.duration;
                if (Number.isFinite(d) && d > 0) {
                  setDuration(d);
                } else if (v.seekable.length > 0) {
                  const sEnd = v.seekable.end(v.seekable.length - 1);
                  if (Number.isFinite(sEnd) && sEnd > 0) setDuration(sEnd);
                }
              }}
              onTimeUpdate={(e) => {
                const t = e.currentTarget.currentTime;
                if (Number.isFinite(t)) setCurrentTime(t);
              }}
              onError={(e) => {
                const mediaErr = e.currentTarget.error;
                const code = mediaErr?.code ?? "unknown";
                const message = mediaErr?.message || "Failed to load or decode video stream.";
                setVideoError(`Video error (code ${code}): ${message}`);
                setIsPlaying(false);
              }}
              className="max-h-[540px] w-full cursor-pointer object-contain"
            />
          </div>

          {videoError ? (
            <div className="border-t border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-400">
              {videoError}
            </div>
          ) : null}

          {/* Custom Controls Bar */}
          <div className="space-y-2 border-t border-border bg-card px-4 py-3">
            <div className="relative flex h-4 items-center">
              <input
                type="range"
                min={0}
                max={effectiveDuration > 0 ? effectiveDuration : Math.max(currentTime, 1)}
                step={0.05}
                value={Math.min(
                  currentTime,
                  effectiveDuration > 0 ? effectiveDuration : Math.max(currentTime, 1)
                )}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  const clamped =
                    effectiveDuration > 0
                      ? Math.min(Math.max(0, val), effectiveDuration)
                      : Math.max(0, val);
                  if (videoRef.current && videoRef.current.readyState >= 1) {
                    videoRef.current.currentTime = clamped;
                  }
                  setCurrentTime(clamped);
                }}
                className="z-10 h-1.5 w-full cursor-pointer accent-[#5E6AD2]"
                aria-label="Seek video"
              />
              {errorMarkers.map((pct, idx) => (
                <span
                  key={idx}
                  style={{ left: `${pct}%` }}
                  className="pointer-events-none absolute top-1/2 h-2.5 w-1 -translate-y-1/2 rounded-full bg-red-500/90"
                  title="Error occurred near this timestamp"
                />
              ))}
            </div>

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-secondary text-foreground hover:bg-secondary/80"
                  aria-label={isPlaying ? "Pause" : "Play"}
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <span className="font-mono tabular-nums text-foreground">
                  {fmtTime(currentTime)} / {fmtTime(effectiveDuration)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={cycleSpeed}
                  className="rounded-md border border-border bg-secondary px-2 py-1 font-mono text-[11px] font-medium text-foreground hover:bg-secondary/80"
                >
                  {playbackRate}x
                </button>
                <button
                  type="button"
                  onClick={() => videoRef.current?.requestFullscreen?.()}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-secondary text-foreground hover:bg-secondary/80"
                  aria-label="Fullscreen"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {description ? (
          <div className="surface-elevated rounded-xl border border-border bg-card p-4">
            <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Description
            </h3>
            <p className="whitespace-pre-wrap text-sm text-foreground">{description}</p>
          </div>
        ) : null}
      </div>

      {/* Right - Synced DevTools Inspector */}
      <div className="surface-elevated flex h-[580px] flex-col overflow-hidden rounded-xl border border-border bg-card lg:col-span-6 xl:col-span-5">
        <div className="flex gap-1 border-b border-border bg-secondary/40 p-1">
          <button
            type="button"
            onClick={() => setActiveTab("console")}
            className={`flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-md px-1.5 py-1.5 text-[11px] font-medium transition-colors ${
              activeTab === "console"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Terminal className="h-3 w-3 shrink-0" />
            <span>Console</span>
            {errorCount > 0 ? (
              <span className="rounded-full bg-red-500/20 px-1 py-0 text-[10px] font-semibold text-red-400">
                {errorCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("network")}
            className={`flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-md px-1.5 py-1.5 text-[11px] font-medium transition-colors ${
              activeTab === "network"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Globe className="h-3 w-3 shrink-0" />
            <span>Network</span>
            {failedNetworkCount > 0 ? (
              <span className="rounded-full bg-red-500/20 px-1 py-0 text-[10px] font-semibold text-red-400">
                {failedNetworkCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("steps")}
            className={`flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-md px-1.5 py-1.5 text-[11px] font-medium transition-colors ${
              activeTab === "steps"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <MousePointerClick className="h-3 w-3 shrink-0" />
            <span>Steps &amp; Info</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-3">
          {activeTab === "console" ? (
            <div className="space-y-2">
              <div className="flex gap-1.5 pb-1">
                {(["all", "errors", "warnings"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setConsoleFilter(f)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] capitalize ${
                      consoleFilter === f
                        ? "bg-[#5E6AD2] text-white"
                        : "bg-secondary text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              {filteredConsole.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No console entries captured.
                </p>
              ) : (
                filteredConsole.map((entry, idx) => {
                  const isErr = ["error", "pageerror", "unhandledrejection"].includes(entry.level);
                  const isWarn = entry.level === "warn";
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => seekTo(entry.tMs || 0)}
                      className={`flex w-full items-start gap-2 rounded-md border p-2 text-left font-mono text-[11px] transition-colors ${
                        idx === activeConsoleIdx
                          ? "border-[#5E6AD2]/60 bg-[#5E6AD2]/10"
                          : isErr
                            ? "border-red-500/25 bg-red-500/5 hover:bg-red-500/10"
                            : isWarn
                              ? "border-amber-500/25 bg-amber-500/5 hover:bg-amber-500/10"
                              : "border-border bg-secondary/30 hover:bg-secondary/60"
                      }`}
                    >
                      <span className="shrink-0 text-[#5E6AD2] tabular-nums">
                        {fmtTime((entry.tMs || 0) / 1000)}
                      </span>
                      <span
                        className={`break-all ${
                          isErr ? "text-red-300" : isWarn ? "text-amber-300" : "text-foreground"
                        }`}
                      >
                        {entry.message}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          ) : null}

          {activeTab === "network" ? (
            <div className="space-y-2">
              <div className="flex gap-1.5 pb-1">
                {(["all", "failed"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setNetworkFilter(f)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] capitalize ${
                      networkFilter === f
                        ? "bg-[#5E6AD2] text-white"
                        : "bg-secondary text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              {filteredNetwork.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No network requests captured.
                </p>
              ) : (
                filteredNetwork.map((req, idx) => {
                  const isFailed = req.failed || req.status === 0 || req.status >= 400;
                  const is2xx = req.status >= 200 && req.status < 300;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => seekTo(req.tMs || 0)}
                      className={`flex w-full flex-col gap-1 rounded-md border p-2 text-left text-[11px] transition-colors ${
                        idx === activeNetworkIdx
                          ? "border-[#5E6AD2]/60 bg-[#5E6AD2]/10"
                          : "border-border bg-secondary/30 hover:bg-secondary/60"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-foreground">
                            {req.method}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                              isFailed
                                ? "bg-red-500/20 text-red-400"
                                : is2xx
                                  ? "bg-emerald-500/20 text-emerald-400"
                                  : "bg-secondary text-muted-foreground"
                            }`}
                          >
                            {req.status || "ERR"}
                          </span>
                          {req.durationMs !== undefined ? (
                            <span className="text-muted-foreground">{req.durationMs}ms</span>
                          ) : null}
                        </div>
                        <span className="font-mono text-[#5E6AD2] tabular-nums">
                          {fmtTime((req.tMs || 0) / 1000)}
                        </span>
                      </div>
                      <span className="truncate font-mono text-[11px] text-muted-foreground">
                        {req.url}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          ) : null}

          {activeTab === "steps" ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-border bg-secondary/40 p-3 text-xs">
                <div className="mb-1.5 font-medium text-foreground">Environment</div>
                <div className="space-y-1 text-[11px] text-muted-foreground">
                  <div>
                    <span className="text-foreground">URL:</span>{" "}
                    {String(env.url || pageUrl || "N/A")}
                  </div>
                  <div>
                    <span className="text-foreground">Browser:</span>{" "}
                    {String(env.browser || browserInfo?.name || "Unknown")}
                  </div>
                  <div>
                    <span className="text-foreground">OS:</span>{" "}
                    {String(env.os || browserInfo?.os || "Unknown")}
                  </div>
                  <div>
                    <span className="text-foreground">Viewport:</span>{" "}
                    {String(
                      env.viewport ||
                        (viewportInfo?.width ? `${viewportInfo.width}x${viewportInfo.height}` : "Unknown")
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                {actions.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    No user steps recorded.
                  </p>
                ) : (
                  actions.map((act, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => seekTo(act.tMs || 0)}
                      className={`flex w-full items-start gap-2 rounded-md border p-2 text-left text-[11px] transition-colors ${
                        idx === activeActionIdx
                          ? "border-[#5E6AD2]/60 bg-[#5E6AD2]/10"
                          : "border-border bg-secondary/30 hover:bg-secondary/60"
                      }`}
                    >
                      <span className="shrink-0 font-mono text-[#5E6AD2] tabular-nums">
                        {fmtTime((act.tMs || 0) / 1000)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="mr-1.5 rounded bg-secondary px-1 py-0.5 font-mono text-[10px] uppercase text-foreground">
                          {act.type}
                        </span>
                        <span className="break-all text-muted-foreground">
                          {act.label || act.url || act.selector || ""}
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
