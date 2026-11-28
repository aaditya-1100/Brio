import type { BrowserMetadata, ConsoleErrorEntry, ViewportMetadata } from "../types";

const SENSITIVE_QUERY_PARAMS = new Set([
  "token",
  "access_token",
  "refresh_token",
  "id_token",
  "code",
  "key",
  "api_key",
  "apikey",
  "password",
  "passwd",
  "pwd",
  "secret",
  "auth",
  "session",
  "session_id",
  "sid",
  "sig",
  "signature",
  "jwt",
  "bearer",
  "credential",
  "x-amz-signature",
  "x-amz-credential",
  "x-amz-security-token",
]);

export function scrubSecrets(input: string): string {
  if (!input) return input;
  return input
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, "[REDACTED_JWT]")
    .replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, "[REDACTED_API_KEY]")
    .replace(/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{16,}\b/g, "[REDACTED_GH_TOKEN]")
    .replace(/\bAIza[0-9A-Za-z\-_]{20,}\b/g, "[REDACTED_GOOGLE_KEY]")
    .replace(/\bAKIA[0-9A-Z]{16}\b/g, "[REDACTED_AWS_KEY]")
    .replace(
      /\b(password|passwd|secret|api_key|apikey|access_token|refresh_token|auth_token)\s*[:=]\s*['"]?([^\s'",;]+)['"]?/gi,
      "$1=[REDACTED]"
    );
}

export function sanitizeUrl(rawUrl: string): string {
  if (!rawUrl) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    parsed.hash = "";
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (SENSITIVE_QUERY_PARAMS.has(key.toLowerCase())) {
        parsed.searchParams.set(key, "[REDACTED]");
      } else {
        const val = parsed.searchParams.get(key) || "";
        parsed.searchParams.set(key, scrubSecrets(val));
      }
    }
    return parsed.toString();
  } catch {
    return scrubSecrets(rawUrl.split("#")[0]);
  }
}

export function sanitizeConsoleErrors(
  entries: ConsoleErrorEntry[]
): ConsoleErrorEntry[] {
  return entries.map((entry) => ({
    ...entry,
    message: scrubSecrets(entry.message),
    source: entry.source ? sanitizeUrl(entry.source) : entry.source,
  }));
}

export function collectBrowserMetadata(): BrowserMetadata {
  return {
    userAgent: navigator.userAgent,
    platform: navigator.platform || "unknown",
    language: navigator.language || "en",
  };
}

export async function getActiveTabPageContext(
  includeConsoleErrors: boolean
): Promise<{
  pageUrl: string;
  pageTitle: string;
  viewportInfo: ViewportMetadata;
  consoleErrors: ConsoleErrorEntry[];
}> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const rawPageUrl = tab?.url || "";
  const pageUrl = sanitizeUrl(rawPageUrl);
  const pageTitle = scrubSecrets(tab?.title || "");
  const fallbackViewport: ViewportMetadata = {
    width: tab?.width || 0,
    height: tab?.height || 0,
    devicePixelRatio: 1,
  };

  if (!tab?.id || !rawPageUrl.startsWith("http")) {
    return {
      pageUrl,
      pageTitle,
      viewportInfo: fallbackViewport,
      consoleErrors: [],
    };
  }

  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (collectErrors: boolean) => {
        const viewport = {
          width: window.innerWidth,
          height: window.innerHeight,
          devicePixelRatio: window.devicePixelRatio || 1,
        };
        const errors = collectErrors
          ? ((window as unknown as { __bugsnapErrors?: ConsoleErrorEntry[] })
              .__bugsnapErrors || [])
          : [];
        return { viewport, errors };
      },
      args: [includeConsoleErrors],
    });

    const data = result?.result as
      | { viewport: ViewportMetadata; errors: ConsoleErrorEntry[] }
      | undefined;

    return {
      pageUrl,
      pageTitle,
      viewportInfo: data?.viewport || fallbackViewport,
      consoleErrors: includeConsoleErrors
        ? sanitizeConsoleErrors(data?.errors || [])
        : [],
    };
  } catch {
    return {
      pageUrl,
      pageTitle,
      viewportInfo: fallbackViewport,
      consoleErrors: [],
    };
  }
}
