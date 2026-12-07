"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Library, Search, X, Clock, ChevronDown, BookOpen, Sparkles } from "lucide-react";

export interface CatalogCourse {
  code: string;
  title: string;
  credits: number;
  prerequisites: string[];
  topics?: string[];
}

export interface CatalogData {
  course_catalog: CatalogCourse[];
  electives: {
    group_A_without_lab: CatalogCourse[];
    group_B_with_lab: CatalogCourse[];
  };
}

type CategoryKey = "all" | "core" | "electiveA" | "electiveB";

function normCode(code: string): string {
  return (code || "").replace(/\s+/g, "").toUpperCase();
}

export function CourseCatalogClient({ data }: { data: CatalogData }) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [category, setCategory] = useState<CategoryKey>("all");
  const [openCodes, setOpenCodes] = useState<Set<string>>(new Set());
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const qParam = new URLSearchParams(window.location.search).get("q");
      if (qParam) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setQuery(qParam);
      }
    } catch {
      // Ignore
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape" && document.activeElement === searchRef.current) {
        searchRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Deduplicate catalog & hydrate syllabus topics onto Group A/B electives from course_catalog
  const normalizedCatalog = useMemo(() => {
    const topicsByCode = new Map<string, string[]>();
    for (const c of data.course_catalog) {
      if (c.topics?.length) {
        topicsByCode.set(normCode(c.code), c.topics);
      }
    }

    const hydrate = (list: CatalogCourse[]) =>
      list.map((c) => ({
        ...c,
        topics: c.topics?.length ? c.topics : topicsByCode.get(normCode(c.code)) || [],
      }));

    const electiveA = hydrate(data.electives.group_A_without_lab);
    const electiveB = hydrate(data.electives.group_B_with_lab);
    const electiveCodes = new Set([
      ...electiveA.map((c) => normCode(c.code)),
      ...electiveB.map((c) => normCode(c.code)),
    ]);

    const seenAll = new Set<string>();
    const all: CatalogCourse[] = [];
    for (const c of [...data.course_catalog, ...electiveA, ...electiveB]) {
      const key = normCode(c.code);
      if (seenAll.has(key)) continue;
      seenAll.add(key);
      all.push({
        ...c,
        topics: c.topics?.length ? c.topics : topicsByCode.get(key) || [],
      });
    }

    const core = all.filter((c) => !electiveCodes.has(normCode(c.code)));
    return { all, core, electiveA, electiveB };
  }, [data]);

  const totalCount = normalizedCatalog.all.length;

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const filterList = (list: CatalogCourse[]) => {
      if (!q) return list;
      return list.filter(
        (c) =>
          c.code.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.prerequisites.some((p) => p.toLowerCase().includes(q)) ||
          (c.topics || []).some((t) => t.toLowerCase().includes(q))
      );
    };
    return {
      all: filterList(normalizedCatalog.all),
      core: filterList(normalizedCatalog.core),
      electiveA: filterList(normalizedCatalog.electiveA),
      electiveB: filterList(normalizedCatalog.electiveB),
    };
  }, [normalizedCatalog, deferredQuery]);

  const activeList = filtered[category];

  const toggleTopics = (code: string) => {
    setOpenCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent/10 border border-accent/25 text-xs font-medium text-accent">
          <Library className="w-3.5 h-3.5" /> {totalCount} SEU CSE Courses Available
        </span>
        <h1 className="text-2xl sm:text-4xl font-bold">SEU CSE Course Catalog</h1>
        <p className="text-sm text-text-secondary max-w-2xl">
          Search core courses and Group A / B electives by course code, title, prerequisites, or
          syllabus topics. Press <kbd className="px-1.5 py-0.5 text-[11px] rounded bg-bg-card border border-border font-mono">/</kbd> to search.
        </p>
      </div>

      {/* Sticky Search + Category Switcher */}
      <div className="static [@media(min-height:520px)]:sticky top-[calc(env(safe-area-inset-top,0px)+3.5rem)] sm:top-[calc(env(safe-area-inset-top,0px)+4rem)] z-30 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-3 bg-bg-dark/90 backdrop-blur-md border-y border-border space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search code (CSE261), title (Algorithms), or topic (Trees)..."
              className="w-full rounded-xl bg-bg-card border border-border pl-10 pr-10 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="inline-flex rounded-xl border border-border bg-bg-card p-1 gap-1 self-start lg:self-auto lg:flex-shrink-0 overflow-x-auto hide-scrollbar max-w-full">
            {(
              [
                { key: "all", label: "All", count: filtered.all.length },
                { key: "core", label: "Core", count: filtered.core.length },
                { key: "electiveA", label: "Elective A (Theory)", count: filtered.electiveA.length },
                { key: "electiveB", label: "Elective B (With Lab)", count: filtered.electiveB.length },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setCategory(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  category === tab.key
                    ? "bg-amber-400 text-slate-950"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {tab.label}
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                    category === tab.key ? "bg-slate-950/15" : "bg-bg-dark/60"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {query.trim() && (
          <p className="text-xs text-text-muted">
            Showing <strong className="text-text-primary">{activeList.length}</strong> match
            {activeList.length === 1 ? "" : "es"} in this tab for &ldquo;{query.trim()}&rdquo;
          </p>
        )}
      </div>

      {/* Course Cards */}
      {activeList.length === 0 ? (
        <div className="glass-card p-10 text-center space-y-3">
          <BookOpen className="w-9 h-9 text-text-muted mx-auto" />
          <p className="text-sm font-semibold text-text-primary">No matching courses in this category</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setQuery("")}
              className="px-3.5 py-2 rounded-xl border border-border text-xs font-medium text-text-primary hover:bg-bg-card-hover"
            >
              Clear Search
            </button>
            {category !== "all" && (
              <button
                type="button"
                onClick={() => setCategory("all")}
                className="px-3.5 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-semibold"
              >
                View All Courses
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {activeList.map((course) => {
            const prereqs = course.prerequisites.filter((p) => p && p.toLowerCase() !== "nil");
            const topics = course.topics || [];
            const isOpen = openCodes.has(course.code);

            return (
              <div key={course.code} className="glass-card p-5 flex flex-col justify-between gap-3">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-primary/15 border border-primary/25 font-mono text-xs font-bold text-accent">
                      {course.code}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-text-muted font-mono">
                      <Clock className="w-3.5 h-3.5" /> {course.credits} cr
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-text-primary leading-snug">
                    {course.title}
                  </h3>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-text-muted">Prereq:</span>
                    {prereqs.length === 0 ? (
                      <span className="text-[11px] italic text-text-muted">None required</span>
                    ) : (
                      prereqs.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => {
                            setCategory("all");
                            setQuery(p);
                          }}
                          title={`Search prerequisite ${p}`}
                          className="px-2 py-0.5 rounded-md border border-border bg-bg-dark/60 font-mono text-[11px] text-text-secondary hover:border-accent hover:text-accent transition-colors"
                        >
                          {p}
                        </button>
                      ))
                    )}
                  </div>
                </div>

                {topics.length > 0 && (
                  <div className="pt-2 border-t border-border">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleTopics(course.code)}
                      className="w-full flex items-center justify-between py-1.5 text-xs font-medium text-text-secondary hover:text-text-primary"
                    >
                      <span>Course Topics ({topics.length})</span>
                      <ChevronDown
                        className={`w-4 h-4 transition-transform ${isOpen ? "rotate-180" : ""}`}
                      />
                    </button>
                    {isOpen && (
                      <div className="mt-2 space-y-3">
                        <ul className="space-y-1 pl-4 list-disc text-xs text-text-secondary">
                          {topics.map((topic, idx) => (
                            <li key={idx}>{topic}</li>
                          ))}
                        </ul>
                        <Link
                          href={`/dashboard/ai?tab=quiz&code=${encodeURIComponent(course.code)}&topic=${encodeURIComponent(course.title)}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent/15 border border-accent/30 text-accent text-[11px] font-semibold hover:bg-accent/25 transition-colors"
                        >
                          <Sparkles className="w-3 h-3" /> Practice AI Smart Quiz
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
