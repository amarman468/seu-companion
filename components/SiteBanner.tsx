"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { AlertTriangle, Info, ShieldAlert, Wrench, ArrowRight } from "lucide-react";
import type { AppSettings } from "@/lib/site-config-types";

export function SiteBanner({ banner }: { banner: AppSettings["banner"] }) {
  const pathname = usePathname();
  if (!banner.enabled || !banner.message.trim()) return null;
  if (pathname?.startsWith("/dashboard/admin")) return null;

  const styles =
    banner.variant === "urgent"
      ? "bg-red-600 text-white border-red-400/40"
      : banner.variant === "warning"
        ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-500/40"
        : "bg-primary text-white border-primary-light/40";

  const ctaStyles =
    banner.variant === "warning"
      ? "bg-slate-950/12 hover:bg-slate-950/20 text-slate-950 border border-slate-950/15"
      : "bg-white/15 hover:bg-white/25 text-white border border-white/20";

  const Icon =
    banner.variant === "urgent"
      ? ShieldAlert
      : banner.variant === "warning"
        ? AlertTriangle
        : Info;

  const isExternal = Boolean(banner.href && /^https:\/\//i.test(banner.href));

  return (
    <div
      role="status"
      className={`w-full border-b px-3 py-2 text-xs font-medium relative z-[60] ${styles}`}
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-center">
        <span className="inline-flex items-center gap-1.5 leading-snug">
          <Icon className="w-3.5 h-3.5 flex-shrink-0" />
          <span>{banner.message}</span>
        </span>
        {banner.href &&
          (isExternal ? (
            <a
              href={banner.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-colors duration-150 ${ctaStyles}`}
            >
              {banner.ctaLabel || "Learn more"}
              <ArrowRight className="w-3 h-3" />
            </a>
          ) : (
            <Link
              href={banner.href}
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-colors duration-150 ${ctaStyles}`}
            >
              {banner.ctaLabel || "Open"}
              <ArrowRight className="w-3 h-3" />
            </Link>
          ))}
      </div>
    </div>
  );
}

export function MaintenanceGate({
  maintenanceMode,
  maintenanceMessage,
  children,
}: {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const isAdmin = role === "ADMIN";

  if (!maintenanceMode) return <>{children}</>;

  const isBypassRoute =
    pathname === "/login" ||
    pathname?.startsWith("/dashboard/admin") ||
    pathname?.startsWith("/api/");

  if (isAdmin) {
    return (
      <>
        <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] sm:bottom-4 left-4 z-[90] inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-[11px] font-bold shadow-lg border border-amber-500/40">
          <Wrench className="w-3.5 h-3.5 flex-shrink-0" />
          <span>Maintenance Mode ON (Admin Bypass)</span>
          <Link
            href="/dashboard/admin"
            className="px-2 py-0.5 rounded-full bg-slate-950/15 hover:bg-slate-950/25 transition-colors duration-150"
          >
            Control
          </Link>
        </div>
        {children}
      </>
    );
  }

  if (isBypassRoute) return <>{children}</>;

  return (
    <div className="min-h-svh flex items-center justify-center bg-bg-dark text-text-primary px-4 py-16">
      <div className="studio-card max-w-md w-full p-6 sm:p-8 text-center space-y-4">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center mx-auto shadow-sm">
          <Wrench className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <span className="studio-pill font-mono uppercase tracking-wider text-[10px]">
            System Status
          </span>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-text-primary">
            Scheduled Maintenance
          </h1>
          <p className="text-sm text-text-secondary leading-relaxed">
            {maintenanceMessage ||
              "SEU Companion is undergoing scheduled maintenance. Please check back shortly."}
          </p>
        </div>
        <div className="pt-2">
          <Link
            href="/login?callbackUrl=%2Fdashboard%2Fadmin"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-bg-card border border-border/80 hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors duration-150"
          >
            Admin Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
