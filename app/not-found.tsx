import Link from "next/link";
import { Compass, Home, Wrench } from "lucide-react";
import { PublicNavbar } from "@/components/PublicNavbar";
import { SiteFooter } from "@/components/SiteFooter";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-bg-dark text-text-primary">
      <PublicNavbar />
      <main
        id="main-content"
        className="mx-auto flex flex-1 w-full max-w-xl items-center justify-center px-4 pt-[calc(5.5rem+env(safe-area-inset-top,0px))] pb-16"
      >
        <div className="studio-card w-full max-w-md p-6 sm:p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center mx-auto shadow-sm">
            <Compass className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <span className="studio-pill font-mono tabular-nums uppercase tracking-wider text-[11px] text-accent">
              404 · Not Found
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">
              Page not found
            </h1>
            <p className="text-text-secondary text-sm leading-relaxed">
              That page may have moved, been archived, or is no longer available.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <Link
              href="/tools"
              className="inline-flex items-center justify-center gap-1.5 min-h-10 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:opacity-95 transition-opacity duration-150 shadow-xs"
            >
              <Wrench className="w-4 h-4" /> Explore Free Tools
            </Link>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-1.5 min-h-10 rounded-xl bg-bg-card border border-border/80 px-5 py-2.5 text-sm font-semibold text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors duration-150"
            >
              <Home className="w-4 h-4" /> Go home
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
