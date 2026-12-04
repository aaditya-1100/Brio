import { NextRequest, NextResponse } from "next/server";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "https://bugsnap-api-sandy.vercel.app";

export async function POST(request: NextRequest) {
  try {
    const cookieHeader = request.headers.get("cookie");
    const csrfHeader = request.headers.get("x-csrf-token");
    const headers: Record<string, string> = {};
    if (cookieHeader) headers["cookie"] = cookieHeader;
    if (csrfHeader) headers["x-csrf-token"] = csrfHeader;

    await fetch(`${API_BASE}/api/auth/logout`, {
      method: "POST",
      headers,
    });
  } catch {
    // Ignore backend cold-start or network errors; always clear local cookies.
  }

  const response = NextResponse.json({ message: "Logged out" }, { status: 200 });
  response.headers.append(
    "Set-Cookie",
    "bugsnap_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure"
  );
  response.headers.append(
    "Set-Cookie",
    "bugsnap_csrf=; Path=/; Max-Age=0; SameSite=Lax; Secure"
  );
  return response;
}
