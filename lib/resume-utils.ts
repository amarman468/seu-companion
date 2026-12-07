import type { ResumeExportData, ResumeTemplateKey } from "./pdf-export";

export type { ResumeTemplateKey };

export interface ResumeLinkItem {
  id: string;
  platform: string;
  url: string;
}

export interface ResumeEduItem {
  id: string;
  institute: string;
  degree: string;
  year: string;
}

export interface ResumeProjectItem {
  id: string;
  name: string;
  tools: string;
  description: string;
  link: string;
}

export interface ResumeExpItem {
  id: string;
  org: string;
  role: string;
  duration: string;
  details: string;
}

export interface ResumeData extends ResumeExportData {
  links: ResumeLinkItem[];
  education: ResumeEduItem[];
  projects: ResumeProjectItem[];
  experience: ResumeExpItem[];
}

export const RESUME_TEMPLATES: ReadonlyArray<{
  key: ResumeTemplateKey;
  name: string;
  tagline: string;
}> = [
  { key: "classic", name: "Classic Serif", tagline: "Traditional Times ATS layout" },
  { key: "modern", name: "Modern Navy", tagline: "Clean Helvetica with navy accents" },
  { key: "compact", name: "Compact 1-Page", tagline: "Tighter margins for dense CVs" },
];

export const EMPTY_RESUME: ResumeData = {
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

export const SAMPLE_SEU_RESUME: ResumeData = {
  name: "Tahmid Hasan",
  title: "B.Sc. in CSE Student · Full-Stack & Systems Developer",
  email: "tahmid.cse@seu.edu.bd",
  phone: "+880 1711-000000",
  location: "Tejgaon, Dhaka, Bangladesh",
  summary:
    "Final-year Computer Science & Engineering undergraduate at Southeast University (CGPA 3.84/4.00) with strong foundations in data structures, distributed web apps, and relational databases.",
  technicalSkills:
    "TypeScript, Next.js, React, Node.js, PostgreSQL, Prisma, C++, Java, Python, Docker, Git",
  softSkills: "Technical Writing, Problem Solving, Agile Teamwork",
  languages: "Bangla (Native), English (Professional)",
  links: [
    { id: "s-l1", platform: "GitHub", url: "github.com/tahmid-seu" },
    { id: "s-l2", platform: "LinkedIn", url: "linkedin.com/in/tahmid-seu" },
  ],
  education: [
    {
      id: "s-e1",
      institute: "Southeast University, Dhaka",
      degree: "B.Sc. in Computer Science & Engineering · CGPA 3.84 / 4.00",
      year: "2023 – Present",
    },
  ],
  projects: [
    {
      id: "s-p1",
      name: "SEU Advising Clash Solver",
      tools: "Next.js, TypeScript, PostgreSQL",
      description:
        "Built a zero-clash course timetable optimizer serving 500+ SEU students with UMS screenshot OCR and printable routine export.",
      link: "https://seu-companion.vercel.app",
    },
    {
      id: "s-p2",
      name: "Campus Bus Telemetry API",
      tools: "Node.js, Prisma, Leaflet",
      description:
        "Designed a real-time GPS shuttle tracker with HMAC-authenticated driver broadcasts and sub-second route polyline updates.",
      link: "github.com/tahmid-seu/bus-telemetry",
    },
  ],
  experience: [
    {
      id: "s-x1",
      org: "SEU Computer Club (SEUCC)",
      role: "Competitive Programming Coordinator",
      duration: "Jan 2025 – Present",
      details:
        "Organized weekly ICPC practice contests for 120+ undergraduates and mentored junior batches on graph algorithms and dynamic programming.",
    },
  ],
  achievements: [
    "ICPC Dhaka Regionalist 2025 — Top 25% overall",
    "SEU Merit Scholarship Recipient (50% tuition waiver across 6 semesters)",
  ],
  certifications: ["AWS Certified Cloud Practitioner", "Meta Front-End Developer Certificate"],
};

export function normalizeResumeTemplate(raw: unknown): ResumeTemplateKey {
  if (raw === "classic" || raw === "modern" || raw === "compact") {
    return raw;
  }
  return "classic";
}

function clampString(v: unknown, maxLen: number): string {
  return typeof v === "string" ? v.slice(0, maxLen) : "";
}

export function sanitizeResumeData(raw: unknown): ResumeData {
  if (!raw || typeof raw !== "object") return EMPTY_RESUME;
  const r = raw as Record<string, unknown>;

  const mapList = <T,>(
    v: unknown,
    maxItems: number,
    mapper: (item: Record<string, unknown>, idx: number) => T
  ): T[] =>
    Array.isArray(v)
      ? v
          .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
          .slice(0, maxItems)
          .map(mapper)
      : [];

  return {
    name: clampString(r.name, 120),
    title: clampString(r.title, 160),
    email: clampString(r.email, 120),
    phone: clampString(r.phone, 40),
    location: clampString(r.location, 120),
    summary: clampString(r.summary, 1500),
    technicalSkills: clampString(r.technicalSkills, 1000),
    softSkills: clampString(r.softSkills, 500),
    languages: clampString(r.languages, 300),
    links: mapList(r.links, 10, (x, i) => ({
      id: clampString(x.id, 60) || `l-${i}`,
      platform: clampString(x.platform, 40),
      url: clampString(x.url, 240),
    })),
    education: mapList(r.education, 10, (x, i) => ({
      id: clampString(x.id, 60) || `ed-${i}`,
      institute: clampString(x.institute, 160),
      degree: clampString(x.degree, 200),
      year: clampString(x.year, 40),
    })),
    projects: mapList(r.projects, 15, (x, i) => ({
      id: clampString(x.id, 60) || `pr-${i}`,
      name: clampString(x.name, 140),
      tools: clampString(x.tools, 200),
      description: clampString(x.description, 1500),
      link: clampString(x.link, 240),
    })),
    experience: mapList(r.experience, 15, (x, i) => ({
      id: clampString(x.id, 60) || `ex-${i}`,
      org: clampString(x.org, 140),
      role: clampString(x.role, 140),
      duration: clampString(x.duration, 60),
      details: clampString(x.details, 1500),
    })),
    achievements: Array.isArray(r.achievements)
      ? r.achievements
          .filter((x): x is string => typeof x === "string")
          .slice(0, 20)
          .map((s) => s.slice(0, 300))
      : [],
    certifications: Array.isArray(r.certifications)
      ? r.certifications
          .filter((x): x is string => typeof x === "string")
          .slice(0, 20)
          .map((s) => s.slice(0, 300))
      : [],
  };
}

export function hasResumeContent(d: ResumeData): boolean {
  return Boolean(
    d.name.trim() ||
      d.title.trim() ||
      d.email.trim() ||
      d.phone.trim() ||
      d.location.trim() ||
      d.summary.trim() ||
      d.technicalSkills.trim() ||
      d.softSkills.trim() ||
      d.languages.trim() ||
      d.links.some((l) => l.url.trim()) ||
      d.education.length ||
      d.projects.length ||
      d.experience.length ||
      d.achievements.some((a) => a.trim()) ||
      d.certifications.some((c) => c.trim())
  );
}

export function moveArrayItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

const ACTION_VERB_REGEX =
  /\b(built|designed|engineered|developed|led|implemented|optimized|architected|created|automated|delivered|reduced|increased|launched|organized|mentored|managed|deployed|improved|integrated|analyzed|researched|collaborated)\b/i;

const QUANTIFIED_IMPACT_REGEX = /\b\d+(?:\.\d+)?(?:\+|%|x|k|m|ms|s)?\b/i;

export interface AtsCheckItem {
  label: string;
  ok: boolean;
}

export interface AtsEvaluation {
  score: number;
  wordCount: number;
  pageEstimate: string;
  checks: AtsCheckItem[];
}

export function evaluateResumeAts(data: ResumeData): AtsEvaluation {
  const narrativeCorpus = [
    data.summary,
    ...data.projects.map((p) => p.description),
    ...data.experience.map((e) => e.details),
    ...data.achievements,
  ]
    .join(" ")
    .trim();

  const fullText = [
    data.name,
    data.title,
    data.summary,
    data.technicalSkills,
    data.softSkills,
    data.languages,
    ...data.education.map((e) => `${e.institute} ${e.degree} ${e.year}`),
    ...data.projects.map((p) => `${p.name} ${p.tools} ${p.description}`),
    ...data.experience.map((e) => `${e.role} ${e.org} ${e.duration} ${e.details}`),
    ...data.achievements,
    ...data.certifications,
  ]
    .join(" ")
    .trim();

  const wordCount = fullText ? fullText.split(/\s+/).filter(Boolean).length : 0;

  let pageEstimate = "Empty";
  if (wordCount > 0 && wordCount < 160) pageEstimate = "Light (< 1 page)";
  else if (wordCount >= 160 && wordCount <= 520) pageEstimate = "Ideal 1-Page ATS";
  else if (wordCount > 520 && wordCount <= 760) pageEstimate = "Dense (1–2 pages)";
  else if (wordCount > 760) pageEstimate = "Long (2+ pages)";

  const skillCount = data.technicalSkills
    .split(/[,;\n/|]+/)
    .map((s) => s.trim())
    .filter(Boolean).length;

  const checks: AtsCheckItem[] = [
    { label: "Name & Email", ok: Boolean(data.name.trim() && data.email.trim()) },
    { label: "Summary (50+ chars)", ok: data.summary.trim().length >= 50 },
    { label: "3+ Technical Skills", ok: skillCount >= 3 },
    { label: "Education added", ok: data.education.length > 0 },
    {
      label: "Projects or Experience",
      ok: data.projects.length + data.experience.length > 0,
    },
    {
      label: "GitHub / LinkedIn link",
      ok: data.links.some((l) => l.url.trim().length > 3),
    },
    {
      label: "Action verbs used",
      ok: ACTION_VERB_REGEX.test(narrativeCorpus),
    },
    {
      label: "Quantified metrics",
      ok: QUANTIFIED_IMPACT_REGEX.test(narrativeCorpus),
    },
  ];

  const score = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);
  return { score, wordCount, pageEstimate, checks };
}
