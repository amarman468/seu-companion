import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Code2 } from "lucide-react";
import { getCodeSnippetBySlug } from "@/lib/codeshare";
import { CodeSnippetViewerClient } from "./CodeSnippetViewerClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shared Code Snippet — SEU CodeShare",
  description: "Temporary shared lab code snippet on SEU Companion CodeShare.",
  robots: { index: false, follow: false },
};

export default async function CodeSnippetPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const snippet = await getCodeSnippetBySlug(slug);

  if (!snippet) {
    if (!/^[a-z0-9]{4,16}$/i.test(slug)) {
      notFound();
    }
    return (
      <div className="glass-card p-8 sm:p-10 text-center max-w-lg mx-auto space-y-3">
        <Code2 className="w-10 h-10 text-text-muted mx-auto" />
        <h1 className="text-xl font-bold text-text-primary">Snippet Not Found or Expired</h1>
        <p className="text-sm text-text-secondary">
          This CodeShare link (<code className="font-mono">{slug}</code>) does not exist or has
          already passed its expiration window.
        </p>
        <Link
          href="/tools/codeshare"
          className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:opacity-95"
        >
          Create a New CodeShare Snippet
        </Link>
      </div>
    );
  }

  return <CodeSnippetViewerClient snippet={snippet} />;
}
