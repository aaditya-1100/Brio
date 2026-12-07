import { savePendingRecording } from "../lib/recording-store";

let mediaRecorder: MediaRecorder | null = null;
let mediaStream: MediaStream | null = null;
let recordedChunks: Blob[] = [];
let maxTimer: number | null = null;
let activeConfig: {
  apiUrl: string;
  token: string;
  maxDurationMs: number;
  startedAt: number;
} | null = null;
let isDiscarding = false;

function pickMimeType(): string {
  const candidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return "";
}

function cleanupStream() {
  if (maxTimer !== null) {
    window.clearTimeout(maxTimer);
    maxTimer = null;
  }
  if (mediaStream) {
    for (const track of mediaStream.getTracks()) {
      track.stop();
    }
    mediaStream = null;
  }
  mediaRecorder = null;
  recordedChunks = [];
}

async function extractPosterBlob(videoBlob: Blob): Promise<Blob> {
  const url = URL.createObjectURL(videoBlob);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.src = url;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Failed to load recorded video for poster."));
    });

    const targetTime = Number.isFinite(video.duration) && video.duration > 0
      ? Math.min(0.5, video.duration / 2)
      : 0;
    video.currentTime = targetTime;

    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
      window.setTimeout(resolve, 400);
    });

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    }

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Poster canvas export failed."))),
        "image/png"
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function finalizeAndNotify(videoBlob: Blob, durationMs: number) {
  try {
    const posterBlob = await extractPosterBlob(videoBlob);
    await savePendingRecording({
      videoBlob,
      posterBlob,
      durationMs,
      pageUrl: "",
      title: "",
      telemetry: { env: {}, console: [], network: [], actions: [] },
      createdAt: Date.now(),
    });
    await chrome.runtime.sendMessage({
      type: "OFFSCREEN_RECORDING_READY",
      durationMs,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to prepare recording";
    await chrome.runtime.sendMessage({
      type: "OFFSCREEN_RECORDING_ERROR",
      error: message,
    });
  } finally {
    activeConfig = null;
  }
}

async function startRecording(msg: {
  streamId: string;
  apiUrl: string;
  token: string;
  maxDurationMs?: number;
}) {
  cleanupStream();
  isDiscarding = false;
  const maxDurationMs = msg.maxDurationMs ?? 90000;
  activeConfig = {
    apiUrl: msg.apiUrl,
    token: msg.token,
    maxDurationMs,
    startedAt: Date.now(),
  };

  mediaStream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      mandatory: {
        chromeMediaSource: "tab",
        chromeMediaSourceId: msg.streamId,
        maxFrameRate: 30,
      },
    } as MediaTrackConstraints,
  });

  const mimeType = pickMimeType();
  const options: MediaRecorderOptions = {
    videoBitsPerSecond: 1_000_000,
    ...(mimeType ? { mimeType } : {}),
  };

  mediaRecorder = new MediaRecorder(mediaStream, options);
  recordedChunks = [];

  mediaRecorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      recordedChunks.push(event.data);
    }
  };

  mediaRecorder.onstop = async () => {
    const chunks = recordedChunks;
    const startedAt = activeConfig?.startedAt ?? Date.now();
    const durationMs = Math.min(maxDurationMs, Math.max(500, Date.now() - startedAt));
    cleanupStream();

    if (isDiscarding) {
      isDiscarding = false;
      activeConfig = null;
      return;
    }

    const blob = new Blob(chunks, { type: mimeType || "video/webm" });
    await finalizeAndNotify(blob, durationMs);
  };

  mediaRecorder.start(1000);
  maxTimer = window.setTimeout(() => {
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      mediaRecorder.stop();
    }
  }, maxDurationMs);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== "string") return false;

  if (message.type === "OFFSCREEN_START_RECORDING") {
    startRecording(message)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => {
        cleanupStream();
        sendResponse({ ok: false, error: err instanceof Error ? err.message : "Failed to start" });
      });
    return true;
  }

  if (message.type === "OFFSCREEN_PAUSE_RECORDING") {
    if (mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.pause();
    }
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "OFFSCREEN_RESUME_RECORDING") {
    if (mediaRecorder && mediaRecorder.state === "paused") {
      mediaRecorder.resume();
    }
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "OFFSCREEN_STOP_RECORDING") {
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      mediaRecorder.stop();
    }
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "OFFSCREEN_DISCARD_RECORDING") {
    isDiscarding = true;
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      mediaRecorder.stop();
    } else {
      cleanupStream();
    }
    sendResponse({ ok: true });
    return false;
  }

  return false;
});
