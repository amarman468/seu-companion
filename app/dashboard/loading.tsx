import { Loader2 } from "lucide-react";

export default function DashboardLoading() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
      <Loader2 className="w-8 h-8 text-accent animate-spin" />
      <p className="text-text-muted text-sm font-medium animate-pulse">Loading...</p>
    </div>
  );
}
