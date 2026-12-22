"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  GraduationCap,
  Search,
  X,
  CheckCircle2,
  Circle,
  Library,
  RotateCcw,
  BookOpen,
  Sparkles,
  GitBranch,
  Layers,
  ExternalLink,
  Award,
  Zap,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  buildAiQuizHref,
  buildAiStudyHref,
  buildAiSyllabusHref,
  extractPrereqCodes,
  normalizeCourseCode,
  type ProgramCourse,
  type SeuProgramCurriculum,
} from "@/lib/curriculum-data";
import type {
  PublicCourseFacultyEntry,
  PublicFacultyOption,
  ViewerAccessLevel,
} from "@/lib/course-faculty";
import { isPlaceholderCourse, stripCourseSectionSuffix } from "@/lib/course-faculty-utils";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import { usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioEmptyState,
  StudioPageHeader,
  StudioSection,
  StudioToolbar,
} from "@/components/studio/StudioUI";
import type { CompletedFacultyRecord } from "./_components/MarkCourseFacultyModal";

const MarkCourseFacultyModal = dynamic(
  () => import("./_components/MarkCourseFacultyModal").then((m) => m.MarkCourseFacultyModal),
  { ssr: false }
);

const MarkSemesterFacultyModal = dynamic(
  () => import("./_components/MarkCourseFacultyModal").then((m) => m.MarkSemesterFacultyModal),
  { ssr: false }
);

const LEGACY_CSE_STORAGE_KEY = "seu_cse_curriculum_done_v1";
const STORAGE_PREFIX = "seu_curriculum_done_v2:";
const FACULTY_STORAGE_PREFIX = "seu_curriculum_faculty_v1:";

function getSemestersPerYear(program: SeuProgramCurriculum): number {
  if (program.level === "Graduate") return Math.max(program.total_semesters, 1);
  if (program.total_semesters === 8) return 2; // Bi-semester: Law & Pharmacy
  return 3; // Trimester: Engineering, IT, Business, Arts, Architecture (15 = 5 yrs)
}

function getYearNumber(sem: number, semsPerYear: number): number {
  return Math.ceil(sem / semsPerYear);
}

function getYearLabel(yr: number): string {
  if (yr === 1) return "1st Year";
  if (yr === 2) return "2nd Year";
  if (yr === 3) return "3rd Year";
  if (yr === 4) return "4th Year";
  return `${yr}th Year`;
}

function loadCompletedForProgram(programId: string): string[] {
  try {
    const saved = localStorage.getItem(`${STORAGE_PREFIX}${programId}`);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.filter((x): x is string => typeof x === "string");
      }
    }
    if (programId === "cse-legacy") {
      const legacy = localStorage.getItem(LEGACY_CSE_STORAGE_KEY);
      if (legacy) {
        const parsed = JSON.parse(legacy);
        if (Array.isArray(parsed)) {
          return parsed.filter((x): x is string => typeof x === "string");
        }
      }
    }
  } catch {
    // Ignore storage errors
  }
  return [];
}

function loadCompletedFacultyForProgram(
  programId: string
): Record<string, CompletedFacultyRecord> {
  try {
    const saved = localStorage.getItem(`${FACULTY_STORAGE_PREFIX}${programId}`);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, CompletedFacultyRecord>;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return {};
}

export function CurriculumClient({
  programs,
  facultyOptions = [],
  courseFacultyMap = {},
}: {
  programs: SeuProgramCurriculum[];
  facultyOptions?: PublicFacultyOption[];
  courseFacultyMap?: Record<string, PublicCourseFacultyEntry[]>;
}) {
  const { data: session, status: sessionStatus } = useSession();
  const page = usePageOverride("/tools/curriculum");
  const isReadOnly = page.isReadOnlyForUser;
  const viewerAccess: ViewerAccessLevel = useMemo(() => {
    if (sessionStatus !== "authenticated" || !session?.user) return "guest";
    const user = session.user as { role?: string; hasActiveMembership?: boolean };
    if (user.role === "DRIVER") return "guest";
    return user.role === "ADMIN" || user.hasActiveMembership ? "active" : "unpaid";
  }, [session, sessionStatus]);
  const [selectedProgramId, setSelectedProgramId] = useState<string>(programs[0]?.id ?? "cse");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [yearFilter, setYearFilter] = useState<number>(0);
  const [activeTrackIdx, setActiveTrackIdx] = useState<number>(0);
  const [completed, setCompleted] = useState<string[]>([]);
  const [completedFacultyMap, setCompletedFacultyMap] = useState<
    Record<string, CompletedFacultyRecord>
  >({});
  const [localFacultyOptions, setLocalFacultyOptions] =
    useState<PublicFacultyOption[]>(facultyOptions);
  const [addedCourseFacultyMap, setAddedCourseFacultyMap] = useState<
    Record<string, PublicCourseFacultyEntry[]>
  >({});

  const localCourseFacultyMap = useMemo(() => {
    if (Object.keys(addedCourseFacultyMap).length === 0) return courseFacultyMap;
    const merged: Record<string, PublicCourseFacultyEntry[]> = { ...courseFacultyMap };
    for (const [code, entries] of Object.entries(addedCourseFacultyMap)) {
      const existing = merged[code] ?? [];
      const seen = new Set(existing.map((e) => e.facultyId));
      merged[code] = [...existing, ...entries.filter((e) => !seen.has(e.facultyId))];
    }
    return merged;
  }, [courseFacultyMap, addedCourseFacultyMap]);
  const [pendingMarkCourse, setPendingMarkCourse] = useState<{
    key: string;
    course: ProgramCourse;
    programId: string;
    placeholderKeys?: string[];
  } | null>(null);
  const [pendingMarkSemester, setPendingMarkSemester] = useState<{
    semesterNumber: number;
    programId: string;
    courses: Array<{ key: string; course: ProgramCourse }>;
    placeholderKeys?: string[];
  } | null>(null);
  const activeProgramIdRef = useRef(selectedProgramId);
  const [focusedCode, setFocusedCode] = useState<string | null>(null);
  const [modalCourse, setModalCourse] = useState<
    (ProgramCourse & { semester?: number; trackName?: string }) | null
  >(null);
  const [hydratedProgramId, setHydratedProgramId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const undergradPrograms = useMemo(
    () => programs.filter((p) => p.level === "Undergraduate"),
    [programs]
  );
  const gradPrograms = useMemo(
    () => programs.filter((p) => p.level === "Graduate"),
    [programs]
  );

  // Sync initial program from ?program= query param
  useEffect(() => {
    try {
      const progParam = new URLSearchParams(window.location.search).get("program");
      if (progParam && programs.some((p) => p.id === progParam)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSelectedProgramId(progParam);
      }
    } catch {
      // Ignore
    }
  }, [programs]);

  const data = useMemo(
    () => programs.find((p) => p.id === selectedProgramId) ?? programs[0],
    [programs, selectedProgramId]
  );

  // Load saved completed courses & faculty tags whenever selected program changes
  useEffect(() => {
    activeProgramIdRef.current = data.id;
    const saved = loadCompletedForProgram(data.id);
    const savedFac = loadCompletedFacultyForProgram(data.id);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCompleted(saved);
    setCompletedFacultyMap(savedFac);
    setHydratedProgramId(data.id);
    setYearFilter(0);
    setActiveTrackIdx(0);
    setFocusedCode(null);
    setModalCourse(null);
    setPendingMarkCourse(null);
    setPendingMarkSemester(null);
  }, [data.id]);

  // Persist completed courses & faculty tags for the active program
  useEffect(() => {
    if (hydratedProgramId !== data.id) return;
    try {
      localStorage.setItem(`${STORAGE_PREFIX}${data.id}`, JSON.stringify(completed));
      localStorage.setItem(
        `${FACULTY_STORAGE_PREFIX}${data.id}`,
        JSON.stringify(completedFacultyMap)
      );
    } catch {
      // Ignore storage errors
    }
  }, [completed, completedFacultyMap, data.id, hydratedProgramId]);

  const anyModalOpen = Boolean(modalCourse || pendingMarkCourse || pendingMarkSemester);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (
        e.key === "/" &&
        !anyModalOpen &&
        tag !== "INPUT" &&
        tag !== "TEXTAREA" &&
        tag !== "SELECT"
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape") {
        // Only close the read-only course detail modal here; MarkCourseFacultyModal /
        // MarkSemesterFacultyModal manage their own Escape close guards while submitting.
        if (modalCourse) {
          setModalCourse(null);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [anyModalOpen, modalCourse]);

  useEffect(() => {
    if (!anyModalOpen) return;
    return acquireBodyScrollLock();
  }, [anyModalOpen]);

  const semsPerYear = getSemestersPerYear(data);
  const totalYears = useMemo(() => {
    if (data.level === "Graduate") return 0;
    const maxSem = data.semesters.reduce((m, s) => Math.max(m, s.semester), 0);
    return Math.ceil(maxSem / semsPerYear);
  }, [data, semsPerYear]);

  const completedSet = useMemo(() => new Set(completed), [completed]);

  const handleToggleDoneClick = (key: string, course: ProgramCourse) => {
    if (isReadOnly) return;
    if (completedSet.has(key)) {
      setCompleted((prev) => prev.filter((k) => k !== key));
      setCompletedFacultyMap((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    } else if (isPlaceholderCourse(course.code, course.title)) {
      // Placeholder elective/major slots don't map to a fixed course code in DB — toggle locally
      setCompleted((prev) => (prev.includes(key) ? prev : [...prev, key]));
      toast.success(`Marked ${course.code} slot completed`);
    } else {
      setPendingMarkCourse({ key, course, programId: data.id });
    }
  };

  const upsertLocalCourseFaculty = (courseCode: string, record: CompletedFacultyRecord) => {
    if (!record.facultyId) return;
    const norm = normalizeCourseCode(courseCode);
    if (!norm) return;
    setAddedCourseFacultyMap((prev) => {
      const existing = prev[norm] ?? [];
      if (existing.some((e) => e.facultyId === record.facultyId)) return prev;
      return {
        ...prev,
        [norm]: [
          ...existing,
          {
            facultyId: record.facultyId!,
            name: record.facultyName,
            initials: record.facultyInitials ?? null,
            designation: "Faculty Member",
            department: data.code,
            reportCount: 1,
            totalReviews: 0,
          },
        ],
      };
    });
  };

  const handleCourseCompletedWithFaculty = (key: string, record: CompletedFacultyRecord) => {
    const targetProgramId = pendingMarkCourse?.programId;
    if (targetProgramId && targetProgramId !== activeProgramIdRef.current) return;
    const extraKeys = pendingMarkCourse?.placeholderKeys ?? [];
    setCompleted((prev) => Array.from(new Set([...prev, ...extraKeys, key])));
    setCompletedFacultyMap((prev) => ({ ...prev, [key]: record }));
    if (pendingMarkCourse?.course.code) {
      upsertLocalCourseFaculty(pendingMarkCourse.course.code, record);
    }
  };

  const handleBulkCompletedWithFaculty = (
    entries: Array<{ key: string; record: CompletedFacultyRecord }>
  ) => {
    const targetProgramId = pendingMarkSemester?.programId;
    if (targetProgramId && targetProgramId !== activeProgramIdRef.current) return;
    const extraKeys = pendingMarkSemester?.placeholderKeys ?? [];
    setCompleted((prev) =>
      Array.from(new Set([...prev, ...extraKeys, ...entries.map((e) => e.key)]))
    );
    setCompletedFacultyMap((prev) => {
      const next = { ...prev };
      for (const e of entries) next[e.key] = e.record;
      return next;
    });
    if (pendingMarkSemester?.courses) {
      const codeByKey = new Map(pendingMarkSemester.courses.map((c) => [c.key, c.course.code]));
      for (const e of entries) {
        const code = codeByKey.get(e.key);
        if (code) upsertLocalCourseFaculty(code, e.record);
      }
    }
  };

  const handleFacultyCreated = (fac: PublicFacultyOption) => {
    setLocalFacultyOptions((prev) =>
      prev.some((p) => p.id === fac.id) ? prev : [...prev, fac]
    );
  };

  const toggleSemester = (
    semNum: number,
    origCourses: Array<{ key: string; course: ProgramCourse }>
  ) => {
    if (isReadOnly) return;
    const keys = origCourses.map((x) => x.key);
    const allDone = keys.every((k) => completedSet.has(k));
    if (allDone) {
      setCompleted((prev) => prev.filter((k) => !keys.includes(k)));
      setCompletedFacultyMap((prev) => {
        const next = { ...prev };
        for (const k of keys) delete next[k];
        return next;
      });
      toast.info(`Cleared Semester ${semNum}`);
    } else {
      const unmarked = origCourses.filter((x) => !completedSet.has(x.key));
      const placeholders = unmarked.filter((x) =>
        isPlaceholderCourse(x.course.code, x.course.title)
      );
      const realCourses = unmarked.filter(
        (x) => !isPlaceholderCourse(x.course.code, x.course.title)
      );
      const placeholderKeys = placeholders.map((p) => p.key);
      if (realCourses.length === 0) {
        if (placeholderKeys.length > 0) {
          setCompleted((prev) => Array.from(new Set([...prev, ...placeholderKeys])));
          toast.success(`Marked Semester ${semNum} completed`);
        }
      } else if (realCourses.length === 1) {
        setPendingMarkCourse({
          ...realCourses[0],
          programId: data.id,
          placeholderKeys,
        });
      } else {
        setPendingMarkSemester({
          semesterNumber: semNum,
          programId: data.id,
          courses: realCourses,
          placeholderKeys,
        });
      }
    }
  };

  const resetProgress = () => {
    if (isReadOnly) return;
    setCompleted([]);
    setCompletedFacultyMap({});
    toast.info(`Progress reset for ${data.code}`);
  };

  // Build prerequisite graph for the selected program
  const { prereqMap, unlocksMap, courseByCode } = useMemo(() => {
    const pMap = new Map<string, string[]>();
    const uMap = new Map<string, string[]>();
    const byCode = new Map<string, ProgramCourse & { semester: number }>();

    for (const sem of data.semesters) {
      for (const c of sem.courses) {
        const norm = normalizeCourseCode(c.code);
        byCode.set(norm, { ...c, semester: sem.semester });
        const deps = extractPrereqCodes(c.prerequisite);
        pMap.set(norm, deps);
        for (const d of deps) {
          const list = uMap.get(d) || [];
          if (!list.includes(norm)) list.push(norm);
          uMap.set(d, list);
        }
      }
    }
    return { prereqMap: pMap, unlocksMap: uMap, courseByCode: byCode };
  }, [data]);

  const { doneCredits, totalCoursesCount, doneCount } = useMemo(() => {
    let credits = 0;
    let total = 0;
    let done = 0;
    for (const sem of data.semesters) {
      for (let i = 0; i < sem.courses.length; i++) {
        const c = sem.courses[i];
        total++;
        const key = `${sem.semester}-${c.code}-${i}`;
        if (completedSet.has(key)) {
          done++;
          credits += c.credits;
        }
      }
    }
    return {
      doneCredits: Number(credits.toFixed(2)),
      totalCoursesCount: total,
      doneCount: done,
    };
  }, [data, completedSet]);

  const progressPct =
    data.total_credits > 0 ? Math.min(100, (doneCredits / data.total_credits) * 100) : 0;

  const filteredSemesters = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const codeQ = stripCourseSectionSuffix(q).toLowerCase().replace(/[^a-z0-9]/g, "");
    return data.semesters
      .filter((sem) => yearFilter === 0 || getYearNumber(sem.semester, semsPerYear) === yearFilter)
      .map((sem) => ({
        ...sem,
        courses: sem.courses
          .map((c, idx) => ({ ...c, _origIdx: idx }))
          .filter(
            (c) =>
              !q ||
              c.code.toLowerCase().includes(q) ||
              (codeQ.length >= 2 && normalizeCourseCode(c.code).toLowerCase().includes(codeQ)) ||
              c.title.toLowerCase().includes(q) ||
              c.category.toLowerCase().includes(q) ||
              c.prerequisite.toLowerCase().includes(q) ||
              (localCourseFacultyMap[normalizeCourseCode(c.code)] || []).some(
                (f) =>
                  f.name.toLowerCase().includes(q) ||
                  (f.initials && f.initials.toLowerCase().includes(q))
              )
          ),
      }))
      .filter((sem) => sem.courses.length > 0);
  }, [data, deferredQuery, yearFilter, semsPerYear, localCourseFacultyMap]);

  const activeTrack = data.electiveTracks[activeTrackIdx] ?? data.electiveTracks[0] ?? null;

  const focusPrereqs = useMemo(
    () => (focusedCode ? new Set(prereqMap.get(focusedCode) || []) : new Set<string>()),
    [focusedCode, prereqMap]
  );
  const focusUnlocks = useMemo(
    () => (focusedCode ? new Set(unlocksMap.get(focusedCode) || []) : new Set<string>()),
    [focusedCode, unlocksMap]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <StudioPageHeader
        routePath="/tools/curriculum"
        icon={<GraduationCap className="w-5 h-5" />}
        iconAccent="from-emerald-400 to-teal-500"
        title={data.name}
        subtitle={`${data.effectiveFrom} · ${data.duration} · ${data.total_credits} credits across ${data.total_semesters} semesters (Min. CGPA ${data.minCgpa}). Check off completed courses to track graduation progress and click any course to inspect prerequisites.`}
        badge={
          <span className="studio-pill font-mono tabular-nums">
            {programs.length} Programs · {data.code}
          </span>
        }
        actions={
          <Link
            href={`/tools/course-catalog?program=${encodeURIComponent(data.id)}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-bg-card text-xs font-semibold text-text-primary hover:border-border-hover transition-colors whitespace-nowrap"
          >
            <Library className="w-3.5 h-3.5 text-accent" />
            Open {data.code} Catalog →
          </Link>
        }
      />

      {/* Program / Department Selector */}
      <div className="studio-card p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-text-secondary">
            <Layers className="w-4 h-4 text-accent flex-shrink-0" />
            <span>Switch Department / Program</span>
          </div>
          <select
            aria-label="Select SEU Program Curriculum"
            value={data.id}
            onChange={(e) => setSelectedProgramId(e.target.value)}
            className="studio-input w-full sm:w-auto sm:min-w-[300px] px-3.5 py-2 text-base sm:text-sm"
          >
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

        {/* Undergraduate Quick Pills */}
        <div className="flex flex-wrap gap-1.5">
          {undergradPrograms.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedProgramId(p.id)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                data.id === p.id
                  ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-400 shadow-sm"
                  : "bg-bg-sidebar/40 border-border/80 text-text-secondary hover:text-text-primary hover:border-border-hover"
              }`}
            >
              {p.code}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-border/80 text-xs text-text-muted">
          <span>
            {data.school} · {data.level}
          </span>
          <a
            href={data.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-accent hover:underline font-medium"
          >
            Official SEU Curriculum Page <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Degree Progress Tracker Card */}
      <div className="studio-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Your {data.code} Degree Progress (Saved Locally)
            </p>
            <div className="flex items-baseline gap-2.5 mt-1">
              <span className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums gradient-text">
                {doneCredits}
              </span>
              <span className="text-sm text-text-muted font-mono tabular-nums">
                / {data.total_credits} credits ({progressPct.toFixed(1)}%)
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 text-xs">
            <div className="px-3 py-1.5 rounded-xl bg-bg-sidebar/60 border border-border/80 font-mono tabular-nums">
              <span className="text-text-muted">Completed: </span>
              <strong className="text-text-primary">
                {doneCount}/{totalCoursesCount}
              </strong>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-bg-sidebar/60 border border-border/80 font-mono tabular-nums">
              <span className="text-text-muted">Remaining: </span>
              <strong className="text-accent">
                {Math.max(0, Number((data.total_credits - doneCredits).toFixed(2)))} Cr
              </strong>
            </div>
            {doneCount > 0 && (
              <button
                type="button"
                disabled={isReadOnly}
                onClick={resetProgress}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border/80 bg-bg-card text-text-muted hover:text-danger hover:border-danger/40 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            )}
          </div>
        </div>

        <div className="h-2.5 rounded-full bg-bg-input border border-border/80 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-400 via-amber-500 to-emerald-500 transition-[width] duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Official Credit Distribution Pills */}
        {data.creditBreakdown.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {data.creditBreakdown
              .filter((item) => !/^total\b/i.test(item.category.trim()))
              .map((item) => (
                <span
                  key={item.category}
                  className="px-2.5 py-1 rounded-lg bg-bg-sidebar/50 border border-border/80 text-[11px] text-text-secondary font-mono tabular-nums"
                >
                  <strong className="text-text-primary font-sans">
                    {item.category.replace(/:\s*$/, "")}:
                  </strong>{" "}
                  {item.credits} Cr
                  {item.courses > 0 ? ` (${item.courses})` : ""}
                </span>
              ))}
          </div>
        )}
      </div>

      {/* Search + Year Filter */}
      <StudioToolbar className="flex-col sm:flex-col items-stretch sm:items-stretch gap-3 p-3.5 sm:p-4">
        <div className="relative w-full">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${data.code} courses by code, title, faculty, category, or prerequisite... (press /)`}
            className="studio-input w-full pl-10 pr-10 py-2.5 text-base sm:text-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-w-10 min-h-10 rounded-lg text-text-muted hover:text-text-primary transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {totalYears > 0 ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setYearFilter(0)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  yearFilter === 0
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-400 shadow-sm"
                    : "border-border/80 bg-bg-sidebar/40 text-text-secondary hover:text-text-primary hover:border-border-hover"
                }`}
              >
                All {totalYears} Years ({data.total_semesters} Sems)
              </button>
              {Array.from({ length: totalYears }, (_, i) => i + 1).map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setYearFilter(yr)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    yearFilter === yr
                      ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-400 shadow-sm"
                      : "border-border/80 bg-bg-sidebar/40 text-text-secondary hover:text-text-primary hover:border-border-hover"
                  }`}
                >
                  {getYearLabel(yr)}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-xs text-text-muted font-mono tabular-nums">
              Showing all {data.total_semesters} graduate semesters
            </span>
          )}

          {focusedCode && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 font-mono font-semibold">
                <GitBranch className="w-3 h-3" /> Chain: {focusedCode}
              </span>
              <span className="text-blue-600 dark:text-blue-400">Blue = Prereqs</span>
              <span className="text-emerald-600 dark:text-emerald-400">Green = Unlocks</span>
              <button
                type="button"
                onClick={() => setFocusedCode(null)}
                className="text-text-muted hover:text-text-primary underline"
              >
                Clear
              </button>
            </div>
          )}
        </div>
      </StudioToolbar>

      {/* Semesters Grid */}
      {filteredSemesters.length === 0 ? (
        <StudioEmptyState
          icon={<GraduationCap className="w-6 h-6" />}
          iconAccent="from-emerald-400 to-teal-500"
          title={`No courses match "${query}" in ${data.code}`}
          description="Try clearing your search filter, changing the year tab, or switching departments above."
          action={
            query || yearFilter !== 0 ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setYearFilter(0);
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity"
              >
                Reset Filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredSemesters.map((sem) => {
            const origSem = data.semesters.find((s) => s.semester === sem.semester)!;
            const origCourseEntries = origSem.courses.map((c, idx) => ({
              key: `${sem.semester}-${c.code}-${idx}`,
              course: c,
            }));
            const allSemDone =
              origCourseEntries.length > 0 &&
              origCourseEntries.every((entry) => completedSet.has(entry.key));

            return (
              <div
                key={`${data.id}-sem-${sem.semester}`}
                className="studio-card min-w-0 p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border/80">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-text-primary">
                        Semester {sem.semester}
                      </h2>
                      {totalYears > 0 && (
                        <span className="studio-pill text-[10px]">
                          {getYearLabel(getYearNumber(sem.semester, semsPerYear))}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-text-muted mt-0.5 font-mono tabular-nums">
                      {origSem.courses.length} courses · {origSem.total_credits} credits
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isReadOnly}
                    onClick={() => toggleSemester(sem.semester, origCourseEntries)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                      allSemDone
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                        : "border-border/80 bg-bg-sidebar/40 text-text-secondary hover:border-accent hover:text-accent"
                    }`}
                  >
                    {allSemDone ? "✓ Completed" : "Mark All"}
                  </button>
                </div>

                <ul className="space-y-2">
                  {sem.courses.map((course) => {
                    const key = `${sem.semester}-${course.code}-${course._origIdx}`;
                    const done = completedSet.has(key);
                    const norm = normalizeCourseCode(course.code);
                    const isFocused = focusedCode === norm;
                    const isPrereq = focusPrereqs.has(norm);
                    const isUnlocked = focusUnlocks.has(norm);
                    const taughtBy = localCourseFacultyMap[norm] || [];

                    return (
                      <li
                        key={key}
                        onPointerEnter={(e) => {
                          if (e.pointerType === "mouse") setFocusedCode(norm);
                        }}
                        onPointerLeave={(e) => {
                          if (e.pointerType === "mouse") {
                            setFocusedCode((cur) => (cur === norm ? null : cur));
                          }
                        }}
                        className={`flex items-start gap-2.5 p-2.5 rounded-xl border transition-colors ${
                          isFocused
                            ? "border-accent bg-accent/10"
                            : isPrereq
                              ? "border-blue-500/60 bg-blue-500/10"
                              : isUnlocked
                                ? "border-emerald-500/60 bg-emerald-500/10"
                                : done
                                  ? "border-emerald-500/30 bg-emerald-500/5"
                                  : "border-border/80 bg-bg-sidebar/40 hover:border-border-hover"
                        }`}
                      >
                        <button
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => handleToggleDoneClick(key, course)}
                          aria-label={
                            done
                              ? `Mark ${course.code} incomplete`
                              : `Mark ${course.code} completed`
                          }
                          className="-ml-1.5 -mt-1 p-2 rounded-lg flex-shrink-0 text-text-muted hover:text-emerald-500 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          {done ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <Circle className="w-4 h-4" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setModalCourse({ ...course, semester: sem.semester })}
                          className="flex-1 min-w-0 text-left group"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-mono font-bold text-accent">
                                {course.code}
                              </span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-bg-card border border-border/80 text-text-muted">
                                {course.prototype}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono tabular-nums text-text-muted whitespace-nowrap">
                              {course.credits} Cr
                            </span>
                          </div>
                          <p
                            className={`text-xs sm:text-sm font-medium mt-0.5 leading-snug group-hover:text-accent transition-colors ${
                              done ? "line-through text-text-muted" : "text-text-primary"
                            }`}
                          >
                            {course.title}
                          </p>
                          <p className="text-[11px] text-text-muted mt-0.5">
                            {course.category}
                            {course.prerequisite !== "Nil" && (
                              <>
                                {" "}
                                · Prereq:{" "}
                                <span className="font-mono text-amber-700 dark:text-amber-400">
                                  {course.prerequisite}
                                </span>
                              </>
                            )}
                          </p>
                          {done && completedFacultyMap[key] && (
                            <p className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-400 mt-1">
                              <UserCheck className="w-3 h-3 flex-shrink-0" />
                              Under {completedFacultyMap[key].facultyName}
                              {completedFacultyMap[key].facultyInitials
                                ? ` (${completedFacultyMap[key].facultyInitials})`
                                : ""}
                            </p>
                          )}
                          {taughtBy.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 mt-1.5">
                              <span className="inline-flex items-center gap-1 text-[10px] text-text-muted">
                                <Users className="w-2.5 h-2.5 text-accent flex-shrink-0" />
                                Faculty:
                              </span>
                              {taughtBy.slice(0, 3).map((fac) => (
                                <span
                                  key={fac.facultyId}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-bg-card border border-border/80 text-[10px] text-text-primary max-w-full"
                                >
                                  <span className="truncate max-w-[150px] font-medium">
                                    {fac.name}
                                  </span>
                                  {fac.initials && (
                                    <span className="font-mono text-accent">({fac.initials})</span>
                                  )}
                                </span>
                              ))}
                              {taughtBy.length > 3 && (
                                <span className="text-[10px] font-mono tabular-nums text-text-muted">
                                  +{taughtBy.length - 3}
                                </span>
                              )}
                            </div>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {/* Major / Elective Specialization Tracks */}
      {data.electiveTracks.length > 0 && activeTrack && (
        <StudioSection
          title={`${data.code} Specialization & Elective Courses`}
          subtitle="Select a specialization track to inspect elective prerequisites and faculty"
          badge={
            <span className="studio-pill font-mono tabular-nums text-accent">
              <Award className="w-3 h-3" /> {data.electiveTracks.length} Tracks
            </span>
          }
          bodyClassName="p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap gap-1.5">
            {data.electiveTracks.map((tr, idx) => (
              <button
                key={tr.name}
                type="button"
                onClick={() => setActiveTrackIdx(idx)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  idx === activeTrackIdx
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 border-amber-400 shadow-sm"
                    : "bg-bg-sidebar/40 border-border/80 text-text-secondary hover:text-text-primary hover:border-border-hover"
                }`}
              >
                {tr.name}{" "}
                <span className="opacity-75 font-mono tabular-nums">({tr.courses.length})</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {activeTrack.courses.map((c, idx) => {
              const trackTaughtBy = localCourseFacultyMap[normalizeCourseCode(c.code)] || [];
              return (
                <button
                  key={`${activeTrack.name}-${c.code}-${idx}`}
                  type="button"
                  onClick={() => setModalCourse({ ...c, trackName: activeTrack.name })}
                  className="min-w-0 p-3 rounded-xl bg-bg-sidebar/40 border border-border/80 hover:border-accent/60 flex items-start justify-between gap-3 text-left transition-colors group"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-mono font-bold text-accent">{c.code}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-bg-card border border-border/80 text-text-muted">
                        {c.prototype}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-medium text-text-primary group-hover:text-accent transition-colors mt-0.5">
                      {c.title}
                    </p>
                    {c.prerequisite !== "Nil" && (
                      <p className="text-[11px] text-text-muted mt-0.5">
                        Prereq:{" "}
                        <span className="font-mono text-amber-700 dark:text-amber-400">
                          {c.prerequisite}
                        </span>
                      </p>
                    )}
                    {trackTaughtBy.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 mt-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] text-text-muted">
                          <Users className="w-2.5 h-2.5 text-accent flex-shrink-0" />
                          Faculty:
                        </span>
                        {trackTaughtBy.slice(0, 2).map((fac) => (
                          <span
                            key={fac.facultyId}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-bg-card border border-border/80 text-[10px] text-text-primary"
                          >
                            <span className="truncate max-w-[140px] font-medium">{fac.name}</span>
                            {fac.initials && (
                              <span className="font-mono text-accent">({fac.initials})</span>
                            )}
                          </span>
                        ))}
                        {trackTaughtBy.length > 2 && (
                          <span className="text-[10px] font-mono tabular-nums text-text-muted">
                            +{trackTaughtBy.length - 2}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <span className="text-xs font-mono tabular-nums text-text-secondary whitespace-nowrap flex-shrink-0">
                    {c.credits} Cr
                  </span>
                </button>
              );
            })}
          </div>
        </StudioSection>
      )}

      {/* Course Detail Modal */}
      {modalCourse && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm modal-safe"
          onClick={() => setModalCourse(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${modalCourse.code} details`}
            onClick={(e) => e.stopPropagation()}
            className="modal-surface w-full max-w-lg max-h-[85dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-border/80 bg-bg-sidebar/40">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="px-2.5 py-0.5 rounded-lg bg-primary/15 border border-primary/25 text-accent font-mono text-xs font-bold">
                    {modalCourse.code}
                  </span>
                  <span className="text-xs text-text-muted font-mono tabular-nums">
                    {modalCourse.trackName
                      ? modalCourse.trackName
                      : modalCourse.semester
                        ? `Semester ${modalCourse.semester}`
                        : "Curriculum"}{" "}
                    · {modalCourse.credits} Cr · {modalCourse.prototype}
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-text-primary break-words">
                  {modalCourse.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalCourse(null)}
                aria-label="Close course modal"
                className="p-2 -mr-1 -mt-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-subtle transition-colors flex-shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4 text-xs sm:text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-bg-sidebar/50 border border-border/80">
                  <p className="text-[11px] text-text-muted uppercase font-semibold">Category</p>
                  <p className="font-semibold text-text-primary mt-0.5">{modalCourse.category}</p>
                </div>
                <div className="p-3 rounded-xl bg-bg-sidebar/50 border border-border/80">
                  <p className="text-[11px] text-text-muted uppercase font-semibold">
                    Prerequisites
                  </p>
                  <p className="font-mono font-semibold text-amber-700 dark:text-amber-400 mt-0.5 break-words">
                    {modalCourse.prerequisite}
                  </p>
                </div>
              </div>

              {(() => {
                const modalFaculty =
                  localCourseFacultyMap[normalizeCourseCode(modalCourse.code)] || [];
                if (modalFaculty.length === 0) return null;
                return (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-accent" />
                        Faculty Teaching {modalCourse.code} ({modalFaculty.length})
                      </p>
                      <Link
                        href={`/tools/course-catalog?program=${encodeURIComponent(data.id)}&q=${encodeURIComponent(modalCourse.code)}`}
                        className="text-[11px] font-semibold text-accent hover:underline"
                      >
                        View Reviews →
                      </Link>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {modalFaculty.map((fac) => (
                        <Link
                          key={fac.facultyId}
                          href={`/tools/course-catalog?program=${encodeURIComponent(data.id)}&q=${encodeURIComponent(modalCourse.code)}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-bg-sidebar/50 border border-border/80 hover:border-accent text-xs text-text-primary transition-colors"
                        >
                          <span className="font-medium">{fac.name}</span>
                          {fac.initials && (
                            <span className="font-mono text-[11px] text-accent">
                              ({fac.initials})
                            </span>
                          )}
                          {fac.reportCount > 1 && (
                            <span className="text-[10px] font-mono tabular-nums text-text-muted">
                              · {fac.reportCount}x
                            </span>
                          )}
                        </Link>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {(() => {
                const unlocked = unlocksMap.get(normalizeCourseCode(modalCourse.code)) || [];
                if (unlocked.length === 0) return null;
                return (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5 text-emerald-500" />
                      Unlocks ({unlocked.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {unlocked.map((uCode) => {
                        const target = courseByCode.get(uCode);
                        return (
                          <button
                            key={uCode}
                            type="button"
                            onClick={() => target && setModalCourse(target)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-mono font-semibold hover:bg-emerald-500/25 transition-colors"
                          >
                            {uCode}
                            {target ? ` · ${target.title}` : ""}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {modalCourse.topics && modalCourse.topics.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-accent" />
                      Syllabus Topics ({modalCourse.topics.length})
                    </p>
                    <Link
                      href={buildAiSyllabusHref(modalCourse, data.code)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
                    >
                      <Sparkles className="w-3 h-3" />
                      Full AI Syllabus &amp; Guide
                    </Link>
                  </div>
                  <ul className="flex flex-wrap gap-1.5">
                    {modalCourse.topics.map((topic, idx) => (
                      <li
                        key={idx}
                        className="px-2.5 py-1 rounded-lg bg-bg-sidebar/50 border border-border/80 text-xs text-text-secondary"
                      >
                        {topic}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-bg-sidebar/50 border border-border/80 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-text-muted">
                    Want a week-by-week syllabus &amp; exam guide for {modalCourse.code}?
                  </span>
                  <Link
                    href={buildAiSyllabusHref(modalCourse, data.code)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Generate AI Syllabus
                  </Link>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-3 border-t border-border/80">
                {!isPlaceholderCourse(modalCourse.code, modalCourse.title) && (
                  <Link
                    href={`/tools/course-catalog?program=${encodeURIComponent(data.id)}&q=${encodeURIComponent(modalCourse.code)}`}
                    className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors"
                  >
                    <Library className="w-3.5 h-3.5 text-accent" />
                    Catalog
                  </Link>
                )}
                <Link
                  href={buildAiQuizHref(modalCourse)}
                  className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-primary transition-colors"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Practice Quiz
                </Link>
                <Link
                  href={buildAiStudyHref(modalCourse, data.code)}
                  className="flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold hover:opacity-95 transition-opacity"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Study with AI
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Required Faculty Selection + Optional Inline Review Modal */}
      {pendingMarkCourse && (
        <MarkCourseFacultyModal
          course={pendingMarkCourse.course}
          courseKey={pendingMarkCourse.key}
          programId={data.id}
          programDeptCode={data.code}
          facultyOptions={localFacultyOptions}
          viewerAccess={viewerAccess}
          onFacultyCreated={handleFacultyCreated}
          onCompleted={handleCourseCompletedWithFaculty}
          onClose={() => setPendingMarkCourse(null)}
        />
      )}

      {/* Bulk Semester Mark-All Faculty Modal */}
      {pendingMarkSemester && (
        <MarkSemesterFacultyModal
          semesterNumber={pendingMarkSemester.semesterNumber}
          courses={pendingMarkSemester.courses}
          programId={data.id}
          programDeptCode={data.code}
          facultyOptions={localFacultyOptions}
          onCompletedBulk={handleBulkCompletedWithFaculty}
          onClose={() => setPendingMarkSemester(null)}
        />
      )}
    </div>
  );
}
