import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { PublicNavbar } from "@/components/PublicNavbar";

export default function ToolsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh flex flex-col bg-bg-dark text-text-primary">
      <PublicNavbar />
      <main className="flex-1 pt-16 sm:pt-20 pb-16 px-4 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
        {children}
      </main>
      <footer className="no-print border-t border-border py-6 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-text-muted">
          <Link href="/" className="flex items-center gap-2 text-text-primary font-semibold">
            <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-primary-light to-accent flex items-center justify-center">
              <GraduationCap className="w-3.5 h-3.5 text-white" />
            </span>
            SEU <span className="gradient-text">Companion</span>
          </Link>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link href="/tools" className="hover:text-text-primary">All Tools</Link>
            <Link href="/tools/seu-hub" className="hover:text-text-primary">SEU Hub</Link>
            <Link href="/dashboard" className="hover:text-text-primary">Student Dashboard</Link>
            <Link href="/register" className="hover:text-text-primary">Free Cloud Sync</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
