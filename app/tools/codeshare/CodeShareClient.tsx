"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Code2,
  Share2,
  Copy,
  Check,
  Clock,
  Loader2,
  Search,
  Sparkles,
  FileCode2,
} from "lucide-react";
import { toast } from "sonner";
import { createCodeSnippetAction } from "./actions";
import { CODESHARE_LANGUAGES } from "./constants";

const STARTER_SAMPLE = `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    cout << "Hello from SEU Lab!" << "\\n";
    return 0;
}`;

export function CodeShareClient() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState("cpp");
  const [authorName, setAuthorName] = useState("");
  const [expiryHours, setExpiryHours] = useState<"24" | "168" | "720">("168");
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [createdSlug, setCreatedSlug] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [lookupCode, setLookupCode] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) {
      toast.error("Paste some code before creating a share link.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await createCodeSnippetAction({
        title: title.trim() || `SEU ${language.toUpperCase()} Lab Snippet`,
        language,
        code,
        authorName: authorName.trim(),
        expiryHours,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setCreatedSlug(res.slug);
      toast.success(`CodeShare link created: /tools/codeshare/${res.slug}`);
    } catch {
      toast.error("Network error while creating share link.");
    } finally {
      setSubmitting(false);
    }
  };

  const shareUrl =
    createdSlug && typeof window !== "undefined"
      ? `${window.location.origin}/tools/codeshare/${createdSlug}`
      : createdSlug
        ? `/tools/codeshare/${createdSlug}`
        : "";

  const copyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedUrl(true);
      toast.success("Copied share link!");
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      toast.error("Could not copy link.");
    }
  };

  const handleOpenCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupCode
      .trim()
      .split(/[?#]/)[0]
      .replace(/^.*\/codeshare\//i, "")
      .replace(/[^a-z0-9]/gi, "")
      .toLowerCase();
    if (cleaned.length < 4) {
      toast.error("Enter a valid CodeShare ID (e.g. a7k9x2p).");
      return;
    }
    router.push(`/tools/codeshare/${cleaned}`);
  };

  const lineCount = code ? code.split("\n").length : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-xs font-semibold mb-2">
            <Code2 className="w-3.5 h-3.5" /> Free Lab Tool · No Sign-In Needed
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-text-primary">
            SEU CodeShare
          </h1>
          <p className="text-sm text-text-secondary mt-1 max-w-2xl">
            Paste C++, Java, Python, or SQL code during CSE/SWE/ICT labs and get an instant short
            share link for teammates or projectors — auto-expiring with zero login required.
          </p>
        </div>

        {/* Open existing snippet by short code */}
        <form onSubmit={handleOpenCode} className="flex items-center gap-2 self-start md:self-auto">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={lookupCode}
              onChange={(e) => setLookupCode(e.target.value)}
              placeholder="Open code ID..."
              className="pl-8 pr-3 py-2 rounded-xl bg-bg-card border border-border text-xs font-mono text-text-primary w-40 sm:w-44 focus:outline-none focus:border-accent"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl border border-border bg-bg-card hover:border-accent text-xs font-semibold text-text-primary transition-colors"
          >
            Open
          </button>
        </form>
      </div>

      {/* Created Link Banner */}
      {createdSlug && (
        <div className="glass-card p-4 sm:p-5 border-emerald-500/40 bg-emerald-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
              Snippet Live &amp; Ready to Share
            </p>
            <p className="text-sm font-mono font-semibold text-text-primary truncate mt-0.5">
              {shareUrl}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={copyShareUrl}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:opacity-95"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedUrl ? "Copied!" : "Copy Link"}
            </button>
            <Link
              href={`/tools/codeshare/${createdSlug}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-bg-card text-xs font-semibold text-text-primary hover:border-accent"
            >
              View Page →
            </Link>
          </div>
        </div>
      )}

      {/* Editor Form */}
      <form onSubmit={handleSubmit} className="glass-card p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-text-secondary">Snippet Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              placeholder="e.g. CSE265 Dijkstra Lab Solution"
              className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-text-secondary">Language</span>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
            >
              {CODESHARE_LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-text-secondary">Auto-Expire</span>
            <select
              value={expiryHours}
              onChange={(e) => setExpiryHours(e.target.value as "24" | "168" | "720")}
              className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="24">24 Hours</option>
              <option value="168">7 Days (Default)</option>
              <option value="720">30 Days</option>
            </select>
          </label>
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-text-secondary flex items-center gap-1.5">
              <FileCode2 className="w-3.5 h-3.5 text-accent" />
              Code ({lineCount} {lineCount === 1 ? "line" : "lines"} · {code.length.toLocaleString()} / 50,000 chars)
            </span>
            <button
              type="button"
              onClick={() => {
                setCode(STARTER_SAMPLE);
                setLanguage("cpp");
                if (!title) setTitle("C++ Fast I/O Lab Template");
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              <Sparkles className="w-3 h-3" /> Load C++ Template
            </button>
          </div>
          <textarea
            rows={14}
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            maxLength={50_000}
            spellCheck={false}
            placeholder="Paste your code here..."
            className="w-full rounded-xl bg-slate-950 text-slate-100 border border-border p-3.5 text-xs sm:text-sm font-mono leading-relaxed focus:outline-none focus:border-accent"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 max-w-xs w-full">
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              maxLength={50}
              placeholder="Your name / batch (optional)"
              className="w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
            />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-text-muted inline-flex items-center gap-1">
              <Clock className="w-3 h-3" /> Public link · do not paste passwords
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs sm:text-sm font-bold hover:opacity-95 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              Create Share Link
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
