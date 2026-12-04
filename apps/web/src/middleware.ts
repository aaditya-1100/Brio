import { NextResponse, type NextRequest } from "next/server";

import { isJwtStructurallyValidAndUnexpired } from "@/lib/auth-cookie";

const PROTECTED_PREFIXES = ["/dashboard", "/workspaces"];

function clearAuthCookies(response: NextResponse, request: NextRequest) {
  const isSecure =
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto")?.toLowerCase() === "https";
  const baseOpts = {
    maxAge: 0,
    expires: new Date(0),
    path: "/",
    secure: isSecure,
    sameSite: "lax" as const,
  };
  response.cookies.set("bugsnap_session", "", { ...baseOpts, httpOnly: true });
  response.cookies.set("bugsnap_csrf", "", { ...baseOpts, httpOnly: false });
  response.cookies.set("bugsnap_token", "", { ...baseOpts, httpOnly: true });
}

export function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const token =
    request.cookies.get("bugsnap_session")?.value ||
    request.cookies.get("bugsnap_token")?.value ||
    "";
  const hasAnyAuthCookie =
    request.cookies.has("bugsnap_session") ||
    request.cookies.has("bugsnap_token") ||
    request.cookies.has("bugsnap_csrf");
  const hasValidSession = Boolean(
    token && isJwtStructurallyValidAndUnexpired(token)
  );

  if (pathname === "/") {
    if (hasValidSession && searchParams.get("view") !== "home") {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    const response = NextResponse.next();
    if (!hasValidSession && hasAnyAuthCookie) {
      clearAuthCookies(response, request);
    }
    return response;
  }

  if (pathname === "/login" || pathname === "/signup") {
    if (hasValidSession && searchParams.get("reason") !== "expired") {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    const response = NextResponse.next();
    if (!hasValidSession && hasAnyAuthCookie) {
      clearAuthCookies(response, request);
    }
    return response;
  }

  const isProtected = PROTECTED_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );

  if (!isProtected) {
    return NextResponse.next();
  }

  if (!hasValidSession) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    const response = NextResponse.redirect(loginUrl);
    if (hasAnyAuthCookie) {
      clearAuthCookies(response, request);
    }
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/signup", "/dashboard/:path*", "/workspaces/:path*"],
};
