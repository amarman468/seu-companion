import { describe, it, expect } from "vitest";
import {
  FALLBACK_OFFICIAL_TUITION,
  classifyCalendarEvent,
  extractCalendarModules,
  extractNoticesFromProps,
  extractTuitionFromProps,
  getCurrentSeuSemester,
  parseBdtNumber,
  parseInertiaDataPage,
  parseOfficialCalendarDateRange,
  parseOfficialCalendarIsoDate,
  pickFreshestSnapshot,
} from "@/lib/seu-live-sync";

describe("SEU Live Official Sync Parsers", () => {
  it("computes the current SEU semester from Asia/Dhaka date", () => {
    expect(getCurrentSeuSemester(new Date("2026-02-15T06:00:00Z"))).toBe("Spring 2026");
    expect(getCurrentSeuSemester(new Date("2026-06-10T06:00:00Z"))).toBe("Summer 2026");
    expect(getCurrentSeuSemester(new Date("2026-11-20T06:00:00Z"))).toBe("Fall 2026");
  });

  it("parses BDT currency numbers with Indian/BD comma grouping", () => {
    expect(parseBdtNumber("7,75,500")).toBe(775500);
    expect(parseBdtNumber("5,500 Tk")).toBe(5500);
    expect(parseBdtNumber("N/A")).toBe(0);
  });

  it("parses Inertia data-page JSON cleanly", () => {
    const html = `<div id="app" data-page="{&quot;props&quot;:{&quot;sections&quot;:[]}}"></div>`;
    expect(parseInertiaDataPage(html)).toEqual({ props: { sections: [] } });
    expect(parseInertiaDataPage("<html>no inertia</html>")).toBeNull();
  });

  it("extracts official SEU notices & events with Dhaka timestamps and same-day tie-breaking", () => {
    const props = {
      sections: [
        {
          section_name: "notice_and_events_style_1",
          contents: {
            module_contents: {
              posts: [
                {
                  id: 101,
                  title: "Mid-Term Exam Payment Deadline",
                  slug: "midterm-payment-fall-2026",
                  category: { name: "Notice" },
                  published_at: "2026-11-29 00:00:00",
                  created_at: "2026-11-29T09:54:12.000000Z",
                  excerpt: "Pay 2nd installment on time.",
                },
                {
                  id: 102,
                  title: "SEU 9th Convocation",
                  slug: "seu-9th-convocation",
                  category: { name: "News & Events" },
                  published_at: "2026-12-15 00:00:00",
                  created_at: "2026-12-15T05:10:00.000000Z",
                  excerpt: null,
                },
                {
                  id: 103,
                  title: "Afternoon Urgent Notice (Same Day Newer)",
                  slug: "afternoon-urgent-notice",
                  category: { name: "Notice" },
                  published_at: "2026-12-15 00:00:00",
                  created_at: "2026-12-15T11:30:00.000000Z",
                  excerpt: "Published later the same day.",
                },
                {
                  id: 104,
                  title: "Unsafe Slug",
                  slug: "javascript:alert(1)",
                  category: { name: "Notice" },
                  published_at: "2026-12-15 00:00:00",
                  created_at: "2026-12-15T12:00:00.000000Z",
                },
              ],
            },
          },
        },
      ],
    };

    const items = extractNoticesFromProps(props);
    expect(items).toHaveLength(3);
    expect(items[0].slug).toBe("afternoon-urgent-notice");
    expect(items[0].publishedAt).toBe("2026-12-15T00:00:00.000Z");
    expect(items[1].slug).toBe("seu-9th-convocation");
    expect(items[1].category).toBe("News & Events");
    expect(items[1].url).toBe("https://seu.edu.bd/seu-9th-convocation");
    expect(items[2].category).toBe("Notice");
  });

  it("parses official SEU academic calendar dates, multi-day ranges, rollover, classification, and chronological sorting", () => {
    expect(parseOfficialCalendarIsoDate("May 11 - 14", 2026)).toBe("2026-05-11");
    expect(parseOfficialCalendarIsoDate("11 - 14 May 2026", 2026)).toBe("2026-05-11");
    expect(parseOfficialCalendarIsoDate("May 11 - 14, 2026", 2026)).toBe("2026-05-11");
    expect(parseOfficialCalendarIsoDate("16 Dec. 2026", 2026)).toBe("2026-12-16");
    expect(parseOfficialCalendarIsoDate("2026-09-12", 2026)).toBe("2026-09-12");
    expect(parseOfficialCalendarIsoDate("Feb 30, 2026", 2026)).toBeNull();
    expect(parseOfficialCalendarIsoDate("Jan 05", 2026, "Fall")).toBe("2027-01-05");
    expect(parseOfficialCalendarIsoDate("TBA", 2026)).toBeNull();

    // Multi-day ranges & Spring/Fall year rollovers matching live seu.edu.bd tables
    expect(parseOfficialCalendarDateRange("Dec 28 - 31", 2026, "Spring")).toEqual({
      isoDate: "2025-12-28",
      isoEndDate: "2025-12-31",
    });
    expect(parseOfficialCalendarDateRange("Dec 07 - 19", 2026, "Fall")).toEqual({
      isoDate: "2026-12-07",
      isoEndDate: "2026-12-19",
    });
    expect(parseOfficialCalendarDateRange("Oct 25 - Nov 07", 2026, "Fall")).toEqual({
      isoDate: "2026-10-25",
      isoEndDate: "2026-11-07",
    });
    expect(parseOfficialCalendarDateRange("May 22 - June 01", 2026, "Summer")).toEqual({
      isoDate: "2026-05-22",
      isoEndDate: "2026-06-01",
    });
    expect(parseOfficialCalendarDateRange("July 19 - August 1", 2026, "Summer")).toEqual({
      isoDate: "2026-07-19",
      isoEndDate: "2026-08-01",
    });
    expect(parseOfficialCalendarDateRange("Jan 04 - 09 , 2027", 2026, "Fall")).toEqual({
      isoDate: "2027-01-04",
      isoEndDate: "2027-01-09",
    });
    expect(parseOfficialCalendarDateRange("Jan 10 - 27", 2026, "Fall")).toEqual({
      isoDate: "2027-01-10",
      isoEndDate: "2027-01-27",
    });
    expect(parseOfficialCalendarDateRange("Oct 20 -21", 2026, "Fall")).toEqual({
      isoDate: "2026-10-20",
      isoEndDate: "2026-10-21",
    });
    expect(parseOfficialCalendarDateRange("May 30 - 3 Jun 2026", 2026, "Summer")).toEqual({
      isoDate: "2026-05-30",
      isoEndDate: "2026-06-03",
    });
    expect(parseOfficialCalendarDateRange("Dec 28 - Jan 02", 2026, "Spring")).toEqual({
      isoDate: "2025-12-28",
      isoEndDate: "2026-01-02",
    });
    expect(parseOfficialCalendarDateRange("Dec 28 - Jan 02, 2026", 2026, "Spring")).toEqual({
      isoDate: "2025-12-28",
      isoEndDate: "2026-01-02",
    });

    // Real SEU event title classification edge cases
    expect(
      classifyCalendarEvent("July Mass Upraising Day/July Gono-obbhutthan Dibos")
    ).toEqual({ category: "Holiday", critical: false });
    expect(
      classifyCalendarEvent("Last date of withdrawal with ' W ' Grade")
    ).toEqual({ category: "Academic", critical: true });
    expect(classifyCalendarEvent("Last date for Course ADD/DROP")).toEqual({
      category: "Academic",
      critical: true,
    });
    expect(classifyCalendarEvent("Student Attendance Disabling")).toEqual({
      category: "Academic",
      critical: true,
    });
    expect(classifyCalendarEvent("Last of grade submission")).toEqual({
      category: "Exam",
      critical: false,
    });
    expect(classifyCalendarEvent("Orientation of newly admitted students")).toEqual({
      category: "Academic",
      critical: false,
    });

    // Out-of-order CMS modules (Summer before Spring before Fall) sort chronologically
    const items = extractCalendarModules(
      {
        sections: [
          {
            contents: {
              module_contents: {
                modules: [
                  {
                    id: 334,
                    name: "Summer - 2026",
                    module_items: [
                      {
                        id: 1,
                        order: 1,
                        status: "active",
                        content: ["May 11 - 14", "Pre-registration for Summer 2026"],
                      },
                      {
                        id: 2,
                        order: 2,
                        status: "active",
                        content: ["Jul 15", "Last Date of 2nd Installment Payment"],
                      },
                      {
                        id: 3,
                        order: 3,
                        status: "active",
                        content: ["May 20", "Last Day to Add/Drop/Withdrawal without W"],
                      },
                    ],
                  },
                  {
                    id: 308,
                    name: "Spring - 2026",
                    module_items: [
                      {
                        id: 10,
                        order: 1,
                        status: "active",
                        content: ["Dec 28 - 31", "Pre-registration for Spring 2026 (From Fall 2025)"],
                      },
                    ],
                  },
                  {
                    id: 335,
                    name: "Fall - 2026",
                    module_items: [
                      {
                        id: 20,
                        order: 1,
                        status: "active",
                        content: ["Dec 07 - 19", "Midterm Examination (13 Days)"],
                      },
                      {
                        id: 21,
                        order: 2,
                        status: "active",
                        content: ["Dec 16", "Victory Day"],
                      },
                    ],
                  },
                ],
              },
            },
          },
        ],
      },
      "Trimester",
      2026
    );

    expect(items).toHaveLength(6);
    expect(items.map((x) => x.isoDate)).toEqual([
      "2025-12-28",
      "2026-05-11",
      "2026-05-20",
      "2026-07-15",
      "2026-12-07",
      "2026-12-16",
    ]);
    expect(items[0].isoEndDate).toBe("2025-12-31");
    expect(items[0].semester).toBe("Spring");
    expect(items[1].isoEndDate).toBe("2026-05-14");
    expect(items[2].category).toBe("Academic");
    expect(items[2].critical).toBe(true);
    expect(items[3].category).toBe("Payment");
    expect(items[3].critical).toBe(true);
    expect(items[4].isoEndDate).toBe("2026-12-19");
    expect(items[4].category).toBe("Exam");
    expect(items[5].category).toBe("Holiday");
  });

  it("extracts official tuition programs, preserves entity math, and assigns distinct MBA IDs", () => {
    const tuitionProps = {
      sections: [
        {
          contents: {
            static_contents: JSON.stringify({
              content: {
                content: `<h3>School of Engineering (SE)</h3><table><tr><th>Program Name & Duration</th><th>Total Credits Required</th><th>Tuition Per Credit (Tk)</th><th>Total Tuition (Tk)</th><th>Student Activity Fee</th><th>Laboratory Fee</th><th>Non Credit</th><th>Approximate Total Cost (Tk)</th></tr><tr><td>B.Sc. in Computer Science & Engineering (4 Years)</td><td>141</td><td>5,500</td><td>7,75,500</td><td>25,000</td><td>42,000</td><td>N/A</td><td>8,42,500</td></tr></table><h3>Southeast Business School</h3><table><tr><th>Program Name</th><th>Credits</th><th>Per Credit</th><th>Total Tuition</th><th>Activity Fee</th><th>Lab</th><th>Non Credit</th><th>Approx Total</th></tr><tr><td>MBA (Regular)</td><td>60</td><td>4,500</td><td>2,70,000</td><td>10,000</td><td>0</td><td>N/A</td><td>2,80,000</td></tr><tr><td>MBA (Friday)</td><td>48</td><td>4,500</td><td>2,16,000</td><td>10,000</td><td>0</td><td>N/A</td><td>2,26,000</td></tr></table>`,
              },
            }),
          },
        },
      ],
    };

    const waiverProps = {
      sections: [
        {
          contents: {
            static_contents: JSON.stringify({
              content: {
                content: `<h3>Scholarship Based on Semester Results</h3><table><tr><th>GPA Range</th><th>Waiver</th><th>Minimum Credit Load</th></tr><tr><td>4.00 (Marks &gt;= 80% &amp; &lt; 100%)</td><td>40%</td><td>Min 12 credits</td></tr></table>`,
              },
            }),
          },
        },
      ],
    };

    const parsed = extractTuitionFromProps(tuitionProps, waiverProps);
    expect(parsed.programs).toHaveLength(3);
    expect(parsed.programs[0].shortLabel).toBe("CSE");
    expect(parsed.programs[0].perCreditFee).toBe(5500);
    expect(parsed.programs[0].totalCredits).toBe(141);
    const mbaIds = parsed.programs.filter((p) => p.id.startsWith("mba")).map((p) => p.id);
    expect(new Set(mbaIds).size).toBe(2);
    expect(parsed.waiverSlabs).toHaveLength(1);
    expect(parsed.waiverSlabs[0].waiver).toBe("40%");
    expect(parsed.waiverSlabs[0].criteria).toContain("< 100%");

    const fallbackIds = new Set(FALLBACK_OFFICIAL_TUITION.programs.map((p) => p.id));
    expect(fallbackIds.has("arc")).toBe(true);
    expect(fallbackIds.has("mba-friday")).toBe(true);
    expect(fallbackIds.has("ma-eng")).toBe(true);
    expect(fallbackIds.has("ma-ban")).toBe(true);
    expect(FALLBACK_OFFICIAL_TUITION.programs.find((p) => p.id === "eee")?.totalCredits).toBe(142);
  });

  it("picks the freshest valid snapshot between database and bundled fallback", () => {
    const older = { syncedAt: "2026-12-10T00:00:00.000Z", items: ["a"] };
    const newer = { syncedAt: "2026-12-15T12:00:00.000Z", items: ["b"] };
    const empty = { syncedAt: "2026-12-20T00:00:00.000Z", items: [] as string[] };
    const isValid = (v: { items: string[] }) => v.items.length > 0;

    // DB newer than bundled -> picks database
    const resDb = pickFreshestSnapshot(
      { payload: newer, syncedAt: newer.syncedAt },
      older,
      isValid
    );
    expect(resDb?.dataSource).toBe("database");
    expect(resDb?.items).toEqual(["b"]);
    expect(resDb?.isLive).toBe(false);

    // Bundled newer than DB -> picks snapshot
    const resBundled = pickFreshestSnapshot(
      { payload: older, syncedAt: older.syncedAt },
      newer,
      isValid
    );
    expect(resBundled?.dataSource).toBe("snapshot");
    expect(resBundled?.items).toEqual(["b"]);

    // Newer but invalid (empty) DB row -> falls back to valid bundled snapshot
    const resSkipInvalid = pickFreshestSnapshot(
      { payload: empty, syncedAt: empty.syncedAt },
      older,
      isValid
    );
    expect(resSkipInvalid?.dataSource).toBe("snapshot");
    expect(resSkipInvalid?.items).toEqual(["a"]);

    // Both invalid -> null
    expect(pickFreshestSnapshot(null, empty, isValid)).toBeNull();
  });
});
