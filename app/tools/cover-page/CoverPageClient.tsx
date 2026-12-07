"use client";

import { useState, useEffect, useRef } from "react";
import { FileSpreadsheet, Printer, RotateCcw, GraduationCap } from "lucide-react";
import { SEU_DEPARTMENTS, SEU_PROGRAMS } from "@/lib/constants";

export interface FacultyOption {
  name: string;
  initials: string;
}

interface CoverData {
  taskType: "Assignment" | "Lab Report" | "Project Report" | "Term Paper";
  taskTitle: string;
  courseCode: string;
  courseTitle: string;
  facultyInitial: string;
  facultyName: string;
  program: string;
  department: string;
  semester: string;
  submissionDate: string;
  studentName: string;
  studentCode: string;
}

const PROFILE_STORAGE_KEY = "seu_coverpage_student_v1";

function todayFormatted(): string {
  return new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export function CoverPageClient({ facultyOptions }: { facultyOptions: FacultyOption[] }) {
  const [template, setTemplate] = useState<"classic" | "modern">("classic");
  const [data, setData] = useState<CoverData>({
    taskType: "Assignment",
    taskTitle: "Assignment 01: Normalization & ER Modeling",
    courseCode: "CSE384.2",
    courseTitle: "Database Design Lab",
    facultyInitial: "",
    facultyName: "",
    program: "B.Sc in CSE",
    department: "Computer Science & Engineering",
    semester: "Fall 2026",
    submissionDate: todayFormatted(),
    studentName: "",
    studentCode: "",
  });
  const [hydrated, setHydrated] = useState(false);
  const idInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setData((prev) => ({
          ...prev,
          studentName: typeof parsed.studentName === "string" ? parsed.studentName : prev.studentName,
          studentCode: typeof parsed.studentCode === "string" ? parsed.studentCode : prev.studentCode,
          program: typeof parsed.program === "string" ? parsed.program : prev.program,
          department: typeof parsed.department === "string" ? parsed.department : prev.department,
        }));
      }
    } catch {
      // Ignore storage errors
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        PROFILE_STORAGE_KEY,
        JSON.stringify({
          studentName: data.studentName,
          studentCode: data.studentCode,
          program: data.program,
          department: data.department,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [data.studentName, data.studentCode, data.program, data.department, hydrated]);

  const digits = Array.from({ length: 13 }, (_, i) => data.studentCode[i] || "");

  const setDigitAt = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, "");
    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, 13);
      setData((prev) => ({ ...prev, studentCode: pasted }));
      const nextIdx = Math.min(12, pasted.length);
      idInputRefs.current[nextIdx]?.focus();
      return;
    }
    const nextDigits = [...digits];
    nextDigits[index] = cleaned;
    const joined = nextDigits.join("").replace(/\s+/g, "").slice(0, 13);
    setData((prev) => ({ ...prev, studentCode: joined }));
    if (cleaned && index < 12) {
      idInputRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      e.preventDefault();
      const nextDigits = [...digits];
      nextDigits[index - 1] = "";
      setData((prev) => ({ ...prev, studentCode: nextDigits.join("") }));
      idInputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      idInputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 12) {
      idInputRefs.current[index + 1]?.focus();
    }
  };

  const handleFacultyNameChange = (value: string) => {
    const matched = facultyOptions.find(
      (f) => f.name.toLowerCase() === value.trim().toLowerCase()
    );
    setData((prev) => ({
      ...prev,
      facultyName: value,
      facultyInitial: matched?.initials || prev.facultyInitial,
    }));
  };

  const clearSavedStudent = () => {
    try {
      localStorage.removeItem(PROFILE_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setData((prev) => ({ ...prev, studentName: "", studentCode: "" }));
  };

  return (
    <div className="space-y-6">
      {/* Header (hidden on print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent mb-2">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Vector A4 PDF Export · 318 SEU Faculty Autofill
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold">SEU Cover Page Generator</h1>
          <p className="text-sm text-text-secondary mt-1">
            Generate print-ready Assignment or Lab Report cover pages. Your student profile is
            remembered automatically on this device.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex rounded-xl border border-border bg-bg-card p-1">
            {(["classic", "modern"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTemplate(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                  template === t
                    ? "bg-accent text-slate-950"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-accent to-accent-glow text-slate-950 text-xs font-bold hover:opacity-95"
          >
            <Printer className="w-4 h-4" /> Save / Print PDF
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Editor Form (hidden on print) */}
        <div className="no-print lg:col-span-5 glass-card p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-text-muted">Document Type</span>
              <select
                value={data.taskType}
                onChange={(e) =>
                  setData((p) => ({ ...p, taskType: e.target.value as CoverData["taskType"] }))
                }
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
              >
                <option value="Assignment">Assignment</option>
                <option value="Lab Report">Lab Report</option>
                <option value="Project Report">Project Report</option>
                <option value="Term Paper">Term Paper</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-text-muted">Semester</span>
              <input
                type="text"
                value={data.semester}
                onChange={(e) => setData((p) => ({ ...p, semester: e.target.value }))}
                placeholder="e.g. Fall 2026"
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs text-text-muted">Task / Report Title</span>
            <input
              type="text"
              value={data.taskTitle}
              onChange={(e) => setData((p) => ({ ...p, taskTitle: e.target.value }))}
              className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
            />
          </label>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="col-span-1 block">
              <span className="text-xs text-text-muted">Code &amp; Sec</span>
              <input
                type="text"
                value={data.courseCode}
                onChange={(e) => setData((p) => ({ ...p, courseCode: e.target.value }))}
                placeholder="CSE384.2"
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
              />
            </label>
            <label className="col-span-2 block">
              <span className="text-xs text-text-muted">Course Title</span>
              <input
                type="text"
                value={data.courseTitle}
                onChange={(e) => setData((p) => ({ ...p, courseTitle: e.target.value }))}
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="col-span-2 block">
              <span className="text-xs text-text-muted">Faculty Name (318 SEU autofill)</span>
              <input
                type="text"
                list="seu-faculty-list"
                value={data.facultyName}
                onChange={(e) => handleFacultyNameChange(e.target.value)}
                placeholder="Start typing faculty name..."
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
              />
              <datalist id="seu-faculty-list">
                {facultyOptions.map((f) => (
                  <option key={`${f.name}-${f.initials}`} value={f.name} />
                ))}
              </datalist>
            </label>
            <label className="col-span-1 block">
              <span className="text-xs text-text-muted">Initials</span>
              <input
                type="text"
                value={data.facultyInitial}
                onChange={(e) => setData((p) => ({ ...p, facultyInitial: e.target.value }))}
                placeholder="e.g. RIC"
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary uppercase"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-xs text-text-muted">Program</span>
              <select
                value={data.program}
                onChange={(e) => setData((p) => ({ ...p, program: e.target.value }))}
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
              >
                {SEU_PROGRAMS.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.id}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-text-muted">Department</span>
              <select
                value={data.department}
                onChange={(e) => setData((p) => ({ ...p, department: e.target.value }))}
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
              >
                {SEU_DEPARTMENTS.map((d) => (
                  <option key={d.code} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="text-xs text-text-muted">Submission Date</span>
            <input
              type="text"
              value={data.submissionDate}
              onChange={(e) => setData((p) => ({ ...p, submissionDate: e.target.value }))}
              className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
            />
          </label>

          {/* Student Info */}
          <div className="pt-3 border-t border-border space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-text-primary">
                Submitted By (Auto-saved)
              </span>
              <button
                type="button"
                onClick={clearSavedStudent}
                className="inline-flex items-center gap-1 text-[11px] text-text-muted hover:text-danger"
              >
                <RotateCcw className="w-3 h-3" /> Clear saved
              </button>
            </div>
            <label className="block">
              <span className="text-xs text-text-muted">Student Name</span>
              <input
                type="text"
                value={data.studentName}
                onChange={(e) => setData((p) => ({ ...p, studentName: e.target.value }))}
                placeholder="Your full name"
                className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
              />
            </label>

            <div>
              <span className="text-xs text-text-muted block mb-1.5">
                SEU 13-Digit Student ID
              </span>
              <div className="grid grid-cols-13 gap-1">
                {digits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      idInputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={13}
                    value={digit}
                    aria-label={`Student ID digit ${idx + 1}`}
                    onChange={(e) => setDigitAt(idx, e.target.value)}
                    onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                    className="w-full aspect-square text-center rounded-md bg-bg-dark/60 border border-border text-xs font-mono font-bold text-text-primary focus:outline-none focus:border-accent"
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Live 1:1 A4 Preview (Printed directly via .a4-print-sheet) */}
        <div className="lg:col-span-7 flex justify-center">
          <div
            className={`a4-print-sheet w-full max-w-[680px] aspect-[210/297] bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col justify-between p-10 sm:p-14 ${
              template === "classic" ? "font-serif" : "font-sans"
            }`}
          >
            {template === "classic" ? (
              <>
                <div className="space-y-8">
                  <div className="text-center space-y-2 border-b-2 border-slate-900 pb-5">
                    <p className="text-xs uppercase tracking-[0.25em] text-slate-600">
                      Southeast University · Dhaka, Bangladesh
                    </p>
                    <h2 className="text-2xl font-bold underline underline-offset-4">
                      {data.taskTitle || `${data.taskType} Title`}
                    </h2>
                  </div>

                  <table className="w-full text-sm border-collapse">
                    <tbody>
                      {[
                        ["Faculty Initial", data.facultyInitial || "—"],
                        ["Faculty Name", data.facultyName || "—"],
                        ["Course Code & Section", data.courseCode || "—"],
                        ["Course Title", data.courseTitle || "—"],
                        ["Program", data.program || "—"],
                        ["Department", data.department || "—"],
                        ["Semester", data.semester || "—"],
                        ["Submission Date", data.submissionDate || "—"],
                      ].map(([k, v]) => (
                        <tr key={k}>
                          <td className="py-1.5 pr-3 font-semibold text-slate-800 w-[42%] align-top">
                            {k}
                          </td>
                          <td className="py-1.5 px-2 text-slate-600 w-4 align-top">:</td>
                          <td className="py-1.5 text-slate-900">{v}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Centered University Crest */}
                <div className="my-6 flex flex-col items-center justify-center gap-2">
                  <div className="w-20 h-20 rounded-full border-4 border-[#1e3a5f] flex flex-col items-center justify-center text-[#1e3a5f]">
                    <GraduationCap className="w-9 h-9" />
                    <span className="text-[10px] font-bold tracking-widest">SEU</span>
                  </div>
                  <p className="text-xs font-bold tracking-widest uppercase text-[#1e3a5f]">
                    Southeast University
                  </p>
                </div>

                <div className="border-t-2 border-slate-900 pt-5 space-y-3">
                  <h3 className="text-center text-base font-bold uppercase tracking-wider">
                    Submitted By
                  </h3>
                  <table className="w-full text-sm border-collapse">
                    <tbody>
                      <tr>
                        <td className="py-1 font-semibold w-[42%]">Student Name</td>
                        <td className="py-1 px-2 w-4">:</td>
                        <td className="py-1 font-medium">{data.studentName || "—"}</td>
                      </tr>
                      <tr>
                        <td className="py-1 font-semibold">Student ID</td>
                        <td className="py-1 px-2">:</td>
                        <td className="py-1 font-mono font-semibold tracking-wider">
                          {data.studentCode || "0000000000000"}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-6">
                  <div className="flex items-center justify-between border-b-2 border-[#1e3a5f] pb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-[#1e3a5f] text-amber-400 flex items-center justify-center">
                        <GraduationCap className="w-7 h-7" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-[#1e3a5f] uppercase tracking-wide">
                          Southeast University
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Department of {data.department}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#1e3a5f]/10 text-[#1e3a5f]">
                      {data.taskType}
                    </span>
                  </div>

                  <div className="py-2">
                    <h2 className="text-2xl font-extrabold text-slate-900 leading-snug">
                      {data.taskTitle || `${data.taskType} Title`}
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      {data.semester} · Submitted on {data.submissionDate || "—"}
                    </p>
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <p className="text-[10px] uppercase text-slate-400 font-semibold">Course</p>
                      <p className="font-bold text-slate-900 mt-0.5">{data.courseCode || "—"}</p>
                      <p className="text-slate-600">{data.courseTitle || "—"}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-slate-400 font-semibold">
                        Submitted To
                      </p>
                      <p className="font-bold text-slate-900 mt-0.5">
                        {data.facultyName || "—"}
                      </p>
                      <p className="text-slate-600">
                        {data.facultyInitial ? `Initials: ${data.facultyInitial}` : "Faculty"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-slate-400 font-semibold">Program</p>
                      <p className="font-medium text-slate-800 mt-0.5">{data.program || "—"}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-slate-400 font-semibold">
                        Department
                      </p>
                      <p className="font-medium text-slate-800 mt-0.5">{data.department || "—"}</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="rounded-xl bg-[#1e3a5f]/5 border border-[#1e3a5f]/20 p-5">
                    <p className="text-[10px] uppercase tracking-wider font-bold text-[#1e3a5f] mb-2">
                      Submitted By
                    </p>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <p className="text-[10px] text-slate-500">Student Name</p>
                        <p className="text-sm font-bold text-slate-900">
                          {data.studentName || "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-500">Student ID</p>
                        <p className="text-sm font-mono font-bold text-[#1e3a5f]">
                          {data.studentCode || "0000000000000"}
                        </p>
                      </div>
                    </div>
                  </div>
                  <p className="text-center text-[10px] text-slate-400">
                    Academic {data.taskType} Cover Page · Southeast University, Permanent Campus,
                    Tejgaon, Dhaka
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
