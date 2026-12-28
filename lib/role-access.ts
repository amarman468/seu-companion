export const DRIVER_PORTAL_PATH = "/dashboard/bus/driver";
const ADMIN_PANEL_PATH = "/dashboard/admin";
export const DASHBOARD_HOME_PATH = "/dashboard";
export const LOGIN_PATH = "/login";
export const ACTIVATE_PATH = "/activate";

export function getSafeCallbackUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  // Reject control characters (including \t, \r, \n, NUL), backslashes, and protocol-relative URLs
  // before URL parsing so WHATWG tab/newline stripping cannot turn "/\t/evil.com" into "//evil.com".
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    /[\x00-\x1f\x7f\\]/.test(trimmed)
  ) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, "https://seu.local");
  } catch {
    return null;
  }
  if (
    parsed.origin !== "https://seu.local" ||
    !parsed.pathname.startsWith("/") ||
    parsed.pathname.startsWith("//")
  ) {
    return null;
  }

  const normalizedPath = `${parsed.pathname}${parsed.search}${parsed.hash}`;
  try {
    if (new URL(normalizedPath, "https://seu.local").origin !== "https://seu.local") {
      return null;
    }
  } catch {
    return null;
  }
  if (normalizedPath === "/activate?renew=1") {
    return normalizedPath;
  }
  if (
    parsed.pathname === "/login" ||
    parsed.pathname.startsWith("/login/") ||
    parsed.pathname === "/register" ||
    parsed.pathname.startsWith("/register/") ||
    parsed.pathname === "/activate" ||
    parsed.pathname.startsWith("/activate/")
  ) {
    return null;
  }
  return normalizedPath;
}

export function matchesRoutePrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isDriverPortalPath(pathname: string): boolean {
  return matchesRoutePrefix(pathname, DRIVER_PORTAL_PATH);
}

function isAdminPanelPath(pathname: string): boolean {
  return matchesRoutePrefix(pathname, ADMIN_PANEL_PATH);
}

function isDashboardPath(pathname: string): boolean {
  return matchesRoutePrefix(pathname, DASHBOARD_HOME_PATH);
}

function isAuthPath(pathname: string): boolean {
  return matchesRoutePrefix(pathname, LOGIN_PATH) || matchesRoutePrefix(pathname, "/register");
}

function isActivatePath(pathname: string): boolean {
  return matchesRoutePrefix(pathname, ACTIVATE_PATH);
}

export function getHomePathForRole(role?: string | null, hasActiveMembership = true): string {
  if (role === "DRIVER") return DRIVER_PORTAL_PATH;
  if (role !== "ADMIN" && !hasActiveMembership) return ACTIVATE_PATH;
  return DASHBOARD_HOME_PATH;
}

/**
 * Pure access-control decision used by proxy.ts and unit tests.
 * Returns a redirect path string if access must be redirected, or null to allow.
 */
export function resolveRouteRedirect(
  pathname: string,
  isLoggedIn: boolean,
  role?: string | null,
  hasActiveMembership = true
): string | null {
  const onDriverPortal = isDriverPortalPath(pathname);
  const onAdminPanel = isAdminPanelPath(pathname);
  const onDashboard = isDashboardPath(pathname);
  const onAuth = isAuthPath(pathname);
  const onActivate = isActivatePath(pathname);

  // Unauthenticated users cannot access any dashboard route or /activate
  if (!isLoggedIn) {
    if (onDashboard || onActivate) {
      return LOGIN_PATH;
    }
    return null;
  }

  // DRIVER accounts are strictly locked to the Driver Portal and cannot open any other page
  if (role === "DRIVER") {
    return onDriverPortal ? null : DRIVER_PORTAL_PATH;
  }

  // Unpaid/pending/expired STUDENT accounts may browse public /tools/* and /activate,
  // but cannot enter /dashboard/* or /login|/register.
  if (role !== "ADMIN" && !hasActiveMembership) {
    if (onDashboard || onAuth) {
      return ACTIVATE_PATH;
    }
    return null;
  }

  // Active logged-in non-driver users visiting login/register/activate go to dashboard
  if (onAuth || onActivate) {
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
