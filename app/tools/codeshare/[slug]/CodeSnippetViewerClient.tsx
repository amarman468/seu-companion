"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Copy,
  Check,
  Share2,
  Eye,
  Clock,
  Code2,
  User,
  Download,
  FileText,
} from "lucide-react";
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
  const [rawView, setRawView] = useState(false);

  const langLabel =
    CODESHARE_LANGUAGES.find((l) => l.id === snippet.language)?.label ||
    snippet.language.toUpperCase();
  const ext = LANG_EXT_MAP[snippet.language] || "txt";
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
      {/* Top Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/tools/codeshare"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border/80 bg-bg-card hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> New CodeShare Snippet
        </Link>

        <span className="studio-pill font-mono tabular-nums">
          ID: {snippet.slug} · {lines.length} {lines.length === 1 ? "line" : "lines"}
        </span>
      </div>

      {/* Studio Snippet Header */}
      <div className="studio-surface overflow-hidden">
        <div className="px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-teal-400 to-emerald-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
              <Code2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-xl font-bold tracking-tight text-text-primary leading-tight break-words">
                  {snippet.title}
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-500/15 border border-teal-500/30 text-teal-700 dark:text-teal-300 text-[11px] font-mono font-bold">
                  {langLabel}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted mt-1">
                {snippet.authorName && (
                  <span className="inline-flex items-center gap-1">
                    <User className="w-3.5 h-3.5" /> {snippet.authorName}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Eye className="w-3.5 h-3.5" /> {snippet.views} view
                  {snippet.views === 1 ? "" : "s"}
                </span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Clock className="w-3.5 h-3.5" /> Expires {expiresDate}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => setRawView((prev) => !prev)}
              aria-pressed={rawView}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                rawView
                  ? "bg-teal-500/15 border-teal-500/40 text-teal-700 dark:text-teal-300"
                  : "border-border bg-bg-card hover:border-border-hover text-text-primary"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              {rawView ? "Formatted" : "Raw"}
            </button>
            <button
              type="button"
              onClick={copyLink}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-bg-card hover:border-border-hover text-xs font-semibold text-text-primary transition-colors"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Share2 className="w-3.5 h-3.5" />
              )}
              {copiedLink ? "Copied" : "Share"}
            </button>
            <button
              type="button"
              onClick={downloadFile}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-bg-card hover:border-border-hover text-xs font-semibold text-text-primary transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              .{ext}
            </button>
            <button
              type="button"
              onClick={copyCode}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCode ? "Copied Code" : "Copy Code"}
            </button>
          </div>
        </div>
      </div>

      {/* Crisp Code Surface */}
      <div className="studio-card overflow-hidden">
        <div className="px-4 py-2.5 border-b border-border/80 bg-bg-sidebar/60 flex items-center justify-between gap-2 text-[11px] font-mono text-text-muted">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex items-center gap-1.5" aria-hidden="true">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/70" />
            </span>
            <span className="truncate text-text-secondary font-semibold">
              {snippet.slug}.{ext}
            </span>
          </div>
          <span className="tabular-nums flex-shrink-0">
            {lines.length} {lines.length === 1 ? "line" : "lines"} ·{" "}
            {snippet.code.length.toLocaleString("en-US")} chars
          </span>
        </div>

        <div className="bg-slate-950 text-slate-100 overflow-x-auto p-4 text-xs sm:text-sm font-mono leading-relaxed">
          {rawView ? (
            <pre className="whitespace-pre text-slate-100 select-all">{snippet.code}</pre>
          ) : (
            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line, idx) => (
                  <tr key={idx} className="hover:bg-white/5 transition-colors">
                    <td className="select-none pr-4 text-right text-slate-500 align-top w-10 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="whitespace-pre text-slate-100">{line || " "}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
