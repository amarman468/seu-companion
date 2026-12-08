import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { ACTIVATE_PATH, LOGIN_PATH, resolveRouteRedirect } from "@/lib/role-access";

export default auth((req) => {
  const isLoggedIn = !!req.auth;
  const sessionUser = req.auth?.user as
    | { role?: string; hasActiveMembership?: boolean }
    | undefined;
  const userRole = sessionUser?.role;
  const isActiveMember = sessionUser?.hasActiveMembership ?? false;

  // Avoid redirecting banned/errored users back into /dashboard while the 30s JWT cache refreshes
  if (req.nextUrl.pathname === LOGIN_PATH && req.nextUrl.searchParams.has("error")) {
    return NextResponse.next();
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
    if (
      redirectTo === LOGIN_PATH &&
      (req.nextUrl.pathname.startsWith("/dashboard") || req.nextUrl.pathname === ACTIVATE_PATH)
    ) {
      const requested = `${req.nextUrl.pathname}${req.nextUrl.search}`;
      targetUrl.searchParams.set("callbackUrl", requested);
    }
    return NextResponse.redirect(targetUrl);
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    // Skip API routes, all Next internals (_next/static, _next/image, _next/hmr, etc.), service worker, SEO endpoints, manifest, and static files
    "/((?!api(?:/|$)|_next/|favicon\\.ico|robots\\.txt|sitemap\\.xml|manifest\\.webmanifest|sw\\.js|faculty_extracted/|uploads/|.*\\.(?:webp|png|jpe?g|gif|svg|ico|css|js|map|woff2?)$).*)",
  ],
};
