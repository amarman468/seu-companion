"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { acquireBodyScrollLock } from "@/lib/scroll-lock";
import {
  Building2,
  BookOpen,
  GraduationCap,
  Plus,
  Pencil,
  Trash2,
  Search,
  GitMerge,
  Loader2,
  X,
} from "lucide-react";
import {
  addCourseFacultyMapping,
  deleteCourse,
  deleteCourseFacultyMapping,
  deleteDepartment,
  deleteFaculty,
  getAdminCourses,
  getAdminDepartments,
  getAdminFaculty,
  mergeFacultyRecords,
  upsertCourse,
  upsertDepartment,
  upsertFaculty,
} from "../actions/directory";
import { StudioEmptyState, StudioToolbar } from "@/components/studio/StudioUI";

interface DeptRow {
  id: string;
  code: string;
  name: string;
  school: string;
  _count: { users: number; courses: number; faculties: number };
}

interface CourseRow {
  id: string;
  code: string;
  title: string;
  credits: number;
  departmentId: string | null;
  department: { id: string; code: string; name: string } | null;
}

interface FacultyRow {
  id: string;
  name: string;
  initials: string | null;
  designation: string | null;
  email: string | null;
  room: string | null;
  overallRating: number;
  totalReviews: number;
  departments: Array<{ id: string; code: string; name: string }>;
  courseMappings: Array<{ id: string; courseCode: string; reportCount: number }>;
  _count: { reviews: number; courseMappings: number };
}

export function DirectoryTab() {
  const [sub, setSub] = useState<"departments" | "courses" | "faculty">("faculty");
  const [depts, setDepts] = useState<DeptRow[]>([]);
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [coursesTotal, setCoursesTotal] = useState(0);
  const [faculty, setFaculty] = useState<FacultyRow[]>([]);
  const [facultyTotal, setFacultyTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Modals
  const [editDept, setEditDept] = useState<{ id?: string; code: string; name: string; school: string } | null>(null);
  const [editCourse, setEditCourse] = useState<{
    id?: string;
    code: string;
    title: string;
    credits: number;
    departmentId: string;
  } | null>(null);
  const [editFaculty, setEditFaculty] = useState<{
    id?: string;
    name: string;
    initials: string;
    designation: string;
    email: string;
    room: string;
    departmentIds: string[];
  } | null>(null);
  const [mergeSource, setMergeSource] = useState<FacultyRow | null>(null);
  const [mergeTargetId, setMergeTargetId] = useState("");
  const [newCourseMapByFac, setNewCourseMapByFac] = useState<Record<string, string>>({});

  const hasOpenModal = Boolean(editDept || editCourse || editFaculty || mergeSource);

  useEffect(() => {
    if (!hasOpenModal) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditDept(null);
        setEditCourse(null);
        setEditFaculty(null);
        setMergeSource(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
    };
  }, [hasOpenModal]);

  const loadDepts = async () => {
    const res = await getAdminDepartments();
    if (res.success && res.data) setDepts(res.data as DeptRow[]);
  };

  const loadCurrent = async () => {
    setLoading(true);
    await loadDepts();
    if (sub === "courses") {
      const res = await getAdminCourses({ search, departmentCode: deptFilter });
      if (res.success && res.data) {
        const list = res.data as CourseRow[];
        setCourses(list);
        setCoursesTotal(typeof res.total === "number" ? res.total : list.length);
      }
    } else if (sub === "faculty") {
      const res = await getAdminFaculty({ search, departmentCode: deptFilter });
      if (res.success && res.data) {
        const list = res.data as FacultyRow[];
        setFaculty(list);
        setFacultyTotal(typeof res.total === "number" ? res.total : list.length);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadCurrent();
    }, 180);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sub, search, deptFilter]);

  const handleSaveDept = async () => {
    if (!editDept) return;
    setBusy(true);
    const res = await upsertDepartment(editDept);
    if (res.success) {
      toast.success("Department saved.");
      setEditDept(null);
      await loadCurrent();
    } else {
      toast.error(res.error || "Failed to save department");
    }
    setBusy(false);
  };

  const handleDeleteDept = async (d: DeptRow) => {
    if (!window.confirm(`Delete department ${d.code} (${d.name})?`)) return;
    setBusy(true);
    const res = await deleteDepartment(d.id);
    if (res.success) {
      toast.success(`Deleted ${d.code}.`);
      await loadCurrent();
    } else {
      toast.error(res.error || "Cannot delete department");
    }
    setBusy(false);
  };

  const handleSaveCourse = async () => {
    if (!editCourse) return;
    setBusy(true);
    const res = await upsertCourse(editCourse);
    if (res.success) {
      toast.success("Course saved.");
      setEditCourse(null);
      await loadCurrent();
    } else {
      toast.error(res.error || "Failed to save course");
    }
    setBusy(false);
  };

  const handleDeleteCourse = async (c: CourseRow) => {
    if (!window.confirm(`Delete course ${c.code} — ${c.title}?`)) return;
    setBusy(true);
    const res = await deleteCourse(c.id);
    if (res.success) {
      toast.success(`Deleted ${c.code}.`);
      await loadCurrent();
    } else {
      toast.error(res.error || "Delete failed");
    }
    setBusy(false);
  };

  const handleSaveFaculty = async () => {
    if (!editFaculty) return;
    if (editFaculty.departmentIds.length === 0) {
      toast.error("Select at least one department.");
      return;
    }
    setBusy(true);
    const res = await upsertFaculty({
      id: editFaculty.id,
      name: editFaculty.name,
      initials: editFaculty.initials || null,
      designation: editFaculty.designation || null,
      email: editFaculty.email || null,
      room: editFaculty.room || null,
      departmentIds: editFaculty.departmentIds,
    });
    if (res.success) {
      toast.success("Faculty record saved.");
      setEditFaculty(null);
      await loadCurrent();
    } else {
      toast.error(res.error || "Failed to save faculty");
    }
    setBusy(false);
  };

  const handleDeleteFaculty = async (f: FacultyRow) => {
    if (!window.confirm(`Delete faculty "${f.name}" and all linked reviews/mappings?`)) return;
    setBusy(true);
    const res = await deleteFaculty(f.id);
    if (res.success) {
      toast.success(`Deleted ${f.name}.`);
      await loadCurrent();
    } else {
      toast.error(res.error || "Delete failed");
    }
    setBusy(false);
  };

  const handleMerge = async () => {
    if (!mergeSource || !mergeTargetId) return;
    setBusy(true);
    const res = await mergeFacultyRecords(mergeSource.id, mergeTargetId);
    if (res.success) {
      toast.success("Faculty records merged cleanly.");
      setMergeSource(null);
      setMergeTargetId("");
      await loadCurrent();
    } else {
      toast.error(res.error || "Merge failed");
    }
    setBusy(false);
  };

  const handleAddMapping = async (facultyId: string) => {
    const code = (newCourseMapByFac[facultyId] || "").trim();
    if (!code) return;
    setBusy(true);
    const res = await addCourseFacultyMapping(facultyId, code);
    if (res.success) {
      toast.success(`Linked ${code.toUpperCase()}.`);
      setNewCourseMapByFac((p) => ({ ...p, [facultyId]: "" }));
      await loadCurrent();
    } else {
      toast.error(res.error || "Failed to link course");
    }
    setBusy(false);
  };

  const handleRemoveMapping = async (mappingId: string) => {
    setBusy(true);
    const res = await deleteCourseFacultyMapping(mappingId);
    if (res.success) {
      toast.success("Mapping removed.");
      await loadCurrent();
    } else {
      toast.error(res.error || "Failed to remove mapping");
    }
    setBusy(false);
  };

  return (
    <div className="space-y-5">
      {/* Top Studio Header Bar */}
      <div className="studio-surface p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-400 to-blue-500 text-slate-950 flex items-center justify-center flex-shrink-0 shadow-sm">
            <GraduationCap className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-text-primary tracking-tight">
                Academic Directory Manager
              </h2>
              <span className="studio-pill font-mono tabular-nums">
                {depts.length} depts
              </span>
            </div>
            <p className="text-xs text-text-muted">
              Create, edit, merge, or delete Departments, Courses, Faculty members, and Course↔Faculty links.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {sub === "departments" && (
            <button
              type="button"
              onClick={() => setEditDept({ code: "", name: "", school: "" })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Add Department
            </button>
          )}
          {sub === "courses" && (
            <button
              type="button"
              onClick={() =>
                setEditCourse({
                  code: "",
                  title: "",
                  credits: 3,
                  departmentId: depts[0]?.id || "",
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Add Course
            </button>
          )}
          {sub === "faculty" && (
            <button
              type="button"
              onClick={() =>
                setEditFaculty({
                  name: "",
                  initials: "",
                  designation: "Lecturer",
                  email: "",
                  room: "",
                  departmentIds: depts[0] ? [depts[0].id] : [],
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Add Faculty
            </button>
          )}
        </div>
      </div>

      {/* Segmented Sub-Tab Bar */}
      <div
        role="tablist"
        aria-label="Academic Directory Sections"
        className="p-1.5 rounded-2xl bg-bg-sidebar/70 border border-border/80 flex items-center gap-1 overflow-x-auto hide-scrollbar"
      >
        {(
          [
            { id: "faculty", label: "Faculty", count: facultyTotal || faculty.length, icon: GraduationCap },
            { id: "courses", label: "Courses", count: coursesTotal || courses.length, icon: BookOpen },
            { id: "departments", label: "Departments", count: depts.length, icon: Building2 },
          ] as const
        ).map((t) => {
          const active = sub === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSub(t.id)}
              className={`flex-shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? "bg-bg-card text-text-primary border border-accent/40 shadow-sm"
                  : "text-text-secondary hover:text-text-primary hover:bg-bg-card/50 border border-transparent"
              }`}
            >
              <t.icon className={`w-3.5 h-3.5 ${active ? "text-accent" : ""}`} />
              <span>{t.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full font-mono text-[10px] font-bold tabular-nums ${
                  active ? "bg-accent/15 text-accent" : "bg-bg-input text-text-muted"
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filters Toolbar */}
      {sub !== "departments" && (
        <StudioToolbar className="justify-between">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
            <div className="relative flex-1 min-w-[200px] sm:max-w-sm">
              <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  sub === "faculty"
                    ? "Search name, initials, email, room..."
                    : "Search course code or title..."
                }
                className="studio-input w-full pl-8 pr-3 py-2 text-base sm:text-xs"
              />
            </div>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="studio-input px-3 py-2 text-base sm:text-xs"
            >
              <option value="ALL">All Departments</option>
              {depts.map((d) => (
                <option key={d.id} value={d.code}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>
          <span className="studio-pill font-mono tabular-nums self-start sm:self-center">
            {sub === "faculty" ? `${faculty.length} shown` : `${courses.length} shown`}
          </span>
        </StudioToolbar>
      )}

      {loading ? (
        <div className="studio-card p-10 flex items-center justify-center gap-2.5 text-xs text-text-secondary">
          <Loader2 className="w-4 h-4 animate-spin text-accent" />
          <span>Loading {sub}...</span>
        </div>
      ) : sub === "departments" ? (
        depts.length === 0 ? (
          <StudioEmptyState
            icon={<Building2 className="w-6 h-6" />}
            title="No departments configured"
            description="Add your first SEU academic department to organize courses and faculty."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {depts.map((d) => (
              <div
                key={d.id}
                className="studio-card p-4 hover:border-border-hover transition-colors flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/25 text-amber-700 dark:text-amber-300 font-mono text-xs font-bold">
                      {d.code}
                    </span>
                    <span className="text-xs sm:text-[13px] font-bold text-text-primary">
                      {d.name}
                    </span>
                  </div>
                  <div className="text-[11px] text-text-secondary">{d.school}</div>
                  <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-[11px] text-text-muted pt-0.5">
                    <span className="px-2 py-0.5 rounded-md bg-bg-input border border-border/80">
                      {d._count.users} users
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-bg-input border border-border/80">
                      {d._count.courses} courses
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-bg-input border border-border/80">
                      {d._count.faculties} faculty
                    </span>
                  </div>
                </div>
                <div className="flex gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditDept({ id: d.id, code: d.code, name: d.name, school: d.school })}
                    className="p-1.5 rounded-lg bg-bg-card border border-border hover:border-accent text-text-secondary hover:text-text-primary transition-colors"
                    aria-label="Edit department"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDeleteDept(d)}
                    className="p-1.5 rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                    aria-label="Delete department"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : sub === "courses" ? (
        courses.length === 0 ? (
          <StudioEmptyState
            icon={<BookOpen className="w-6 h-6" />}
            title="No courses matched"
            description="Try a different course code or department filter, or add a new course."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {courses.map((c) => (
              <div
                key={c.id}
                className="studio-card p-3.5 sm:p-4 hover:border-border-hover transition-colors flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-accent">{c.code}</span>
                    {c.department && (
                      <span className="px-1.5 py-0.5 rounded bg-bg-input border border-border text-[10px] font-semibold text-text-secondary">
                        {c.department.code}
                      </span>
                    )}
                    <span className="font-mono tabular-nums text-[11px] text-text-muted">
                      {c.credits} cr
                    </span>
                  </div>
                  <div className="text-xs font-medium text-text-primary truncate">{c.title}</div>
                </div>
                <div className="flex gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setEditCourse({
                        id: c.id,
                        code: c.code,
                        title: c.title,
                        credits: c.credits,
                        departmentId: c.departmentId || depts[0]?.id || "",
                      })
                    }
                    className="p-1.5 rounded-lg bg-bg-card border border-border hover:border-accent text-text-secondary hover:text-text-primary transition-colors"
                    aria-label="Edit course"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDeleteCourse(c)}
                    className="p-1.5 rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                    aria-label="Delete course"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : faculty.length === 0 ? (
        <StudioEmptyState
          icon={<GraduationCap className="w-6 h-6" />}
          title="No faculty members matched"
          description="Broaden your search or department filter, or add a new faculty record."
        />
      ) : (
        <div className="space-y-2.5">
          {faculty.map((f) => (
            <div
              key={f.id}
              className="studio-card p-4 hover:border-border-hover transition-colors space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-text-primary">{f.name}</span>
                    {f.initials && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/25 text-amber-700 dark:text-amber-300 font-mono text-[11px] font-bold">
                        {f.initials}
                      </span>
                    )}
                    {f.departments.map((d) => (
                      <span
                        key={d.id}
                        className="px-2 py-0.5 rounded-full bg-bg-input border border-border text-[10px] font-semibold text-text-secondary"
                      >
                        {d.code}
                      </span>
                    ))}
                  </div>
                  <div className="text-xs text-text-secondary flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>{f.designation || "Faculty"}</span>
                    {f.room && (
                      <span className="font-mono tabular-nums text-text-muted">· Room {f.room}</span>
                    )}
                    {f.email && <span className="font-mono text-[11px] text-text-muted">· {f.email}</span>}
                    <span className="font-mono tabular-nums text-text-muted">
                      · {f._count.reviews} reviews
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    title="Merge duplicate into another faculty"
                    onClick={() => {
                      setMergeSource(f);
                      setMergeTargetId("");
                    }}
                    className="p-1.5 rounded-lg bg-bg-card border border-border hover:border-accent text-text-secondary hover:text-text-primary transition-colors"
                    aria-label="Merge duplicate faculty"
                  >
                    <GitMerge className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEditFaculty({
                        id: f.id,
                        name: f.name,
                        initials: f.initials || "",
                        designation: f.designation || "",
                        email: f.email || "",
                        room: f.room || "",
                        departmentIds: f.departments.map((d) => d.id),
                      })
                    }
                    className="p-1.5 rounded-lg bg-bg-card border border-border hover:border-accent text-text-secondary hover:text-text-primary transition-colors"
                    aria-label="Edit faculty"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDeleteFaculty(f)}
                    className="p-1.5 rounded-lg border border-red-500/25 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                    aria-label="Delete faculty"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Course mappings */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-border/70">
                <span className="text-[11px] text-text-muted font-semibold mr-0.5">Courses:</span>
                {f.courseMappings.map((m) => (
                  <span
                    key={m.id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-bg-input border border-border text-[11px] font-mono text-text-primary"
                  >
                    {m.courseCode}
                    <button
                      type="button"
                      onClick={() => handleRemoveMapping(m.id)}
                      className="text-text-muted hover:text-red-500 transition-colors"
                      aria-label={`Remove ${m.courseCode}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <div className="inline-flex items-center gap-1.5 ml-1">
                  <input
                    type="text"
                    placeholder="+ CSE261"
                    value={newCourseMapByFac[f.id] || ""}
                    onChange={(e) =>
                      setNewCourseMapByFac((p) => ({ ...p, [f.id]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleAddMapping(f.id);
                      }
                    }}
                    className="studio-input w-24 px-2 py-1 text-base sm:text-[11px] font-mono"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleAddMapping(f.id)}
                    className="px-2.5 py-1 rounded-lg bg-primary text-white text-[11px] font-semibold hover:opacity-95 transition-colors disabled:opacity-50"
                  >
                    Link
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Dept Modal */}
      {editDept && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center modal-safe"
          onClick={() => setEditDept(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editDept.id ? "Edit Department" : "Add Department"}
            className="modal-surface max-w-md w-full overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-border/80 bg-bg-sidebar/50 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-text-primary">
                {editDept.id ? "Edit Department" : "Add Department"}
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setEditDept(null)}
                className="p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Department Code
                </label>
                <input
                  type="text"
                  placeholder="Code (e.g. CSE)"
                  value={editDept.code}
                  onChange={(e) => setEditDept({ ...editDept, code: e.target.value.toUpperCase() })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Department Name
                </label>
                <input
                  type="text"
                  placeholder="Department Name"
                  value={editDept.name}
                  onChange={(e) => setEditDept({ ...editDept, name: e.target.value })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  School
                </label>
                <input
                  type="text"
                  placeholder="School (e.g. School of Engineering (SE))"
                  value={editDept.school}
                  onChange={(e) => setEditDept({ ...editDept, school: e.target.value })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-border/80 bg-bg-sidebar/30 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditDept(null)}
                className="px-3.5 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveDept}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors disabled:opacity-50"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Course Modal */}
      {editCourse && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center modal-safe"
          onClick={() => setEditCourse(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editCourse.id ? "Edit Course" : "Add Course"}
            className="modal-surface max-w-md w-full overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-border/80 bg-bg-sidebar/50 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-text-primary">
                {editCourse.id ? "Edit Course" : "Add Course"}
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setEditCourse(null)}
                className="p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Course Code
                </label>
                <input
                  type="text"
                  placeholder="Course Code (e.g. CSE 261)"
                  value={editCourse.code}
                  onChange={(e) => setEditCourse({ ...editCourse, code: e.target.value })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Course Title
                </label>
                <input
                  type="text"
                  placeholder="Course Title"
                  value={editCourse.title}
                  onChange={(e) => setEditCourse({ ...editCourse, title: e.target.value })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Credits
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={12}
                    value={editCourse.credits}
                    onChange={(e) => setEditCourse({ ...editCourse, credits: Number(e.target.value) || 0 })}
                    className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                    Department
                  </label>
                  <select
                    value={editCourse.departmentId}
                    onChange={(e) => setEditCourse({ ...editCourse, departmentId: e.target.value })}
                    className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                  >
                    {depts.map((d) => (
                      <option key={d.id} value={d.id}>{d.code}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-border/80 bg-bg-sidebar/30 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditCourse(null)}
                className="px-3.5 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveCourse}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors disabled:opacity-50"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Faculty Modal */}
      {editFaculty && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center modal-safe"
          onClick={() => setEditFaculty(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editFaculty.id ? "Edit Faculty" : "Add Faculty"}
            className="modal-surface max-w-lg w-full overflow-hidden max-h-[90dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-border/80 bg-bg-sidebar/50 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-text-primary">
                {editFaculty.id ? "Edit Faculty" : "Add Faculty"}
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setEditFaculty(null)}
                className="p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 overflow-y-auto">
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  placeholder="Full Name"
                  value={editFaculty.name}
                  onChange={(e) => setEditFaculty({ ...editFaculty, name: e.target.value })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Initials
                </label>
                <input
                  type="text"
                  placeholder="e.g. GMRN"
                  value={editFaculty.initials}
                  onChange={(e) => setEditFaculty({ ...editFaculty, initials: e.target.value.toUpperCase() })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Designation
                </label>
                <input
                  type="text"
                  placeholder="Designation"
                  value={editFaculty.designation}
                  onChange={(e) => setEditFaculty({ ...editFaculty, designation: e.target.value })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  SEU Email
                </label>
                <input
                  type="email"
                  placeholder="SEU Email"
                  value={editFaculty.email}
                  onChange={(e) => setEditFaculty({ ...editFaculty, email: e.target.value })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Room
                </label>
                <input
                  type="text"
                  placeholder="e.g. 502"
                  value={editFaculty.room}
                  onChange={(e) => setEditFaculty({ ...editFaculty, room: e.target.value })}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs font-mono"
                />
              </div>
              <div className="col-span-2 space-y-1.5 pt-1">
                <label className="block text-[11px] font-semibold text-text-secondary">
                  Departments
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {depts.map((d) => {
                    const checked = editFaculty.departmentIds.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() =>
                          setEditFaculty((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  departmentIds: checked
                                    ? prev.departmentIds.filter((id) => id !== d.id)
                                    : [...prev.departmentIds, d.id],
                                }
                              : null
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                          checked
                            ? "bg-amber-400 text-slate-950 border-amber-400"
                            : "bg-bg-input border-border text-text-secondary hover:border-border-hover"
                        }`}
                      >
                        {d.code}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-border/80 bg-bg-sidebar/30 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditFaculty(null)}
                className="px-3.5 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveFaculty}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors disabled:opacity-50"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Merge Duplicate Faculty Modal */}
      {mergeSource && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center modal-safe"
          onClick={() => setMergeSource(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Merge Duplicate Faculty"
            className="modal-surface max-w-md w-full overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-border/80 bg-bg-sidebar/50 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-text-primary">Merge Duplicate Faculty</h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setMergeSource(null)}
                className="p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-card transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-text-secondary leading-relaxed">
                Move all reviews & course mappings from <strong className="text-text-primary">{mergeSource.name}</strong> into the selected target record and delete the duplicate.
              </p>
              <div>
                <label className="block text-[11px] font-semibold text-text-secondary mb-1">
                  Target Faculty Record
                </label>
                <select
                  value={mergeTargetId}
                  onChange={(e) => setMergeTargetId(e.target.value)}
                  className="studio-input w-full px-3 py-2 text-base sm:text-xs"
                >
                  <option value="">Select target faculty...</option>
                  {faculty
                    .filter((f) => f.id !== mergeSource.id)
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} {f.initials ? `[${f.initials}]` : ""}
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-border/80 bg-bg-sidebar/30 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMergeSource(null)}
                className="px-3.5 py-2 rounded-xl bg-bg-card border border-border hover:border-border-hover text-xs font-semibold text-text-secondary hover:text-text-primary transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !mergeTargetId}
                onClick={handleMerge}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-bold shadow-sm hover:opacity-95 transition-colors disabled:opacity-50"
              >
                Merge Records
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
