import Link from "next/link";
import { RefreshCw, ShieldCheck, Wrench } from "lucide-react";

const DEFAULT_MAINTENANCE_MESSAGE =
  "SEU Companion is undergoing scheduled maintenance. Please check back shortly.";

export function ServerMaintenanceView({
  message,
  refreshHref = "",
}: {
  message?: string | null;
  refreshHref?: string;
}) {
  const displayMessage = message?.trim() || DEFAULT_MAINTENANCE_MESSAGE;

  return (
    <section
      role="status"
      aria-live="polite"
      className="min-h-[70dvh] w-full flex items-center justify-center bg-bg-dark text-text-primary px-4 py-12 sm:py-16"
    >
      <div className="studio-card max-w-md w-full p-6 sm:p-8 text-center space-y-5">
        <div className="w-16 h-16 rounded-3xl studio-badge-accent flex items-center justify-center mx-auto shadow-sm">
          <Wrench className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <span className="studio-pill font-mono uppercase tracking-wider text-[10px]">
            System Status · 503
          </span>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-text-primary">
            Scheduled Maintenance
          </h1>
          <p className="text-sm text-text-secondary leading-relaxed">
            {displayMessage}
          </p>
        </div>

        <div className="pt-1 flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <a
            href={refreshHref}
            className="studio-cta w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold shadow-sm"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Refresh Status
          </a>
          <Link
            href="/login?staff=1"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-bg-input border border-border/80 hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors duration-150"
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            Admin Sign In
          </Link>
        </div>
      </div>
    </section>
  );
}

export default ServerMaintenanceView;
