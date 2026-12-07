export function installMainWorldTelemetry() {
  const w = window as unknown as Record<string, unknown>;
  if (w.__bugsnapTelemetryInstalled) return;
  w.__bugsnapTelemetryInstalled = true;

  const SOURCE = "bugsnap-telemetry";

  const sanitizeUrl = (raw: string): string => {
    try {
      const u = new URL(raw, window.location.origin);
      const sensitive = ["token", "key", "secret", "password", "auth", "code", "api_key"];
      for (const p of Array.from(u.searchParams.keys())) {
        if (sensitive.some((s) => p.toLowerCase().includes(s))) {
          u.searchParams.set(p, "[REDACTED]");
        }
      }
      return u.toString().slice(0, 500);
    } catch {
      return String(raw).slice(0, 500);
    }
  };

  const emit = (kind: "console" | "network", payload: Record<string, unknown>) => {
    try {
      window.postMessage({ source: SOURCE, kind, payload, ts: Date.now() }, "*");
    } catch {
      // ignore
    }
  };

  const formatArgs = (args: unknown[]): string => {
    return args
      .map((a) => {
        if (typeof a === "string") return a;
        if (a instanceof Error) return a.stack || a.message;
        try {
          return JSON.stringify(a);
        } catch {
          return String(a);
        }
      })
      .join(" ")
      .slice(0, 1000);
  };

  (["log", "info", "warn", "error"] as const).forEach((level) => {
    const orig = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      emit("console", { level, message: formatArgs(args) });
      return orig(...args);
    };
  });

  window.addEventListener("error", (event) => {
    emit("console", {
      level: "pageerror",
      message: `${event.message || "Uncaught error"} (${event.filename || ""}:${event.lineno || 0})`.slice(0, 1000),
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason instanceof Error ? event.reason.message : String(event.reason);
    emit("console", {
      level: "unhandledrejection",
      message: `Unhandled Promise Rejection: ${reason}`.slice(0, 1000),
    });
  });

  const origFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const started = performance.now();
    const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const url = sanitizeUrl(rawUrl);
    try {
      const res = await origFetch(input, init);
      const durationMs = Math.round(performance.now() - started);
      emit("network", {
        method,
        url,
        status: res.status,
        durationMs,
        failed: res.status >= 400,
      });
      return res;
    } catch (err) {
      const durationMs = Math.round(performance.now() - started);
      emit("network", {
        method,
        url,
        status: 0,
        durationMs,
        failed: true,
        error: err instanceof Error ? err.message : "Network error",
      });
      throw err;
    }
  };

  const OrigXHR = window.XMLHttpRequest;
  const origOpen = OrigXHR.prototype.open;
  const origSend = OrigXHR.prototype.send;

  OrigXHR.prototype.open = function (method: string, url: string | URL, ...rest: unknown[]) {
    (this as unknown as Record<string, unknown>).__bsMethod = (method || "GET").toUpperCase();
    (this as unknown as Record<string, unknown>).__bsUrl = sanitizeUrl(String(url));
    return origOpen.apply(this, [method, url, ...rest] as Parameters<typeof origOpen>);
  };

  OrigXHR.prototype.send = function (...args: Parameters<typeof origSend>) {
    const started = performance.now();
    this.addEventListener("loadend", () => {
      const rec = this as unknown as Record<string, unknown>;
      const status = this.status || 0;
      emit("network", {
        method: (rec.__bsMethod as string) || "GET",
        url: (rec.__bsUrl as string) || "",
        status,
        durationMs: Math.round(performance.now() - started),
        failed: status === 0 || status >= 400,
      });
    });
    return origSend.apply(this, args);
  };
}
