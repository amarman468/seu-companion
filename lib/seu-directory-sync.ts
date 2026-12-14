import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { SEU_DEPARTMENTS } from "@/lib/constants";
import { parseInertiaDataPage } from "@/lib/seu-live-sync";
import { getProgramCatalogCourses, type SeuCurriculaDataset } from "@/lib/curriculum-data";
import curriculaDatasetRaw from "@/records/seu-programs-curriculum.json";

const FETCH_TIMEOUT_MS = 9000;
const USER_AGENT = "SEU-Companion/2.0 (+https://seu-companion.vercel.app)";

export interface DepartmentFacultySource {
  deptCode: string;
  url: string;
}

export const SEU_FACULTY_DIRECTORY_SOURCES: DepartmentFacultySource[] = [
  { deptCode: "CSE", url: "https://cse.seu.edu.bd/faculty-list-cse" },
  { deptCode: "SWE", url: "https://swe.seu.edu.bd/faculty-list-swe" },
  { deptCode: "ICT", url: "https://ict.seu.edu.bd/faculty-page-information-communication-technology" },
  { deptCode: "EEE", url: "https://eee.seu.edu.bd/faculty-list-eee" },
  { deptCode: "TEX", url: "https://textile.seu.edu.bd/faculty-list-textile" },
  { deptCode: "ARC", url: "https://architecture.seu.edu.bd/faculty-list-architecture" },
  { deptCode: "BBA", url: "https://seu.edu.bd/faculty-list-bba" },
  { deptCode: "ECO", url: "https://economics.seu.edu.bd/faculty-list-economics" },
  { deptCode: "ENG", url: "https://english.seu.edu.bd/faculty-list-english" },
  { deptCode: "BAN", url: "https://bangla.seu.edu.bd/faculty-list-bangla" },
  { deptCode: "LAW", url: "https://law.seu.edu.bd/faculty-list-law" },
  { deptCode: "PHR", url: "https://pharmacy.seu.edu.bd/faculty-list-pharmacy" },
];

interface RawSeuFaculty {
  id?: string;
  name?: string;
  designation?: string | null;
  facultyInitial?: string | null;
  room?: string | null;
  email?: string | null;
  onLeave?: boolean;
}

export interface DirectorySyncResult {
  facultyFetched: number;
  facultyAdded: number;
  facultyUpdated: number;
  coursesUpserted: number;
  departmentCounts: Record<string, number>;
  warnings: string[];
  syncedAt: string;
}

function normalizeEmail(raw?: string | null): string | null {
  if (!raw) return null;
  // Some entries have comma-separated emails ("vc@seu.edu.bd, ymislam@seu.edu.bd") — take the primary SEU email
  const parts = String(raw)
    .split(/[,;\s]+/)
    .map((p) => p.trim().toLowerCase())
    .filter((p) => p.includes("@"));
  if (parts.length === 0) return null;
  return parts.find((p) => p.endsWith("@seu.edu.bd")) || parts[0];
}

function normalizeNameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(prof\.?|dr\.?|engr\.?|mr\.?|ms\.?|mrs\.?|md\.?|ph\.?d\.?)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

async function fetchDepartmentFacultyList(source: DepartmentFacultySource): Promise<{
  deptCode: string;
  items: RawSeuFaculty[];
  error?: string;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(source.url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      return { deptCode: source.deptCode, items: [], error: `HTTP ${res.status}` };
    }
    const html = await res.text();
    const page = parseInertiaDataPage(html);
    const props = (page?.props || {}) as {
      sections?: Array<{ contents?: { initial_faculty_list?: RawSeuFaculty[] } }>;
    };
    const items = (props.sections || []).flatMap(
      (s) => s?.contents?.initial_faculty_list || []
    );
    return { deptCode: source.deptCode, items };
  } catch (err) {
    return {
      deptCode: source.deptCode,
      items: [],
      error: err instanceof Error ? err.message : "Fetch error",
    };
  } finally {
    clearTimeout(timer);
  }
}

async function ensureDepartmentsInDb(): Promise<Map<string, string>> {
  const deptIdMap = new Map<string, string>();
  for (const d of SEU_DEPARTMENTS) {
    const row = await prisma.department.upsert({
      where: { code: d.code },
      update: { name: d.name, school: d.school },
      create: { code: d.code, name: d.name, school: d.school },
    });
    deptIdMap.set(d.code, row.id);
  }
  return deptIdMap;
}

/**
 * Syncs live official SEU faculty directories (name, designation, initials, room, email, departments)
 * into Prisma without overwriting student reviews or existing local /faculty_extracted/*.webp portraits.
 */
export async function syncOfficialSeuFacultyToDb(): Promise<{
  facultyFetched: number;
  facultyAdded: number;
  facultyUpdated: number;
  departmentCounts: Record<string, number>;
  warnings: string[];
}> {
  const deptIdMap = await ensureDepartmentsInDb();
  const results = await Promise.all(
    SEU_FACULTY_DIRECTORY_SOURCES.map((src) => fetchDepartmentFacultyList(src))
  );

  const warnings: string[] = [];
  const departmentCounts: Record<string, number> = {};

  // Deduplicate across departments (a faculty member can appear in >1 department)
  const merged = new Map<
    string,
    {
      name: string;
      designation: string | null;
      email: string | null;
      initials: string | null;
      room: string | null;
      deptCodes: Set<string>;
    }
  >();

  let facultyFetched = 0;

  for (const res of results) {
    departmentCounts[res.deptCode] = res.items.length;
    if (res.error) {
      warnings.push(`${res.deptCode}: ${res.error} (skipped)`);
      continue;
    }
    if (res.items.length === 0) {
      warnings.push(`${res.deptCode}: 0 faculty returned (skipped)`);
      continue;
    }

    for (const raw of res.items) {
      const name = String(raw.name || "").replace(/\s+/g, " ").trim();
      if (!name) continue;
      facultyFetched++;

      const email = normalizeEmail(raw.email);
      const dedupeKey = email || `name:${normalizeNameKey(name)}`;
      const designation = raw.designation ? String(raw.designation).trim() : null;
      const initials = raw.facultyInitial ? String(raw.facultyInitial).trim().toUpperCase() : null;
      const room = raw.room ? String(raw.room).replace(/\s+/g, " ").trim() : null;

      const existing = merged.get(dedupeKey);
      if (existing) {
        existing.deptCodes.add(res.deptCode);
        if (!existing.room && room) existing.room = room;
        if (!existing.initials && initials) existing.initials = initials;
        if (!existing.designation && designation) existing.designation = designation;
      } else {
        merged.set(dedupeKey, {
          name,
          designation,
          email,
          initials,
          room,
          deptCodes: new Set([res.deptCode]),
        });
      }
    }
  }

  // Load existing DB faculty once to avoid N+1 lookup queries and preserve reviews & local photos
  const existingRows = await prisma.faculty.findMany({
    select: { id: true, name: true, email: true },
  });
  const byEmail = new Map<string, string>();
  const byName = new Map<string, string>();
  for (const r of existingRows) {
    if (r.email) byEmail.set(r.email.toLowerCase(), r.id);
    byName.set(normalizeNameKey(r.name), r.id);
  }

  let facultyAdded = 0;
  let facultyUpdated = 0;

  for (const entry of merged.values()) {
    const deptConnect = [...entry.deptCodes]
      .map((code) => deptIdMap.get(code))
      .filter((id): id is string => Boolean(id))
      .map((id) => ({ id }));

    const matchedId =
      (entry.email ? byEmail.get(entry.email) : undefined) ||
      byName.get(normalizeNameKey(entry.name));

    if (matchedId) {
      await prisma.faculty.update({
        where: { id: matchedId },
        data: {
          name: entry.name,
          designation: entry.designation ?? undefined,
          initials: entry.initials ?? undefined,
          room: entry.room ?? undefined,
          ...(entry.email && !byEmail.has(entry.email) ? { email: entry.email } : {}),
          ...(deptConnect.length > 0 ? { departments: { connect: deptConnect } } : {}),
        },
      });
      if (entry.email) byEmail.set(entry.email, matchedId);
      facultyUpdated++;
    } else {
      const created = await prisma.faculty.create({
        data: {
          name: entry.name,
          designation: entry.designation,
          email: entry.email,
          initials: entry.initials,
          room: entry.room,
          departments: deptConnect.length > 0 ? { connect: deptConnect } : undefined,
        },
      });
      if (entry.email) byEmail.set(entry.email, created.id);
      byName.set(normalizeNameKey(entry.name), created.id);
      facultyAdded++;
    }
  }

  return { facultyFetched, facultyAdded, facultyUpdated, departmentCounts, warnings };
}

/**
 * Syncs all official SEU curriculum courses (1,200+ courses across all 20 programs)
 * into Prisma `Course` table so `/dashboard/routine` and `/dashboard/cgpa` autocomplete works for every department.
 */
export async function syncCurriculumCoursesToDb(): Promise<number> {
  const deptIdMap = await ensureDepartmentsInDb();
  const dataset = curriculaDatasetRaw as SeuCurriculaDataset;

  const uniqueCourses = new Map<
    string,
    { code: string; title: string; credits: number; deptCode: string }
  >();

  for (const prog of dataset.programs) {
    const deptCode = prog.code.replace(/\s*\(.*\)$/, "").trim().toUpperCase();
    const catalog = getProgramCatalogCourses(prog);
    for (const c of catalog) {
      const code = c.code.replace(/\s+/g, "").toUpperCase();
      if (!code || /X{2,}|\*{2,}/i.test(code)) continue;
      if (!uniqueCourses.has(code)) {
        uniqueCourses.set(code, {
          code,
          title: c.title.trim(),
          credits: Number(c.credits) || 3,
          deptCode,
        });
      }
    }
  }

  // Batch upserts in chunks of 40 for fast Neon/Postgres execution
  const entries = [...uniqueCourses.values()];
  const CHUNK_SIZE = 40;
  for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
    const chunk = entries.slice(i, i + CHUNK_SIZE);
    await Promise.all(
      chunk.map((item) => {
        const departmentId = deptIdMap.get(item.deptCode) ?? null;
        return prisma.course.upsert({
          where: { code: item.code },
          update: {
            title: item.title,
            credits: item.credits,
            ...(departmentId ? { departmentId } : {}),
          },
          create: {
            code: item.code,
            title: item.title,
            credits: item.credits,
            departmentId,
          },
        });
      })
    );
  }

  return entries.length;
}

export async function runFullSeuDirectorySync(): Promise<DirectorySyncResult> {
  const [facResult, coursesUpserted] = await Promise.all([
    syncOfficialSeuFacultyToDb(),
    syncCurriculumCoursesToDb(),
  ]);

  // Bust Next.js caches across faculty, courses, notices, calendar, and tuition
  for (const tag of [
    CACHE_TAGS.faculty,
    CACHE_TAGS.courses,
    CACHE_TAGS.events,
    CACHE_TAGS.seuNotices,
    CACHE_TAGS.seuCalendar,
    CACHE_TAGS.seuTuition,
  ]) {
    try {
      revalidateTag(tag, "max");
    } catch {
      // Ignore outside request context (e.g. CLI scripts)
    }
  }

  return {
    ...facResult,
    coursesUpserted,
    syncedAt: new Date().toISOString(),
  };
}
