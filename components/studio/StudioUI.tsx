"use client";

import type { ReactNode } from "react";
import { Lock, Info, AlertTriangle, Sparkles, ShieldCheck } from "lucide-react";
import { usePageOverride } from "./StudioContext";

interface StudioPageHeaderProps {
  routePath?: string;
  icon: ReactNode;
  iconAccent?: string;
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  statusPill?: ReactNode;
  actions?: ReactNode;
  extraNotice?: string;
  className?: string;
}

export function StudioPageHeader({
  routePath,
  icon,
  iconAccent,
  title,
  subtitle,
  badge,
  statusPill,
  actions,
  extraNotice,
  className = "",
}: StudioPageHeaderProps) {
  const page = usePageOverride(routePath);
  const resolvedTitle = page.resolveTitle(title);
  const resolvedSubtitle = subtitle ? page.resolveSubtitle(subtitle) : page.override?.customSubtitle || "";
  const overrideNotice = page.noticeBanner;
  const trimmedExtraNotice = extraNotice?.trim() || "";
  const showExtraNotice = Boolean(
    trimmedExtraNotice && trimmedExtraNotice !== overrideNotice
  );

  const noticeTone =
    page.noticeVariant === "warning"
      ? "bg-amber-500/10 border-amber-500/25 text-amber-700 dark:text-amber-300"
      : page.noticeVariant === "accent"
        ? "bg-accent/10 border-accent/25 text-[var(--gradient-text-start)] dark:text-accent"
        : "bg-bg-card/80 border-border/70 text-text-secondary";

  const NoticeIcon =
    page.noticeVariant === "warning"
      ? AlertTriangle
      : page.noticeVariant === "accent"
        ? Sparkles
        : Info;

  return (
    <div
      className={`studio-surface overflow-hidden ${className}`}
    >
      <div className="px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-sm ${
              iconAccent
                ? `bg-gradient-to-br ${iconAccent} text-slate-950`
                : "studio-badge-accent"
            }`}
          >
            {icon}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-xl font-bold tracking-tight text-text-primary leading-tight">
                {resolvedTitle}
              </h1>
              {badge}
              {statusPill}
              {page.isReadOnlyFlag && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                  <Lock className="w-3 h-3" />
                  {page.isAdmin ? "Read-only (Admin bypass)" : "Read-only"}
                </span>
              )}
              {page.isHiddenInNav && page.isAdmin && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent/12 border border-accent/30 text-[var(--gradient-text-start)] dark:text-accent text-[11px] font-semibold">
                  <ShieldCheck className="w-3 h-3" />
                  Hidden in nav
                </span>
              )}
            </div>
            {resolvedSubtitle && (
              <p className="text-xs sm:text-[13px] text-text-muted mt-0.5 leading-snug max-w-2xl">
                {resolvedSubtitle}
              </p>
            )}
          </div>
        </div>

        {actions && (
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap flex-shrink-0">
            {actions}
          </div>
        )}
      </div>

      {overrideNotice && (
        <div
          className={`px-4 sm:px-5 py-2 border-t text-xs flex items-center gap-2 ${noticeTone}`}
        >
          <NoticeIcon className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="leading-snug">{overrideNotice}</span>
        </div>
      )}

      {showExtraNotice && (
        <div className="px-4 sm:px-5 py-2 border-t border-border/70 bg-bg-card/80 text-text-secondary text-xs flex items-center gap-2">
          <Info className="w-3.5 h-3.5 flex-shrink-0 text-[var(--gradient-text-start)] dark:text-accent" />
          <span className="leading-snug">{trimmedExtraNotice}</span>
        </div>
      )}

      {page.isReadOnlyForUser && (
        <div className="px-4 sm:px-5 py-2 border-t border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 flex-shrink-0" />
          <span>This workspace is currently set to read-only by Campus Admin.</span>
        </div>
      )}
    </div>
  );
}

interface StudioStatCardProps {
  icon: ReactNode;
  iconClassName?: string;
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  className?: string;
}

export function StudioStatCard({
  icon,
  iconClassName = "bg-accent/12 text-[var(--gradient-text-start)] dark:text-accent",
  label,
  value,
  hint,
  className = "",
}: StudioStatCardProps) {
  return (
    <div className={`studio-card studio-pad flex items-center gap-3 min-w-0 ${className}`}>
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${iconClassName}`}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">
          {label}
        </p>
        <div className="text-lg sm:text-xl font-bold text-text-primary font-mono tabular-nums leading-tight mt-0.5 truncate">
          {value}
        </div>
        {hint && (
          <div className="text-[11px] text-text-muted mt-0.5 truncate">{hint}</div>
        )}
      </div>
    </div>
  );
}

interface StudioToolbarProps {
  children: ReactNode;
  className?: string;
}

export function StudioToolbar({ children, className = "" }: StudioToolbarProps) {
  return (
    <div
      className={`studio-card p-2.5 sm:p-3 flex flex-col sm:flex-row sm:items-center gap-2.5 ${className}`}
    >
      {children}
    </div>
  );
}

interface StudioEmptyStateProps {
  icon: ReactNode;
  iconAccent?: string;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function StudioEmptyState({
  icon,
  iconAccent,
  title,
  description,
  action,
  className = "",
}: StudioEmptyStateProps) {
  return (
    <div
      className={`studio-card px-6 py-12 flex flex-col items-center justify-center text-center ${className}`}
    >
      <div
        className={`w-14 h-14 rounded-3xl flex items-center justify-center mb-3.5 shadow-sm ${
          iconAccent
            ? `bg-gradient-to-br ${iconAccent} text-slate-950`
            : "studio-badge-accent"
        }`}
      >
        {icon}
      </div>
      <h3 className="text-sm sm:text-base font-bold text-text-primary">{title}</h3>
      <p className="text-xs sm:text-sm text-text-muted mt-1 max-w-sm leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

interface StudioSectionProps {
  title?: string;
  subtitle?: string;
  badge?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function StudioSection({
  title,
  subtitle,
  badge,
  actions,
  children,
  className = "",
  bodyClassName = "studio-pad",
}: StudioSectionProps) {
  return (
    <section className={`studio-card overflow-hidden ${className}`}>
      {(title || actions) && (
        <div className="px-4 py-3 sm:px-5 border-b border-border/80 bg-bg-sidebar/40 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {title && (
                <h2 className="text-sm font-bold text-text-primary truncate">{title}</h2>
              )}
              {badge}
            </div>
            {subtitle && (
              <p className="text-[11px] text-text-muted mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex items-center gap-2 flex-shrink-0">{actions}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
