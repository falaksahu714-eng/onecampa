import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

const PUBLIC_PREFIXES = ["/login", "/set-password", "/status", "/api/auth"];

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PREFIXES.some((p) => path === p || path.startsWith(p + "/"));

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySession(token) : null;

  if (!session && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }

  if (session && (path === "/login" || path === "/")) {
    const url = request.nextUrl.clone();
    // CAMPA executives land on their all-district view; everyone else on the finance dashboard.
    url.pathname = session.role === "ceo_campa" || session.role === "ccf" ? "/exec/dashboard" : "/finance/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // gate /admin to admins (and the global super_admin)
  if (session && path.startsWith("/admin") && session.role !== "admin" && session.role !== "super_admin") {
    const url = request.nextUrl.clone();
    url.pathname = "/finance/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // expose the current path to server components (used by the (app) layout's division guard)
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", path);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
