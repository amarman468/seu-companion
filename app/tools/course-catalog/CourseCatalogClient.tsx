"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  Library,
  Search,
  X,
  Clock,
  ChevronDown,
  BookOpen,
  Sparkles,
  GraduationCap,
  Layers,
  ExternalLink,
  Zap,
  Users,
  Star,
  Lock,
} from "lucide-react";
import {
  buildAiQuizHref,
  buildAiStudyHref,
  buildAiSyllabusHref,
  extractPrereqCodes,
  getProgramCatalogCourses,
  normalizeCourseCode,
  type FlattenedCatalogCourse,
  type SeuProgramCurriculum,
} from "@/lib/curriculum-data";
import type {
  PublicCourseFacultyEntry,
  PublicFacultyOption,
  ViewerAccessLevel,
} from "@/lib/course-faculty";
import { stripCourseSectionSuffix } from "@/lib/course-faculty-utils";
import { getPaidCourseFacultyRatingsMap } from "@/app/tools/curriculum/actions";
import { usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioEmptyState,
  StudioPageHeader,
  StudioToolbar,
} from "@/components/studio/StudioUI";

const CourseFacultyReviewsModal = dynamic(
  () => import("./_components/CourseFacultyReviewsModal").then((m) => m.CourseFacultyReviewsModal),
  { ssr: false }
);

type FilterKind = "all" | "core" | "elective" | "lab";
const PAGE_SIZE = 48;

export function CourseCatalogClient({
  programs,
  courseFacultyMap = {},
  semesterPriceBdt,
}: {
  programs: SeuProgramCurriculum[];
  courseFacultyMap?: Record<string, PublicCourseFacultyEntry[]>;
  semesterPriceBdt?: number;
}) {
  const { data: session, status: sessionStatus } = useSession();
  const catalogPage = usePageOverride("/tools/course-catalog");
  const facultyPage = usePageOverride("/dashboard/faculty");
  const isCatalogReadOnly = catalogPage.isReadOnlyForUser;
  const isFacultyWriteReadOnly = catalogPage.isReadOnlyForUser || facultyPage.isReadOnlyForUser;
  const viewerAccess: ViewerAccessLevel = useMemo(() => {
    if (sessionStatus !== "authenticated" || !session?.user) return "guest";
    const user = session.user as { role?: string; hasActiveMembership?: boolean };
    if (user.role === "DRIVER") return "guest";
    return user.role === "ADMIN" || user.hasActiveMembership ? "active" : "unpaid";
  }, [session, sessionStatus]);
  const [selectedProgramId, setSelectedProgramId] = useState<string>("all");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [filterKind, setFilterKind] = useState<FilterKind>("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [openKeys, setOpenKeys] = useState<Set<string>>(new Set());
  const [addedFacultyMap, setAddedFacultyMap] = useState<
    Record<string, PublicCourseFacultyEntry[]>
  >({});

  const localFacultyMap = useMemo(() => {
    if (Object.keys(addedFacultyMap).length === 0) return courseFacultyMap;
    const merged: Record<string, PublicCourseFacultyEntry[]> = { ...courseFacultyMap };
    for (const [code, entries] of Object.entries(addedFacultyMap)) {
      const existing = merged[code] ?? [];
      const seen = new Set(existing.map((e) => e.facultyId));
      merged[code] = [...existing, ...entries.filter((e) => !seen.has(e.facultyId))];
    }
    return merged;
  }, [courseFacultyMap, addedFacultyMap]);
  const [paidRatings, setPaidRatings] = useState<
    Record<string, { overallRating: number; totalReviews: number }>
  >({});
  const [reviewModalState, setReviewModalState] = useState<{
    course: FlattenedCatalogCourse;
    initialFacultyId?: string | null;
    initialShowAdd?: boolean;
  } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (viewerAccess !== "active") return;
    let cancelled = false;
    getPaidCourseFacultyRatingsMap()
      .then((res) => {
        if (!cancelled && res.ok) setPaidRatings(res.ratings);
      })
      .catch(() => {
        // Non-fatal
      });
    return () => {
      cancelled = true;
    };
  }, [viewerAccess]);

  const refreshPaidRatings = () => {
    if (viewerAccess !== "active") return;
    getPaidCourseFacultyRatingsMap()
      .then((res) => {
        if (res.ok) setPaidRatings(res.ratings);
      })
      .catch(() => {});
  };

  const handleFacultyAddedForCourse = (courseCode: string, fac: PublicFacultyOption) => {
    const norm = normalizeCourseCode(courseCode);
    setAddedFacultyMap((prev) => {
      const existing = prev[norm] ?? [];
      if (existing.some((e) => e.facultyId === fac.id)) return prev;
      return {
        ...prev,
        [norm]: [
          ...existing,
          {
            facultyId: fac.id,
            name: fac.name,
            initials: fac.initials,
            designation: fac.designation,
            department: fac.departments.join(", ") || "SEU",
            reportCount: 1,
            totalReviews: 0,
          },
        ],
      };
    });
  };

  const undergradPrograms = useMemo(
    () => programs.filter((p) => p.level === "Undergraduate"),
    [programs]
  );
  const gradPrograms = useMemo(
    () => programs.filter((p) => p.level === "Graduate"),
    [programs]
  );

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const qParam = params.get("q");
      const progParam = params.get("program");
      if (qParam) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setQuery(qParam);
      }
      if (progParam && (progParam === "all" || programs.some((p) => p.id === progParam))) {
        setSelectedProgramId(progParam);
      }
    } catch {
      // Ignore URL parse errors
    }
  }, [programs]);

  const modalOpen = Boolean(reviewModalState);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (
        e.key === "/" &&
        !modalOpen &&
        tag !== "INPUT" &&
        tag !== "TEXTAREA" &&
        tag !== "SELECT"
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape" && document.activeElement === searchRef.current) {
        searchRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen]);

  const selectedProgram = useMemo(
    () => programs.find((p) => p.id === selectedProgramId) ?? null,
    [programs, selectedProgramId]
  );

  // Pre-flatten courses per program once
  const coursesByProgram = useMemo(() => {
    const map = new Map<string, FlattenedCatalogCourse[]>();
    const all: FlattenedCatalogCourse[] = [];
    for (const p of programs) {
      const list = getProgramCatalogCourses(p);
      map.set(p.id, list);
      all.push(...list);
    }
    return { map, all };
  }, [programs]);

  const baseCourses = useMemo(
    () =>
      selectedProgramId === "all"
        ? coursesByProgram.all
        : coursesByProgram.map.get(selectedProgramId) ?? [],
    [coursesByProgram, selectedProgramId]
  );

  const categorized = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const codeQ = stripCourseSectionSuffix(q).toLowerCase().replace(/[^a-z0-9]/g, "");
    const matched = !q
      ? baseCourses
      : baseCourses.filter(
          (c) =>
            c.code.toLowerCase().includes(q) ||
            (codeQ.length >= 2 && normalizeCourseCode(c.code).toLowerCase().includes(codeQ)) ||
            c.title.toLowerCase().includes(q) ||
            c.programCode.toLowerCase().includes(q) ||
            c.category.toLowerCase().includes(q) ||
            (c.trackName && c.trackName.toLowerCase().includes(q)) ||
            c.prerequisite.toLowerCase().includes(q) ||
            (c.topics || []).some((t) => t.toLowerCase().includes(q)) ||
            (localFacultyMap[normalizeCourseCode(c.code)] || []).some(
              (f) =>
                f.name.toLowerCase().includes(q) ||
                (f.initials && f.initials.toLowerCase().includes(q))
            )
        );

    const core = matched.filter((c) => !c.trackName);
    const elective = matched.filter((c) => Boolean(c.trackName));
    const lab = matched.filter((c) =>
      /practical|lab|sessional|studio/i.test(`${c.prototype} ${c.title}`)
    );

    return { all: matched, core, elective, lab };
  }, [baseCourses, deferredQuery, localFacultyMap]);

  const activeList = categorized[filterKind];
  const visibleList = useMemo(
    () => activeList.slice(0, visibleCount),
    [activeList, visibleCount]
  );
  const remainingCount = Math.max(0, activeList.length - visibleList.length);

  const toggleOpen = (key: string) => {
    setOpenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleCloseReviewModal = useCallback(() => {
    setReviewModalState(null);
  }, []);

  return (
    <div className="space-y-5">
      {/* Header */}
      <StudioPageHeader
        routePath="/tools/course-catalog"
        icon={<Library className="w-5 h-5" />}
        iconAccent="from-indigo-400 to-blue-500"
        title={
          selectedProgram
            ? `${selectedProgram.code} Course Catalog`
            : "SEU All-Department Course Catalog"
        }
        subtitle={
          selectedProgram
            ? `${selectedProgram.name} (${selectedProgram.effectiveFrom}) — ${selectedProgram.total_credits} credits across ${selectedProgram.total_semesters} semesters.`
            : `Search ${coursesByProgram.all.length.toLocaleString("en-US")}+ courses across all 12 Southeast University undergraduate departments and graduate programs with credits, prerequisites, faculty tags, and major tracks.`
        }
        badge={
          <span className="studio-pill font-mono tabular-nums">
            {programs.length} Programs · {coursesByProgram.all.length.toLocaleString("en-US")}{" "}
            Courses
          </span>
        }
        actions={
          <Link
            href={
              selectedProgram
                ? `/tools/curriculum?program=${encodeURIComponent(selectedProgram.id)}`
                : "/tools/curriculum"
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-bg-card text-xs font-semibold text-text-primary hover:border-border-hover transition-colors whitespace-nowrap"
          >
            <GraduationCap className="w-3.5 h-3.5 text-accent" />
            Curriculum Roadmap →
          </Link>
        }
      />

      {/* Program / Department Selector */}
      <div className="studio-card p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-text-secondary">
            <Layers className="w-4 h-4 text-accent flex-shrink-0" />
            <span>Select Department / Program</span>
          </div>
          <select
            aria-label="Select SEU Program"
            value={selectedProgramId}
            onChange={(e) => {
              setSelectedProgramId(e.target.value);
              setFilterKind("all");
              setVisibleCount(PAGE_SIZE);
            }}
            className="studio-input w-full sm:w-auto sm:min-w-[280px] px-3.5 py-2 text-base sm:text-sm"
          >
            <option value="all">
              All SEU Programs ({coursesByProgram.all.length} courses)
            </option>
            <optgroup label={`Undergraduate Programs (${undergradPrograms.length})`}>
              {undergradPrograms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name} ({p.total_credits} Cr)
                </option>
              ))}
            </optgroup>
            <optgroup label={`Graduate Programs (${gradPrograms.length})`}>
              {gradPrograms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name} ({p.total_credits} Cr)
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        {/* Quick Undergraduate Department Pills */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSelectedProgramId("all");
              setFilterKind("all");
              setVisibleCount(PAGE_SIZE);
            }}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors font-mono tabular-nums ${
              selectedProgramId === "all"
                ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-400 shadow-sm"
                : "bg-bg-sidebar/40 border-border/80 text-text-secondary hover:text-text-primary hover:border-border-hover"
            }`}
          >
            All ({programs.length})
          </button>
          {undergradPrograms.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setSelectedProgramId(p.id);
                setFilterKind("all");
                setVisibleCount(PAGE_SIZE);
              }}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                selectedProgramId === p.id
                  ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-400 shadow-sm"
                  : "bg-bg-sidebar/40 border-border/80 text-text-secondary hover:text-text-primary hover:border-border-hover"
              }`}
            >
              {p.code}
            </button>
          ))}
        </div>

        {selectedProgram && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-border/80 text-xs text-text-muted">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums">
              <span className="font-sans">{selectedProgram.school}</span>
              <span>Duration: {selectedProgram.duration}</span>
              <span>Min CGPA: {selectedProgram.minCgpa}</span>
              {selectedProgram.electiveTracks.length > 0 && (
                <span>{selectedProgram.electiveTracks.length} Major / Elective Tracks</span>
              )}
            </div>
            <a
              href={selectedProgram.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-accent hover:underline font-medium"
            >
              Official SEU Source <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}
      </div>

      {/* Search + Category Filters */}
      <StudioToolbar className="flex-col sm:flex-col items-stretch sm:items-stretch gap-3 p-3.5 sm:p-4">
        <div className="relative w-full">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder="Search by course code (EEE1101, ACT1203, BPH1101), title, prerequisite, track, or faculty... (press /)"
            className="studio-input w-full pl-10 pr-10 py-2.5 text-base sm:text-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setVisibleCount(PAGE_SIZE);
              }}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-w-10 min-h-10 rounded-lg text-text-muted hover:text-text-primary transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: "all", label: "All Courses", count: categorized.all.length },
                { key: "core", label: "Core / Semester", count: categorized.core.length },
                { key: "elective", label: "Majors & Electives", count: categorized.elective.length },
                { key: "lab", label: "Labs & Studios", count: categorized.lab.length },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setFilterKind(tab.key);
                  setVisibleCount(PAGE_SIZE);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  filterKind === tab.key
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-400 shadow-sm"
                    : "border-border/80 bg-bg-sidebar/40 text-text-secondary hover:text-text-primary hover:border-border-hover"
                }`}
              >
                {tab.label}{" "}
                <span className="opacity-75 font-mono tabular-nums">({tab.count})</span>
              </button>
            ))}
          </div>
          <span className="text-xs text-text-muted font-mono tabular-nums">
            Showing <strong className="text-text-primary">{visibleList.length}</strong> of{" "}
            <strong className="text-text-primary">{activeList.length}</strong>
          </span>
        </div>
      </StudioToolbar>

      {/* Results Grid */}
      {activeList.length === 0 ? (
        <StudioEmptyState
          icon={<Library className="w-6 h-6" />}
          iconAccent="from-indigo-400 to-blue-500"
          title={
            query.trim()
              ? `No courses match “${query.trim()}”`
              : "No courses in this category for the selected program"
          }
          description='Try switching to "All SEU Programs", selecting "All", or searching by code like CSE2101, EEE1101, BUS1101, BPH1101, or LLB1111.'
          action={
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFilterKind("all");
                setVisibleCount(PAGE_SIZE);
              }}
              className="inline-flex items-center px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {visibleList.map((course) => {
              const normCode = normalizeCourseCode(course.code);
              const cardKey = `${course.programId}-${normCode}-${course.semester ?? course.trackName ?? "core"}-${course.title}`;
              const isOpen = openKeys.has(cardKey);
              const topics = course.topics || [];
              const taughtBy = localFacultyMap[normCode] || [];
              const prereqCodes = extractPrereqCodes(course.prerequisite);
              const isPractical = /practical|lab|sessional|studio/i.test(
                `${course.prototype} ${course.title}`
              );

              return (
                <div
                  key={cardKey}
                  className="studio-card min-w-0 p-4 sm:p-5 flex flex-col justify-between gap-3 [content-visibility:auto] [contain-intrinsic-size:165px]"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2.5 py-1 rounded-lg bg-primary/15 border border-primary/25 text-xs font-mono font-bold text-accent">
                          {course.code}
                        </span>
                        {selectedProgramId === "all" && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProgramId(course.programId);
                              setVisibleCount(PAGE_SIZE);
                            }}
                            title={`Filter by ${course.programName}`}
                            className="px-2 py-0.5 rounded-md bg-bg-sidebar/60 border border-border/80 text-[10px] font-bold text-text-secondary hover:border-accent hover:text-accent transition-colors"
                          >
                            {course.programCode}
                          </button>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                            isPractical
                              ? "bg-cyan-500/15 text-cyan-700 dark:text-cyan-400"
                              : "bg-slate-500/15 text-text-secondary"
                          }`}
                        >
                          {course.prototype}
                        </span>
                      </div>

                      <span className="studio-pill font-mono tabular-nums whitespace-nowrap">
                        <Clock className="w-3 h-3 text-accent" />
                        {course.credits} Cr
                      </span>
                    </div>

                    <div>
                      <h2 className="text-sm sm:text-base font-bold text-text-primary leading-snug">
                        {course.title}
                      </h2>
                      <p className="text-[11px] text-text-muted mt-0.5">
                        {course.trackName
                          ? `Track: ${course.trackName}`
                          : course.semester
                            ? `Semester ${course.semester} · ${course.category}`
                            : course.category}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="text-text-muted">Prerequisites:</span>
                      {course.prerequisite === "Nil" ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-medium">
                          None
                        </span>
                      ) : prereqCodes.length > 0 ? (
                        prereqCodes.map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => {
                              setFilterKind("all");
                              setQuery(p);
                              setVisibleCount(PAGE_SIZE);
                            }}
                            className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 font-mono font-semibold hover:bg-amber-500/25 transition-colors"
                            title={`Search prerequisite ${p}`}
                          >
                            {p}
                          </button>
                        ))
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 font-medium">
                          {course.prerequisite}
                        </span>
                      )}
                    </div>

                    {/* Crowdsourced Faculty Who Teach This Course */}
                    <div className="pt-1.5 space-y-1.5">
                      {taughtBy.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1 text-text-muted font-medium">
                            <Users className="w-3 h-3 text-accent" /> Taught by:
                          </span>
                          {taughtBy.slice(0, 4).map((fac) => {
                            const rating = paidRatings[fac.facultyId];
                            return (
                              <button
                                key={fac.facultyId}
                                type="button"
                                onClick={() =>
                                  setReviewModalState({ course, initialFacultyId: fac.facultyId })
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-bg-sidebar/60 border border-border/80 hover:border-accent text-text-primary transition-colors"
                                title={
                                  viewerAccess === "active"
                                    ? `View reviews for ${fac.name}`
                                    : `Unlock faculty reviews for ${fac.name} with Student Pass`
                                }
                              >
                                <span className="truncate max-w-[180px] font-medium">
                                  {fac.name}
                                </span>
                                {fac.initials && (
                                  <span className="text-[10px] font-mono text-accent">
                                    ({fac.initials})
                                  </span>
                                )}
                                {viewerAccess === "active" && rating && rating.totalReviews > 0 ? (
                                  <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-mono tabular-nums font-bold">
                                    <Star className="w-2.5 h-2.5 fill-amber-500 dark:fill-amber-400" />
                                    {rating.overallRating.toFixed(1)}
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-mono tabular-nums text-text-muted">
                                    · {fac.reportCount}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                          {taughtBy.length > 4 && (
                            <button
                              type="button"
                              onClick={() => setReviewModalState({ course, initialFacultyId: null })}
                              className="px-2 py-0.5 rounded-full bg-bg-sidebar/60 border border-border/80 text-[10px] font-mono tabular-nums text-text-muted hover:border-accent hover:text-accent transition-colors"
                            >
                              +{taughtBy.length - 4} more
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setReviewModalState({ course, initialFacultyId: null })}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 font-semibold hover:bg-amber-500/25 transition-colors"
                          >
                            {viewerAccess === "active" ? (
                              (() => {
                                const totalRev = taughtBy.reduce(
                                  (sum, f) =>
                                    sum + (paidRatings[f.facultyId]?.totalReviews ?? f.totalReviews),
                                  0
                                );
                                return (
                                  <>
                                    <Star className="w-2.5 h-2.5 fill-current" />{" "}
                                    {totalRev > 0
                                      ? `Reviews (${totalRev})`
                                      : `Faculty (${taughtBy.length})`}
                                  </>
                                );
                              })()
                            ) : (
                              <>
                                <Lock className="w-2.5 h-2.5" /> Faculty Reviews
                              </>
                            )}
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-muted">
                          <span>No faculty reported yet</span>
                          <div className="flex items-center gap-2.5">
                            {viewerAccess === "active" && !isCatalogReadOnly && !isFacultyWriteReadOnly && (
                              <button
                                type="button"
                                onClick={() =>
                                  setReviewModalState({
                                    course,
                                    initialFacultyId: null,
                                    initialShowAdd: true,
                                  })
                                }
                                className="text-accent hover:underline font-medium"
                              >
                                + Add Faculty
                              </button>
                            )}
                            {!course.trackName && (
                              <Link
                                href={`/tools/curriculum?program=${encodeURIComponent(course.programId)}`}
                                className="text-text-secondary hover:text-accent hover:underline"
                              >
                                Tag in Curriculum →
                              </Link>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-border/80">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {topics.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => toggleOpen(cardKey)}
                          aria-expanded={isOpen}
                          className="inline-flex items-center gap-1.5 py-1 text-xs font-semibold text-accent hover:underline"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          {isOpen ? "Hide" : "View"} Syllabus Topics ({topics.length})
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
                          />
                        </button>
                      ) : (
                        <Link
                          href={buildAiSyllabusHref(course, course.programCode)}
                          className="inline-flex items-center gap-1.5 py-1 text-xs font-semibold text-accent hover:underline"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          Generate AI Syllabus
                        </Link>
                      )}

                      <div className="flex items-center gap-3">
                        <Link
                          href={buildAiQuizHref(course)}
                          className="inline-flex items-center gap-1 py-1 text-[11px] font-medium text-text-muted hover:text-accent transition-colors"
                          title={`Generate a practice quiz for ${course.code}`}
                        >
                          <Zap className="w-3 h-3" /> Quiz
                        </Link>
                        <Link
                          href={buildAiStudyHref(course, course.programCode)}
                          className="inline-flex items-center gap-1 py-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline transition-colors"
                          title={`Study ${course.code} with AI Tutor`}
                        >
                          <Sparkles className="w-3 h-3" /> Study with AI
                        </Link>
                      </div>
                    </div>

                    {isOpen && topics.length > 0 && (
                      <div className="mt-2.5 space-y-2.5">
                        <ul className="flex flex-wrap gap-1.5">
                          {topics.map((topic, tIdx) => (
                            <li
                              key={`${cardKey}-t-${tIdx}`}
                              className="px-2.5 py-1 rounded-lg bg-bg-sidebar/60 border border-border/80 text-[11px] text-text-secondary"
                            >
                              {topic}
                            </li>
                          ))}
                        </ul>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-[11px]">
                          <span className="text-text-muted">
                            Curated study outline · Need a weekly plan?
                          </span>
                          <Link
                            href={buildAiSyllabusHref(course, course.programCode)}
                            className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                          >
                            <Sparkles className="w-3 h-3" />
                            Generate Full AI Syllabus &amp; Guide
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {remainingCount > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-sm font-semibold text-text-primary transition-colors font-mono tabular-nums"
              >
                <ChevronDown className="w-4 h-4" />
                Show More Courses ({remainingCount} remaining)
              </button>
              {remainingCount > PAGE_SIZE && remainingCount <= 250 && (
                <button
                  type="button"
                  onClick={() => setVisibleCount(activeList.length)}
                  className="px-4 py-2.5 rounded-xl text-xs font-medium text-text-muted hover:text-text-primary transition-colors font-mono tabular-nums"
                >
                  Show All ({activeList.length})
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Course Faculty Reviews Modal (Free teaser / Paid full reviews + inline review) */}
      {reviewModalState && (
        <CourseFacultyReviewsModal
          course={reviewModalState.course}
          publicEntries={
            localFacultyMap[normalizeCourseCode(reviewModalState.course.code)] || []
          }
          initialFacultyId={reviewModalState.initialFacultyId}
          initialShowAdd={reviewModalState.initialShowAdd}
          viewerAccess={viewerAccess}
          semesterPriceBdt={semesterPriceBdt}
          onReviewSubmitted={refreshPaidRatings}
          onFacultyAdded={(fac) =>
            handleFacultyAddedForCourse(reviewModalState.course.code, fac)
          }
          onClose={handleCloseReviewModal}
        />
      )}
    </div>
  );
}
