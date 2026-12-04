import { NextResponse, type NextRequest } from "next/server";

const PROTECTED_PREFIXES = ["/dashboard", "/workspaces"];

function isJwtStructurallyValidAndUnexpired(token: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((p) => p.length === 0)) {
    return false;
  }
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { exp?: unknown; sub?: unknown };
    if (typeof payload.sub !== "string" || !payload.sub) {
      return false;
    }
    if (typeof payload.exp !== "number") {
      return false;
    }
    return payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

export function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const token =
    request.cookies.get("bugsnap_session")?.value ??
    request.cookies.get("bugsnap_token")?.value;
  const hasValidSession = Boolean(
    token && isJwtStructurallyValidAndUnexpired(token)
  );

  if (pathname === "/") {
    if (hasValidSession && searchParams.get("view") !== "home") {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return NextResponse.next();
  }

  if (pathname === "/login" || pathname === "/signup") {
    if (hasValidSession && searchParams.get("reason") !== "expired") {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return NextResponse.next();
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
    if (token) {
      response.cookies.delete("bugsnap_session");
      response.cookies.delete("bugsnap_token");
    }
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/signup", "/dashboard/:path*", "/workspaces/:path*"],
};
