"use client";

import { useState, useEffect } from "react";
import { FileUser, Printer, RotateCcw, Plus, Trash2 } from "lucide-react";

interface LinkItem {
  id: string;
  platform: string;
  url: string;
}
interface EduItem {
  id: string;
  institute: string;
  degree: string;
  year: string;
}
interface ProjectItem {
  id: string;
  name: string;
  tools: string;
  description: string;
  link: string;
}
interface ExpItem {
  id: string;
  org: string;
  role: string;
  duration: string;
  details: string;
}

interface ResumeData {
  name: string;
  title: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  technicalSkills: string;
  softSkills: string;
  languages: string;
  links: LinkItem[];
  education: EduItem[];
  projects: ProjectItem[];
  experience: ExpItem[];
  achievements: string[];
  certifications: string[];
}

const STORAGE_KEY = "seu_resume_builder_v1";

const EMPTY_RESUME: ResumeData = {
  name: "",
  title: "",
  email: "",
  phone: "",
  location: "",
  summary: "",
  technicalSkills: "",
  softSkills: "",
  languages: "",
  links: [],
  education: [],
  projects: [],
  experience: [],
  achievements: [],
  certifications: [],
};

const TABS = [
  "Personal",
  "Skills",
  "Education",
  "Projects",
  "Experience",
  "Extras",
] as const;

type TabKey = (typeof TABS)[number];

function hasAnyContent(d: ResumeData): boolean {
  return Boolean(
    d.name ||
      d.title ||
      d.email ||
      d.phone ||
      d.summary ||
      d.technicalSkills ||
      d.education.length ||
      d.projects.length ||
      d.experience.length
  );
}

export function ResumeBuilderClient() {
  const [data, setData] = useState<ResumeData>(EMPTY_RESUME);
  const [activeTab, setActiveTab] = useState<TabKey>("Personal");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setData({ ...EMPTY_RESUME, ...parsed });
      }
    } catch {
      // Ignore storage errors
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage errors
    }
  }, [data, hydrated]);

  const isGhost = !hasAnyContent(data);

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent mb-2">
            <FileUser className="w-3.5 h-3.5" /> 100% ATS-Readable Selectable Vector A4 PDF
          </span>
          <h1 className="text-2xl sm:text-4xl font-bold">SEU Student Resume Builder</h1>
          <p className="text-sm text-text-secondary mt-1">
            Live A4 preview with automatic local saving. Click Print / Save PDF for crisp,
            ATS-friendly vector text output.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setData(EMPTY_RESUME)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs text-text-muted hover:text-danger hover:border-danger/40"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-accent to-accent-glow text-slate-950 text-xs font-bold hover:opacity-95"
          >
            <Printer className="w-4 h-4" /> Export ATS PDF
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Editor Panel */}
        <div className="no-print lg:col-span-5 glass-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-bg-dark/60 border border-border">
            {TABS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setActiveTab(t)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === t
                    ? "bg-accent text-slate-950"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {activeTab === "Personal" && (
            <div className="space-y-3">
              {[
                { k: "name", label: "Full Name", ph: "e.g. A Muhammad Arman" },
                { k: "title", label: "Headline / Target Role", ph: "e.g. B.Sc. in CSE Student · Full-Stack Developer" },
                { k: "email", label: "Email", ph: "you@example.com" },
                { k: "phone", label: "Phone", ph: "+880 1XXX-XXXXXX" },
                { k: "location", label: "Location", ph: "Dhaka, Bangladesh" },
              ].map((f) => (
                <label key={f.k} className="block">
                  <span className="text-xs text-text-muted">{f.label}</span>
                  <input
                    type="text"
                    value={data[f.k as keyof ResumeData] as string}
                    onChange={(e) => setData((p) => ({ ...p, [f.k]: e.target.value }))}
                    placeholder={f.ph}
                    className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
                  />
                </label>
              ))}
              <label className="block">
                <span className="text-xs text-text-muted">Professional Summary</span>
                <textarea
                  rows={3}
                  value={data.summary}
                  onChange={(e) => setData((p) => ({ ...p, summary: e.target.value }))}
                  placeholder="Motivated CSE undergraduate at Southeast University focused on..."
                  className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
                />
              </label>

              {/* Links */}
              <div className="pt-2 border-t border-border space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-text-primary">Links (GitHub / LinkedIn)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setData((p) => ({
                        ...p,
                        links: [...p.links, { id: `l-${Date.now()}`, platform: "GitHub", url: "" }],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs text-accent font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Link
                  </button>
                </div>
                {data.links.map((lk) => (
                  <div key={lk.id} className="flex gap-2">
                    <input
                      type="text"
                      value={lk.platform}
                      onChange={(e) =>
                        setData((p) => ({
                          ...p,
                          links: p.links.map((x) =>
                            x.id === lk.id ? { ...x, platform: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="GitHub"
                      className="w-28 rounded-lg bg-bg-dark/60 border border-border px-2.5 py-1.5 text-xs text-text-primary"
                    />
                    <input
                      type="text"
                      value={lk.url}
                      onChange={(e) =>
                        setData((p) => ({
                          ...p,
                          links: p.links.map((x) =>
                            x.id === lk.id ? { ...x, url: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="github.com/username"
                      className="flex-1 rounded-lg bg-bg-dark/60 border border-border px-2.5 py-1.5 text-xs text-text-primary"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setData((p) => ({ ...p, links: p.links.filter((x) => x.id !== lk.id) }))
                      }
                      className="p-1.5 text-text-muted hover:text-danger"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "Skills" && (
            <div className="space-y-3">
              <label className="block">
                <span className="text-xs text-text-muted">Technical Skills</span>
                <textarea
                  rows={3}
                  value={data.technicalSkills}
                  onChange={(e) => setData((p) => ({ ...p, technicalSkills: e.target.value }))}
                  placeholder="TypeScript, React, Next.js, Node.js, PostgreSQL, Prisma, C++, Java"
                  className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
                />
              </label>
              <label className="block">
                <span className="text-xs text-text-muted">Soft Skills</span>
                <input
                  type="text"
                  value={data.softSkills}
                  onChange={(e) => setData((p) => ({ ...p, softSkills: e.target.value }))}
                  placeholder="Problem Solving, Teamwork, Technical Writing"
                  className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
                />
              </label>
              <label className="block">
                <span className="text-xs text-text-muted">Languages</span>
                <input
                  type="text"
                  value={data.languages}
                  onChange={(e) => setData((p) => ({ ...p, languages: e.target.value }))}
                  placeholder="Bangla (Native), English (Professional)"
                  className="mt-1 w-full rounded-xl bg-bg-dark/60 border border-border px-3 py-2 text-xs text-text-primary"
                />
              </label>
            </div>
          )}

          {activeTab === "Education" && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() =>
                  setData((p) => ({
                    ...p,
                    education: [
                      ...p.education,
                      {
                        id: `ed-${Date.now()}`,
                        institute: "Southeast University",
                        degree: "B.Sc. in Computer Science & Engineering",
                        year: "2023 – Present",
                      },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Add Education
              </button>
              {data.education.map((ed) => (
                <div key={ed.id} className="p-3 rounded-xl bg-bg-dark/50 border border-border space-y-2">
                  <div className="flex justify-between gap-2">
                    <input
                      type="text"
                      value={ed.institute}
                      onChange={(e) =>
                        setData((p) => ({
                          ...p,
                          education: p.education.map((x) =>
                            x.id === ed.id ? { ...x, institute: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="University / College"
                      className="flex-1 rounded-lg bg-bg-card border border-border px-2.5 py-1.5 text-xs text-text-primary"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setData((p) => ({ ...p, education: p.education.filter((x) => x.id !== ed.id) }))
                      }
                      className="p-1 text-text-muted hover:text-danger"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={ed.degree}
                      onChange={(e) =>
                        setData((p) => ({
                          ...p,
                          education: p.education.map((x) =>
                            x.id === ed.id ? { ...x, degree: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Degree & CGPA"
                      className="col-span-2 rounded-lg bg-bg-card border border-border px-2.5 py-1.5 text-xs text-text-primary"
                    />
                    <input
                      type="text"
                      value={ed.year}
                      onChange={(e) =>
                        setData((p) => ({
                          ...p,
                          education: p.education.map((x) =>
                            x.id === ed.id ? { ...x, year: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="2023–2027"
                      className="rounded-lg bg-bg-card border border-border px-2.5 py-1.5 text-xs text-text-primary"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === "Projects" && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() =>
                  setData((p) => ({
                    ...p,
                    projects: [
                      ...p.projects,
                      { id: `pr-${Date.now()}`, name: "", tools: "", description: "", link: "" },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Add Project
              </button>
              {data.projects.map((pr) => (
                <div key={pr.id} className="p-3 rounded-xl bg-bg-dark/50 border border-border space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={pr.name}
                      onChange={(e) =>
                        setData((p) => ({
                          ...p,
                          projects: p.projects.map((x) =>
                            x.id === pr.id ? { ...x, name: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Project Name"
                      className="flex-1 rounded-lg bg-bg-card border border-border px-2.5 py-1.5 text-xs text-text-primary"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setData((p) => ({ ...p, projects: p.projects.filter((x) => x.id !== pr.id) }))
                      }
                      className="p-1 text-text-muted hover:text-danger"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={pr.tools}
                    onChange={(e) =>
                      setData((p) => ({
                        ...p,
                        projects: p.projects.map((x) =>
                          x.id === pr.id ? { ...x, tools: e.target.value } : x
                        ),
                      }))
                    }
                    placeholder="Tech stack (Next.js, Prisma, PostgreSQL)"
                    className="w-full rounded-lg bg-bg-card border border-border px-2.5 py-1.5 text-xs text-text-primary"
                  />
                  <textarea
                    rows={2}
                    value={pr.description}
                    onChange={(e) =>
                      setData((p) => ({
                        ...p,
                        projects: p.projects.map((x) =>
                          x.id === pr.id ? { ...x, description: e.target.value } : x
                        ),
                      }))
                    }
                    placeholder="Key impact & features built..."
                    className="w-full rounded-lg bg-bg-card border border-border px-2.5 py-1.5 text-xs text-text-primary"
                  />
                </div>
              ))}
            </div>
          )}

          {activeTab === "Experience" && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() =>
                  setData((p) => ({
                    ...p,
                    experience: [
                      ...p.experience,
                      { id: `ex-${Date.now()}`, org: "", role: "", duration: "", details: "" },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-slate-950 text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Add Experience
              </button>
              {data.experience.map((ex) => (
                <div key={ex.id} className="p-3 rounded-xl bg-bg-dark/50 border border-border space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={ex.role}
                      onChange={(e) =>
                        setData((p) => ({
                          ...p,
                          experience: p.experience.map((x) =>
                            x.id === ex.id ? { ...x, role: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Role / Title"
                      className="flex-1 rounded-lg bg-bg-card border border-border px-2.5 py-1.5 text-xs text-text-primary"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setData((p) => ({ ...p, experience: p.experience.filter((x) => x.id !== ex.id) }))
                      }
                      className="p-1 text-text-muted hover:text-danger"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={ex.org}
                      onChange={(e) =>
                        setData((p) => ({
                          ...p,
                          experience: p.experience.map((x) =>
                            x.id === ex.id ? { ...x, org: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Organization / Club"
                      className="rounded-lg bg-bg-card border border-border px-2.5 py-1.5 text-xs text-text-primary"
                    />
                    <input
                      type="text"
                      value={ex.duration}
                      onChange={(e) =>
                        setData((p) => ({
                          ...p,
                          experience: p.experience.map((x) =>
                            x.id === ex.id ? { ...x, duration: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Jan 2025 – Present"
                      className="rounded-lg bg-bg-card border border-border px-2.5 py-1.5 text-xs text-text-primary"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={ex.details}
                    onChange={(e) =>
                      setData((p) => ({
                        ...p,
                        experience: p.experience.map((x) =>
                          x.id === ex.id ? { ...x, details: e.target.value } : x
                        ),
                      }))
                    }
                    placeholder="Key responsibilities and outcomes..."
                    className="w-full rounded-lg bg-bg-card border border-border px-2.5 py-1.5 text-xs text-text-primary"
                  />
                </div>
              ))}
            </div>
          )}

          {activeTab === "Extras" && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-text-primary">Achievements</span>
                  <button
                    type="button"
                    onClick={() => setData((p) => ({ ...p, achievements: [...p.achievements, ""] }))}
                    className="inline-flex items-center gap-1 text-xs text-accent"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
                {data.achievements.map((a, i) => (
                  <div key={i} className="flex gap-2">
                    <input
                      type="text"
                      value={a}
                      onChange={(e) =>
                        setData((p) => ({
                          ...p,
                          achievements: p.achievements.map((v, idx) => (idx === i ? e.target.value : v)),
                        }))
                      }
                      placeholder="e.g. ICPC Dhaka Regionalist 2025"
                      className="flex-1 rounded-lg bg-bg-dark/60 border border-border px-2.5 py-1.5 text-xs text-text-primary"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setData((p) => ({
                          ...p,
                          achievements: p.achievements.filter((_, idx) => idx !== i),
                        }))
                      }
                      className="p-1 text-text-muted hover:text-danger"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="space-y-2 pt-3 border-t border-border">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-text-primary">Certifications</span>
                  <button
                    type="button"
                    onClick={() =>
                      setData((p) => ({ ...p, certifications: [...p.certifications, ""] }))
                    }
                    className="inline-flex items-center gap-1 text-xs text-accent"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
                {data.certifications.map((c, i) => (
                  <div key={i} className="flex gap-2">
                    <input
                      type="text"
                      value={c}
                      onChange={(e) =>
                        setData((p) => ({
                          ...p,
                          certifications: p.certifications.map((v, idx) =>
                            idx === i ? e.target.value : v
                          ),
                        }))
                      }
                      placeholder="e.g. AWS Cloud Practitioner"
                      className="flex-1 rounded-lg bg-bg-dark/60 border border-border px-2.5 py-1.5 text-xs text-text-primary"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setData((p) => ({
                          ...p,
                          certifications: p.certifications.filter((_, idx) => idx !== i),
                        }))
                      }
                      className="p-1 text-text-muted hover:text-danger"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Live A4 ATS Sheet Preview */}
        <div className="lg:col-span-7 flex justify-center">
          <div className="a4-print-sheet w-full max-w-[720px] min-h-[960px] bg-white text-black rounded-xl shadow-2xl border border-slate-200 p-8 sm:p-11 font-sans text-[12px] leading-relaxed space-y-5">
            {/* Header */}
            <div className={`border-b-2 border-black pb-3 ${isGhost ? "opacity-40 italic" : ""}`}>
              <h2 className="text-2xl font-bold tracking-tight">
                {data.name || "Your Full Name"}
              </h2>
              <p className="text-sm font-medium text-neutral-700">
                {data.title || "B.Sc. in CSE Student · Southeast University"}
              </p>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-neutral-700 mt-1.5">
                <span>{data.email || "student@seu.edu.bd"}</span>
                <span>•</span>
                <span>{data.phone || "+880 1XXX-XXXXXX"}</span>
                <span>•</span>
                <span>{data.location || "Dhaka, Bangladesh"}</span>
                {data.links
                  .filter((l) => l.url)
                  .map((l) => (
                    <span key={l.id}>
                      • {l.platform}: {l.url}
                    </span>
                  ))}
              </div>
            </div>

            {/* Summary */}
            {(data.summary || isGhost) && (
              <section className={isGhost ? "opacity-40 italic" : ""}>
                <h3 className="text-xs font-bold uppercase tracking-wider border-b border-neutral-400 pb-0.5 mb-1.5">
                  Summary
                </h3>
                <p>
                  {data.summary ||
                    "Computer Science & Engineering undergraduate at Southeast University passionate about full-stack web development, problem solving, and clean architecture."}
                </p>
              </section>
            )}

            {/* Skills */}
            {(data.technicalSkills || data.softSkills || data.languages || isGhost) && (
              <section className={isGhost ? "opacity-40 italic" : ""}>
                <h3 className="text-xs font-bold uppercase tracking-wider border-b border-neutral-400 pb-0.5 mb-1.5">
                  Skills
                </h3>
                <div className="space-y-1">
                  {(data.technicalSkills || isGhost) && (
                    <p>
                      <strong>Technical:</strong>{" "}
                      {data.technicalSkills || "TypeScript, React, Next.js, Node.js, PostgreSQL, C++"}
                    </p>
                  )}
                  {data.softSkills && (
                    <p>
                      <strong>Soft Skills:</strong> {data.softSkills}
                    </p>
                  )}
                  {(data.languages || isGhost) && (
                    <p>
                      <strong>Languages:</strong>{" "}
                      {data.languages || "Bangla (Native), English (Professional)"}
                    </p>
                  )}
                </div>
              </section>
            )}

            {/* Education */}
            {(data.education.length > 0 || isGhost) && (
              <section className={isGhost ? "opacity-40 italic" : ""}>
                <h3 className="text-xs font-bold uppercase tracking-wider border-b border-neutral-400 pb-0.5 mb-1.5">
                  Education
                </h3>
                {(isGhost
                  ? [
                      {
                        id: "ghost-ed",
                        institute: "Southeast University, Dhaka",
                        degree: "B.Sc. in Computer Science & Engineering",
                        year: "2023 – Present",
                      },
                    ]
                  : data.education
                ).map((ed) => (
                  <div key={ed.id} className="flex justify-between items-baseline mb-1.5">
                    <div>
                      <p className="font-bold">{ed.institute}</p>
                      <p className="text-neutral-700">{ed.degree}</p>
                    </div>
                    <span className="text-[11px] font-medium text-neutral-600">{ed.year}</span>
                  </div>
                ))}
              </section>
            )}

            {/* Projects */}
            {data.projects.length > 0 && (
              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider border-b border-neutral-400 pb-0.5 mb-1.5">
                  Projects
                </h3>
                <div className="space-y-2">
                  {data.projects.map((pr) => (
                    <div key={pr.id}>
                      <div className="flex justify-between items-baseline">
                        <p className="font-bold">{pr.name || "Untitled Project"}</p>
                        {pr.tools && (
                          <span className="text-[11px] text-neutral-600">{pr.tools}</span>
                        )}
                      </div>
                      {pr.description && <p className="text-neutral-800">{pr.description}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Experience */}
            {data.experience.length > 0 && (
              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider border-b border-neutral-400 pb-0.5 mb-1.5">
                  Experience
                </h3>
                <div className="space-y-2">
                  {data.experience.map((ex) => (
                    <div key={ex.id}>
                      <div className="flex justify-between items-baseline">
                        <p className="font-bold">
                          {ex.role} {ex.org ? `— ${ex.org}` : ""}
                        </p>
                        <span className="text-[11px] text-neutral-600">{ex.duration}</span>
                      </div>
                      {ex.details && <p className="text-neutral-800">{ex.details}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Achievements & Certifications */}
            {data.achievements.some((a) => a.trim()) && (
              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider border-b border-neutral-400 pb-0.5 mb-1.5">
                  Achievements
                </h3>
                <ul className="list-disc pl-4 space-y-0.5">
                  {data.achievements
                    .filter((a) => a.trim())
                    .map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                </ul>
              </section>
            )}

            {data.certifications.some((c) => c.trim()) && (
              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider border-b border-neutral-400 pb-0.5 mb-1.5">
                  Certifications
                </h3>
                <ul className="list-disc pl-4 space-y-0.5">
                  {data.certifications
                    .filter((c) => c.trim())
                    .map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
