import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { SEU_DEPARTMENTS } from "@/lib/constants";
import { parseInertiaDataPage } from "@/lib/seu-live-sync";
import { getProgramCatalogCourses, type SeuCurriculaDataset } from "@/lib/curriculum-data";
import {
  isPlaceholderCourse,
  normalizeCourseCodeKey,
  normalizeFacultyNameKey,
  resolveProgramDepartmentCode,
} from "@/lib/course-faculty-utils";
import curriculaDatasetRaw from "@/records/seu-programs-curriculum.json";

const FETCH_TIMEOUT_MS = 9000;
const USER_AGENT = "SEU-Companion/2.0 (+https://seu-companion.vercel.app)";

interface DepartmentFacultySource {
  deptCode: string;
  url: string;
}

const SEU_FACULTY_DIRECTORY_SOURCES: DepartmentFacultySource[] = [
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
  facultyUnchanged: number;
  coursesUpserted: number;
  departmentCounts: Record<string, number>;
  warnings: string[];
  syncedAt: string;
}

const GENERIC_OFFICE_EMAIL_RE = /^(chair|chairman|dean|office|info|registrar|admission|dept|coordinator|head|admin)\b/i;

function normalizeEmail(raw?: string | null): string | null {
  if (!raw) return null;
  const parts = String(raw)
    .split(/[,;\s]+/)
    .map((p) => p.trim().toLowerCase())
    .filter((p) => p.includes("@"));
  if (parts.length === 0) return null;
  // Prefer personal SEU email over shared office aliases like "dean.sit@seu.edu.bd"
  const personalSeu = parts.find(
    (p) => p.endsWith("@seu.edu.bd") && !GENERIC_OFFICE_EMAIL_RE.test(p)
  );
  return personalSeu || parts.find((p) => p.endsWith("@seu.edu.bd")) || parts[0];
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
 * into Prisma — diffing before writing to skip no-op updates, bounding concurrency, and isolating
 * per-record errors so one conflict never aborts the entire sync.
 */
async function syncOfficialSeuFacultyToDb(deptIdMap: Map<string, string>): Promise<{
  facultyFetched: number;
  facultyAdded: number;
  facultyUpdated: number;
  facultyUnchanged: number;
  departmentCounts: Record<string, number>;
  warnings: string[];
}> {
  const results = await Promise.all(
    SEU_FACULTY_DIRECTORY_SOURCES.map((src) => fetchDepartmentFacultyList(src))
  );

  const warnings: string[] = [];
  const departmentCounts: Record<string, number> = {};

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
      const nameKey = normalizeFacultyNameKey(name);
      // Avoid merging two distinct people if they share a generic office email
      const useEmailAsKey = Boolean(email && !GENERIC_OFFICE_EMAIL_RE.test(email));
      const dedupeKey = useEmailAsKey
        ? `email:${email}`
        : nameKey.length >= 3
          ? `name:${nameKey}`
          : `raw:${name.toLowerCase()}`;

      const designation = raw.designation ? String(raw.designation).trim() : null;
      const initials = raw.facultyInitial ? String(raw.facultyInitial).trim().toUpperCase() : null;
      const room = raw.room ? String(raw.room).replace(/\s+/g, " ").trim() : null;

      const existingByEmail = useEmailAsKey ? merged.get(dedupeKey) : undefined;
      const existingByName =
        !existingByEmail && nameKey.length >= 3
          ? [...merged.values()].find((m) => normalizeFacultyNameKey(m.name) === nameKey)
          : undefined;
      const existing = existingByEmail || existingByName;
      if (existing) {
        existing.deptCodes.add(res.deptCode);
        if (!existing.email && useEmailAsKey && email) existing.email = email;
        if (!existing.room && room) existing.room = room;
        if (!existing.initials && initials) existing.initials = initials;
        if (!existing.designation && designation) existing.designation = designation;
      } else {
        merged.set(dedupeKey, {
          name,
          designation,
          email: useEmailAsKey ? email : null,
          initials,
          room,
          deptCodes: new Set([res.deptCode]),
        });
      }
    }
  }

  const existingRows = await prisma.faculty.findMany({
    select: {
      id: true,
      name: true,
      designation: true,
      email: true,
      initials: true,
      room: true,
      departments: { select: { code: true } },
    },
    take: 2500,
  });

  type ExistingFac = (typeof existingRows)[number];
  const byEmail = new Map<string, ExistingFac>();
  const byName = new Map<string, ExistingFac>();
  for (const r of existingRows) {
    if (r.email) byEmail.set(r.email.toLowerCase(), r);
    const nk = normalizeFacultyNameKey(r.name);
    if (nk.length >= 3 && !byName.has(nk)) byName.set(nk, r);
  }

  let facultyAdded = 0;
  let facultyUpdated = 0;
  let facultyUnchanged = 0;

  const entries = [...merged.values()];
  const CHUNK_SIZE = 8;

  for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
    const chunk = entries.slice(i, i + CHUNK_SIZE);
    await Promise.all(
      chunk.map(async (entry) => {
        try {
          const nk = normalizeFacultyNameKey(entry.name);
          const matched =
            (entry.email ? byEmail.get(entry.email) : undefined) ||
            (nk.length >= 3 ? byName.get(nk) : undefined);

          if (matched) {
            const existingDeptCodes = new Set(matched.departments.map((d) => d.code));
            const missingDeptIds = [...entry.deptCodes]
              .filter((code) => !existingDeptCodes.has(code))
              .map((code) => deptIdMap.get(code))
              .filter((id): id is string => Boolean(id))
              .map((id) => ({ id }));

            const nextDesignation = entry.designation ?? matched.designation;
            const nextInitials = entry.initials ?? matched.initials;
            const nextRoom = entry.room ?? matched.room;
            const canSetEmail =
              Boolean(entry.email) &&
              !matched.email &&
              !byEmail.has(entry.email!);

            const needsUpdate =
              matched.name !== entry.name ||
              matched.designation !== nextDesignation ||
              matched.initials !== nextInitials ||
              matched.room !== nextRoom ||
              canSetEmail ||
              missingDeptIds.length > 0;

            if (!needsUpdate) {
              facultyUnchanged++;
              return;
            }

            await prisma.faculty.update({
              where: { id: matched.id },
              data: {
                name: entry.name,
                designation: nextDesignation,
                initials: nextInitials,
                room: nextRoom,
                ...(canSetEmail ? { email: entry.email } : {}),
                ...(missingDeptIds.length > 0 ? { departments: { connect: missingDeptIds } } : {}),
              },
            });
            if (canSetEmail && entry.email) byEmail.set(entry.email, matched);
            facultyUpdated++;
          } else {
            const deptConnect = [...entry.deptCodes]
              .map((code) => deptIdMap.get(code))
              .filter((id): id is string => Boolean(id))
              .map((id) => ({ id }));

            const safeEmail = entry.email && !byEmail.has(entry.email) ? entry.email : null;
            const created = await prisma.faculty.create({
              data: {
                name: entry.name,
                designation: entry.designation,
                email: safeEmail,
                initials: entry.initials,
                room: entry.room,
                departments: deptConnect.length > 0 ? { connect: deptConnect } : undefined,
              },
              select: {
                id: true,
                name: true,
                designation: true,
                email: true,
                initials: true,
                room: true,
                departments: { select: { code: true } },
              },
            });
            if (safeEmail) byEmail.set(safeEmail, created);
            if (nk.length >= 3) byName.set(nk, created);
            facultyAdded++;
          }
        } catch (err) {
          warnings.push(
            `Faculty "${entry.name}": ${err instanceof Error ? err.message.slice(0, 80) : "upsert failed"}`
          );
        }
      })
    );
  }

  return {
    facultyFetched,
    facultyAdded,
    facultyUpdated,
    facultyUnchanged,
    departmentCounts,
    warnings,
  };
}

/**
 * Syncs all official SEU curriculum courses (1,000+ unique courses across all 20 programs,
 * properly mapping all 7 graduate programs to their parent SEU department and preserving 0-credit courses).
 */
async function syncCurriculumCoursesToDb(deptIdMap: Map<string, string>): Promise<number> {
  const dataset = curriculaDatasetRaw as SeuCurriculaDataset;

  const uniqueCourses = new Map<
    string,
    { code: string; title: string; credits: number; departmentId: string | null }
  >();

  for (const prog of dataset.programs) {
    const deptCode = resolveProgramDepartmentCode(prog.code);
    const departmentId = deptIdMap.get(deptCode) ?? null;
    const catalog = getProgramCatalogCourses(prog);

    for (const c of catalog) {
      if (isPlaceholderCourse(c.code, c.title)) continue;
      const code = normalizeCourseCodeKey(c.code);
      if (!code || uniqueCourses.has(code)) continue;
      const parsedCredits = Number(c.credits);
      uniqueCourses.set(code, {
        code,
        title: c.title.trim(),
        credits: Number.isFinite(parsedCredits) && parsedCredits >= 0 ? parsedCredits : 3,
        departmentId,
      });
    }
  }

  const existingCourses = await prisma.course.findMany({
    select: { code: true, title: true, credits: true, departmentId: true },
    take: 3000,
  });
  const existingByCode = new Map(existingCourses.map((c) => [c.code, c]));

  const toCreate: Array<{ code: string; title: string; credits: number; departmentId: string | null }> = [];
  const toUpdate: Array<{ code: string; title: string; credits: number; departmentId: string | null }> = [];

  for (const item of uniqueCourses.values()) {
    const prev = existingByCode.get(item.code);
    if (!prev) {
      toCreate.push(item);
    } else if (
      prev.title !== item.title ||
      prev.credits !== item.credits ||
      (item.departmentId && prev.departmentId !== item.departmentId)
    ) {
      toUpdate.push(item);
    }
  }

  if (toCreate.length > 0) {
    await prisma.course.createMany({
      data: toCreate,
      skipDuplicates: true,
    });
  }

  // Gentle chunk size (10) prevents exhausting Neon/Prisma connection pools
  const CHUNK_SIZE = 10;
  for (let i = 0; i < toUpdate.length; i += CHUNK_SIZE) {
    const chunk = toUpdate.slice(i, i + CHUNK_SIZE);
    await Promise.all(
      chunk.map((item) =>
        prisma.course.update({
          where: { code: item.code },
          data: {
            title: item.title,
            credits: item.credits,
            ...(item.departmentId ? { departmentId: item.departmentId } : {}),
          },
        })
      )
    );
  }

  return toCreate.length + toUpdate.length;
}

export async function runFullSeuDirectorySync(): Promise<DirectorySyncResult> {
  // Run sequentially to avoid duplicate concurrent Department upserts & Neon pool pressure
  const deptIdMap = await ensureDepartmentsInDb();
  const facResult = await syncOfficialSeuFacultyToDb(deptIdMap);
  const coursesUpserted = await syncCurriculumCoursesToDb(deptIdMap);

  // Only expire directory tags when rows actually changed — never wipe cached live views on 0-row blocked runs
  const tagsToInvalidate: string[] = [];
  if (facResult.facultyAdded > 0 || facResult.facultyUpdated > 0) {
    tagsToInvalidate.push(CACHE_TAGS.faculty, CACHE_TAGS.courseFaculty);
  }
  if (coursesUpserted > 0) {
    tagsToInvalidate.push(CACHE_TAGS.courses);
  }
  for (const tag of tagsToInvalidate) {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch {
      // Ignore outside Next.js request context (e.g. CLI scripts)
    }
  }

  return {
    ...facResult,
    coursesUpserted,
    syncedAt: new Date().toISOString(),
  };
}
