import Link from "next/link";
import { PublicNavbar } from "@/components/PublicNavbar";
import { SiteFooter } from "@/components/SiteFooter";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-bg-dark text-text-primary">
      <PublicNavbar />
      <main
        id="main-content"
        className="mx-auto flex flex-1 max-w-xl flex-col items-center justify-center gap-4 px-4 pt-[calc(5.5rem+env(safe-area-inset-top,0px))] pb-16 text-center"
      >
        <span className="text-xs font-mono font-semibold uppercase tracking-wider text-accent">
          404
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold">Page not found</h1>
        <p className="text-text-secondary text-sm sm:text-base">
          That page may have moved or is no longer available.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/tools"
            className="inline-flex items-center justify-center min-h-10 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-300 transition-colors"
          >
            Explore Free Tools
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-10 rounded-xl border border-border px-5 py-2.5 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
          >
            Go home
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
