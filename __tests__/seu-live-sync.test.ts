import { describe, it, expect } from "vitest";
import {
  FALLBACK_OFFICIAL_TUITION,
  extractCalendarModules,
  extractNoticesFromProps,
  extractTuitionFromProps,
  getCurrentSeuSemester,
  parseBdtNumber,
  parseInertiaDataPage,
  parseOfficialCalendarIsoDate,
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

  it("extracts official SEU notices & events sorted newest-first", () => {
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
                  created_at: "2026-11-29T09:54:12.000000Z",
                  excerpt: "Pay 2nd installment on time.",
                },
                {
                  id: 102,
                  title: "SEU 9th Convocation",
                  slug: "seu-9th-convocation",
                  category: { name: "News & Events" },
                  created_at: "2026-12-11T16:38:48.000000Z",
                  excerpt: null,
                },
              ],
            },
          },
        },
      ],
    };

    const items = extractNoticesFromProps(props);
    expect(items).toHaveLength(2);
    expect(items[0].slug).toBe("seu-9th-convocation");
    expect(items[0].category).toBe("News & Events");
    expect(items[0].url).toBe("https://seu.edu.bd/seu-9th-convocation");
    expect(items[1].category).toBe("Notice");
  });

  it("parses official SEU academic calendar dates and modules", () => {
    expect(parseOfficialCalendarIsoDate("May 11 - 14", 2026)).toBe("2026-05-11");
    expect(parseOfficialCalendarIsoDate("16 Dec 2026", 2026)).toBe("2026-12-16");
    expect(parseOfficialCalendarIsoDate("TBA", 2026)).toBeNull();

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

    expect(items).toHaveLength(2);
    expect(items[0].isoDate).toBe("2026-05-11");
    expect(items[0].semester).toBe("Summer");
    expect(items[1].category).toBe("Payment");
    expect(items[1].critical).toBe(true);
  });

  it("extracts official tuition programs and merit waiver slabs from static HTML tables", () => {
    const tuitionProps = {
      sections: [
        {
          contents: {
            static_contents: JSON.stringify({
              content: {
                content: `<h3>School of Engineering (SE)</h3><table><tr><th>Program Name & Duration</th><th>Total Credits Required</th><th>Tuition Per Credit (Tk)</th><th>Total Tuition (Tk)</th><th>Student Activity Fee</th><th>Laboratory Fee</th><th>Non Credit</th><th>Approximate Total Cost (Tk)</th></tr><tr><td>B.Sc. in Computer Science & Engineering (4 Years)</td><td>141</td><td>5,500</td><td>7,75,500</td><td>25,000</td><td>42,000</td><td>N/A</td><td>8,42,500</td></tr></table>`,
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
                content: `<h3>Scholarship Based on Semester Results</h3><table><tr><th>GPA Range</th><th>Waiver</th><th>Minimum Credit Load</th></tr><tr><td>4.00</td><td>40%</td><td>Min 12 credits</td></tr></table>`,
              },
            }),
          },
        },
      ],
    };

    const parsed = extractTuitionFromProps(tuitionProps, waiverProps);
    expect(parsed.programs).toHaveLength(1);
    expect(parsed.programs[0].shortLabel).toBe("CSE");
    expect(parsed.programs[0].perCreditFee).toBe(5500);
    expect(parsed.programs[0].totalCredits).toBe(141);
    expect(parsed.waiverSlabs).toHaveLength(1);
    expect(parsed.waiverSlabs[0].waiver).toBe("40%");
    expect(FALLBACK_OFFICIAL_TUITION.programs.length).toBeGreaterThanOrEqual(15);
  });
});
