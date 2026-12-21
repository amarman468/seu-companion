"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Copy, Check, Share2, Eye, Clock, Code2, User, Download } from "lucide-react";
import { toast } from "sonner";
import type { PublicCodeSnippet } from "@/lib/codeshare";
import { CODESHARE_LANGUAGES } from "../constants";

const LANG_EXT_MAP: Record<string, string> = {
  cpp: "cpp",
  c: "c",
  java: "java",
  python: "py",
  javascript: "js",
  typescript: "ts",
  sql: "sql",
  html: "html",
  css: "css",
  bash: "sh",
  text: "txt",
};

export function CodeSnippetViewerClient({ snippet }: { snippet: PublicCodeSnippet }) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const langLabel =
    CODESHARE_LANGUAGES.find((l) => l.id === snippet.language)?.label || snippet.language.toUpperCase();
  const lines = snippet.code.split("\n");

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(snippet.code);
      setCopiedCode(true);
      toast.success("Copied code to clipboard!");
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast.error("Failed to copy code.");
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      toast.success("Share link copied!");
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast.error("Failed to copy link.");
    }
  };

  const downloadFile = () => {
    const ext = LANG_EXT_MAP[snippet.language] || "txt";
    const safeBase =
      snippet.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48) || `snippet-${snippet.slug}`;
    const blob = new Blob([snippet.code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeBase}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast.success(`Downloaded ${safeBase}.${ext}`);
  };

  const expiresDate = new Date(snippet.expiresAt).toLocaleDateString("en-US", {
    timeZone: "Asia/Dhaka",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/tools/codeshare"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-secondary hover:text-accent"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> New CodeShare Snippet
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-bg-card hover:border-accent text-xs font-semibold text-text-primary"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Share2 className="w-3.5 h-3.5" />}
            {copiedLink ? "Link Copied" : "Share Link"}
          </button>
          <button
            type="button"
            onClick={downloadFile}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-bg-card hover:border-accent text-xs font-semibold text-text-primary"
          >
            <Download className="w-3.5 h-3.5" />
            Download
          </button>
          <button
            type="button"
            onClick={copyCode}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-bold hover:opacity-95"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedCode ? "Copied Code" : "Copy Code"}
          </button>
        </div>
      </div>

      <div className="glass-card overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-accent/15 text-accent text-[11px] font-mono font-bold">
                <Code2 className="w-3 h-3" /> {langLabel}
              </span>
              <span className="text-[11px] font-mono text-text-muted">ID: {snippet.slug}</span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-text-primary mt-1">{snippet.title}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted">
            {snippet.authorName && (
              <span className="inline-flex items-center gap-1">
                <User className="w-3.5 h-3.5" /> {snippet.authorName}
              </span>
            )}
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Eye className="w-3.5 h-3.5" /> {snippet.views} view{snippet.views === 1 ? "" : "s"}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> Expires {expiresDate}
            </span>
          </div>
        </div>

        <div className="bg-slate-950 text-slate-100 overflow-x-auto p-4 text-xs sm:text-sm font-mono leading-relaxed">
          <table className="w-full border-collapse">
            <tbody>
              {lines.map((line, idx) => (
                <tr key={idx} className="hover:bg-white/5">
                  <td className="select-none pr-4 text-right text-slate-500 align-top w-10">
                    {idx + 1}
                  </td>
                  <td className="whitespace-pre text-slate-100">{line || " "}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
