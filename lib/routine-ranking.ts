/**
 * Preference-aware routine ranking for the Advising Planner.
 *
 * The preference model (time slot, gap, favourite faculty, sort modes) is inspired by
 * SEU Routine Builder (https://seu-routine-builder.ai.studio/). This is an independent
 * implementation with our own scoring weights.
 */
import {
  ParsedCourse,
  ParsedSection,
  generateAllConflictFreeRoutines,
  minutesToClock,
} from "@/lib/routine-parser";

export { minutesToClock };

export const WEEK_DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;

export type TimePreference = "any" | "morning" | "midday" | "afternoon";
export type GapPreference = "any" | "no_long_gap";
export type SortMode = "best" | "smallest_gap" | "finish_early" | "fewest_days";

/** A gap longer than this (minutes) between two classes on the same day is a "long gap". */
export const LONG_GAP_MINUTES = 40;

export interface PlannerPreferences {
  timePreference: TimePreference;
  gapPreference: GapPreference;
  allowedDays: string[];
  /** courseCode -> list of favourite faculty initials */
  favouriteFaculty: Record<string, string[]>;
  sortMode: SortMode;
}

export const DEFAULT_PREFERENCES: PlannerPreferences = {
  timePreference: "any",
  gapPreference: "any",
  allowedDays: [...WEEK_DAYS],
  favouriteFaculty: {},
  sortMode: "best",
};

interface DayMetrics {
  day: string;
  earliestStart: number;
  latestEnd: number;
  classCount: number;
  gapMinutes: number;
  maxGapMinutes: number;
}

interface RoutineMetrics {
  activeDays: string[];
  daily: DayMetrics[];
  totalGapMinutes: number;
  maxGapMinutes: number;
  earliestStart: number | null;
  latestEnd: number | null;
  totalCredits: number;
  classCount: number;
}

export interface RankedRoutine {
  id: string;
  sections: ParsedSection[];
  metrics: RoutineMetrics;
  score: number;
  matchesTime: boolean;
  matchesGap: boolean;
  favouriteHits: number;
}

interface RankResult {
  routines: RankedRoutine[];
  notices: string[];
  unsolvable: string | null;
  totalFound: number;
}

const TIME_WINDOWS: Record<Exclude<TimePreference, "any">, { start: number; end: number; label: string }> = {
  morning: { start: 8 * 60, end: 13 * 60, label: "Morning (08:00–13:00)" },
  midday: { start: 9 * 60 + 50, end: 16 * 60 + 30, label: "Midday (09:50–16:30)" },
  afternoon: { start: 13 * 60, end: 21 * 60 + 30, label: "Afternoon (after 13:00)" },
};

function timePreferenceLabel(pref: TimePreference): string {
  return pref === "any" ? "Any time" : TIME_WINDOWS[pref].label;
}

export function routineId(sections: ParsedSection[]): string {
  return sections
    .map((s) => s.id)
    .sort()
    .join("|");
}

function sectionFitsTime(section: ParsedSection, pref: TimePreference): boolean {
  if (pref === "any") return true;
  const w = TIME_WINDOWS[pref];
  return section.slots.every((s) => s.startMin >= w.start && s.endMin <= w.end);
}

export function computeMetrics(sections: ParsedSection[]): RoutineMetrics {
  const byDay = new Map<string, { start: number; end: number }[]>();
  for (const sec of sections) {
    for (const slot of sec.slots) {
      const dayKey = slot.day.toUpperCase();
      const list = byDay.get(dayKey) ?? [];
      list.push({ start: slot.startMin, end: slot.endMin });
      byDay.set(dayKey, list);
    }
  }

  const daily: DayMetrics[] = [];
  for (const day of WEEK_DAYS) {
    const list = byDay.get(day);
    if (!list || list.length === 0) continue;
    const sorted = [...list].sort((a, b) => a.start - b.start);
    let gap = 0;
    let maxGap = 0;
    let latest = sorted[0].end;
    for (let i = 1; i < sorted.length; i++) {
      const g = Math.max(0, sorted[i].start - latest);
      gap += g;
      maxGap = Math.max(maxGap, g);
      latest = Math.max(latest, sorted[i].end);
    }
    daily.push({
      day,
      earliestStart: sorted[0].start,
      latestEnd: latest,
      classCount: sorted.length,
      gapMinutes: gap,
      maxGapMinutes: maxGap,
    });
  }

  return {
    activeDays: daily.map((d) => d.day),
    daily,
    totalGapMinutes: daily.reduce((a, d) => a + d.gapMinutes, 0),
    maxGapMinutes: daily.reduce((a, d) => Math.max(a, d.maxGapMinutes), 0),
    earliestStart: daily.length ? Math.min(...daily.map((d) => d.earliestStart)) : null,
    latestEnd: daily.length ? Math.max(...daily.map((d) => d.latestEnd)) : null,
    totalCredits: Number(sections.reduce((a, s) => a + (s.credits ?? 3), 0).toFixed(2)),
    classCount: daily.reduce((a, d) => a + d.classCount, 0),
  };
}

function countFavouriteHits(sections: ParsedSection[], favs: Record<string, string[]>): number {
  return sections.filter((s) => favs[s.courseCode]?.includes(s.facultyInitials)).length;
}

/** Higher is better. Weights are deliberately simple and documented. */
function scoreRoutine(sections: ParsedSection[], prefs: PlannerPreferences, metrics = computeMetrics(sections)): number {
  let score = 1000;
  const inWindow = sections.filter((s) => sectionFitsTime(s, prefs.timePreference)).length;
  if (prefs.timePreference !== "any") {
    score += inWindow * 40;
    if (inWindow === sections.length) score += 300;
  }
  if (metrics.maxGapMinutes <= LONG_GAP_MINUTES) score += prefs.gapPreference === "no_long_gap" ? 200 : 60;
  score -= metrics.totalGapMinutes * 0.5; // idle time on campus
  score -= metrics.maxGapMinutes * 0.3; // one very long break
  score -= metrics.activeDays.length * 25; // fewer campus days is nicer
  for (const d of metrics.daily) score -= Math.max(0, d.latestEnd - 17 * 60) * 0.2; // late evenings
  score += countFavouriteHits(sections, prefs.favouriteFaculty) * 60;
  return Math.round(score * 10) / 10;
}

function compareBy(mode: SortMode) {
  return (a: RankedRoutine, b: RankedRoutine): number => {
    const tie = b.score - a.score || a.metrics.totalGapMinutes - b.metrics.totalGapMinutes;
    switch (mode) {
      case "smallest_gap":
        return a.metrics.totalGapMinutes - b.metrics.totalGapMinutes || tie;
      case "finish_early":
        return (
          (a.metrics.latestEnd ?? Number.POSITIVE_INFINITY) -
            (b.metrics.latestEnd ?? Number.POSITIVE_INFINITY) || tie
        );
      case "fewest_days":
        return a.metrics.activeDays.length - b.metrics.activeDays.length || tie;
      default:
        return tie;
    }
  };
}

interface RankOptions {
  lockedSectionIds?: Set<string>;
  maxGenerate?: number;
  keep?: number;
}

/**
 * Filters by allowed days, favourite faculty and locks, generates conflict-free
 * combinations and ranks them by preference. Falls back gracefully with notices
 * instead of failing when a soft preference cannot be met.
 */
export function rankRoutines(courses: ParsedCourse[], prefs: PlannerPreferences, opts: RankOptions = {}): RankResult {
  const { lockedSectionIds = new Set<string>(), maxGenerate = 2000, keep = 200 } = opts;
  const notices: string[] = [];
  const empty = (unsolvable: string | null): RankResult => ({ routines: [], notices, unsolvable, totalFound: 0 });
  if (courses.length === 0) return empty(null);

  const allowed = new Set(prefs.allowedDays.map((d) => d.toUpperCase()));

  // Hard constraints: allowed days + locks.
  const dayFiltered: ParsedCourse[] = [];
  for (const course of courses) {
    const locked = course.sections.find((s) => lockedSectionIds.has(s.id));
    if (locked) {
      const bad = locked.slots.filter((s) => !allowed.has(s.day.toUpperCase())).map((s) => s.day.toUpperCase());
      if (bad.length > 0) {
        return empty(`Locked section ${locked.id} meets on ${[...new Set(bad)].join(", ")}, which you excluded.`);
      }
      dayFiltered.push({ ...course, sections: [{ ...locked, isLocked: true }] });
      continue;
    }
    const sections = course.sections
      .filter((s) => s.slots.every((sl) => allowed.has(sl.day.toUpperCase())))
      .map((s) => ({ ...s, isLocked: false }));
    if (sections.length === 0) return empty(`${course.courseCode} has no section on your selected days.`);
    dayFiltered.push({ ...course, sections });
  }

  // Soft constraint: favourite faculty.
  const hasFavs = dayFiltered.some((c) => (prefs.favouriteFaculty[c.courseCode]?.length ?? 0) > 0);
  const favPrioritizedDayFiltered: ParsedCourse[] = hasFavs
    ? dayFiltered.map((c) => {
        const favs = prefs.favouriteFaculty[c.courseCode];
        if (!favs?.length || c.sections.some((s) => s.isLocked)) return c;
        const sorted = [...c.sections].sort((a, b) => {
          const aFav = favs.includes(a.facultyInitials) ? 0 : 1;
          const bFav = favs.includes(b.facultyInitials) ? 0 : 1;
          return aFav - bFav;
        });
        return { ...c, sections: sorted };
      })
    : dayFiltered;

  let pool = dayFiltered;
  if (hasFavs) {
    pool = dayFiltered.map((c) => {
      const favs = prefs.favouriteFaculty[c.courseCode];
      if (!favs?.length || c.sections.some((s) => s.isLocked)) return c;
      const preferred = c.sections.filter((s) => favs.includes(s.facultyInitials));
      return preferred.length ? { ...c, sections: preferred } : c;
    });
  }

  const generateWithTimePreference = (sourceCourses: ParsedCourse[]): ParsedSection[][] => {
    if (prefs.timePreference !== "any") {
      const timePool = sourceCourses.map((c) => {
        if (c.sections.some((s) => s.isLocked)) return c;
        const matching = c.sections.filter((s) => sectionFitsTime(s, prefs.timePreference));
        return matching.length ? { ...c, sections: matching } : c;
      });
      const allCoursesHaveTimeMatch = timePool.every((c) =>
        c.sections.some((s) => sectionFitsTime(s, prefs.timePreference))
      );
      if (allCoursesHaveTimeMatch) {
        const timeCombos = generateAllConflictFreeRoutines(timePool, maxGenerate);
        if (timeCombos.length > 0) return timeCombos;
      }
    }
    return generateAllConflictFreeRoutines(sourceCourses, maxGenerate);
  };

  const toRanked = (rawCombos: ParsedSection[][]): RankedRoutine[] =>
    rawCombos.map((sections) => {
      const metrics = computeMetrics(sections);
      return {
        id: routineId(sections),
        sections,
        metrics,
        score: scoreRoutine(sections, prefs, metrics),
        matchesTime: sections.every((s) => sectionFitsTime(s, prefs.timePreference)),
        matchesGap: metrics.maxGapMinutes <= LONG_GAP_MINUTES,
        favouriteHits: countFavouriteHits(sections, prefs.favouriteFaculty),
      };
    });

  let combos = generateWithTimePreference(pool);
  let fellBackFromFavs = false;
  if (combos.length === 0 && hasFavs) {
    fellBackFromFavs = true;
    notices.push("Your favourite faculty can't all fit together, so other faculty are included.");
    combos = generateWithTimePreference(favPrioritizedDayFiltered);
  }
  if (combos.length === 0) {
    return empty("No conflict-free combination exists. Try allowing more days or unlocking a section.");
  }

  let ranked: RankedRoutine[] = toRanked(combos);

  // Don't starve valid time-window or gap-free routines when favourite faculty conflicts with them
  if (hasFavs && !fellBackFromFavs) {
    const needsTime = prefs.timePreference !== "any" && !ranked.some((r) => r.matchesTime);
    const timeSlice =
      prefs.timePreference !== "any" && ranked.some((r) => r.matchesTime)
        ? ranked.filter((r) => r.matchesTime)
        : ranked;
    const needsGap =
      prefs.gapPreference === "no_long_gap" && !timeSlice.some((r) => r.matchesGap);

    if (needsTime || needsGap) {
      const broaderRanked = toRanked(generateWithTimePreference(favPrioritizedDayFiltered));
      const broaderHasTime =
        prefs.timePreference === "any" || broaderRanked.some((r) => r.matchesTime);
      const broaderTimeSlice =
        prefs.timePreference !== "any" && broaderRanked.some((r) => r.matchesTime)
          ? broaderRanked.filter((r) => r.matchesTime)
          : broaderRanked;
      const broaderHasGap =
        prefs.gapPreference !== "no_long_gap" ||
        broaderTimeSlice.some((r) => r.matchesGap);

      if ((needsTime && broaderHasTime) || (needsGap && broaderHasGap)) {
        notices.push(
          "Your favourite faculty conflicted with your time or gap preferences, so other faculty are included."
        );
        ranked = broaderRanked;
      }
    }
  }

  if (prefs.timePreference !== "any") {
    const exact = ranked.filter((r) => r.matchesTime);
    if (exact.length) ranked = exact;
    else notices.push(`No routine fits fully in ${timePreferenceLabel(prefs.timePreference)}. Showing the closest matches.`);
  }
  let sortMode = prefs.sortMode;
  if (prefs.gapPreference === "no_long_gap") {
    const exact = ranked.filter((r) => r.matchesGap);
    if (exact.length) ranked = exact;
    else {
      notices.push(`Every routine has a gap longer than ${LONG_GAP_MINUTES} minutes. Showing the smallest gaps first.`);
      if (sortMode === "best") sortMode = "smallest_gap";
    }
  }

  ranked.sort(compareBy(sortMode));
  return { routines: ranked.slice(0, keep), notices, unsolvable: null, totalFound: ranked.length };
}
