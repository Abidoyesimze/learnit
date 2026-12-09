import { NextResponse, type NextRequest } from "next/server";

/**
 * One Next.js project serves three hosts: the public site on the apex domain and the app on the
 * app subdomain (NEXT_PUBLIC_APP_URL, e.g. https://app.example.com). App routes requested on any
 * other host are redirected to the app host. The admin pages live on their own host (NEXT_PUBLIC_ADMIN_URL, e.g. https://admin.example.com):
 * /admin on any other host is redirected there, and every other path on the admin host goes to /admin. Unset in local dev, where this does nothing.
 */
const APP_PATHS = ["/home", "/learn", "/chat", "/earn", "/stake", "/profile", "/settings", "/leaderboard", "/league", "/language"];

const isAdminPath = (p: string) => p === "/admin" || p.startsWith("/admin/");

export function middleware(req: NextRequest) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl) return NextResponse.next();
  const app = new URL(appUrl);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
  const local = host.startsWith("localhost") || host.endsWith(".vercel.app");
  const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL;
  if (adminUrl && !local) {
    const admin = new URL(adminUrl);
    const { pathname, search } = req.nextUrl;
    if (host === admin.host) return isAdminPath(pathname) ? NextResponse.next() : NextResponse.redirect(new URL("/admin", admin), 307);
    if (isAdminPath(pathname)) return NextResponse.redirect(new URL(pathname + search, admin), 307);
  }
  if (host === app.host || host.startsWith("localhost") || host.endsWith(".vercel.app")) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  if (APP_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return NextResponse.redirect(new URL(pathname + search, app), 308);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!api|_next|.*\\..*).*)"] };
