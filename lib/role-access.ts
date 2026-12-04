export type AppRole = "STUDENT" | "DRIVER" | "ADMIN";

export const DRIVER_PORTAL_PATH = "/dashboard/bus/driver";
export const ADMIN_PANEL_PATH = "/dashboard/admin";
export const DASHBOARD_HOME_PATH = "/dashboard";
export const LOGIN_PATH = "/login";

export function matchesRoutePrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isDriverPortalPath(pathname: string): boolean {
  return matchesRoutePrefix(pathname, DRIVER_PORTAL_PATH);
}

export function isAdminPanelPath(pathname: string): boolean {
  return matchesRoutePrefix(pathname, ADMIN_PANEL_PATH);
}

export function isDashboardPath(pathname: string): boolean {
  return matchesRoutePrefix(pathname, DASHBOARD_HOME_PATH);
}

export function isAuthPath(pathname: string): boolean {
  return matchesRoutePrefix(pathname, LOGIN_PATH) || matchesRoutePrefix(pathname, "/register");
}

export function getHomePathForRole(role?: string | null): string {
  return role === "DRIVER" ? DRIVER_PORTAL_PATH : DASHBOARD_HOME_PATH;
}

/**
 * Pure access-control decision used by proxy.ts and unit tests.
 * Returns a redirect path string if access must be redirected, or null to allow.
 */
export function resolveRouteRedirect(
  pathname: string,
  isLoggedIn: boolean,
  role?: string | null
): string | null {
  const onDriverPortal = isDriverPortalPath(pathname);
  const onAdminPanel = isAdminPanelPath(pathname);
  const onDashboard = isDashboardPath(pathname);
  const onAuth = isAuthPath(pathname);

  // Unauthenticated users cannot access any dashboard route (including Driver Portal)
  if (!isLoggedIn) {
    if (onDashboard) {
      return LOGIN_PATH;
    }
    return null;
  }

  // DRIVER accounts are strictly locked to the Driver Portal and cannot open any other page
  if (role === "DRIVER") {
    return onDriverPortal ? null : DRIVER_PORTAL_PATH;
  }

  // Logged-in non-driver users visiting login/register go to dashboard
  if (onAuth) {
    return DASHBOARD_HOME_PATH;
  }

  // Only ADMIN and DRIVER can access the Driver Portal (STUDENT is blocked)
  if (onDriverPortal && role !== "ADMIN") {
    return DASHBOARD_HOME_PATH;
  }

  // Only ADMIN can access the Admin Panel
  if (onAdminPanel && role !== "ADMIN") {
    return DASHBOARD_HOME_PATH;
  }

  return null;
}
