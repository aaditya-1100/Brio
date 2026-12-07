export interface PillInitialState {
  isPaused: boolean;
  elapsedMs: number;
  maxDurationMs: number;
}

export function installRecordingPillAndBridge(initialState: PillInitialState) {
  const HOST_ID = "bugsnap-recording-pill-host";
  const existing = document.getElementById(HOST_ID);
  if (existing) existing.remove();

  let isPaused = initialState.isPaused;
  let baseElapsedMs = initialState.elapsedMs;
  let lastTickAt = Date.now();
  const maxDurationMs = initialState.maxDurationMs || 90000;
  let isUploading = false;

  const host = document.createElement("div");
  host.id = HOST_ID;
  host.style.cssText =
    "position:fixed;inset:0;z-index:2147483647;pointer-events:none;margin:0;padding:0;";
  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    .pill {
      position: fixed;
      left: 20px;
      bottom: 20px;
      pointer-events: auto;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 12px;
      border-radius: 9999px;
      background: #0F1011;
      border: 1px solid rgba(255,255,255,0.14);
      box-shadow: 0 10px 30px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.08);
      color: #F7F8F8;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 12px;
      user-select: none;
      cursor: grab;
    }
    .pill:active { cursor: grabbing; }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 9999px;
      background: #EF4444;
      box-shadow: 0 0 8px rgba(239,68,68,0.8);
      animation: pulse 1.2s infinite;
    }
    .dot.paused {
      background: #F59E0B;
      box-shadow: 0 0 8px rgba(245,158,11,0.7);
      animation: none;
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.45; transform: scale(0.85); }
    }
    .timer {
      font-variant-numeric: tabular-nums;
      font-weight: 600;
      color: #E4E4E7;
      min-width: 78px;
    }
    .btn {
      border: none;
      background: rgba(255,255,255,0.08);
      color: #F7F8F8;
      border-radius: 9999px;
      padding: 5px 9px;
      font-size: 11px;
      font-weight: 500;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .btn:hover { background: rgba(255,255,255,0.15); }
    .btn-stop {
      background: #5E6AD2;
      color: #FFFFFF;
      font-weight: 600;
      padding: 5px 12px;
    }
    .btn-stop:hover { background: #4F5BC2; }
    .btn-discard { color: #A1A1AA; }
    .btn-discard:hover { color: #EF4444; background: rgba(239,68,68,0.12); }
    .spinner {
      width: 12px;
      height: 12px;
      border: 2px solid rgba(255,255,255,0.2);
      border-top-color: #5E6AD2;
      border-radius: 50%;
      animation: spin 0.7s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
  `;

  const pill = document.createElement("div");
  pill.className = "pill";

  const dot = document.createElement("span");
  dot.className = isPaused ? "dot paused" : "dot";

  const timerEl = document.createElement("span");
  timerEl.className = "timer";

  const pauseBtn = document.createElement("button");
  pauseBtn.className = "btn";
  pauseBtn.textContent = isPaused ? "Resume" : "Pause";

  const stopBtn = document.createElement("button");
  stopBtn.className = "btn btn-stop";
  stopBtn.textContent = "Stop";

  const discardBtn = document.createElement("button");
  discardBtn.className = "btn btn-discard";
  discardBtn.textContent = "Discard";

  pill.append(dot, timerEl, pauseBtn, stopBtn, discardBtn);
  shadow.append(style, pill);
  document.documentElement.appendChild(host);

  const fmt = (ms: number) => {
    const sec = Math.min(Math.floor(maxDurationMs / 1000), Math.max(0, Math.floor(ms / 1000)));
    return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
  };

  const renderTimer = () => {
    if (isUploading) return;
    const now = Date.now();
    if (!isPaused) {
      baseElapsedMs += now - lastTickAt;
    }
    lastTickAt = now;
    timerEl.textContent = `${fmt(baseElapsedMs)} / ${fmt(maxDurationMs)}`;
  };
  renderTimer();
  const timerInterval = window.setInterval(renderTimer, 500);

  pauseBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    chrome.runtime.sendMessage({ type: isPaused ? "RESUME_RECORDING" : "PAUSE_RECORDING" });
  });

  stopBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    isUploading = true;
    pill.innerHTML = `<span class="spinner"></span><span>Preparing review...</span>`;
    chrome.runtime.sendMessage({ type: "STOP_RECORDING" });
  });

  const removePill = () => {
    window.clearInterval(timerInterval);
    host.remove();
  };

  discardBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    removePill();
    chrome.runtime.sendMessage({ type: "DISCARD_RECORDING" }).catch(() => {});
  });

  // Draggable pill
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let origLeft = 20;
  let origBottom = 20;

  pill.addEventListener("mousedown", (e) => {
    if ((e.target as HTMLElement).tagName === "BUTTON") return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    const rect = pill.getBoundingClientRect();
    origLeft = rect.left;
    origBottom = window.innerHeight - rect.bottom;
  });

  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    pill.style.left = `${Math.max(8, Math.min(window.innerWidth - 180, origLeft + dx))}px`;
    pill.style.bottom = `${Math.max(8, Math.min(window.innerHeight - 50, origBottom - dy))}px`;
  });

  window.addEventListener("mouseup", () => {
    dragging = false;
  });

  // Telemetry bridge + action collector
  const w = window as unknown as Record<string, unknown>;
  w.__bugsnapPillStateHandler = (msg: Record<string, unknown>) => {
    if (msg.remove) {
      removePill();
      return;
    }
    if (msg.error) {
      isUploading = false;
      pill.innerHTML = `<span style="color:#EF4444;font-weight:600;">Upload failed: ${String(msg.error).slice(0, 60)}</span>`;
      window.setTimeout(removePill, 4000);
      return;
    }
    if (typeof msg.isPaused === "boolean") {
      isPaused = msg.isPaused;
      lastTickAt = Date.now();
      dot.className = isPaused ? "dot paused" : "dot";
      pauseBtn.textContent = isPaused ? "Resume" : "Pause";
    }
  };

  if (!w.__bugsnapBridgeInstalled) {
    w.__bugsnapBridgeInstalled = true;
    const queue: Array<{ kind: string; payload: Record<string, unknown> }> = [];

    const flush = () => {
      if (queue.length === 0) return;
      const batch = queue.splice(0, queue.length);
      chrome.runtime.sendMessage({ type: "TELEMETRY_BATCH", events: batch }).catch(() => {});
    };
    const flushInterval = window.setInterval(flush, 1000);

    window.addEventListener("message", (event) => {
      if (event.source !== window) return;
      const data = event.data as { source?: string; kind?: string; payload?: Record<string, unknown> } | null;
      if (!data || data.source !== "bugsnap-telemetry" || !data.kind || !data.payload) return;
      queue.push({ kind: data.kind, payload: data.payload });
    });

    const getSelector = (el: Element | null): string => {
      if (!el) return "";
      const tag = el.tagName.toLowerCase();
      const id = el.id ? `#${el.id}` : "";
      const cls = typeof el.className === "string" && el.className.trim()
        ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".")
        : "";
      return `${tag}${id}${cls}`.slice(0, 120);
    };

    document.addEventListener(
      "click",
      (e) => {
        const target = e.target as HTMLElement | null;
        if (!target || host.contains(target)) return;
        const isSensitiveInput =
          target instanceof HTMLInputElement &&
          ["password", "hidden"].includes((target.type || "").toLowerCase());
        const label = isSensitiveInput
          ? "[REDACTED]"
          : (target.innerText || target.getAttribute("aria-label") || target.tagName || "")
              .trim()
              .replace(/\s+/g, " ")
              .slice(0, 60);
        queue.push({
          kind: "action",
          payload: {
            type: "click",
            selector: getSelector(target),
            label,
          },
        });
      },
      true
    );

    document.addEventListener(
      "submit",
      (e) => {
        const form = e.target as HTMLFormElement | null;
        queue.push({
          kind: "action",
          payload: {
            type: "submit",
            selector: getSelector(form),
            label: "Form submitted",
          },
        });
      },
      true
    );

    let lastUrl = window.location.href;
    const checkNav = () => {
      if (window.location.href !== lastUrl) {
        lastUrl = window.location.href;
        queue.push({
          kind: "action",
          payload: { type: "navigation", url: lastUrl },
        });
      }
    };
    window.addEventListener("popstate", checkNav);
    const navInterval = window.setInterval(checkNav, 800);

    chrome.runtime.onMessage.addListener((msg) => {
      if (!msg || typeof msg.type !== "string") return;
      if (msg.type === "PILL_STATE_UPDATE") {
        const handler = w.__bugsnapPillStateHandler as ((m: Record<string, unknown>) => void) | undefined;
        handler?.(msg as Record<string, unknown>);
      }
    });
  }
}
