import { PublicNavbar } from "@/components/PublicNavbar";
import { SiteFooter } from "@/components/SiteFooter";

export default function ToolsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative isolate min-h-svh flex flex-col bg-bg-dark text-text-primary">
      <div
        aria-hidden="true"
        className="no-print pointer-events-none fixed inset-x-0 top-0 h-72 -z-10 bg-[radial-gradient(ellipse_at_top,color-mix(in_srgb,var(--brand-accent)_6%,transparent),transparent_70%)]"
      />
      <PublicNavbar />
      <main
        id="main-content"
        className="flex-1 min-w-0 pt-[calc(4.75rem+env(safe-area-inset-top,0px))] sm:pt-[calc(5.5rem+env(safe-area-inset-top,0px))] pb-16 sm:pb-20 pl-[calc(1rem+env(safe-area-inset-left,0px))] pr-[calc(1rem+env(safe-area-inset-right,0px))] sm:pl-[calc(1.5rem+env(safe-area-inset-left,0px))] sm:pr-[calc(1.5rem+env(safe-area-inset-right,0px))] lg:pl-[calc(2rem+env(safe-area-inset-left,0px))] lg:pr-[calc(2rem+env(safe-area-inset-right,0px))] max-w-7xl w-full mx-auto"
      >
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
