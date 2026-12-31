import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  ACTIVATE_PATH,
  getSafeCallbackUrl,
  LOGIN_PATH,
  resolveRouteRedirect,
} from "@/lib/role-access";

export default auth((req) => {
  const isLoggedIn = !!req.auth;
  const sessionUser = req.auth?.user as
    | { role?: string; hasActiveMembership?: boolean }
    | undefined;
  const userRole = sessionUser?.role;
  const isActiveMember = sessionUser?.hasActiveMembership ?? false;

  // Avoid redirecting banned/errored users back into /dashboard while the 30s JWT cache refreshes,
  // while keeping authenticated DRIVER accounts jailed to the Driver Portal unless suspended.
  if (req.nextUrl.pathname === LOGIN_PATH && req.nextUrl.searchParams.has("error")) {
    const errorCode = req.nextUrl.searchParams.get("error");
    if (!(isLoggedIn && userRole === "DRIVER" && errorCode !== "AccountSuspended")) {
      return NextResponse.next();
    }
  }

  // Allow active students/admins to open /activate?renew=1 to extend or upgrade to Lifetime
  if (
    isLoggedIn &&
    userRole !== "DRIVER" &&
    req.nextUrl.pathname === ACTIVATE_PATH &&
    req.nextUrl.searchParams.get("renew") === "1"
  ) {
    return NextResponse.next();
  }

  const redirectTo = resolveRouteRedirect(
    req.nextUrl.pathname,
    isLoggedIn,
    userRole,
    isActiveMember
  );
  if (redirectTo) {
    const targetUrl = new URL(redirectTo, req.nextUrl);
    if (redirectTo === LOGIN_PATH && req.nextUrl.pathname.startsWith("/dashboard")) {
      const requested = `${req.nextUrl.pathname}${req.nextUrl.search}`;
      targetUrl.searchParams.set("callbackUrl", requested);
    } else if (redirectTo === LOGIN_PATH && req.nextUrl.pathname === ACTIVATE_PATH) {
      if (req.nextUrl.searchParams.get("renew") === "1") {
        targetUrl.searchParams.set("callbackUrl", "/activate?renew=1");
      } else {
        const innerCb = getSafeCallbackUrl(req.nextUrl.searchParams.get("callbackUrl"));
        if (innerCb) {
          targetUrl.searchParams.set("callbackUrl", innerCb);
        }
      }
    } else if (redirectTo === ACTIVATE_PATH) {
      if (req.nextUrl.pathname.startsWith("/dashboard")) {
        const requested = `${req.nextUrl.pathname}${req.nextUrl.search}`;
        targetUrl.searchParams.set("callbackUrl", requested);
      } else {
        const existingCb = getSafeCallbackUrl(req.nextUrl.searchParams.get("callbackUrl"));
        if (existingCb) {
          targetUrl.searchParams.set("callbackUrl", existingCb);
        }
      }
    }
    return NextResponse.redirect(targetUrl);
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    // Always guard protected dashboard and activation routes even if a dynamic segment ends in an extension
    "/dashboard/:path*",
    "/activate/:path*",
    // Skip API routes, all Next internals (_next/static, _next/image, _next/hmr, etc.), service worker, SEO endpoints, OG image, manifest, and static files
    "/((?!api(?:/|$)|_next/|favicon\\.ico|robots\\.txt|sitemap\\.xml|opengraph-image|manifest\\.webmanifest|sw\\.js|faculty_extracted/|uploads/|downloads/|.*\\.(?:webp|png|jpe?g|gif|svg|ico|css|js|map|woff2?|zip)$).*)",
  ],
};
