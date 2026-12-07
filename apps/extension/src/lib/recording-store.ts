export interface PendingVideoTelemetry {
  env: Record<string, unknown>;
  console: Array<Record<string, unknown>>;
  network: Array<Record<string, unknown>>;
  actions: Array<Record<string, unknown>>;
}

export interface PendingVideoRecording {
  videoBlob: Blob;
  posterBlob: Blob;
  durationMs: number;
  pageUrl: string;
  title: string;
  telemetry: PendingVideoTelemetry;
  workspaceId?: string | null;
  projectId?: string | null;
  createdAt: number;
}

const DB_NAME = "bugsnap_recordings";
const DB_VERSION = 1;
const STORE_NAME = "pending";
const RECORD_KEY = "latest";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open recordings DB"));
  });
}

export async function savePendingRecording(record: PendingVideoRecording): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record, RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to save pending recording"));
    });
  } finally {
    db.close();
  }
}

export async function getPendingRecording(): Promise<PendingVideoRecording | null> {
  const db = await openDb();
  try {
    return await new Promise<PendingVideoRecording | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(RECORD_KEY);
      req.onsuccess = () => resolve((req.result as PendingVideoRecording | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error("Failed to read pending recording"));
    });
  } finally {
    db.close();
  }
}

export async function deletePendingRecording(): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to delete pending recording"));
    });
  } finally {
    db.close();
  }
}
