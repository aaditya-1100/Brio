import { installMainWorldTelemetry } from "../content/telemetry-main";
import { installRecordingPillAndBridge } from "../content/recording-pill";
import { deletePendingRecording, getPendingRecording, savePendingRecording } from "../lib/recording-store";

const MAX_DURATION_MS = 90_000;

interface TelemetryBuffer {
  console: Array<Record<string, unknown>>;
  network: Array<Record<string, unknown>>;
  actions: Array<Record<string, unknown>>;
}

interface RecordingState {
  isRecording: boolean;
  isPaused: boolean;
  tabId: number | null;
  startedAt: number;
  pausedAccumulatedMs: number;
  pauseStartedAt: number | null;
  workspaceId: string | null;
  projectId: string | null;
  apiUrl: string;
  token: string;
  pageUrl: string;
  title: string;
  env: Record<string, unknown>;
  telemetryBuffer: TelemetryBuffer;
}

let state: RecordingState = createEmptyState();

function createEmptyState(): RecordingState {
  return {
    isRecording: false,
    isPaused: false,
    tabId: null,
    startedAt: 0,
    pausedAccumulatedMs: 0,
    pauseStartedAt: null,
    workspaceId: null,
    projectId: null,
    apiUrl: "",
    token: "",
    pageUrl: "",
    title: "",
    env: {},
    telemetryBuffer: { console: [], network: [], actions: [] },
  };
}

function getElapsedMs(): number {
  if (!state.isRecording) return 0;
  const now = Date.now();
  const currentPause = state.isPaused && state.pauseStartedAt ? now - state.pauseStartedAt : 0;
  return Math.max(0, now - state.startedAt - state.pausedAccumulatedMs - currentPause);
}

function configureSidePanel() {
  if (!chrome.sidePanel?.setPanelBehavior) return;
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: false })
    .catch((error) => console.error("Failed to set side panel behavior:", error));
}

chrome.action.onClicked.addListener((tab) => {
  if (tab.windowId) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch((error) => {
      console.error("Failed to open side panel:", error);
    });
  }
});

chrome.runtime.onInstalled.addListener(() => {
  configureSidePanel();
});

chrome.runtime.onStartup.addListener(() => {
  configureSidePanel();
});

async function ensureOffscreenDocument() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT" as chrome.runtime.ContextType],
  });
  if (contexts.length > 0) return;

  await chrome.offscreen.createDocument({
    url: "offscreen.html",
    reasons: [chrome.offscreen.Reason.USER_MEDIA],
    justification: "Record silent active tab video for BugSnap bug report",
  });
}

async function closeOffscreenDocument() {
  try {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT" as chrome.runtime.ContextType],
    });
    if (contexts.length > 0) {
      await chrome.offscreen.closeDocument();
    }
  } catch {
    // ignore
  }
}

async function injectCollectorsAndPill(tabId: number) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      world: "MAIN",
      func: installMainWorldTelemetry,
    });
    await chrome.scripting.executeScript({
      target: { tabId },
      world: "ISOLATED",
      func: installRecordingPillAndBridge,
      args: [
        {
          isPaused: state.isPaused,
          elapsedMs: getElapsedMs(),
          maxDurationMs: MAX_DURATION_MS,
        },
      ],
    });
  } catch (err) {
    console.warn("Failed to inject recording pill/telemetry:", err);
  }
}

async function cleanupRecording() {
  const tabId = state.tabId;
  state = createEmptyState();
  if (tabId !== null) {
    chrome.tabs.sendMessage(tabId, { type: "PILL_STATE_UPDATE", remove: true }).catch(() => {});
  }
  await closeOffscreenDocument();
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!state.isRecording || state.tabId !== tabId) return;
  if (changeInfo.status === "complete") {
    if (tab.url) {
      state.telemetryBuffer.actions.push({
        tMs: getElapsedMs(),
        type: "navigation",
        url: tab.url.slice(0, 500),
      });
      if (state.telemetryBuffer.actions.length > 300) {
        state.telemetryBuffer.actions.shift();
      }
    }
    void injectCollectorsAndPill(tabId);
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== "string") return false;

  if (message.type === "GET_RECORDING_STATE") {
    sendResponse({
      isRecording: state.isRecording,
      isPaused: state.isPaused,
      elapsedMs: getElapsedMs(),
      maxDurationMs: MAX_DURATION_MS,
      tabId: state.tabId,
    });
    return false;
  }

  if (message.type === "START_TAB_RECORDING") {
    (async () => {
      if (state.isRecording) {
        sendResponse({ ok: false, error: "A recording is already in progress." });
        return;
      }

      // Clear any stale offscreen recorder state from an earlier aborted attempt.
      try {
        if (await chrome.offscreen.hasDocument?.()) {
          await chrome.runtime.sendMessage({ type: "OFFSCREEN_DISCARD_RECORDING" }).catch(() => {});
        }
      } catch {
        // Ignore if offscreen document is not active.
      }

      const tabId = message.tabId as number;
      const streamId = await new Promise<string>((resolve, reject) => {
        chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }, (id) => {
          if (chrome.runtime.lastError || !id) {
            reject(new Error(chrome.runtime.lastError?.message || "Failed to capture tab stream"));
          } else {
            resolve(id);
          }
        });
      });
      await ensureOffscreenDocument();

      state = {
        isRecording: true,
        isPaused: false,
        tabId,
        startedAt: Date.now(),
        pausedAccumulatedMs: 0,
        pauseStartedAt: null,
        workspaceId: message.workspaceId || null,
        projectId: message.projectId || null,
        apiUrl: message.apiUrl,
        token: message.token,
        pageUrl: message.pageUrl || "",
        title: message.title || "Screen Recording Bug Report",
        env: message.env || {},
        telemetryBuffer: { console: [], network: [], actions: [] },
      };

      const startRes = await chrome.runtime.sendMessage({
        type: "OFFSCREEN_START_RECORDING",
        streamId,
        apiUrl: state.apiUrl,
        token: state.token,
        maxDurationMs: MAX_DURATION_MS,
      });

      if (!startRes?.ok) {
        await cleanupRecording();
        sendResponse({ ok: false, error: startRes?.error || "Failed to start recording." });
        return;
      }

      await injectCollectorsAndPill(tabId);
      sendResponse({ ok: true });
    })().catch(async (err) => {
      await cleanupRecording();
      sendResponse({ ok: false, error: err instanceof Error ? err.message : "Failed to start." });
    });
    return true;
  }

  if (message.type === "PAUSE_RECORDING") {
    if (state.isRecording && !state.isPaused) {
      state.isPaused = true;
      state.pauseStartedAt = Date.now();
      chrome.runtime.sendMessage({ type: "OFFSCREEN_PAUSE_RECORDING" }).catch(() => {});
      if (state.tabId !== null) {
        chrome.tabs.sendMessage(state.tabId, { type: "PILL_STATE_UPDATE", isPaused: true }).catch(() => {});
      }
    }
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "RESUME_RECORDING") {
    if (state.isRecording && state.isPaused) {
      if (state.pauseStartedAt) {
        state.pausedAccumulatedMs += Date.now() - state.pauseStartedAt;
      }
      state.isPaused = false;
      state.pauseStartedAt = null;
      chrome.runtime.sendMessage({ type: "OFFSCREEN_RESUME_RECORDING" }).catch(() => {});
      if (state.tabId !== null) {
        chrome.tabs.sendMessage(state.tabId, { type: "PILL_STATE_UPDATE", isPaused: false }).catch(() => {});
      }
    }
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "STOP_RECORDING") {
    if (state.isRecording) {
      chrome.runtime.sendMessage({ type: "OFFSCREEN_STOP_RECORDING" }).catch(() => {});
    }
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "DISCARD_RECORDING") {
    if (state.isRecording) {
      chrome.runtime.sendMessage({ type: "OFFSCREEN_DISCARD_RECORDING" }).catch(() => {});
      void cleanupRecording();
    }
    void deletePendingRecording().catch(() => {});
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "TELEMETRY_BATCH") {
    if (!state.isRecording || !Array.isArray(message.events)) return false;
    const tMs = getElapsedMs();
    for (const ev of message.events) {
      if (!ev || typeof ev.kind !== "string" || !ev.payload) continue;
      const entry = { ...ev.payload, tMs };
      if (ev.kind === "console") {
        if (state.telemetryBuffer.console.length < 500) {
          state.telemetryBuffer.console.push(entry);
        }
      } else if (ev.kind === "network") {
        if (state.telemetryBuffer.network.length < 300) {
          state.telemetryBuffer.network.push(entry);
        }
      } else if (ev.kind === "action") {
        if (state.telemetryBuffer.actions.length < 300) {
          state.telemetryBuffer.actions.push(entry);
        }
      }
    }
    return false;
  }

  if (message.type === "OFFSCREEN_RECORDING_READY") {
    (async () => {
      if (!state.isRecording) {
        await cleanupRecording();
        return;
      }
      const pending = await getPendingRecording();
      if (!pending) {
        throw new Error("Recorded video not found in local storage.");
      }
      await savePendingRecording({
        ...pending,
        durationMs: typeof message.durationMs === "number" ? message.durationMs : pending.durationMs,
        pageUrl: state.pageUrl,
        title: state.title,
        workspaceId: state.workspaceId,
        projectId: state.projectId,
        telemetry: {
          env: state.env,
          console: state.telemetryBuffer.console,
          network: state.telemetryBuffer.network,
          actions: state.telemetryBuffer.actions,
        },
      });
      await cleanupRecording();
      await chrome.tabs.create({
        url: chrome.runtime.getURL("editor.html?mode=video-review"),
        active: true,
      });
      chrome.runtime.sendMessage({ type: "RECORDING_READY_FOR_REVIEW" }).catch(() => {});
    })().catch(async (err) => {
      if (state.tabId !== null) {
        chrome.tabs
          .sendMessage(state.tabId, {
            type: "PILL_STATE_UPDATE",
            error: err instanceof Error ? err.message : "Failed to prepare recording",
          })
          .catch(() => {});
      }
      await closeOffscreenDocument();
      state = createEmptyState();
    });
    return false;
  }

  if (message.type === "OFFSCREEN_RECORDING_ERROR") {
    if (state.tabId !== null) {
      chrome.tabs
        .sendMessage(state.tabId, {
          type: "PILL_STATE_UPDATE",
          error: message.error || "Recording failed",
        })
        .catch(() => {});
    }
    void closeOffscreenDocument();
    state = createEmptyState();
    return false;
  }

  return false;
});
