import { describe, it, expect } from "vitest";
import {
  ACTIVATE_PATH,
  DASHBOARD_HOME_PATH,
  DRIVER_PORTAL_PATH,
  getHomePathForRole,
  getSafeCallbackUrl,
  LOGIN_PATH,
  matchesRoutePrefix,
  resolveRouteRedirect,
} from "@/lib/role-access";

describe("Role-Based Route Access Matrix", () => {
  it("matches route prefixes with strict path boundaries", () => {
    expect(matchesRoutePrefix("/dashboard/bus/driver", "/dashboard/bus/driver")).toBe(true);
    expect(matchesRoutePrefix("/dashboard/bus/driver/session", "/dashboard/bus/driver")).toBe(true);
    expect(matchesRoutePrefix("/dashboard/bus/driver-other", "/dashboard/bus/driver")).toBe(false);
    expect(matchesRoutePrefix("/dashboard/bus", "/dashboard/bus/driver")).toBe(false);
  });

  it("blocks unauthenticated visitors from all dashboard routes including Driver Portal", () => {
    expect(resolveRouteRedirect("/", false, null)).toBeNull();
    expect(resolveRouteRedirect("/login", false, null)).toBeNull();
    expect(resolveRouteRedirect("/register", false, null)).toBeNull();

    expect(resolveRouteRedirect("/dashboard", false, null)).toBe(LOGIN_PATH);
    expect(resolveRouteRedirect("/dashboard/bus", false, null)).toBe(LOGIN_PATH);
    expect(resolveRouteRedirect("/dashboard/bus/driver", false, null)).toBe(LOGIN_PATH);
    expect(resolveRouteRedirect("/dashboard/admin", false, null)).toBe(LOGIN_PATH);
    expect(resolveRouteRedirect("/activate", false, null)).toBe(LOGIN_PATH);
    expect(resolveRouteRedirect("/tools", false, null)).toBeNull();
    expect(resolveRouteRedirect("/tools/cgpa", false, null)).toBeNull();
  });

  it("locks DRIVER accounts strictly to /dashboard/bus/driver and blocks every other page", () => {
    expect(getHomePathForRole("DRIVER")).toBe(DRIVER_PORTAL_PATH);
    expect(resolveRouteRedirect("/dashboard/bus/driver", true, "DRIVER")).toBeNull();

    for (const blockedPath of [
      "/",
      "/login",
      "/register",
      "/dashboard",
      "/dashboard/routine",
      "/dashboard/advising",
      "/dashboard/cgpa",
      "/dashboard/ai",
      "/dashboard/forum",
      "/dashboard/resources",
      "/dashboard/events",
      "/dashboard/bus",
      "/dashboard/assignments",
      "/dashboard/faculty",
      "/dashboard/profile",
      "/dashboard/admin",
    ]) {
      expect(resolveRouteRedirect(blockedPath, true, "DRIVER")).toBe(DRIVER_PORTAL_PATH);
    }
  });

  it("blocks STUDENT accounts from Driver Portal and Admin Panel while allowing student pages", () => {
    expect(getHomePathForRole("STUDENT")).toBe(DASHBOARD_HOME_PATH);
    expect(resolveRouteRedirect("/dashboard/bus/driver", true, "STUDENT")).toBe(DASHBOARD_HOME_PATH);
    expect(resolveRouteRedirect("/dashboard/admin", true, "STUDENT")).toBe(DASHBOARD_HOME_PATH);
    expect(resolveRouteRedirect("/login", true, "STUDENT")).toBe(DASHBOARD_HOME_PATH);
    expect(resolveRouteRedirect("/register", true, "STUDENT")).toBe(DASHBOARD_HOME_PATH);

    expect(resolveRouteRedirect("/", true, "STUDENT")).toBeNull();
    expect(resolveRouteRedirect("/dashboard", true, "STUDENT")).toBeNull();
    expect(resolveRouteRedirect("/dashboard/bus", true, "STUDENT")).toBeNull();
    expect(resolveRouteRedirect("/dashboard/ai", true, "STUDENT")).toBeNull();
    expect(resolveRouteRedirect("/dashboard/profile", true, "STUDENT")).toBeNull();
    expect(resolveRouteRedirect("/activate", true, "STUDENT", true)).toBe(DASHBOARD_HOME_PATH);
  });

  it("redirects unpaid STUDENT accounts from /dashboard/* and /login to /activate while keeping /tools/* free", () => {
    expect(getHomePathForRole("STUDENT", false)).toBe(ACTIVATE_PATH);
    expect(resolveRouteRedirect("/dashboard", true, "STUDENT", false)).toBe(ACTIVATE_PATH);
    expect(resolveRouteRedirect("/dashboard/ai", true, "STUDENT", false)).toBe(ACTIVATE_PATH);
    expect(resolveRouteRedirect("/dashboard/resume", true, "STUDENT", false)).toBe(ACTIVATE_PATH);
    expect(resolveRouteRedirect("/login", true, "STUDENT", false)).toBe(ACTIVATE_PATH);
    expect(resolveRouteRedirect("/register", true, "STUDENT", false)).toBe(ACTIVATE_PATH);

    expect(resolveRouteRedirect("/activate", true, "STUDENT", false)).toBeNull();
    expect(resolveRouteRedirect("/", true, "STUDENT", false)).toBeNull();
    expect(resolveRouteRedirect("/tools", true, "STUDENT", false)).toBeNull();
    expect(resolveRouteRedirect("/tools/cover-page", true, "STUDENT", false)).toBeNull();
  });

  it("allows ADMIN accounts full access including Driver Portal and Admin Panel", () => {
    expect(getHomePathForRole("ADMIN")).toBe(DASHBOARD_HOME_PATH);
    expect(resolveRouteRedirect("/login", true, "ADMIN")).toBe(DASHBOARD_HOME_PATH);
    expect(resolveRouteRedirect("/register", true, "ADMIN")).toBe(DASHBOARD_HOME_PATH);

    for (const allowedPath of [
      "/",
      "/dashboard",
      "/dashboard/bus",
      "/dashboard/bus/driver",
      "/dashboard/admin",
      "/dashboard/ai",
      "/dashboard/profile",
    ]) {
      expect(resolveRouteRedirect(allowedPath, true, "ADMIN")).toBeNull();
    }
  });

  it("validates safe internal callbackUrl paths and blocks open redirects or auth loops", () => {
    expect(getSafeCallbackUrl("/dashboard/ai?tab=chat")).toBe("/dashboard/ai?tab=chat");
    expect(getSafeCallbackUrl("/tools/course-catalog")).toBe("/tools/course-catalog");
    expect(getSafeCallbackUrl("https://evil.example/phish")).toBeNull();
    expect(getSafeCallbackUrl("//evil.example")).toBeNull();
    expect(getSafeCallbackUrl("/\\evil.example")).toBeNull();
    expect(getSafeCallbackUrl("/login?next=/dashboard")).toBeNull();
    expect(getSafeCallbackUrl("/register")).toBeNull();
    expect(getSafeCallbackUrl("/activate")).toBeNull();
    expect(getSafeCallbackUrl("/activate?renew=2")).toBeNull();
    expect(getSafeCallbackUrl("/activate?renew=1&evil=1")).toBeNull();
    expect(getSafeCallbackUrl("/activate?renew=1")).toBe("/activate?renew=1");
    expect(getSafeCallbackUrl("/\t/evil.example")).toBeNull();
    expect(getSafeCallbackUrl("/\x00/evil.example")).toBeNull();
    expect(getSafeCallbackUrl("/dashboard\r\nSet-Cookie: bad=1")).toBeNull();
  });
});
