import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { resolveRouteRedirect } from "@/lib/role-access";

export default auth((req) => {
  const isLoggedIn = !!req.auth;
  const userRole = (req.auth?.user as { role?: string } | undefined)?.role;

  const redirectTo = resolveRouteRedirect(req.nextUrl.pathname, isLoggedIn, userRole);
  if (redirectTo) {
    return NextResponse.redirect(new URL(redirectTo, req.nextUrl));
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    // Skip API routes, all Next internals (_next/static, _next/image, _next/hmr, etc.), service worker, SEO endpoints, and static files
    "/((?!api(?:/|$)|_next/|favicon\\.ico|robots\\.txt|sitemap\\.xml|sw\\.js|faculty_extracted/|uploads/|.*\\.(?:webp|png|jpe?g|gif|svg|ico|css|js|map|woff2?)$).*)",
  ],
};
