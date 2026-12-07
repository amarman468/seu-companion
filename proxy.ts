import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { LOGIN_PATH, resolveRouteRedirect } from "@/lib/role-access";

export default auth((req) => {
  const isLoggedIn = !!req.auth;
  const userRole = (req.auth?.user as { role?: string } | undefined)?.role;

  // Avoid redirecting banned/errored users back into /dashboard while the 30s JWT cache refreshes
  if (req.nextUrl.pathname === LOGIN_PATH && req.nextUrl.searchParams.has("error")) {
    return NextResponse.next();
  }

  const redirectTo = resolveRouteRedirect(req.nextUrl.pathname, isLoggedIn, userRole);
  if (redirectTo) {
    const targetUrl = new URL(redirectTo, req.nextUrl);
    if (redirectTo === LOGIN_PATH && req.nextUrl.pathname.startsWith("/dashboard")) {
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
