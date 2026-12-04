import { NextRequest, NextResponse } from "next/server";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "https://bugsnap-api-sandy.vercel.app";

export async function POST(request: NextRequest) {
  let backendSetCookies: string[] = [];
  try {
    const cookieHeader = request.headers.get("cookie");
    const csrfHeader = request.headers.get("x-csrf-token");
    const headers: Record<string, string> = {};
    if (cookieHeader) headers["cookie"] = cookieHeader;
    if (csrfHeader) headers["x-csrf-token"] = csrfHeader;

    const backendRes = await fetch(`${API_BASE}/api/auth/logout`, {
      method: "POST",
      headers,
    });
    if (typeof backendRes.headers.getSetCookie === "function") {
      backendSetCookies = backendRes.headers.getSetCookie();
    }
  } catch {
    // Ignore backend cold-start or network errors; always clear local cookies.
  }

  const isSecure =
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto")?.toLowerCase() === "https";

  const response = NextResponse.json({ message: "Logged out" }, { status: 200 });

  for (const cookie of backendSetCookies) {
    response.headers.append("Set-Cookie", cookie);
  }

  const baseCookieOpts = {
    maxAge: 0,
    expires: new Date(0),
    path: "/",
    secure: isSecure,
    sameSite: "lax" as const,
  };

  response.cookies.set("bugsnap_session", "", {
    ...baseCookieOpts,
    httpOnly: true,
  });
  response.cookies.set("bugsnap_csrf", "", {
    ...baseCookieOpts,
    httpOnly: false,
  });
  response.cookies.set("bugsnap_token", "", {
    ...baseCookieOpts,
    httpOnly: true,
  });

  return response;
}
