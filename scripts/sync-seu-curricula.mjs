/**
 * Automated weekly sync script for Southeast University (seu.edu.bd) curricula.
 *
 * Fetches every official program curriculum page from seu.edu.bd, parses any updated
 * semester course tables (using header column detection & skipping elective/track tables),
 * preserves all curated `topics[]`, and writes `records/seu-programs-curriculum.json`
 * only when valid changes are detected.
 *
 * Usage: node scripts/sync-seu-curricula.mjs
 */

import fs from "node:fs";
import path from "node:path";

const DATASET_PATH = path.resolve(process.cwd(), "records/seu-programs-curriculum.json");
const FETCH_TIMEOUT_MS = 12_000;
const USER_AGENT = "SEU-Companion-Bot/2.0 (+https://seu-companion.vercel.app)";

function unescapeHtml(raw) {
  return String(raw || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&ndash;/gi, "–")
    .replace(/&mdash;/gi, "—")
    .replace(/&rsquo;|&lsquo;|&apos;|&#039;|&#x27;|&#39;/gi, "'")
    .replace(/&ldquo;|&rdquo;|&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

function stripTags(raw) {
  const noTags = String(raw || "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ");
  return unescapeHtml(noTags).replace(/\s+/g, " ").trim();
}

function normalizeCode(code) {
  return String(code || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

async function fetchHtml(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseSemesterRowsFromHtml(html) {
  const m = html.match(/data-page=(["'])([\s\S]*?)\1/);
  if (!m) return null;

  let page;
  try {
    page = JSON.parse(
      m[2]
        .replace(/&quot;/g, '"')
        .replace(/&#039;|&#x27;|&#39;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&")
    );
  } catch {
    return null;
  }

  const sections = page?.props?.sections || [];
  const semestersByNum = new Map();

  for (const s of sections) {
    const raw = s?.contents?.static_contents;
    if (!raw) continue;
    let parsed = raw;
    if (typeof raw === "string") {
      try {
        parsed = JSON.parse(raw);
      } catch {
        continue;
      }
    }
    const contentRaw = parsed?.content?.content;
    if (!contentRaw) continue;
    const unescaped = contentRaw.includes("<table") ? contentRaw : unescapeHtml(contentRaw);

    const tableBlocks = [...unescaped.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)];
    for (const tb of tableBlocks) {
      const tableHtml = tb[1];
      const rows = [...tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)]
        .map((r) =>
          [...r[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => stripTags(c[1]))
        )
        .filter((r) => r.length >= 4);

      if (rows.length < 2) continue;

      const headerCols = rows[0].map((h) => h.toLowerCase());
      const codeIdx = headerCols.findIndex((h) => h.includes("code"));
      const titleIdx = headerCols.findIndex((h) => h.includes("title") || h.includes("course name"));
      const creditIdx = headerCols.findIndex((h) => h.includes("credit"));
      if (codeIdx === -1 || titleIdx === -1 || creditIdx === -1) continue;

      const catIdx = headerCols.findIndex((h) => h.includes("category") || h.includes("area"));
      const protoIdx = headerCols.findIndex((h) => h.includes("prototype") || h.includes("type"));
      const prereqIdx = headerCols.findIndex((h) => /pre[-\s]?req/i.test(h));

      // Inspect the nearest preceding heading — skip Elective / Major / Specialization / Concentration tables
      const before = stripTags(unescaped.slice(Math.max(0, (tb.index ?? 0) - 1500), tb.index ?? 0));
      if (/(elective|specialization|concentration|major\s+area|optional\s+group|list\s+of\s+majors)/i.test(before.slice(-180))) {
        continue;
      }

      // Take the LAST (nearest) "Semester N" match before the table
      const semMatches = [...before.matchAll(/semester\s*[-:#]?\s*(\d{1,2})\b/gi)];
      if (semMatches.length === 0) continue;
      const semNum = Number(semMatches[semMatches.length - 1][1]);
      if (!Number.isInteger(semNum) || semNum < 1 || semNum > 18 || semestersByNum.has(semNum)) {
        continue;
      }

      const courses = [];
      for (const row of rows.slice(1)) {
        const code = row[codeIdx]?.trim();
        const title = row[titleIdx]?.trim();
        if (!code || !title || /^total/i.test(code) || /^total/i.test(title)) continue;

        const rawCred = row[creditIdx]?.trim() || "";
        const parsedCred = Number.parseFloat(rawCred);
        const credits = Number.isFinite(parsedCred) && parsedCred >= 0 ? parsedCred : 3;
        const category = catIdx >= 0 && row[catIdx] ? row[catIdx] : "Core";
        const prototype = protoIdx >= 0 && row[protoIdx] ? row[protoIdx] : "Theory";
        const prerequisite = prereqIdx >= 0 && row[prereqIdx] ? row[prereqIdx] : "Nil";

        courses.push({
          code,
          title,
          category,
          prototype,
          credits,
          prerequisite: prerequisite || "Nil",
        });
      }

      if (courses.length > 0) {
        const totalCredits = Number(courses.reduce((sum, c) => sum + c.credits, 0).toFixed(2));
        semestersByNum.set(semNum, { semester: semNum, total_credits: totalCredits, courses });
      }
    }
  }

  const semesters = [...semestersByNum.values()].sort((a, b) => a.semester - b.semester);
  return semesters.length > 0 ? semesters : null;
}

async function main() {
  const originalRaw = fs.readFileSync(DATASET_PATH, "utf8");
  const dataset = JSON.parse(originalRaw);

  const topicsByProgCode = new Map();
  const topicsByCode = new Map();
  const topicsByTitle = new Map();

  for (const p of dataset.programs) {
    const all = [
      ...p.semesters.flatMap((s) => s.courses),
      ...p.electiveTracks.flatMap((t) => t.courses),
    ];
    for (const c of all) {
      if (Array.isArray(c.topics) && c.topics.length > 0) {
        const nc = normalizeCode(c.code);
        const nt = c.title.trim().toLowerCase();
        topicsByProgCode.set(`${p.id}|${nc}`, c.topics);
        if (!topicsByCode.has(nc)) topicsByCode.set(nc, c.topics);
        if (!topicsByTitle.has(nt)) topicsByTitle.set(nt, c.topics);
      }
    }
  }

  let checked = 0;
  let reachable = 0;
  let updatedPrograms = 0;

  for (const prog of dataset.programs) {
    if (prog.id === "cse-legacy" || !prog.sourceUrl) continue;
    checked++;

    const html = await fetchHtml(prog.sourceUrl);
    if (!html) {
      console.log(`[skip] ${prog.id}: unreachable (${prog.sourceUrl})`);
      continue;
    }
    reachable++;

    const parsedSemesters = parseSemesterRowsFromHtml(html);
    if (!parsedSemesters) {
      console.log(`[keep] ${prog.id}: no standard semester tables parsed (preserving existing)`);
      continue;
    }

    const existingCourseCount = prog.semesters.reduce((sum, s) => sum + s.courses.length, 0);
    const parsedCourseCount = parsedSemesters.reduce((sum, s) => sum + s.courses.length, 0);

    // Lower AND upper sanity bounds prevent partial scrapes or accidental elective-table absorption
    const minSems = Math.max(2, Math.floor(prog.semesters.length * 0.75));
    const maxSems = Math.ceil(prog.semesters.length * 1.25) + 1;
    const minCourses = Math.floor(existingCourseCount * 0.75);
    const maxCourses = Math.ceil(existingCourseCount * 1.35) + 5;

    if (
      parsedSemesters.length < minSems ||
      parsedSemesters.length > maxSems ||
      parsedCourseCount < minCourses ||
      parsedCourseCount > maxCourses
    ) {
      console.log(
        `[guard] ${prog.id}: parsed ${parsedCourseCount} courses across ${parsedSemesters.length} sems vs existing ${existingCourseCount} across ${prog.semesters.length} (keeping existing)`
      );
      continue;
    }

    for (const sem of parsedSemesters) {
      for (const c of sem.courses) {
        const nc = normalizeCode(c.code);
        const nt = c.title.trim().toLowerCase();
        const preserved =
          topicsByProgCode.get(`${prog.id}|${nc}`) ||
          topicsByCode.get(nc) ||
          topicsByTitle.get(nt);
        if (preserved) {
          c.topics = preserved;
        }
      }
    }

    const sig = (sems) =>
      JSON.stringify(
        sems.map((s) => ({
          s: s.semester,
          c: s.courses.map((x) => [normalizeCode(x.code), x.title, x.credits]),
        }))
      );

    if (sig(parsedSemesters) !== sig(prog.semesters)) {
      const missingTopics = parsedSemesters
        .flatMap((s) => s.courses)
        .filter((c) => !Array.isArray(c.topics) || c.topics.length < 3);

      for (const c of missingTopics) {
        c.topics = [
          `Core Foundations of ${c.title}`,
          "Key Theories, Methods & Case Studies",
          "Practical Applications & Problem Solving",
          "Midterm & Final Exam Preparation",
        ];
      }

      prog.semesters = parsedSemesters;
      prog.total_semesters = parsedSemesters.length;
      prog.required_courses = parsedCourseCount;
      updatedPrograms++;
      console.log(`[updated] ${prog.id}: ${parsedCourseCount} courses across ${parsedSemesters.length} semesters`);
    } else {
      console.log(`[unchanged] ${prog.id}`);
    }
  }

  if (checked > 0 && reachable === 0) {
    console.error(
      `[sync-curricula] All ${checked} official seu.edu.bd curriculum URLs were unreachable (likely Cloudflare block).`
    );
    process.exit(1);
  }

  if (updatedPrograms > 0) {
    fs.writeFileSync(DATASET_PATH, JSON.stringify(dataset, null, 2) + "\n", "utf8");
    console.log(
      `Sync complete: checked ${checked} (${reachable} reachable), updated ${updatedPrograms} program(s).`
    );
  } else {
    console.log(
      `Sync complete: checked ${checked} (${reachable} reachable), all curricula already up to date.`
    );
  }
}

main().catch((err) => {
  console.error("Curriculum sync failed:", err);
  process.exit(1);
});
