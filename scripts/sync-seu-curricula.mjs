/**
 * Automated weekly sync script for Southeast University (seu.edu.bd) curricula.
 *
 * Fetches every official program curriculum page from seu.edu.bd, parses any updated
 * semester course tables & elective tracks, preserves all curated `topics[]`,
 * and writes `records/seu-programs-curriculum.json` only when changes are detected.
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
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#x27;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

function stripTags(raw) {
  return unescapeHtml(raw)
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeCode(code) {
  return String(code || "").replace(/\s+/g, "").toUpperCase();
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
  const m = html.match(/data-page="([^"]+)"/);
  if (!m) return null;

  let page;
  try {
    page = JSON.parse(
      m[1].replace(/&quot;/g, '"').replace(/&#039;|&#x27;/g, "'").replace(/&amp;/g, "&")
    );
  } catch {
    return null;
  }

  const sections = page?.props?.sections || [];
  const semesters = [];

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
    const unescaped = unescapeHtml(contentRaw);

    // Look for "Semester N" headings paired with a course table
    const tableBlocks = [...unescaped.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)];
    for (const tb of tableBlocks) {
      const tableHtml = tb[1];
      const rows = [...tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)]
        .map((r) =>
          [...r[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => stripTags(c[1]))
        )
        .filter((r) => r.length >= 4);

      if (rows.length < 2) continue;
      const header = rows[0].join(" ").toLowerCase();
      if (!header.includes("course code") && !header.includes("code")) continue;
      if (!header.includes("credit")) continue;

      // Determine semester number from preceding heading text if available
      const before = unescaped.slice(Math.max(0, tb.index - 400), tb.index);
      const semMatch = before.match(/semester\s*[-:#]?\s*(\d{1,2})/i);
      const semNum = semMatch ? Number(semMatch[1]) : semesters.length + 1;

      const courses = [];
      for (const row of rows.slice(1)) {
        const code = row[0]?.trim();
        const title = row[1]?.trim();
        if (!code || !title || /^total/i.test(code) || /^total/i.test(title)) continue;
        const creditCell = row.find((cell) => /^\d+(?:\.\d+)?$/.test(cell.trim()));
        const credits = creditCell ? Number.parseFloat(creditCell) : 3;
        const category = row.length >= 6 ? row[2] || "Core" : "Core";
        const prototype = row.length >= 6 ? row[3] || "Theory" : "Theory";
        const prerequisite = row.length >= 6 ? row[5] || "Nil" : row[row.length - 1] || "Nil";

        courses.push({
          code,
          title,
          category,
          prototype,
          credits: Number.isFinite(credits) ? credits : 3,
          prerequisite: prerequisite || "Nil",
        });
      }

      if (courses.length > 0) {
        const totalCredits = Number(
          courses.reduce((sum, c) => sum + c.credits, 0).toFixed(2)
        );
        semesters.push({ semester: semNum, total_credits: totalCredits, courses });
      }
    }
  }

  return semesters.length > 0 ? semesters : null;
}

async function main() {
  const originalRaw = fs.readFileSync(DATASET_PATH, "utf8");
  const dataset = JSON.parse(originalRaw);

  // Build topic preservation maps so curated syllabus topics are never lost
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
  let updatedPrograms = 0;

  for (const prog of dataset.programs) {
    if (prog.id === "cse-legacy" || !prog.sourceUrl) continue;
    checked++;

    const html = await fetchHtml(prog.sourceUrl);
    if (!html) {
      console.log(`[skip] ${prog.id}: unreachable (${prog.sourceUrl})`);
      continue;
    }

    const parsedSemesters = parseSemesterRowsFromHtml(html);
    if (!parsedSemesters) {
      console.log(`[keep] ${prog.id}: no standard semester tables parsed (preserving existing)`);
      continue;
    }

    const existingCourseCount = prog.semesters.reduce((sum, s) => sum + s.courses.length, 0);
    const parsedCourseCount = parsedSemesters.reduce((sum, s) => sum + s.courses.length, 0);

    // Safety guard: never replace a full curriculum with a partial/broken scrape (< 70% of known courses)
    if (parsedSemesters.length < Math.max(2, Math.floor(prog.semesters.length * 0.7)) || parsedCourseCount < Math.floor(existingCourseCount * 0.7)) {
      console.log(
        `[guard] ${prog.id}: parsed ${parsedCourseCount} courses across ${parsedSemesters.length} sems vs existing ${existingCourseCount} across ${prog.semesters.length} (keeping existing)`
      );
      continue;
    }

    // Re-attach preserved syllabus topics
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

    // Only replace if semester course codes/titles actually differ from existing
    const sig = (sems) =>
      JSON.stringify(
        sems.map((s) => ({
          s: s.semester,
          c: s.courses.map((x) => [normalizeCode(x.code), x.title, x.credits]),
        }))
      );

    if (sig(parsedSemesters) !== sig(prog.semesters)) {
      // Ensure every updated course still has at least 3 topics before saving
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
      updatedPrograms++;
      console.log(`[updated] ${prog.id}: ${parsedCourseCount} courses across ${parsedSemesters.length} semesters`);
    } else {
      console.log(`[unchanged] ${prog.id}`);
    }
  }

  if (updatedPrograms > 0) {
    fs.writeFileSync(DATASET_PATH, JSON.stringify(dataset, null, 2) + "\n", "utf8");
    console.log(`Sync complete: checked ${checked}, updated ${updatedPrograms} program(s).`);
  } else {
    console.log(`Sync complete: checked ${checked}, all curricula already up to date.`);
  }
}

main().catch((err) => {
  console.error("Curriculum sync failed:", err);
  process.exit(1);
});
