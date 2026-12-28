import Link from "next/link";
import { Code2 } from "lucide-react";
import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { buildToolMetadata } from "@/lib/seo";
import { getLiveAppSettings } from "@/lib/site-config";
import { ToolStructuredData } from "@/components/ToolStructuredData";
import { CodeShareClient } from "./CodeShareClient";

export const metadata = buildToolMetadata("codeshare");
export const dynamic = "force-dynamic";

async function getCodeShareBlockReason(): Promise<string | null> {
  let role: string | null = null;
  try {
    const session = await auth();
    if (session?.user?.id) {
      const dbUser = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { role: true, isBanned: true },
      });
      if (dbUser && !dbUser.isBanned) {
        role = dbUser.role;
      }
    }
  } catch {
    // Public tool page
  }

  if (role === "ADMIN") return null;

  const settings = await getLiveAppSettings();
  if (settings.maintenanceMode) {
    return (
      settings.maintenanceMessage ||
      "SEU Companion is undergoing scheduled maintenance. Please check back shortly."
    );
  }
  if (settings.features.codeShare === false) {
    return "SEU CodeShare is temporarily paused by the administrator.";
  }
  return null;
}

export default async function CodeSharePage() {
  const blockReason = await getCodeShareBlockReason();
  if (blockReason) {
    return (
      <>
        <ToolStructuredData slug="codeshare" />
        <div className="studio-card p-8 sm:p-10 text-center max-w-lg mx-auto space-y-3">
          <Code2 className="w-10 h-10 text-text-muted mx-auto" />
          <h1 className="text-xl font-bold text-text-primary">CodeShare Temporarily Unavailable</h1>
          <p className="text-sm text-text-secondary">{blockReason}</p>
          <Link
            href="/tools"
            className="inline-flex items-center justify-center px-4 py-2 text-xs studio-cta"
          >
            Back to Student Toolkit
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <ToolStructuredData slug="codeshare" />
      <CodeShareClient />
    </>
  );
}
