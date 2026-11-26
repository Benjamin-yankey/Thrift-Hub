import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

export const AUTH_COOKIE_NAME = "thrift_hub_admin_session";

const JWT_SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET ||
    "thrift-hub-aiven-secret-session-key-2026-production-secured"
);

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Let the login page itself through
  if (pathname.startsWith("/admin/login")) {
    return NextResponse.next();
  }

  const sessionCookie = request.cookies.get(AUTH_COOKIE_NAME);
  if (!sessionCookie?.value) {
    const loginUrl = new URL("/admin/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  try {
    const { payload } = await jwtVerify(sessionCookie.value, JWT_SECRET);
    if (!payload?.email) {
      const loginUrl = new URL("/admin/login", request.url);
      return NextResponse.redirect(loginUrl);
    }
  } catch {
    const loginUrl = new URL("/admin/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
