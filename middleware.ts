import { NextResponse } from "next/server"
import { auth } from "@/auth"

export default auth((req) => {
  const isLoggedIn = !!req.auth;
  
  const isAuthRoute = req.nextUrl.pathname.startsWith('/login') || req.nextUrl.pathname.startsWith('/register')
  const isDashboardRoute = req.nextUrl.pathname.startsWith('/dashboard')
  const isDriverPortal = req.nextUrl.pathname.startsWith('/dashboard/bus/driver')
  const isAdminRoute = req.nextUrl.pathname.startsWith('/dashboard/admin')
  
  // Role checking
  const userRole = (req.auth?.user as { role?: string })?.role;
  
  // If user is logged in and trying to access login/register, redirect to dashboard
  if (isLoggedIn && isAuthRoute) {
    return NextResponse.redirect(new URL('/dashboard', req.nextUrl))
  }

  // If user is NOT logged in and trying to access dashboard (except driver portal), redirect to login
  if (!isLoggedIn && isDashboardRoute && !isDriverPortal) {
    return NextResponse.redirect(new URL('/login', req.nextUrl))
  }

  // If user is trying to access admin panel without ADMIN role, redirect to dashboard
  if (isAdminRoute && userRole !== 'ADMIN') {
    return NextResponse.redirect(new URL('/dashboard', req.nextUrl))
  }
  
  return NextResponse.next()
})

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
}
