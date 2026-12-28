"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { toast } from "sonner";
import {
  AlertCircle,
  Bookmark,
  CalendarClock,
  CalendarDays,
  Folder,
  GitCompareArrows,
  LayoutGrid,
  RefreshCw,
  Save,
  Sparkles,
} from "lucide-react";
import { usePageOverride } from "@/components/studio/StudioContext";
import { StudioPageHeader } from "@/components/studio/StudioUI";
import {
  parseSEUData,
  checkSectionsConflict,
  checkSlotsConflict,
  ParsedCourse,
  ParsedSection,
  ParsedSlot,
} from "@/lib/routine-parser";
import {
  DEFAULT_PREFERENCES,
  PlannerPreferences,
  rankRoutines,
  routineId,
  WEEK_DAYS,
} from "@/lib/routine-ranking";
import { exportRoutinePng, MATRIX_PALETTE } from "@/lib/routine-export";
import { importBulkClasses, syncAdvisingCatalogFaculty } from "../routine/actions";
import { PreferencesPanel } from "./_components/PreferencesPanel";
import { CourseList } from "./_components/CourseList";
import { RoutineStats } from "./_components/RoutineStats";
import { TimetableMatrix } from "./_components/TimetableMatrix";
import { SavedRoutines, SavedRoutineRecord } from "./_components/SavedRoutines";
import { CompareView, CompareOption } from "./_components/CompareView";
import { SectionEditor } from "./_components/SectionEditor";

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const IMAGE_EXT_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

function resolveImageMime(file: File): string | null {
  if (file.type && ALLOWED_IMAGE_MIMES.has(file.type)) return file.type;
  const dotIdx = file.name.lastIndexOf(".");
  if (dotIdx >= 0) {
    return IMAGE_EXT_TO_MIME[file.name.slice(dotIdx).toLowerCase()] ?? null;
  }
  return null;
}

const STORAGE_KEYS = {
  catalog: "seu-advising:v1:catalog",
  prefs: "seu-advising:v1:prefs",
  saved: "seu-advising:v1:saved",
  included: "seu-advising:v1:included",
} as const;

const SAMPLE_UMS_DATA = `Code\tTitle\tCredits\tFaculty\tAvailable\tDay # Time # Room\tAdvising Type\tNote
CSE261.1\tNumerical Methods\t3\t[FUZ] Farhad Uz Zaman\t8\tSUN # 08:30 ~ 09:50 @ SEU333
TUE # 08:30 ~ 09:50 @ SEU333\tREGULAR\t
CSE261.2\tNumerical Methods\t3\t[NR] Namirah Rasul\t12\tMON # 10:00 ~ 11:20 @ SEU611
WED # 10:00 ~ 11:20 @ SEU611\tREGULAR\t
CSE383.1\tDatabase Design\t3\t[NR] Namirah Rasul\t5\tSUN # 10:00 ~ 11:20 @ SEU611
TUE # 10:00 ~ 11:20 @ SEU611\tREGULAR\t
CSE383.2\tDatabase Design\t3\t[SM] Sakib Mahmud\t9\tMON # 11:30 ~ 12:50 @ SEU412
WED # 11:30 ~ 12:50 @ SEU412\tREGULAR\t
CSE346.1\tAlgorithm Lab\t1.5\t[TJ] Md. Tanbeer Jubaer\t4\tSUN # 11:30 ~ 13:30 @ SEU804\tREGULAR\t
CSE346.2\tAlgorithm Lab\t1.5\t[TJ] Md. Tanbeer Jubaer\t7\tWED # 13:30 ~ 15:30 @ SEU804\tREGULAR\t
ENG101.5\tEnglish Composition\t3\t[FA] Farzana Akter\t10\tSUN # 13:40 ~ 15:00 @ SEU205
TUE # 13:40 ~ 15:00 @ SEU205\tREGULAR\t
ENG101.6\tEnglish Composition\t3\t[MK] Mahbubul Karim\t6\tMON # 08:30 ~ 09:50 @ SEU208
WED # 08:30 ~ 09:50 @ SEU208\tREGULAR\t`;

function mergeCatalogs(base: ParsedCourse[], incoming: ParsedCourse[]): ParsedCourse[] {
  const map = new Map<string, ParsedCourse>();
  for (const c of base) {
    map.set(c.courseCode, { ...c, sections: [...c.sections] });
  }
  for (const c of incoming) {
    const existing = map.get(c.courseCode);
    if (!existing) {
      map.set(c.courseCode, { ...c, sections: [...c.sections] });
      continue;
    }
    existing.title ??= c.title;
    existing.credits ??= c.credits;
    for (const sec of c.sections) {
      const idx = existing.sections.findIndex((s) => s.id === sec.id);
      if (idx >= 0) existing.sections[idx] = sec;
      else existing.sections.push(sec);
    }
  }
  return Array.from(map.values());
}

function isValidHydratedSlot(sl: unknown): sl is ParsedSlot {
  if (!sl || typeof sl !== "object") return false;
  const s = sl as Partial<ParsedSlot>;
  return (
    typeof s.day === "string" &&
    s.day.trim().length > 0 &&
    typeof s.startTime === "string" &&
    typeof s.endTime === "string" &&
    typeof s.room === "string" &&
    Number.isFinite(s.startMin) &&
    Number.isFinite(s.endMin) &&
    (s.endMin as number) > (s.startMin as number)
  );
}

function isValidHydratedSection(sec: unknown): sec is ParsedSection {
  if (!sec || typeof sec !== "object") return false;
  const s = sec as Partial<ParsedSection>;
  return (
    typeof s.id === "string" &&
    s.id.trim().length > 0 &&
    typeof s.courseCode === "string" &&
    s.courseCode.trim().length > 0 &&
    typeof s.section === "string" &&
    typeof s.facultyInitials === "string" &&
    typeof s.facultyName === "string" &&
    Array.isArray(s.slots) &&
    s.slots.length > 0 &&
    s.slots.every(isValidHydratedSlot)
  );
}

function isValidSavedRoutineRecord(rec: unknown): rec is SavedRoutineRecord {
  if (!rec || typeof rec !== "object") return false;
  const r = rec as Partial<SavedRoutineRecord>;
  return (
    typeof r.id === "string" &&
    r.id.trim().length > 0 &&
    typeof r.label === "string" &&
    r.label.trim().length > 0 &&
    Array.isArray(r.sections) &&
    r.sections.length > 0 &&
    r.sections.every(isValidHydratedSection)
  );
}

function defaultSelectionFor(courses: ParsedCourse[], prev: ParsedSection[]): ParsedSection[] {
  const next: ParsedSection[] = [];
  for (const course of courses) {
    const kept = prev.find(
      (s) => s.courseCode === course.courseCode && course.sections.some((cs) => cs.id === s.id)
    );
    if (kept) next.push(kept);
    else if (course.sections.length > 0) next.push(course.sections[0]);
  }
  return next;
}

export default function AdvisingPlannerPage() {
  const { isReadOnlyForUser: isReadOnly } = usePageOverride("/dashboard/advising");
  const [rawText, setRawText] = useState("");
  const [courses, setCourses] = useState<ParsedCourse[]>([]);
  const [includedCodes, setIncludedCodes] = useState<Set<string>>(new Set());
  const [manualSections, setManualSections] = useState<ParsedSection[]>([]);
  const [lockedSectionIds, setLockedSectionIds] = useState<Set<string>>(new Set());
  const [preferences, setPreferences] = useState<PlannerPreferences>(DEFAULT_PREFERENCES);

  const [hasBuilt, setHasBuilt] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const [savedRoutines, setSavedRoutines] = useState<SavedRoutineRecord[]>([]);
  const [savedDrawerOpen, setSavedDrawerOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"planner" | "compare">("planner");
  const [compareSlotA, setCompareSlotA] = useState<CompareOption | null>(null);
  const [compareSlotB, setCompareSlotB] = useState<CompareOption | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingSection, setEditingSection] = useState<ParsedSection | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [error, setError] = useState("");
  const [isSampleData, setIsSampleData] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const coursesRef = useRef<ParsedCourse[]>([]);

  useEffect(() => {
    coursesRef.current = courses;
  }, [courses]);

  const showToast = useCallback((msg: string, ms = 3500) => {
    toast.success(msg, { duration: ms });
  }, []);

  // Hydrate persisted state from localStorage on client mount
  useEffect(() => {
    const safeGet = (key: string) => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    };
    try {
      const savedCatalog = safeGet(STORAGE_KEYS.catalog);
      const savedPrefs = safeGet(STORAGE_KEYS.prefs);
      const savedBookmarks = safeGet(STORAGE_KEYS.saved);
      const savedIncluded = safeGet(STORAGE_KEYS.included);

      if (savedCatalog) {
        try {
          const parsedCatalog = JSON.parse(savedCatalog) as unknown;
          const validCatalog = Array.isArray(parsedCatalog)
            ? (parsedCatalog as ParsedCourse[]).filter(
                (c) =>
                  Boolean(c) &&
                  typeof c === "object" &&
                  typeof c.courseCode === "string" &&
                  Array.isArray(c.sections) &&
                  c.sections.every(
                    (s) =>
                      Boolean(s) &&
                      typeof s.id === "string" &&
                      typeof s.courseCode === "string" &&
                      Array.isArray(s.slots) &&
                      s.slots.every(
                        (sl) =>
                          Boolean(sl) &&
                          Number.isFinite(sl.startMin) &&
                          Number.isFinite(sl.endMin)
                      )
                  )
              )
            : [];
          if (validCatalog.length > 0) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setCourses(validCatalog);
            setManualSections(defaultSelectionFor(validCatalog, []));
            let included: string[] | null = null;
            try {
              included = savedIncluded ? JSON.parse(savedIncluded) : null;
            } catch {
              included = null;
            }
            setIncludedCodes(
              new Set(
                Array.isArray(included)
                  ? included.filter((item): item is string => typeof item === "string")
                  : validCatalog.map((c) => c.courseCode)
              )
            );
          }
        } catch {
          // Discard a corrupt catalog without losing other saved preferences.
        }
      }
      if (savedPrefs) {
        try {
          const parsedPrefs = JSON.parse(savedPrefs) as Partial<PlannerPreferences>;
          setPreferences({
            ...DEFAULT_PREFERENCES,
            ...parsedPrefs,
            allowedDays:
              Array.isArray(parsedPrefs.allowedDays) && parsedPrefs.allowedDays.length > 0
                ? parsedPrefs.allowedDays
                : [...WEEK_DAYS],
            favouriteFaculty: parsedPrefs.favouriteFaculty ?? {},
          });
        } catch {
          // Keep default preferences when this entry is corrupt.
        }
      }
      if (savedBookmarks) {
        try {
          const parsedSaved = JSON.parse(savedBookmarks) as unknown;
          if (Array.isArray(parsedSaved)) {
            const validSaved = parsedSaved.filter(isValidSavedRoutineRecord);
            if (validSaved.length > 0) setSavedRoutines(validSaved);
          }
        } catch {
          // Keep an empty bookmark list when this entry is corrupt.
        }
      }
    } catch {
      // Ignore corrupt localStorage entries
    } finally {
      setHydrated(true);
    }
  }, []);

  // Persist catalog, preferences, included courses, and bookmarks to localStorage
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEYS.catalog, JSON.stringify(courses));
      localStorage.setItem(STORAGE_KEYS.included, JSON.stringify(Array.from(includedCodes)));
    } catch {
      // Ignore quota errors
    }
  }, [hydrated, courses, includedCodes]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEYS.prefs, JSON.stringify(preferences));
    } catch {
      // Ignore quota errors
    }
  }, [hydrated, preferences]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEYS.saved, JSON.stringify(savedRoutines));
    } catch {
      // Ignore quota errors
    }
  }, [hydrated, savedRoutines]);

  const activeCourses = useMemo(
    () => courses.filter((c) => includedCodes.has(c.courseCode)),
    [courses, includedCodes]
  );

  const courseOrder = useMemo(() => courses.map((c) => c.courseCode), [courses]);

  // Ranked combinations (auto-recomputes when preferences/locks change after building)
  const rankResult = useMemo(() => {
    if (!hasBuilt) return null;
    return rankRoutines(activeCourses, preferences, { lockedSectionIds });
  }, [hasBuilt, activeCourses, preferences, lockedSectionIds]);

  const rankedRoutines = useMemo(() => rankResult?.routines ?? [], [rankResult]);
  const safeIndex =
    rankedRoutines.length > 0 ? Math.min(activeIndex, rankedRoutines.length - 1) : 0;
  const activeRankedRoutine = rankedRoutines[safeIndex] ?? null;

  const displayedSections = useMemo(() => {
    if (activeRankedRoutine) return activeRankedRoutine.sections;
    return manualSections.filter((s) => includedCodes.has(s.courseCode));
  }, [activeRankedRoutine, manualSections, includedCodes]);

  const conflicts = useMemo(() => {
    const overlapping: Array<{ secA: ParsedSection; secB: ParsedSection; slotA: ParsedSlot; slotB: ParsedSlot }> = [];
    // Detect intra-section overlapping slots on the same day
    for (const sec of displayedSections) {
      for (let a = 0; a < sec.slots.length; a++) {
        for (let b = a + 1; b < sec.slots.length; b++) {
          if (checkSlotsConflict(sec.slots[a], sec.slots[b])) {
            overlapping.push({ secA: sec, secB: sec, slotA: sec.slots[a], slotB: sec.slots[b] });
          }
        }
      }
    }
    // Detect inter-section overlapping slots
    for (let i = 0; i < displayedSections.length; i++) {
      for (let j = i + 1; j < displayedSections.length; j++) {
        const result = checkSectionsConflict(displayedSections[i], displayedSections[j]);
        if (result.conflict && result.slotA && result.slotB) {
          overlapping.push({ secA: displayedSections[i], secB: displayedSections[j], slotA: result.slotA, slotB: result.slotB });
        }
      }
    }
    return overlapping;
  }, [displayedSections]);

  const applyParsedText = (text: string, mode: "replace" | "merge"): boolean => {
    if (isReadOnly) return false;
    setError("");
    if (!text.trim()) {
      if (mode === "replace") {
        coursesRef.current = [];
        setCourses([]);
        setIncludedCodes(new Set());
        setManualSections([]);
        setHasBuilt(false);
      }
      return false;
    }

    try {
      const parsed = parseSEUData(text);
      if (parsed.length === 0) {
        setError(
          "No valid SEU advising lines found. Paste either the UMS advising table or lines like CSE383.3 [NR] Name MON # 10:00 ~ 11:20 @ SEU611."
        );
        return false;
      }

      const totalSections = parsed.reduce((sum, c) => sum + c.sections.length, 0);
      const nextCatalog = mode === "merge" ? mergeCatalogs(coursesRef.current, parsed) : parsed;
      coursesRef.current = nextCatalog;

      setCourses(nextCatalog);
      setManualSections((prevManual) => defaultSelectionFor(nextCatalog, prevManual));
      setIncludedCodes((prev) => {
        if (mode === "replace") return new Set(parsed.map((c) => c.courseCode));
        const next = new Set(prev);
        parsed.forEach((c) => next.add(c.courseCode));
        return next;
      });
      if (mode === "replace") {
        setLockedSectionIds(new Set());
        setPreferences((prev) => ({ ...prev, favouriteFaculty: {} }));
      }
      setHasBuilt(false);
      setActiveIndex(0);
      const isSamplePayload = text.trim() === SAMPLE_UMS_DATA.trim();
      setIsSampleData(isSamplePayload);

      // Quietly crowdsource real UMS course -> faculty pairs from all parsed sections (never sample data)
      if (!isSamplePayload) {
        const syncPairs: Array<{ courseCode: string; faculty: string }> = [];
        for (const course of parsed) {
          for (const sec of course.sections) {
            const cleanName = (sec.facultyName || "").trim();
            if (!cleanName || /^to be announced$/i.test(cleanName) || /^tba$/i.test(cleanName)) {
              continue;
            }
            const label =
              sec.hasExplicitInitials && sec.facultyInitials && sec.facultyInitials !== "TBA"
                ? `[${sec.facultyInitials}] ${cleanName}`.slice(0, 100)
                : cleanName.slice(0, 100);
            syncPairs.push({ courseCode: course.courseCode.slice(0, 40), faculty: label });
          }
        }
        if (syncPairs.length > 0) {
          void syncAdvisingCatalogFaculty(syncPairs.slice(0, 100)).catch(() => {});
        }
      }

      showToast(
        `${mode === "merge" ? "Merged" : "Parsed"} ${parsed.length} course(s) (${totalSections} section${totalSections === 1 ? "" : "s"}).`
      );
      return true;
    } catch {
      setError("Failed to parse portal data.");
      return false;
    }
  };

  const handleLoadSample = () => {
    if (isReadOnly) return;
    setRawText(SAMPLE_UMS_DATA);
    const parsed = parseSEUData(SAMPLE_UMS_DATA);
    coursesRef.current = parsed;
    setCourses(parsed);
    setIncludedCodes(new Set(parsed.map((c) => c.courseCode)));
    setManualSections(defaultSelectionFor(parsed, []));
    setLockedSectionIds(new Set());
    setPreferences(DEFAULT_PREFERENCES);
    setHasBuilt(true);
    setActiveIndex(0);
    setIsSampleData(true);
    setError("");
    showToast("Loaded sample UMS advising catalog and ranked routines.");
  };

  const readFileAsDataUrl = (file: File, resolvedMime: string): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          const normalized = reader.result.startsWith("data:application/octet-stream;")
            ? reader.result.replace("data:application/octet-stream;", `data:${resolvedMime};`)
            : reader.result.startsWith("data:;base64,")
              ? reader.result.replace("data:;base64,", `data:${resolvedMime};base64,`)
              : reader.result;
          resolve(normalized);
        } else reject(new Error("Could not read image"));
      };
      reader.onerror = () => reject(new Error("Could not read image"));
      reader.onabort = () => reject(new Error("Image read cancelled"));
      reader.readAsDataURL(file);
    });

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (isReadOnly || selectedFiles.length === 0) return;

    const MAX_BATCH = 10;
    const filesToProcess = selectedFiles.slice(0, MAX_BATCH);
    const warnings: string[] = [];
    if (selectedFiles.length > MAX_BATCH) {
      warnings.push(`Only the first ${MAX_BATCH} images were processed (limit ${MAX_BATCH} per upload).`);
    }

    const validFiles: Array<{ file: File; mime: string }> = [];
    for (const file of filesToProcess) {
      const mime = resolveImageMime(file);
      if (!mime) {
        warnings.push(`"${file.name}" skipped (only JPEG, PNG, WebP, or GIF images are supported).`);
      } else if (file.size > 3 * 1024 * 1024) {
        warnings.push(`"${file.name}" skipped (exceeds 3MB limit).`);
      } else {
        validFiles.push({ file, mime });
      }
    }

    if (validFiles.length === 0) {
      setError(warnings.join(" "));
      return;
    }

    setIsExtracting(true);
    setExtractProgress({ done: 0, total: validFiles.length });
    setError("");

    const extractedChunks: string[] = [];

    try {
      for (let i = 0; i < validFiles.length; i++) {
        const { file, mime } = validFiles[i];
        try {
          const base64 = await readFileAsDataUrl(file, mime);
          const res = await fetch("/api/ai/extract-routine", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ imageBase64: base64 }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok && typeof data.text === "string" && data.text.trim()) {
            extractedChunks.push(data.text.trim());
          } else {
            warnings.push(
              `"${file.name}": ${data.error || "failed to extract routine text."}`
            );
            if (res.status === 429 || res.status === 503) {
              break;
            }
          }
        } catch {
          warnings.push(`"${file.name}": network or file read error.`);
        } finally {
          setExtractProgress({ done: i + 1, total: validFiles.length });
        }
      }

      if (extractedChunks.length > 0) {
        const combinedText = extractedChunks.join("\n");
        const replacingSample = isSampleData;
        setRawText((prev) =>
          replacingSample || !prev.trim() ? combinedText : `${prev}\n${combinedText}`
        );
        const parsedOk = applyParsedText(combinedText, replacingSample ? "replace" : "merge");
        if (warnings.length > 0) {
          if (parsedOk) {
            setError(
              `Extracted ${extractedChunks.length}/${validFiles.length} image(s). ${warnings.slice(0, 3).join(" ")}`
            );
          } else {
            setError(
              `No valid SEU advising lines found in extracted text. ${warnings.slice(0, 3).join(" ")}`
            );
          }
        }
      } else {
        setError(warnings[0] || "Failed to extract routine from the selected images.");
      }
    } finally {
      setIsExtracting(false);
      setExtractProgress(null);
    }
  };

  const handleBuildAndRank = () => {
    setError("");
    if (activeCourses.length === 0) {
      setError("Paste portal data and enable at least one course first.");
      return;
    }
    setHasBuilt(true);
    setActiveIndex(0);
  };

  const handleSectionSelect = (courseCode: string, sectionId: string) => {
    const course = courses.find((c) => c.courseCode === courseCode);
    const section = course?.sections.find((s) => s.id === sectionId);
    if (!section) return;
    const base = displayedSections.filter((s) => s.courseCode !== courseCode);
    setManualSections([...base, section]);
    setHasBuilt(false);
  };

  const handleToggleCourseIncluded = (courseCode: string) => {
    setIncludedCodes((prev) => {
      const next = new Set(prev);
      if (next.has(courseCode)) next.delete(courseCode);
      else next.add(courseCode);
      return next;
    });
    setActiveIndex(0);
  };

  const handleToggleLock = (sectionId: string) => {
    const ownerCourse = courses.find((c) => c.sections.some((s) => s.id === sectionId));
    setLockedSectionIds((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) {
        next.delete(sectionId);
      } else {
        // Allow at most one locked section per course so hidden locks cannot override the selected section
        if (ownerCourse) {
          for (const sec of ownerCourse.sections) {
            next.delete(sec.id);
          }
        }
        next.add(sectionId);
      }
      return next;
    });
    setActiveIndex(0);
  };

  const handleToggleFavouriteFaculty = (courseCode: string, initials: string) => {
    setPreferences((prev) => {
      const existing = prev.favouriteFaculty[courseCode] ?? [];
      const updated = existing.includes(initials)
        ? existing.filter((i) => i !== initials)
        : [...existing, initials];
      const nextFavs = { ...prev.favouriteFaculty };
      if (updated.length === 0) delete nextFavs[courseCode];
      else nextFavs[courseCode] = updated;
      return { ...prev, favouriteFaculty: nextFavs };
    });
    setActiveIndex(0);
  };

  const handleResetFilters = () => {
    setPreferences(DEFAULT_PREFERENCES);
    setLockedSectionIds(new Set());
    setActiveIndex(0);
  };

  // Manual section editor handlers
  const handleSaveEditedSection = (section: ParsedSection, previousId?: string) => {
    if (isReadOnly) return;
    const cleaned = courses
      .map((c) => ({
        ...c,
        sections: previousId ? c.sections.filter((s) => s.id !== previousId) : [...c.sections],
      }))
      .filter((c) => c.sections.length > 0);

    const nextCourses = mergeCatalogs(cleaned, [
      {
        courseCode: section.courseCode,
        title: section.title,
        credits: section.credits,
        sections: [section],
      },
    ]).map((c) =>
      c.courseCode === section.courseCode
        ? {
            ...c,
            title: section.title ?? c.title,
            credits: section.credits ?? c.credits,
          }
        : c
    );
    const remainingCodes = new Set(nextCourses.map((c) => c.courseCode));
    coursesRef.current = nextCourses;
    setCourses(nextCourses);

    setIncludedCodes((prev) => {
      const next = new Set(Array.from(prev).filter((code) => remainingCodes.has(code)));
      next.add(section.courseCode);
      return next;
    });
    setPreferences((prev) => {
      const nextFavs: Record<string, string[]> = {};
      for (const [code, list] of Object.entries(prev.favouriteFaculty)) {
        if (remainingCodes.has(code)) nextFavs[code] = list;
      }
      return { ...prev, favouriteFaculty: nextFavs };
    });

    const base = displayedSections.filter(
      (s) => s.courseCode !== section.courseCode && s.id !== previousId
    );
    setManualSections(defaultSelectionFor(nextCourses, [...base, section]));

    if (previousId && previousId !== section.id) {
      setLockedSectionIds((prev) => {
        if (!prev.has(previousId)) return prev;
        const next = new Set(prev);
        next.delete(previousId);
        next.add(section.id);
        return next;
      });
    }
    setHasBuilt(false);
    setEditorOpen(false);
    setEditingSection(null);
    showToast(`Saved section ${section.id}.`);
  };

  const handleDeleteSection = (sectionId: string) => {
    if (isReadOnly) return;
    const nextCourses = courses
      .map((c) => ({ ...c, sections: c.sections.filter((s) => s.id !== sectionId) }))
      .filter((c) => c.sections.length > 0);
    const remainingCodes = new Set(nextCourses.map((c) => c.courseCode));
    coursesRef.current = nextCourses;
    setCourses(nextCourses);
    setIncludedCodes((prev) => new Set(Array.from(prev).filter((code) => remainingCodes.has(code))));
    setPreferences((prev) => {
      const nextFavs: Record<string, string[]> = {};
      for (const [code, list] of Object.entries(prev.favouriteFaculty)) {
        if (remainingCodes.has(code)) nextFavs[code] = list;
      }
      return { ...prev, favouriteFaculty: nextFavs };
    });
    setManualSections((curr) =>
      defaultSelectionFor(nextCourses, curr.filter((s) => s.id !== sectionId))
    );
    setLockedSectionIds((prev) => {
      const next = new Set(prev);
      next.delete(sectionId);
      return next;
    });
    setActiveIndex(0);
  };

  // Bookmarks & compare
  const currentId = routineId(displayedSections);
  const isCurrentBookmarked =
    currentId.length > 0 && savedRoutines.some((r) => r.id === currentId);

  const handleToggleBookmark = () => {
    if (displayedSections.length === 0) return;
    if (isCurrentBookmarked) {
      setSavedRoutines((prev) => prev.filter((r) => r.id !== currentId));
      showToast("Removed from saved routines.");
      return;
    }
    const label = activeRankedRoutine
      ? `Routine #${safeIndex + 1} (${displayedSections.map((s) => s.courseCode).join(", ")})`
      : `Custom (${displayedSections.map((s) => s.courseCode).join(", ")})`;
    const record: SavedRoutineRecord = {
      id: currentId,
      label: label.slice(0, 64),
      sections: displayedSections,
    };
    setSavedRoutines((prev) => [record, ...prev]);
    showToast("Bookmarked routine on this device.");
  };

  const handleAssignCompareCurrent = (slot: "A" | "B") => {
    if (displayedSections.length === 0) return;
    const option: CompareOption = {
      id: currentId,
      label: activeRankedRoutine ? `Routine #${safeIndex + 1}` : "Current Selection",
      sections: displayedSections,
    };
    if (slot === "A") setCompareSlotA(option);
    else setCompareSlotB(option);
    showToast(`Assigned to Compare Slot ${slot}.`);
  };

  const handleAssignCompareSaved = (slot: "A" | "B", record: SavedRoutineRecord) => {
    const option: CompareOption = {
      id: record.id,
      label: record.label,
      sections: record.sections,
    };
    if (slot === "A") setCompareSlotA(option);
    else setCompareSlotB(option);
    showToast(`Assigned "${record.label}" to Compare Slot ${slot}.`);
  };

  const handleLoadSections = (sections: ParsedSection[]) => {
    const loadedCourses = sections.reduce<ParsedCourse[]>((acc, section) => {
      const existing = acc.find((course) => course.courseCode === section.courseCode);
      if (existing) {
        if (!existing.sections.some((candidate) => candidate.id === section.id)) {
          existing.sections.push(section);
        }
      } else {
        acc.push({
          courseCode: section.courseCode,
          title: section.title,
          credits: section.credits,
          sections: [section],
        });
      }
      return acc;
    }, []);
    const nextCatalog = mergeCatalogs(coursesRef.current, loadedCourses);
    coursesRef.current = nextCatalog;
    setCourses(nextCatalog);
    setManualSections(sections);
    setLockedSectionIds(new Set());
    setHasBuilt(false);
    setError("");
    setIncludedCodes(new Set(sections.map((s) => s.courseCode)));
    showToast("Loaded routine into timetable.");
  };

  // Save to database Class Routine (existing server action)
  const saveToRoutine = async () => {
    if (isReadOnly || conflicts.length > 0 || displayedSections.length === 0) return;
    setIsSaving(true);
    setError("");
    const formattedData = displayedSections.flatMap((section, index) => {
      const color = ["#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#06b6d4"][index % 6];
      const courseName = (section.title ? section.title : section.courseCode).slice(0, 100);
      return section.slots.map((slot) => {
        const dayOfWeek = WEEK_DAYS.indexOf(slot.day.toUpperCase() as (typeof WEEK_DAYS)[number]);
        return {
          courseCode: section.courseCode.slice(0, 20),
          courseName,
          teacher: section.facultyName.slice(0, 100),
          ...(section.hasExplicitInitials && section.facultyInitials && section.facultyInitials !== "TBA"
            ? { facultyInitials: section.facultyInitials.slice(0, 12) }
            : {}),
          room: slot.room.slice(0, 50),
          dayOfWeek: dayOfWeek >= 0 ? dayOfWeek : 0,
          startTime: slot.startTime,
          endTime: slot.endTime,
          color,
          alarmEnabled: true,
          alarmMinutesBefore: 15,
        };
      });
    });

    try {
      const res = await importBulkClasses(formattedData, { skipFacultySync: isSampleData });
      if (res.success) {
        if ((res.count ?? 0) > 0 && typeof window !== "undefined") {
          window.dispatchEvent(new Event("seu:classes-updated"));
        }
        const facNotes: string[] = [];
        if ((res.facultySynced?.createdFaculty ?? 0) > 0) {
          facNotes.push(`${res.facultySynced!.createdFaculty} new faculty added`);
        }
        if ((res.facultySynced?.mappingsAdded ?? 0) > 0) {
          facNotes.push(`${res.facultySynced!.mappingsAdded} course links synced`);
        }
        const facSuffix = facNotes.length > 0 ? ` · Directory: ${facNotes.join(", ")}` : "";
        showToast(
          (res.count === 0
            ? "All selected classes are already in your Class Routine!"
            : `Saved ${res.count} new class slot(s) to your Class Routine!`) + facSuffix,
          5000
        );
      } else {
        setError(res.error || "Failed to save to Class Routine.");
      }
    } catch {
      setError("Could not save the routine. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const hasFridaySlots = courses.some((c) =>
    c.sections.some((s) => s.slots.some((sl) => sl.day === "FRI"))
  );

  const totalSelectedCredits = useMemo(
    () =>
      Number(
        displayedSections.reduce((sum, s) => sum + (s.credits ?? 0), 0).toFixed(1)
      ),
    [displayedSections]
  );

  const displayedError = rankResult?.unsolvable || error;

  return (
    <div className="max-w-[1440px] mx-auto space-y-5 print:space-y-0">
      {/* UniChat Studio Page Header */}
      <StudioPageHeader
        routePath="/dashboard/advising"
        icon={<CalendarClock className="w-5 h-5" />}
        iconAccent="from-cyan-400 to-sky-500"
        title="Advising Routine Planner"
        subtitle="Paste UMS advising tables, rank by time, gap & faculty preferences, compare options, and save to Class Routine."
        className="no-print"
        statusPill={
          <span className="studio-pill font-mono tabular-nums">
            {activeCourses.length} {activeCourses.length === 1 ? "course" : "courses"}
            {totalSelectedCredits > 0 ? ` · ${totalSelectedCredits} cr` : ""}
            {rankedRoutines.length > 0 ? ` · ${rankedRoutines.length} ranked` : ""}
          </span>
        }
        actions={
          <>
            <div className="inline-flex items-center border border-border/80 rounded-xl p-0.5 bg-bg-card">
              <button
                type="button"
                onClick={() => setViewMode("planner")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  viewMode === "planner"
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" /> Planner
              </button>
              <button
                type="button"
                onClick={() => setViewMode("compare")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  viewMode === "compare"
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                <GitCompareArrows className="w-3.5 h-3.5" /> Compare
                {(compareSlotA || compareSlotB) && (
                  <span
                    className={`font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded-md ${
                      viewMode === "compare"
                        ? "bg-slate-950/15 text-slate-950"
                        : "bg-bg-sidebar text-text-muted"
                    }`}
                  >
                    {(compareSlotA ? 1 : 0) + (compareSlotB ? 1 : 0)}/2
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setSavedDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-border/80 bg-bg-card text-text-secondary hover:border-border-hover hover:text-text-primary rounded-xl transition-colors"
            >
              <Bookmark className="w-3.5 h-3.5 text-accent" />
              <span>Saved</span>
              <span className="font-mono tabular-nums text-[11px] text-text-muted">
                ({savedRoutines.length})
              </span>
            </button>
          </>
        }
      />

      {/* Advising Matrix Workspace */}
      <div className="bg-[#0b1220] [color-scheme:dark] text-slate-200 font-mono p-3 sm:p-4 xl:p-5 rounded-2xl border border-border/80 relative overflow-hidden print:overflow-visible print:bg-white print:text-slate-900 print:border-0 print:p-0 print:rounded-none shadow-sm">
        <div className="absolute inset-0 z-0 pointer-events-none opacity-20 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px] no-print" />

        <div className="relative z-10 space-y-5">
          {/* Alerts */}
          {conflicts.length > 0 && (
            <div className="border border-red-500/45 bg-red-950/45 text-red-300 p-4 rounded-xl no-print">
              <div className="font-bold flex items-center gap-2 text-xs sm:text-sm text-red-300">
                <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-400" /> TIME CONFLICT
                DETECTED ({conflicts.length} overlapping pair{conflicts.length === 1 ? "" : "s"})
              </div>
              <ul className="mt-2 text-xs ml-6 list-disc space-y-0.5 tabular-nums">
                {conflicts.map((c, i) => (
                  <li key={i}>
                    {c.secA.courseCode} (Sec {c.secA.section}) &amp; {c.secB.courseCode} (Sec{" "}
                    {c.secB.section}) overlap on{" "}
                    {c.slotA.day} {c.slotA.startTime}–{c.slotA.endTime} overlaps{" "}
                    {c.slotB.startTime}–{c.slotB.endTime}.
                  </li>
                ))}
              </ul>
            </div>
          )}

          {displayedError && (
            <div
              role="alert"
              className="border border-red-500/45 bg-red-950/45 text-red-300 p-3.5 rounded-xl no-print"
            >
              <div className="font-bold flex items-center gap-2 text-xs">
                <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-400" /> {displayedError}
              </div>
            </div>
          )}

          {viewMode === "compare" ? (
            <CompareView
              slotA={compareSlotA}
              slotB={compareSlotB}
              rankedRoutines={rankedRoutines}
              savedRoutines={savedRoutines}
              courseOrder={courseOrder}
              favouriteFaculty={preferences.favouriteFaculty}
              onSelectSlot={(slot, opt) => {
                if (slot === "A") setCompareSlotA(opt);
                else setCompareSlotB(opt);
              }}
              onApply={handleLoadSections}
              onBack={() => setViewMode("planner")}
            />
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 print:block gap-5 xl:gap-6 items-start">
              {/* Left column: Import + Preferences + Courses */}
              <div className="xl:col-span-4 2xl:col-span-3 min-w-0 space-y-5 no-print">
                {/* 1. Paste UMS Data or AI Image */}
                <div className="border border-slate-800/90 bg-[#0f1726] p-4 sm:p-5 rounded-xl shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-amber-400 font-bold flex items-center gap-2 tracking-wider text-xs sm:text-sm">
                      <Folder className="w-4 h-4" /> 1. IMPORT UMS DATA
                    </h2>
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={handleLoadSample}
                      className="text-[10px] font-semibold text-slate-400 hover:text-amber-400 transition-colors uppercase tracking-widest disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Load Sample
                    </button>
                  </div>
                  <textarea
                    value={rawText}
                    disabled={isReadOnly}
                    onChange={(e) => setRawText(e.target.value)}
                    placeholder="Paste the UMS advising table (Code, Title, Credits, Faculty, Day # Time ~ Time @ Room) or compact lines..."
                    className="w-full h-32 bg-[#0b1220] border border-slate-700/80 rounded-xl p-3 text-base sm:text-xs text-amber-300 placeholder-slate-500 focus:outline-none focus:border-amber-400 transition-colors resize-y disabled:opacity-50 disabled:cursor-not-allowed"
                    spellCheck={false}
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => applyParsedText(rawText, "replace")}
                      className="flex-1 border border-amber-500/45 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 font-bold py-2 rounded-xl text-[11px] transition-colors uppercase tracking-wider disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Parse
                    </button>
                    {courses.length > 0 && (
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => applyParsedText(rawText, "merge")}
                        className="border border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20 font-bold px-3 py-2 rounded-xl text-[11px] transition-colors uppercase tracking-wider disabled:opacity-40 disabled:cursor-not-allowed"
                        title="Add pasted sections without removing existing courses"
                      >
                        Merge
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => setRawText("")}
                      className="border border-slate-700/80 text-slate-400 hover:text-slate-200 hover:border-slate-500 px-3 py-2 rounded-xl text-[11px] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Clear
                    </button>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-800/90">
                    <label
                      className={`w-full flex items-center justify-center gap-2 border border-sky-500/35 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20 font-bold py-2.5 rounded-xl text-xs transition-colors uppercase tracking-wider ${
                        isExtracting || isReadOnly
                          ? "opacity-45 pointer-events-none cursor-not-allowed"
                          : "cursor-pointer"
                      }`}
                    >
                      <Sparkles className="w-4 h-4" />
                      {isExtracting
                        ? extractProgress && extractProgress.total > 1
                          ? `EXTRACTING ${extractProgress.done}/${extractProgress.total}...`
                          : "EXTRACTING..."
                        : "AI EXTRACT IMAGES"}
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="hidden"
                        onChange={handleImageUpload}
                        disabled={isExtracting || isReadOnly}
                      />
                    </label>
                    <p className="mt-1.5 text-center text-[10px] text-slate-500 font-mono tabular-nums">
                      Select 1–10 UMS screenshots (max 3MB each)
                    </p>
                  </div>
                </div>

                {/* 2. Preferences & Ranking */}
                <PreferencesPanel
                  preferences={preferences}
                  onChange={(updater) => {
                    setPreferences(updater);
                    setActiveIndex(0);
                  }}
                  onReset={handleResetFilters}
                  lockedCount={lockedSectionIds.size}
                />

                {/* 3. Courses & Favourite Faculty */}
                <CourseList
                  courses={courses}
                  isReadOnly={isReadOnly}
                  allowedDays={preferences.allowedDays}
                  includedCourseCodes={includedCodes}
                  selectedSections={displayedSections}
                  lockedSectionIds={lockedSectionIds}
                  favouriteFaculty={preferences.favouriteFaculty}
                  onToggleCourseIncluded={handleToggleCourseIncluded}
                  onSelectSection={handleSectionSelect}
                  onToggleLock={handleToggleLock}
                  onToggleFavouriteFaculty={handleToggleFavouriteFaculty}
                  onAddSection={() => {
                    if (isReadOnly) return;
                    setEditingSection(null);
                    setEditorOpen(true);
                  }}
                  onEditSection={(sec) => {
                    if (isReadOnly) return;
                    setEditingSection(sec);
                    setEditorOpen(true);
                  }}
                  onDeleteSection={handleDeleteSection}
                />
              </div>

              {/* Right column: Stats + Timetable Matrix + Actions + Legend */}
              <div className="xl:col-span-8 2xl:col-span-9 print:col-span-12 print:w-full min-w-0 flex flex-col space-y-4 advising-print-area">
                <RoutineStats
                  activeRoutine={activeRankedRoutine}
                  currentSections={displayedSections}
                  rankedCount={rankedRoutines.length}
                  totalFound={rankResult?.totalFound ?? 0}
                  activeIndex={safeIndex}
                  sortMode={preferences.sortMode}
                  notices={rankResult?.notices ?? []}
                  onPrev={() =>
                    setActiveIndex((prev) =>
                      rankedRoutines.length > 0
                        ? (prev - 1 + rankedRoutines.length) % rankedRoutines.length
                        : 0
                    )
                  }
                  onNext={() =>
                    setActiveIndex((prev) =>
                      rankedRoutines.length > 0 ? (prev + 1) % rankedRoutines.length : 0
                    )
                  }
                  isBookmarked={isCurrentBookmarked}
                  onToggleBookmark={handleToggleBookmark}
                  onExportPng={() => exportRoutinePng(displayedSections, courseOrder)}
                  onPrint={() => window.print()}
                  compareSlotAId={compareSlotA?.id ?? null}
                  compareSlotBId={compareSlotB?.id ?? null}
                  onAssignCompare={handleAssignCompareCurrent}
                />

                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h2 className="text-slate-200 font-bold flex items-center gap-2 text-xs sm:text-sm tracking-wider min-w-0 tabular-nums">
                      <CalendarDays className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 flex-shrink-0" />
                      <span className="truncate">
                        TIMETABLE MATRIX (
                        {String(
                          Math.min(
                            8,
                            ...displayedSections.flatMap((s) =>
                              s.slots.map((sl) =>
                                Number.isFinite(sl.startMin) ? Math.floor(sl.startMin / 60) : 8
                              )
                            )
                          )
                        ).padStart(2, "0")}
                        :00 ~{" "}
                        {String(
                          Math.max(
                            20,
                            ...displayedSections.flatMap((s) =>
                              s.slots.map((sl) =>
                                Number.isFinite(sl.endMin) ? Math.ceil(sl.endMin / 60) : 20
                              )
                            )
                          )
                        ).padStart(2, "0")}
                        :00)
                      </span>
                    </h2>
                    <span className="text-[11px] text-amber-400/80 2xl:hidden flex-shrink-0 no-print">
                      Swipe &rarr;
                    </span>
                  </div>

                  <TimetableMatrix
                    sections={displayedSections}
                    courseOrder={courseOrder}
                    hasConflicts={conflicts.length > 0}
                    showFriday={hasFridaySlots}
                  />
                </div>

                {/* Primary CTA row */}
                <div className="flex flex-col sm:flex-row gap-3 sm:gap-3.5 no-print">
                  <button
                    type="button"
                    onClick={handleBuildAndRank}
                    className="flex-1 bg-gradient-to-r from-amber-400 to-amber-500 hover:opacity-95 text-slate-950 font-bold py-3 px-4 rounded-xl flex justify-center items-center gap-2 transition-opacity uppercase tracking-wider text-xs sm:text-sm shadow-sm"
                  >
                    <RefreshCw className="w-4 h-4 flex-shrink-0" /> BUILD &amp; RANK ROUTINES
                  </button>
                  <button
                    type="button"
                    onClick={saveToRoutine}
                    disabled={
                      isReadOnly || isSaving || displayedSections.length === 0 || conflicts.length > 0
                    }
                    title={
                      isReadOnly
                        ? "Workspace is read-only"
                        : "Save this schedule into your Class Routine"
                    }
                    className="bg-gradient-to-r from-emerald-500 to-teal-500 hover:opacity-95 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-slate-950 font-bold px-4 sm:px-7 py-3 rounded-xl flex justify-center items-center gap-2 transition-opacity uppercase tracking-wider text-xs sm:text-sm"
                  >
                    <Save className="w-4 h-4 flex-shrink-0" />
                    {isSaving ? "SAVING..." : "SAVE TO CLASS ROUTINE"}
                  </button>
                </div>

                {/* Legend */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 text-xs bg-[#0f1726] p-3.5 border border-slate-800/90 rounded-xl">
                  <span className="font-bold text-slate-500 tracking-widest">LEGEND:</span>
                  <div className="flex flex-wrap gap-3 sm:gap-4">
                    {displayedSections.length === 0 ? (
                      <span className="text-slate-500">No sections selected.</span>
                    ) : (
                      displayedSections.map((sec) => {
                        const idx = Math.max(0, courseOrder.indexOf(sec.courseCode));
                        const scheme = MATRIX_PALETTE[idx % MATRIX_PALETTE.length];
                        return (
                          <div key={sec.id} className="flex items-center gap-2">
                            <div
                              className="advising-legend-swatch w-3 h-3 rounded-sm border flex-shrink-0"
                              style={{ backgroundColor: scheme.bg, borderColor: scheme.border }}
                            />
                            <span className="text-slate-200 font-bold tabular-nums">
                              {sec.courseCode}
                              <span className="text-slate-400 font-normal">
                                .{sec.section} [{sec.facultyInitials}]
                              </span>
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Credits Footer */}
          <footer className="mt-8 pt-5 border-t border-slate-800/70 text-center text-[10px] text-slate-500 font-mono pb-4 uppercase tracking-widest space-y-1.5 no-print">
            <p>
              Inspired by the{" "}
              <a
                href="https://seuroutineplan.netlify.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-amber-400/80 hover:text-amber-300 transition-colors underline decoration-amber-500/30 underline-offset-4 font-bold"
              >
                SEU Course Routine Generator
              </a>{" "}
              created by Imtiaj Ahmed
            </p>
            <p>
              Preference ranking, routine comparison &amp; UMS table import inspired by{" "}
              <a
                href="https://seu-routine-builder.ai.studio/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-amber-400/80 hover:text-amber-300 transition-colors underline decoration-amber-500/30 underline-offset-4 font-bold"
              >
                SEU Routine Builder
              </a>
            </p>
          </footer>
        </div>

        {/* Saved routines drawer */}
        <SavedRoutines
          open={savedDrawerOpen}
          onClose={() => setSavedDrawerOpen(false)}
          savedRoutines={savedRoutines}
          compareSlotAId={compareSlotA?.id ?? null}
          compareSlotBId={compareSlotB?.id ?? null}
          onLoad={(rec) => handleLoadSections(rec.sections)}
          onDelete={(id) => {
            setSavedRoutines((prev) => prev.filter((r) => r.id !== id));
            if (compareSlotA?.id === id) setCompareSlotA(null);
            if (compareSlotB?.id === id) setCompareSlotB(null);
          }}
          onAssignCompare={handleAssignCompareSaved}
        />

        {/* Manual section add/edit modal */}
        {editorOpen && !isReadOnly && (
          <SectionEditor
            initialSection={editingSection}
            onSave={handleSaveEditedSection}
            onClose={() => {
              setEditorOpen(false);
              setEditingSection(null);
            }}
          />
        )}
      </div>
    </div>
  );
}
