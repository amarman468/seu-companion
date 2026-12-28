"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import {
  CalendarCheck,
  Plus,
  Trash2,
  Printer,
  Clock,
  MapPin,
  User,
  Search,
  Download,
  Image as ImageIcon,
  ClipboardPaste,
  Sparkles,
  X,
  Loader2,
  Edit3,
  AlertTriangle,
  CalendarPlus,
  CheckSquare,
  Square,
  Camera,
  CloudCheck,
  Filter,
  Armchair,
  RotateCcw,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { usePageOverride } from "@/components/studio/StudioContext";
import {
  StudioEmptyState,
  StudioPageHeader,
  StudioSection,
  StudioStatCard,
  StudioToolbar,
} from "@/components/studio/StudioUI";
import {
  buildExamIcs,
  detectExamConflicts,
  ensureValidExamTimeRange,
  isValidIsoDate,
  normalizeClockTo24h,
  normalizeCourseRoot,
  parseBulkExamText,
  type ExamItem,
  type ExamType,
} from "@/lib/exam-utils";
import { getDhakaIsoDate } from "@/lib/timezone";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import { getClasses } from "@/app/dashboard/routine/actions";
import {
  clearAllExamSchedules,
  createExamSchedule,
  deleteExamSchedule,
  importExamSchedules,
  updateExamSchedule,
} from "./actions";

const LEGACY_STORAGE_KEY = "seu_exam_routine_v1";
const MAX_SCREENSHOTS = 10;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const ALLOWED_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

type StagedExam = Omit<ExamItem, "id"> & { tempId: string; selected: boolean };

function fileToDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read file"));
    };
    reader.onerror = () => reject(new Error("File read failed"));
    reader.readAsDataURL(file);
  });
}

function examTypeBadgeClass(type: ExamType): string {
  switch (type) {
    case "Final":
      return "bg-danger/15 text-danger border-danger/30";
    case "Midterm":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
    case "Lab Exam":
      return "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30";
    default:
      return "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30";
  }
}

function getCountdown(dateStr: string): {
  label: string;
  days: number;
  state: "today" | "soon" | "future" | "done";
} {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return { label: "TBD", days: 999, state: "future" };
  }
  const todayIso = getDhakaIsoDate();
  const [ty, tm, td] = todayIso.split("-").map(Number);
  const [y, m, d] = dateStr.split("-").map(Number);
  const todayMs = Date.UTC(ty, tm - 1, td);
  const targetMs = Date.UTC(y, m - 1, d);
  if (Number.isNaN(targetMs)) return { label: "TBD", days: 999, state: "future" };
  const diffDays = Math.round((targetMs - todayMs) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: "Done", days: diffDays, state: "done" };
  if (diffDays === 0) return { label: "Today", days: 0, state: "today" };
  if (diffDays === 1) return { label: "Tomorrow", days: 1, state: "soon" };
  return {
    label: `In ${diffDays} days`,
    days: diffDays,
    state: diffDays <= 3 ? "soon" : "future",
  };
}

function formatDateHeading(dateStr: string): { day: string; month: string; weekday: string } {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return { day: "--", month: "TBD", weekday: "" };
  return {
    day: String(d.getUTCDate()).padStart(2, "0"),
    month: d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }).toUpperCase(),
    weekday: d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
  };
}

const EMPTY_FORM: Omit<ExamItem, "id"> = {
  courseCode: "",
  courseTitle: "",
  examType: "Final",
  date: "",
  startTime: "09:00",
  endTime: "11:00",
  room: "",
  seatNumber: "",
  faculty: "",
  notes: "",
};

function formatRoomLabel(room: string): string {
  const cleaned = (room || "TBA").trim();
  return /^room\s+/i.test(cleaned) ? cleaned : `Room ${cleaned}`;
}

export function ExamRoutineStudioClient({
  initialExams,
  initialError = null,
}: {
  initialExams: ExamItem[];
  initialError?: string | null;
}) {
  const { isReadOnlyForUser: isReadOnly } = usePageOverride("/dashboard/exams");
  const [exams, setExams] = useState<ExamItem[]>(initialExams);
  const [loadError] = useState<string | null>(initialError);
  const [filterInput, setFilterInput] = useState("");
  const [courseChips, setCourseChips] = useState<string[]>([]);
  const [statusTab, setStatusTab] = useState<"all" | "upcoming" | "midterm" | "final" | "done">(
    "all"
  );
  const [mounted, setMounted] = useState(false);

  // Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<ExamItem, "id">>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // AI Screenshot OCR & Staging Review
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [stagedExams, setStagedExams] = useState<StagedExam[]>([]);
  const [stagedFilter, setStagedFilter] = useState("");
  const [importingStaged, setImportingStaged] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Bulk Paste, Class Routine, Legacy localStorage & Export states
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkType, setBulkType] = useState<ExamType>("Final");
  const [importingRoutine, setImportingRoutine] = useState(false);
  const [routineCourseRoots, setRoutineCourseRoots] = useState<string[]>([]);
  const [legacyCount, setLegacyCount] = useState(0);
  const [migratingLegacy, setMigratingLegacy] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    if (!modalOpen && !confirmClearOpen) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !clearingAll && !saving) {
        setModalOpen(false);
        setConfirmClearOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      releaseLock();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [modalOpen, confirmClearOpen, clearingAll, saving]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
    // Check if user had exams saved locally from old unsigned page
    try {
      const saved = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setLegacyCount(parsed.length);
        }
      }
    } catch {
      // Ignore storage errors
    }

    // Load student's registered class routine course roots for 1-click OCR filtering
    getClasses()
      .then((res) => {
        if (res.data?.length) {
          const roots = Array.from(
            new Set(
              res.data
                .map((c) => normalizeCourseRoot(c.courseCode || c.courseName))
                .filter(Boolean)
            )
          );
          setRoutineCourseRoots(roots);
        }
      })
      .catch(() => {});
  }, []);

  const { overlaps, sameDayClusters } = useMemo(() => detectExamConflicts(exams), [exams]);

  const conflictExamIds = useMemo(() => {
    const s = new Set<string>();
    for (const o of overlaps) {
      s.add(o.examA.id);
      s.add(o.examB.id);
    }
    return s;
  }, [overlaps]);

  // Next upcoming exam for hero countdown banner
  const nextUpcomingExam = useMemo(() => {
    if (!mounted) return null;
    const sorted = [...exams]
      .filter((ex) => getCountdown(ex.date).state !== "done")
      .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
    return sorted[0] ?? null;
  }, [exams, mounted]);

  const { upcomingCount, completedCount } = useMemo(() => {
    if (!mounted) return { upcomingCount: exams.length, completedCount: 0 };
    let upcoming = 0;
    let done = 0;
    for (const ex of exams) {
      if (getCountdown(ex.date).state === "done") done++;
      else upcoming++;
    }
    return { upcomingCount: upcoming, completedCount: done };
  }, [exams, mounted]);

  const filteredFlat = useMemo(() => {
    const q = filterInput.trim().toLowerCase();
    return exams
      .filter((ex) => {
        if (mounted) {
          const st = getCountdown(ex.date).state;
          if (statusTab === "upcoming" && st === "done") return false;
          if (statusTab === "done" && st !== "done") return false;
        }
        if (statusTab === "midterm" && ex.examType !== "Midterm") return false;
        if (statusTab === "final" && ex.examType !== "Final") return false;

        const matchesChips =
          courseChips.length === 0 ||
          courseChips.some((chip) => ex.courseCode.toUpperCase().includes(chip));
        const matchesText =
          !q ||
          ex.courseCode.toLowerCase().includes(q) ||
          ex.courseTitle.toLowerCase().includes(q) ||
          ex.room.toLowerCase().includes(q) ||
          ex.seatNumber.toLowerCase().includes(q) ||
          ex.faculty.toLowerCase().includes(q);
        return matchesChips && matchesText;
      })
      .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
  }, [exams, filterInput, courseChips, statusTab, mounted]);

  const totalExamDateCount = useMemo(
    () => new Set(exams.map((ex) => ex.date)).size,
    [exams]
  );

  const groupedByDate = useMemo(() => {
    const map = new Map<string, ExamItem[]>();
    for (const ex of filteredFlat) {
      const arr = map.get(ex.date) ?? [];
      arr.push(ex);
      map.set(ex.date, arr);
    }
    return [...map.entries()];
  }, [filteredFlat]);

  const visibleStaged = useMemo(() => {
    const q = stagedFilter.trim().toLowerCase();
    if (!q) return stagedExams;
    return stagedExams.filter(
      (s) =>
        s.courseCode.toLowerCase().includes(q) ||
        s.courseTitle.toLowerCase().includes(q) ||
        s.room.toLowerCase().includes(q) ||
        s.faculty.toLowerCase().includes(q) ||
        s.date.includes(q)
    );
  }, [stagedExams, stagedFilter]);

  const selectedStagedCount = stagedExams.filter((s) => s.selected).length;

  const addChipFromInput = (raw: string) => {
    const tokens = raw
      .split(/[,\s]+/)
      .map((t) => t.trim().toUpperCase())
      .filter(Boolean);
    if (tokens.length === 0) return;
    setCourseChips((prev) => Array.from(new Set([...prev, ...tokens])));
    setFilterInput("");
  };

  const openAddModal = () => {
    if (isReadOnly) return;
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (ex: ExamItem) => {
    if (isReadOnly) return;
    setEditingId(ex.id);
    setForm({
      courseCode: ex.courseCode,
      courseTitle: ex.courseTitle,
      examType: ex.examType,
      date: ex.date,
      startTime: ex.startTime,
      endTime: ex.endTime,
      room: ex.room === "TBA" ? "" : ex.room,
      seatNumber: ex.seatNumber,
      faculty: ex.faculty === "TBA" ? "" : ex.faculty,
      notes: ex.notes,
    });
    setModalOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    setSaving(true);
    try {
      const res = editingId
        ? await updateExamSchedule(editingId, form)
        : await createExamSchedule(form);
      if (res.error || !res.data) {
        toast.error(res.error || "Failed to save exam");
      } else {
        setExams((prev) =>
          editingId
            ? prev.map((x) => (x.id === editingId ? res.data! : x))
            : [...prev, res.data!]
        );
        setModalOpen(false);
        toast.success(
          editingId
            ? `Updated ${res.data.courseCode} in cloud!`
            : `Added ${res.data.courseCode} to cloud exam schedule!`
        );
      }
    } catch {
      toast.error("Network error while saving exam. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ex: ExamItem) => {
    if (isReadOnly) return;
    setExams((list) => list.filter((x) => x.id !== ex.id));
    try {
      const res = await deleteExamSchedule(ex.id);
      if (res.error) {
        setExams((list) =>
          list.some((x) => x.id === ex.id) ? list : [...list, ex]
        );
        toast.error(res.error);
      } else {
        toast.info(`Removed ${ex.courseCode}`);
      }
    } catch {
      setExams((list) =>
        list.some((x) => x.id === ex.id) ? list : [...list, ex]
      );
      toast.error("Network error while removing exam.");
    }
  };

  /* ─── AI Multi-Screenshot Exam Parser (Like Advising Routine!) ─── */
  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (isReadOnly || !fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    e.target.value = "";

    if (files.length > MAX_SCREENSHOTS) {
      toast.error(`Select up to ${MAX_SCREENSHOTS} exam screenshots at a time.`);
      return;
    }

    for (const file of files) {
      if (!ALLOWED_MIMES.has(file.type)) {
        toast.error(`Unsupported file "${file.name}". Use JPEG, PNG, WebP, or GIF.`);
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        toast.error(`"${file.name}" exceeds 3MB limit.`);
        return;
      }
    }

    setIsExtracting(true);
    setExtractProgress({ done: 0, total: files.length });

    const collected: Array<Omit<ExamItem, "id">> = [];
    const failedFiles: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        try {
          const base64 = await fileToDataUri(file);
          const res = await fetch("/api/ai/extract-exam", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ imageBase64: base64 }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            const msg = data.error || "OCR error";
            failedFiles.push(`${file.name}: ${msg}`);
            if (res.status === 429 || res.status === 503) {
              toast.error(msg);
              break;
            }
          } else if (Array.isArray(data.exams)) {
            collected.push(...data.exams);
          }
        } catch {
          failedFiles.push(`${file.name}: Network error`);
        } finally {
          setExtractProgress({ done: i + 1, total: files.length });
        }
      }

      if (collected.length === 0) {
        toast.error(
          failedFiles[0] ||
            "No exam rows detected in the uploaded screenshot(s). Try a clearer crop."
        );
        return;
      }

      // Deduplicate across screenshots and any already-staged rows
      const seen = new Set<string>(
        stagedExams.map((s) => `${s.courseCode.toUpperCase()}|${s.date}|${s.startTime}`)
      );
      const uniqueStaged: StagedExam[] = [];
      let seq = 0;
      const hasRoutineRoots = routineCourseRoots.length > 0;
      const rootSet = new Set(routineCourseRoots);

      for (const item of collected) {
        const key = `${item.courseCode.toUpperCase()}|${item.date}|${item.startTime}`;
        if (seen.has(key)) continue;
        seen.add(key);
        // If giant department table (>8 rows) and user has routine courses, smart-preselect matching courses!
        const matchesRoutine = rootSet.has(normalizeCourseRoot(item.courseCode));
        const defaultSelected =
          collected.length > 8 && hasRoutineRoots ? matchesRoutine : true;
        uniqueStaged.push({
          ...item,
          tempId: `stg-${Date.now()}-${seq++}`,
          selected: defaultSelected,
        });
      }

      setStagedExams((prev) => [...prev, ...uniqueStaged]);
      const matchedCount = uniqueStaged.filter((s) => s.selected).length;
      toast.success(
        `AI extracted ${uniqueStaged.length} exam row${uniqueStaged.length === 1 ? "" : "s"} from ${files.length} screenshot${files.length === 1 ? "" : "s"}${
          collected.length > 8 && hasRoutineRoots
            ? ` (${matchedCount} auto-matched to your Class Routine!)`
            : " — review & click Import!"
        }`
      );
      if (failedFiles.length > 0) {
        toast.warning(`Skipped ${failedFiles.length} image(s) due to OCR issues.`);
      }
    } finally {
      setIsExtracting(false);
      setExtractProgress(null);
    }
  };

  const selectRoutineMatchesInStaging = () => {
    if (routineCourseRoots.length === 0) {
      toast.info("Add courses to your Class Routine first to auto-match!");
      return;
    }
    const rootSet = new Set(routineCourseRoots);
    const hits = stagedExams.filter((s) => rootSet.has(normalizeCourseRoot(s.courseCode))).length;
    setStagedExams((prev) =>
      prev.map((s) => ({
        ...s,
        selected: rootSet.has(normalizeCourseRoot(s.courseCode)),
      }))
    );
    toast.success(`Selected ${hits} exam${hits === 1 ? "" : "s"} matching your Class Routine.`);
  };

  const handleCommitStaged = async () => {
    if (isReadOnly) return;
    const picked = stagedExams
      .filter((s) => s.selected)
      .map((s) => ({
        courseCode: s.courseCode.slice(0, 40),
        courseTitle: s.courseTitle.slice(0, 140),
        examType: s.examType,
        date: s.date,
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room.slice(0, 60),
        seatNumber: s.seatNumber.slice(0, 40),
        faculty: s.faculty.slice(0, 100),
        notes: s.notes.slice(0, 500),
      }));
    if (picked.length === 0) {
      toast.error("Select at least one extracted exam row to import.");
      return;
    }
    setImportingStaged(true);
    try {
      let totalAdded = 0;
      let totalDupes = 0;
      let totalCapped = 0;
      let totalCreatedFaculty = 0;
      let totalEnrichedFaculty = 0;
      let totalMappingsAdded = 0;
      let latestExams: ExamItem[] | null = null;
      let batchErr: string | null = null;

      for (let i = 0; i < picked.length; i += 100) {
        const res = await importExamSchedules(picked.slice(i, i + 100));
        if (res.error) {
          batchErr = res.error;
          break;
        }
        totalAdded += res.added ?? 0;
        totalDupes += res.skippedDuplicates ?? 0;
        totalCapped += res.skippedLimit ?? 0;
        totalCreatedFaculty += res.facultySynced?.createdFaculty ?? 0;
        totalEnrichedFaculty += res.facultySynced?.enrichedFaculty ?? 0;
        totalMappingsAdded += res.facultySynced?.mappingsAdded ?? 0;
        if (res.data) latestExams = res.data;
        if (totalCapped > 0) break;
      }

      if (latestExams) {
        setExams(latestExams);
      }
      if (batchErr) {
        toast.error(batchErr);
      } else {
        setStagedExams([]);
        setStagedFilter("");
        const notes: string[] = [];
        if (totalDupes > 0) notes.push(`${totalDupes} duplicate${totalDupes === 1 ? "" : "s"} skipped`);
        if (totalCapped > 0) notes.push(`${totalCapped} skipped at 100-exam limit`);
        const facultyNotes: string[] = [];
        if (totalCreatedFaculty > 0) {
          facultyNotes.push(
            `${totalCreatedFaculty} new faculty added`
          );
        }
        if (totalEnrichedFaculty > 0) {
          facultyNotes.push(
            `${totalEnrichedFaculty} faculty code${totalEnrichedFaculty === 1 ? "" : "s"} updated`
          );
        }
        if (totalMappingsAdded > 0) {
          facultyNotes.push(
            `${totalMappingsAdded} course-faculty link${totalMappingsAdded === 1 ? "" : "s"} synced`
          );
        }
        const facultySuffix = facultyNotes.length > 0 ? ` · Directory: ${facultyNotes.join(", ")}` : "";
        toast.success(
          `Imported ${totalAdded} exam${totalAdded === 1 ? "" : "s"} to cloud${
            notes.length ? ` (${notes.join(", ")})` : ""
          }${facultySuffix}!`
        );
      }
    } catch {
      toast.error("Network error while importing exams.");
    } finally {
      setImportingStaged(false);
    }
  };

  const handleBulkParseToStaging = () => {
    if (isReadOnly) return;
    const parsed = parseBulkExamText(bulkText, bulkType);
    if (parsed.length === 0) {
      toast.error(
        "No valid exam rows found. Include a course code (e.g. CSE443.2) and date (14.12.2026, YYYY-MM-DD, or 18 Dec 2026) per row."
      );
      return;
    }
    const staged: StagedExam[] = parsed.map((item, idx) => ({
      ...item,
      tempId: `bulk-${Date.now()}-${idx}`,
      selected: true,
    }));
    setStagedExams((prev) => [...prev, ...staged]);
    setBulkText("");
    setShowBulkPaste(false);
    toast.success(`Parsed ${staged.length} exam row(s) — review below and click Import!`);
  };

  const handleImportFromRoutine = async () => {
    if (isReadOnly) return;
    setImportingRoutine(true);
    try {
      const res = await getClasses();
      if (!res.data || res.data.length === 0) {
        toast.info("No saved courses in your Class Routine yet.");
        return;
      }
      const unique = new Map<
        string,
        { code: string; name: string; teacher: string; room: string }
      >();
      for (const c of res.data) {
        const code = normalizeCourseRoot(c.courseCode || c.courseName).slice(0, 40);
        if (code && !unique.has(code)) {
          unique.set(code, {
            code,
            name: (c.courseName || code).slice(0, 140),
            teacher: (c.teacher || "TBA").slice(0, 100),
            room: (c.room || "TBA").slice(0, 60),
          });
        }
      }
      const [y, mo, dy] = getDhakaIsoDate().split("-").map(Number);
      const dhakaBaseMs = Date.UTC(y, mo - 1, dy);
      let offset = 7;
      const staged: StagedExam[] = [];
      for (const u of unique.values()) {
        const d = new Date(dhakaBaseMs + offset * 86400000);
        offset += 2;
        const isoDate = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
        staged.push({
          tempId: `rt-${Date.now()}-${offset}`,
          selected: true,
          courseCode: u.code,
          courseTitle: u.name,
          examType: "Final",
          date: isoDate,
          startTime: "09:00",
          endTime: "11:00",
          room: u.room,
          seatNumber: "",
          faculty: u.teacher,
          notes: "Imported from Class Routine — update exact exam date/room",
        });
      }
      setStagedExams((prev) => [...prev, ...staged]);
      toast.success(
        `Loaded ${staged.length} courses from your Class Routine into staging — review dates & import!`
      );
    } catch {
      toast.error("Could not load Class Routine.");
    } finally {
      setImportingRoutine(false);
    }
  };

  const handleMigrateLegacyLocal = async () => {
    if (isReadOnly || migratingLegacy) return;
    setMigratingLegacy(true);
    try {
      const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      const rows = parsed
        .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
        .map((x) => {
          const rawSt = normalizeClockTo24h(typeof x.startTime === "string" ? x.startTime : "09:00", "09:00");
          const rawEt = normalizeClockTo24h(typeof x.endTime === "string" ? x.endTime : "11:00", "11:00");
          const { startTime: st, endTime: et } = ensureValidExamTimeRange(rawSt, rawEt);
          return {
            courseCode: normalizeCourseRoot(typeof x.courseCode === "string" ? x.courseCode : "").slice(0, 40),
            courseTitle: (typeof x.courseTitle === "string" ? x.courseTitle.trim() : "").slice(0, 140),
            examType: "Final" as const,
            date: typeof x.date === "string" ? x.date.trim() : "",
            startTime: st,
            endTime: et,
            room: (typeof x.room === "string" ? x.room.trim() : "TBA").slice(0, 60) || "TBA",
            seatNumber: "",
            faculty: (typeof x.faculty === "string" ? x.faculty.trim() : "TBA").slice(0, 80) || "TBA",
            notes: "",
          };
        })
        .filter((r) => isValidIsoDate(r.date) && Boolean(r.courseCode) && r.endTime > r.startTime)
        .slice(0, 100);

      if (rows.length === 0) {
        try {
          localStorage.removeItem(LEGACY_STORAGE_KEY);
        } catch {
          // Ignore storage errors
        }
        setLegacyCount(0);
        return;
      }

      const res = await importExamSchedules(rows);
      if (res.error) {
        toast.error(res.error);
      } else if (res.data) {
        setExams(res.data);
        try {
          localStorage.removeItem(LEGACY_STORAGE_KEY);
        } catch {
          // Ignore storage errors
        }
        setLegacyCount(0);
        toast.success(`Synced ${res.added} local exam(s) to your cloud account!`);
      }
    } catch {
      toast.error("Could not migrate old local exams.");
    } finally {
      setMigratingLegacy(false);
    }
  };

  const handleExportIcs = () => {
    if (filteredFlat.length === 0) return;
    const ics = buildExamIcs(filteredFlat);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "SEU_Exam_Schedule.ics";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast.success("Downloaded .ics calendar with 1-hour exam reminders!");
  };

  const handleExportPng = async () => {
    try {
      const { downloadExamRoutinePng } = await import("@/lib/pdf-export");
      downloadExamRoutinePng(filteredFlat, "SEU Personal Exam Routine");
      toast.success("Downloaded 2x PNG exam poster!");
    } catch {
      toast.error("PNG export failed — try Print.");
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const { downloadExamRoutinePdf, hasUnsupportedPdfChars } = await import("@/lib/pdf-export");
      const hasUnicode = hasUnsupportedPdfChars(
        filteredFlat.flatMap((ex) => [ex.courseCode, ex.courseTitle, ex.room, ex.seatNumber, ex.faculty])
      );
      await downloadExamRoutinePdf(filteredFlat, "SEU Personal Exam Routine");
      if (hasUnicode) {
        toast.info("PDF downloaded — for Bengali/Unicode text, use Print -> Save as PDF.");
      } else {
        toast.success("Downloaded vector A4 exam PDF!");
      }
    } catch {
      toast.error("PDF export failed — try Print.");
    } finally {
      setExportingPdf(false);
    }
  };

  const handleConfirmClearAll = async () => {
    if (isReadOnly || clearingAll) return;
    setClearingAll(true);
    try {
      const res = await clearAllExamSchedules();
      if (res.error) {
        toast.error(res.error);
      } else {
        setExams([]);
        setConfirmClearOpen(false);
        toast.info("Cleared all saved exams.");
      }
    } catch {
      toast.error("Network error while clearing exams.");
    } finally {
      setClearingAll(false);
    }
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Print-only title */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4">
        <h1 className="text-2xl font-bold text-slate-900">Southeast University — Exam Routine</h1>
        <p className="text-xs text-slate-600 font-mono tabular-nums">
          {filteredFlat.length} scheduled exam{filteredFlat.length === 1 ? "" : "s"} · Synced via
          SEU Companion
        </p>
      </div>

      {/* DB Load Error Banner */}
      {loadError && (
        <div
          role="alert"
          className="no-print studio-card p-3.5 border-danger/35 bg-danger/10 text-xs text-danger flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{loadError} Refresh the page to reload your saved cloud exams.</span>
        </div>
      )}

      {/* UniChat Studio Page Header */}
      <StudioPageHeader
        routePath="/dashboard/exams"
        icon={<CalendarCheck className="w-5 h-5" />}
        iconAccent="from-amber-400 to-amber-500"
        title="Exam Routine Studio"
        subtitle="Upload SEU exam routine screenshots for instant AI extraction, detect time clashes, and export your synced exam slip to Calendar, PNG, or PDF."
        className="no-print"
        badge={
          <span className="studio-pill text-accent border-accent/30 bg-accent/10">
            <CloudCheck className="w-3 h-3" /> Cloud Synced
          </span>
        }
        statusPill={
          <div className="inline-flex items-center gap-1.5 flex-wrap">
            <span className="studio-pill font-mono tabular-nums">
              {exams.length} {exams.length === 1 ? "exam" : "exams"}
              {mounted && exams.length > 0 ? ` · ${upcomingCount} upcoming` : ""}
            </span>
            {overlaps.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-danger/15 border border-danger/35 text-danger text-[11px] font-bold font-mono tabular-nums">
                <AlertTriangle className="w-3 h-3" />
                {overlaps.length} {overlaps.length === 1 ? "clash" : "clashes"}
              </span>
            )}
          </div>
        }
        actions={
          <>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={openAddModal}
              title={isReadOnly ? "Workspace is read-only" : "Add a new exam slot"}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-opacity disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" /> Add Exam
            </button>
            {filteredFlat.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleExportIcs}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border/80 bg-bg-card text-xs font-semibold text-text-primary hover:border-border-hover transition-colors"
                >
                  <CalendarPlus className="w-3.5 h-3.5 text-accent" /> .ICS
                </button>
                <button
                  type="button"
                  onClick={handleExportPng}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border/80 bg-bg-card text-xs font-semibold text-text-primary hover:border-border-hover transition-colors"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-accent" /> PNG
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border/80 bg-bg-card text-xs font-semibold text-text-primary hover:border-border-hover transition-colors disabled:opacity-50"
                >
                  {exportingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-accent" />
                  )}
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  aria-label="Print exam routine"
                  className="p-2 rounded-xl border border-border/80 bg-bg-card text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors"
                >
                  <Printer className="w-4 h-4" />
                </button>
              </>
            )}
          </>
        }
      />

      {/* Quick Exam Metrics */}
      {exams.length > 0 && (
        <div className="no-print grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StudioStatCard
            icon={<CalendarCheck className="w-5 h-5" />}
            iconClassName="bg-amber-500/12 text-amber-600 dark:text-amber-400"
            label="Scheduled Exams"
            value={exams.length}
            hint={`${totalExamDateCount} exam ${totalExamDateCount === 1 ? "date" : "dates"}`}
          />
          <StudioStatCard
            icon={<Clock className="w-5 h-5" />}
            iconClassName="bg-sky-500/12 text-sky-600 dark:text-sky-400"
            label="Upcoming"
            value={upcomingCount}
            hint={nextUpcomingExam && mounted ? getCountdown(nextUpcomingExam.date).label : "All caught up"}
          />
          <StudioStatCard
            icon={<CheckCircle2 className="w-5 h-5" />}
            iconClassName="bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
            label="Completed"
            value={completedCount}
            hint={
              <span className="font-mono tabular-nums">
                {exams.length > 0 ? Math.round((completedCount / exams.length) * 100) : 0}% finished
              </span>
            }
          />
          <StudioStatCard
            icon={<AlertTriangle className="w-5 h-5" />}
            iconClassName={
              overlaps.length > 0
                ? "bg-danger/15 text-danger"
                : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
            }
            label="Clash Status"
            value={overlaps.length === 0 ? "Clear" : `${overlaps.length} Clash`}
            hint={
              sameDayClusters.length > 0
                ? `${sameDayClusters.length} heavy day${sameDayClusters.length === 1 ? "" : "s"}`
                : "No time overlaps"
            }
          />
        </div>
      )}

      {/* Legacy localStorage migration banner */}
      {legacyCount > 0 && (
        <div className="no-print studio-card p-4 border-accent/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-text-secondary">
            <strong className="text-text-primary">
              Found {legacyCount} exam{legacyCount === 1 ? "" : "s"} saved locally on this browser.
            </strong>{" "}
            Move them into your cloud account so they sync across all your devices.
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              disabled={isReadOnly || migratingLegacy}
              onClick={handleMigrateLegacyLocal}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {migratingLegacy ? "Syncing..." : "Sync to Cloud"}
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.removeItem(LEGACY_STORAGE_KEY);
                } catch {
                  // Ignore storage errors
                }
                setLegacyCount(0);
              }}
              className="text-xs text-text-muted hover:text-text-primary transition-colors"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Next Exam Countdown Hero */}
      {nextUpcomingExam && mounted && (
        <div className="no-print studio-card p-4 sm:p-5 border-accent/35 bg-gradient-to-r from-primary/12 via-bg-card to-amber-500/8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-mono tabular-nums">
                Next Up · {getCountdown(nextUpcomingExam.date).label}
              </span>
              <span
                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${examTypeBadgeClass(
                  nextUpcomingExam.examType
                )}`}
              >
                {nextUpcomingExam.examType}
              </span>
            </div>
            <h2 className="text-base sm:text-xl font-bold text-text-primary line-clamp-2 sm:truncate">
              <span className="font-mono text-accent mr-2">{nextUpcomingExam.courseCode}</span>
              {nextUpcomingExam.courseTitle}
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-secondary font-mono tabular-nums">
              <span className="inline-flex items-center gap-1">
                <CalendarCheck className="w-3.5 h-3.5 text-accent" /> {nextUpcomingExam.date}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-accent" /> {nextUpcomingExam.startTime} –{" "}
                {nextUpcomingExam.endTime}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-accent" /> {formatRoomLabel(nextUpcomingExam.room)}
              </span>
              {nextUpcomingExam.seatNumber && (
                <span className="inline-flex items-center gap-1">
                  <Armchair className="w-3.5 h-3.5 text-accent" /> Seat{" "}
                  {nextUpcomingExam.seatNumber}
                </span>
              )}
            </div>
          </div>
          <Link
            href={`/dashboard/ai?tab=quiz&code=${encodeURIComponent(nextUpcomingExam.courseCode)}&topic=${encodeURIComponent(nextUpcomingExam.courseTitle)}`}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-opacity flex-shrink-0"
          >
            <Sparkles className="w-4 h-4" /> Practice AI Smart Quiz
          </Link>
        </div>
      )}

      {/* Clash & Heavy-Day Alerts */}
      {overlaps.length > 0 && (
        <div className="no-print p-4 rounded-2xl bg-danger/12 border border-danger/35 text-danger space-y-1.5 text-xs">
          <div className="font-bold flex items-center gap-2 text-sm">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            EXAM TIME CLASH DETECTED ({overlaps.length} overlap{overlaps.length === 1 ? "" : "s"})
          </div>
          <ul className="list-disc pl-5 space-y-0.5 tabular-nums">
            {overlaps.map((o, i) => (
              <li key={i}>
                <strong className="font-mono">{o.examA.courseCode}</strong> ({o.examA.startTime}–
                {o.examA.endTime}) overlaps with{" "}
                <strong className="font-mono">{o.examB.courseCode}</strong> ({o.examB.startTime}–
                {o.examB.endTime}) on <strong className="font-mono">{o.date}</strong>. Notify
                Controller of Examinations for a clash exam application!
              </li>
            ))}
          </ul>
        </div>
      )}

      {overlaps.length === 0 && sameDayClusters.length > 0 && (
        <div className="no-print p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div>
            <strong>Back-to-Back Exam Day Notice:</strong> You have multiple exams on{" "}
            <span className="font-mono tabular-nums">
              {sameDayClusters.map((c) => `${c.date} (${c.exams.length} exams)`).join(", ")}
            </span>
            . Plan your revision early!
          </div>
        </div>
      )}

      {/* AI Multi-Screenshot OCR & Smart Import Toolbar */}
      <StudioSection
        className="no-print"
        title="AI Exam Screenshot Parser & Smart Import"
        subtitle="Upload 1–10 screenshots of SEU's exam routine, UMS schedule, or seat plan for instant extraction."
        badge={
          <span className="studio-pill">
            <Camera className="w-3 h-3 text-accent" /> Vision OCR
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleScreenshotUpload}
              disabled={isExtracting || isReadOnly}
              className="hidden"
            />
            <button
              type="button"
              disabled={isExtracting || isReadOnly}
              onClick={() => fileInputRef.current?.click()}
              title={isReadOnly ? "Workspace is read-only" : "Upload 1–10 exam screenshots"}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-opacity disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isExtracting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {isExtracting && extractProgress
                ? `AI Extracting ${extractProgress.done}/${extractProgress.total}...`
                : "AI Extract Screenshots"}
            </button>
            <button
              type="button"
              disabled={importingRoutine || isReadOnly}
              onClick={handleImportFromRoutine}
              title={isReadOnly ? "Workspace is read-only" : "Import courses from Class Routine"}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-accent/35 bg-accent/10 text-accent text-xs font-semibold hover:bg-accent/15 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              {importingRoutine ? "Loading..." : "From Class Routine"}
            </button>
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => setShowBulkPaste((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border/80 bg-bg-card text-xs font-semibold text-text-secondary hover:text-text-primary hover:border-border-hover transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <ClipboardPaste className="w-3.5 h-3.5" /> Bulk Paste
            </button>
          </div>
        }
        bodyClassName={showBulkPaste || stagedExams.length > 0 ? "p-4 sm:p-5 space-y-4" : "hidden"}
      >
        {/* Bulk Paste Drawer */}
        {showBulkPaste && !isReadOnly && (
          <div className="p-3.5 sm:p-4 rounded-xl bg-bg-sidebar/50 border border-border/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-text-secondary leading-relaxed">
                Paste exam rows directly from SEU UMS (supports{" "}
                <code className="font-mono text-text-primary">14.12.2026</code>,{" "}
                <code className="font-mono text-text-primary">YYYY-MM-DD</code>,{" "}
                <code className="font-mono text-text-primary">18 Dec 2026</code>, and{" "}
                <code className="font-mono text-text-primary">[INITIALS] Faculty Name</code> —
                auto-synced to SEU Faculty Directory):
              </p>
              <select
                aria-label="Default exam type for pasted rows"
                value={bulkType}
                onChange={(e) => setBulkType(e.target.value as ExamType)}
                className="studio-input px-2.5 py-1.5 text-base sm:text-xs"
              >
                <option value="Final">Default: Final</option>
                <option value="Midterm">Default: Midterm</option>
                <option value="Lab Exam">Default: Lab Exam</option>
                <option value="Quiz">Default: Quiz</option>
              </select>
            </div>
            <textarea
              rows={4}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={
                "Slot-15 14.12.2026   14:30  16:00   CSE443.2   Computer Graphics & Animation   [GMRN] Gazi Maliha Raisa Noor\nCSE261.2 | Numerical Methods | 18 Dec 2026 | 9:30 AM - 11:30 AM | SEU502"
              }
              className="studio-input w-full p-3 text-base sm:text-xs font-mono"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBulkPaste(false)}
                className="px-3.5 py-2 rounded-xl border border-border/80 bg-bg-card text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkParseToStaging}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-opacity"
              >
                Parse to Review Queue
              </button>
            </div>
          </div>
        )}

        {/* AI / Bulk Staging Review Table */}
        {stagedExams.length > 0 && (
          <div className="rounded-xl border border-accent/35 bg-accent/5 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-text-primary flex items-center gap-1.5 font-mono tabular-nums">
                  <Sparkles className="w-4 h-4 text-accent" />
                  Review Extracted Exams ({selectedStagedCount} / {stagedExams.length} selected)
                </h3>
                <p className="text-[11px] text-text-secondary mt-0.5">
                  Uncheck courses you aren&apos;t taking, or filter directly to your Class Routine
                  courses.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {routineCourseRoots.length > 0 && (
                  <button
                    type="button"
                    onClick={selectRoutineMatchesInStaging}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-accent/40 bg-bg-card text-[11px] font-semibold text-accent hover:bg-accent/10 transition-colors"
                  >
                    <Filter className="w-3 h-3" /> Match My Routine ({routineCourseRoots.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setStagedExams((prev) =>
                      prev.map((s) => ({
                        ...s,
                        selected: selectedStagedCount < prev.length,
                      }))
                    )
                  }
                  className="px-2.5 py-1.5 rounded-xl border border-border/80 bg-bg-card text-[11px] font-semibold text-text-secondary hover:text-text-primary transition-colors"
                >
                  {selectedStagedCount < stagedExams.length ? "Select All" : "Unselect All"}
                </button>
                <button
                  type="button"
                  onClick={() => setStagedExams([])}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-danger hover:underline"
                >
                  Discard
                </button>
              </div>
            </div>

            {stagedExams.length > 5 && (
              <div className="relative max-w-sm">
                <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={stagedFilter}
                  onChange={(e) => setStagedFilter(e.target.value)}
                  placeholder="Search extracted rows by code, room, date..."
                  className="studio-input w-full pl-8 pr-3 py-1.5 text-base sm:text-xs"
                />
              </div>
            )}

            <div className="max-h-[45dvh] sm:max-h-72 overflow-y-auto space-y-1.5 pr-1">
              {visibleStaged.map((s) => (
                <button
                  key={s.tempId}
                  type="button"
                  onClick={() =>
                    setStagedExams((prev) =>
                      prev.map((item) =>
                        item.tempId === s.tempId ? { ...item, selected: !item.selected } : item
                      )
                    )
                  }
                  className={`w-full max-w-full min-w-0 text-left p-2.5 rounded-xl border flex items-center justify-between gap-3 text-xs transition-colors ${
                    s.selected
                      ? "bg-bg-card border-accent/45"
                      : "bg-bg-sidebar/50 border-border/80 opacity-60"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {s.selected ? (
                      <CheckSquare className="w-4 h-4 text-accent flex-shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-text-muted flex-shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-accent">{s.courseCode}</span>
                        <span className="font-semibold text-text-primary break-words">
                          {s.courseTitle}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${examTypeBadgeClass(
                            s.examType
                          )}`}
                        >
                          {s.examType}
                        </span>
                      </div>
                      <p className="text-[11px] text-text-muted font-mono tabular-nums mt-0.5 break-words">
                        {s.date} · {s.startTime}–{s.endTime} · Room {s.room}
                        {s.seatNumber ? ` · Seat ${s.seatNumber}` : ""}
                        {s.faculty !== "TBA" ? ` · ${s.faculty}` : ""}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                disabled={isReadOnly || importingStaged || selectedStagedCount === 0}
                onClick={handleCommitStaged}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-opacity disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {importingStaged ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudCheck className="w-4 h-4" />
                )}
                Import Selected ({selectedStagedCount}) to Cloud
              </button>
            </div>
          </div>
        )}
      </StudioSection>

      {/* Filters & Multi-Course Chips */}
      {exams.length > 0 && (
        <StudioToolbar className="no-print justify-between">
          <div className="inline-flex flex-wrap rounded-xl border border-border/80 bg-bg-sidebar/50 p-1 gap-1 self-start">
            {(
              [
                { key: "all", label: `All (${exams.length})` },
                { key: "upcoming", label: "Upcoming" },
                { key: "midterm", label: "Midterm" },
                { key: "final", label: "Final" },
                { key: "done", label: "Completed" },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setStatusTab(t.key)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  statusTab === t.key
                    ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-1 min-w-0 md:max-w-md w-full">
            <div className="studio-input flex-1 min-w-0 flex flex-wrap items-center gap-1.5 px-3 py-1.5">
              <Search className="w-3.5 h-3.5 text-text-muted flex-shrink-0" />
              {courseChips.map((chip) => (
                <span
                  key={chip}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-accent/15 text-accent text-[11px] font-mono font-bold"
                >
                  {chip}
                  <button
                    type="button"
                    aria-label={`Remove chip ${chip}`}
                    onClick={() => setCourseChips((p) => p.filter((c) => c !== chip))}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              <input
                type="text"
                value={filterInput}
                onChange={(e) => setFilterInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addChipFromInput(filterInput);
                  } else if (e.key === "Backspace" && !filterInput && courseChips.length > 0) {
                    setCourseChips((p) => p.slice(0, -1));
                  }
                }}
                placeholder="Filter code/room or Enter for chips..."
                className="flex-1 min-w-[90px] bg-transparent text-base sm:text-xs text-text-primary placeholder:text-text-muted focus:outline-none"
              />
            </div>

            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => setConfirmClearOpen(true)}
              title={isReadOnly ? "Workspace is read-only" : "Clear all exams"}
              aria-label="Clear all exams"
              className="p-2.5 rounded-xl border border-border/80 bg-bg-card text-text-muted hover:text-danger hover:border-danger/40 transition-colors flex-shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </StudioToolbar>
      )}

      {/* Chronological Exam Timeline */}
      {groupedByDate.length === 0 ? (
        <StudioEmptyState
          icon={<CalendarCheck className="w-6 h-6" />}
          iconAccent="from-amber-400 to-amber-500"
          title={
            exams.length === 0
              ? "Your Cloud Exam Schedule is Empty"
              : "No exams match this filter"
          }
          description={
            exams.length === 0
              ? "Upload a screenshot of SEU's exam routine with AI Extract, import your Class Routine courses, or add an exam manually."
              : "Switch tabs or clear your search chips to view all exams."
          }
          action={
            exams.length === 0 && !isReadOnly ? (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-opacity"
              >
                <Plus className="w-4 h-4" /> Add Your First Exam
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-5">
          {groupedByDate.map(([examDate, list]) => {
            const parts = formatDateHeading(examDate);
            const cd = mounted ? getCountdown(examDate) : { label: examDate, state: "future" as const };
            const pillClass =
              cd.state === "today"
                ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-bold"
                : cd.state === "soon"
                  ? "bg-danger/15 text-danger border border-danger/30 font-semibold"
                  : cd.state === "done"
                    ? "bg-bg-sidebar/70 text-text-muted border border-border/80"
                    : "bg-primary/15 text-accent border border-primary/25 font-semibold";

            return (
              <div
                key={examDate}
                className={`flex flex-col sm:flex-row gap-2 sm:gap-4 items-start ${cd.state === "done" ? "opacity-65" : ""}`}
              >
                {/* Date Rail */}
                <div className="flex sm:block items-baseline gap-2 sm:w-16 flex-shrink-0 sm:text-center sm:pt-1 font-mono tabular-nums">
                  <div className="text-xl sm:text-2xl font-extrabold text-text-primary leading-none">
                    {parts.day}
                  </div>
                  <div className="text-xs sm:text-[11px] font-bold text-accent sm:mt-1">
                    {parts.month}
                  </div>
                  <div className="text-xs sm:text-[10px] text-text-muted">{parts.weekday}</div>
                </div>

                {/* Cards */}
                <div className="w-full flex-1 min-w-0 sm:border-l sm:border-border/80 sm:pl-4 space-y-3 pb-2">
                  <span
                    className={`inline-block text-[11px] px-2.5 py-0.5 rounded-full font-mono tabular-nums ${pillClass}`}
                  >
                    {cd.label}
                  </span>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {list.map((ex) => {
                      const hasClash = conflictExamIds.has(ex.id);
                      return (
                        <div
                          key={ex.id}
                          className={`studio-card p-4 space-y-2.5 min-w-0 ${
                            hasClash ? "border-danger/60 ring-1 ring-danger/30" : ""
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-primary/15 text-accent">
                                  {ex.courseCode}
                                </span>
                                <span
                                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${examTypeBadgeClass(
                                    ex.examType
                                  )}`}
                                >
                                  {ex.examType}
                                </span>
                                {hasClash && (
                                  <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md bg-danger text-white">
                                    CLASH
                                  </span>
                                )}
                              </div>
                              <h3 className="text-sm font-bold text-text-primary mt-1.5 truncate">
                                {ex.courseTitle}
                              </h3>
                            </div>
                            {!isReadOnly && (
                              <div className="no-print flex items-center gap-1 flex-shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(ex)}
                                  aria-label={`Edit ${ex.courseCode}`}
                                  className="p-1.5 rounded-lg text-text-muted hover:text-accent hover:bg-bg-card-hover transition-colors"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(ex)}
                                  aria-label={`Delete ${ex.courseCode}`}
                                  className="p-1.5 rounded-lg text-text-muted hover:text-danger hover:bg-danger/10 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary font-mono tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-accent" />
                              {ex.startTime} – {ex.endTime}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-accent" />
                              {formatRoomLabel(ex.room)}
                            </span>
                            {ex.seatNumber && (
                              <span className="inline-flex items-center gap-1">
                                <Armchair className="w-3.5 h-3.5 text-accent" />
                                Seat {ex.seatNumber}
                              </span>
                            )}
                            {ex.faculty !== "TBA" && (
                              <span className="inline-flex items-center gap-1 font-sans">
                                <User className="w-3.5 h-3.5 text-text-muted" />
                                {ex.faculty}
                              </span>
                            )}
                          </div>

                          {ex.notes && (
                            <p className="text-[11px] text-text-muted bg-bg-sidebar/50 rounded-xl px-2.5 py-1.5 border border-border/70">
                              {ex.notes}
                            </p>
                          )}

                          <div className="no-print pt-1 flex justify-end">
                            <Link
                              href={`/dashboard/ai?tab=quiz&code=${encodeURIComponent(ex.courseCode)}&topic=${encodeURIComponent(ex.courseTitle)}`}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
                            >
                              <Sparkles className="w-3 h-3" /> Practice AI Quiz
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Exam Modal */}
      {modalOpen && !isReadOnly && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? "Edit Exam Slot" : "Add Exam Slot"}
          className="no-print fixed inset-0 z-[60] flex items-center justify-center modal-safe bg-black/65 backdrop-blur-sm"
          onClick={() => !saving && setModalOpen(false)}
        >
          <form
            onSubmit={handleSaveForm}
            onClick={(e) => e.stopPropagation()}
            className="modal-surface w-full max-w-lg max-h-[90dvh] overflow-y-auto"
          >
            <div className="px-4 py-3.5 sm:px-5 border-b border-border/80 bg-bg-sidebar/40 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-text-primary">
                  {editingId ? "Edit Exam Slot" : "Add Exam Slot"}
                </h2>
                <p className="text-[11px] text-text-muted">
                  Synced directly to your cloud exam timetable
                </p>
              </div>
              <button
                type="button"
                aria-label="Close exam modal"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl hover:bg-bg-card-hover text-text-muted hover:text-text-primary transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-3 gap-3">
                <label className="block min-w-0">
                  <span className="text-xs font-semibold text-text-secondary">Course Code *</span>
                  <input
                    type="text"
                    required
                    value={form.courseCode}
                    onChange={(e) => setForm((p) => ({ ...p, courseCode: e.target.value }))}
                    placeholder="CSE261"
                    className="studio-input mt-1 w-full min-w-0 px-3 py-2 text-base sm:text-xs font-mono uppercase"
                  />
                </label>
                <label className="block min-w-0">
                  <span className="text-xs font-semibold text-text-secondary">Exam Type</span>
                  <select
                    value={form.examType}
                    onChange={(e) => setForm((p) => ({ ...p, examType: e.target.value as ExamType }))}
                    className="studio-input mt-1 w-full min-w-0 px-2.5 py-2 text-base sm:text-xs"
                  >
                    <option value="Final">Final</option>
                    <option value="Midterm">Midterm</option>
                    <option value="Lab Exam">Lab Exam</option>
                    <option value="Quiz">Quiz</option>
                  </select>
                </label>
                <label className="min-[380px]:col-span-2 sm:col-span-1 block min-w-0">
                  <span className="text-xs font-semibold text-text-secondary">Exam Date *</span>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                    className="studio-input mt-1 w-full min-w-0 px-2.5 py-2 text-base sm:text-xs font-mono tabular-nums"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-text-secondary">Course Title</span>
                <input
                  type="text"
                  value={form.courseTitle}
                  onChange={(e) => setForm((p) => ({ ...p, courseTitle: e.target.value }))}
                  placeholder="e.g. Data Structures & Algorithms"
                  className="studio-input mt-1 w-full min-w-0 px-3 py-2 text-base sm:text-xs"
                />
              </label>

              <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
                <label className="block min-w-0">
                  <span className="text-xs font-semibold text-text-secondary">Start Time *</span>
                  <input
                    type="time"
                    required
                    value={form.startTime}
                    onChange={(e) => setForm((p) => ({ ...p, startTime: e.target.value }))}
                    className="studio-input mt-1 w-full min-w-0 px-2.5 sm:px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                  />
                </label>
                <label className="block min-w-0">
                  <span className="text-xs font-semibold text-text-secondary">End Time *</span>
                  <input
                    type="time"
                    required
                    value={form.endTime}
                    onChange={(e) => setForm((p) => ({ ...p, endTime: e.target.value }))}
                    className="studio-input mt-1 w-full min-w-0 px-2.5 sm:px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="block">
                  <span className="text-xs font-semibold text-text-secondary">Room</span>
                  <input
                    type="text"
                    value={form.room}
                    onChange={(e) => setForm((p) => ({ ...p, room: e.target.value }))}
                    placeholder="SEU502"
                    className="studio-input mt-1 w-full px-3 py-2 text-base sm:text-xs font-mono"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-text-secondary">Seat No.</span>
                  <input
                    type="text"
                    value={form.seatNumber}
                    onChange={(e) => setForm((p) => ({ ...p, seatNumber: e.target.value }))}
                    placeholder="Row 2 / B-14"
                    className="studio-input mt-1 w-full px-3 py-2 text-base sm:text-xs font-mono"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-text-secondary">Faculty</span>
                  <input
                    type="text"
                    value={form.faculty}
                    onChange={(e) => setForm((p) => ({ ...p, faculty: e.target.value }))}
                    placeholder="[GMRN] Full Name"
                    className="studio-input mt-1 w-full px-3 py-2 text-base sm:text-xs"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-text-secondary">
                  Syllabus / Exam Notes (Optional)
                </span>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="e.g. Bring scientific calculator, Chapters 4–8, open-book formula sheet"
                  className="studio-input mt-1 w-full px-3 py-2 text-base sm:text-xs"
                />
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-border/80">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border/80 bg-bg-card text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-opacity disabled:opacity-50"
                >
                  {saving ? "Saving..." : editingId ? "Save Changes" : "Add to Schedule"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Clear All Confirmation Modal */}
      {confirmClearOpen && !isReadOnly && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Clear All Saved Exams"
          className="no-print fixed inset-0 z-[60] flex items-center justify-center modal-safe bg-black/65 backdrop-blur-sm"
          onClick={() => !clearingAll && setConfirmClearOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-surface w-full max-w-sm max-h-[90dvh] overflow-y-auto p-4 sm:p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-text-primary">Clear All Saved Exams?</h3>
            <p className="text-xs text-text-secondary leading-relaxed">
              This will permanently remove all{" "}
              <span className="font-mono font-bold text-text-primary tabular-nums">
                {exams.length}
              </span>{" "}
              exam slots from your cloud schedule.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-border/80">
              <button
                type="button"
                disabled={clearingAll}
                onClick={() => setConfirmClearOpen(false)}
                className="px-4 py-2 rounded-xl border border-border/80 bg-bg-card text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={clearingAll}
                onClick={handleConfirmClearAll}
                className="px-4 py-2 rounded-xl bg-danger text-white text-xs font-bold hover:opacity-95 transition-opacity disabled:opacity-50"
              >
                {clearingAll ? "Clearing..." : "Clear All"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
