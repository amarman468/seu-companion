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
      ? "bg-red-600 text-white border-red-500/40"
      : banner.variant === "warning"
        ? "bg-amber-400 text-slate-950 border-amber-500/40"
        : "bg-primary text-white border-primary/40";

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
        <Icon className="w-3.5 h-3.5 flex-shrink-0" />
        <span>{banner.message}</span>
        {banner.href && (
          isExternal ? (
            <a
              href={banner.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 underline underline-offset-2 font-bold hover:opacity-85"
            >
              {banner.ctaLabel || "Learn more"}
              <ArrowRight className="w-3 h-3" />
            </a>
          ) : (
            <Link
              href={banner.href}
              className="inline-flex items-center gap-1 underline underline-offset-2 font-bold hover:opacity-85"
            >
              {banner.ctaLabel || "Open"}
              <ArrowRight className="w-3 h-3" />
            </Link>
          )
        )}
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
        <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] sm:bottom-4 left-4 z-[90] inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-bold shadow-lg border border-amber-500/40">
          <Wrench className="w-3.5 h-3.5" />
          <span>Maintenance Mode ON (Admin Bypass)</span>
          <Link href="/dashboard/admin" className="underline ml-1">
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
      <div className="glass-card max-w-md w-full p-6 sm:p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-500">
          <Wrench className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold tracking-tight">Scheduled Maintenance</h1>
        <p className="text-sm text-text-secondary leading-relaxed">
          {maintenanceMessage ||
            "SEU Companion is undergoing scheduled maintenance. Please check back shortly."}
        </p>
        <div className="pt-2">
          <Link
            href="/login?callbackUrl=%2Fdashboard%2Fadmin"
            className="inline-flex items-center gap-1.5 text-xs text-text-muted hover:text-text-primary underline underline-offset-2"
          >
            Admin Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
