import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Code2 } from "lucide-react";
import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { getCodeSnippetBySlug } from "@/lib/codeshare";
import { getLiveAppSettings } from "@/lib/site-config";
import { CodeSnippetViewerClient } from "./CodeSnippetViewerClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shared Code Snippet — SEU CodeShare",
  description: "Temporary shared lab code snippet on SEU Companion CodeShare.",
  robots: { index: false, follow: false },
};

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
    // Public snippet viewer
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

export default async function CodeSnippetPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const blockReason = await getCodeShareBlockReason();
  if (blockReason) {
    return (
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
    );
  }

  const { slug } = await params;
  const snippet = await getCodeSnippetBySlug(slug);

  if (!snippet) {
    if (!/^[a-z0-9]{4,16}$/i.test(slug)) {
      notFound();
    }
    return (
      <div className="studio-card p-8 sm:p-10 text-center max-w-lg mx-auto space-y-3">
        <Code2 className="w-10 h-10 text-text-muted mx-auto" />
        <h1 className="text-xl font-bold text-text-primary">Snippet Not Found or Expired</h1>
        <p className="text-sm text-text-secondary">
          This CodeShare link (<code className="font-mono">{slug}</code>) does not exist or has
          already passed its expiration window.
        </p>
        <Link
          href="/tools/codeshare"
          className="inline-flex items-center justify-center px-4 py-2 text-xs studio-cta"
        >
          Create a New CodeShare Snippet
        </Link>
      </div>
    );
  }

  return <CodeSnippetViewerClient snippet={snippet} />;
}
