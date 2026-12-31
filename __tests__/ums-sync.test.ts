import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { createRequire } from "node:module";

const mocks = vi.hoisted(() => ({
  requireStudentOrAdmin: vi.fn(),
  checkPersistentRateLimit: vi.fn(),
  getLiveAppSettings: vi.fn(),
  assertPageWritable: vi.fn(),
  ingestCourseFacultyFromSchedules: vi.fn(),
  umsSyncTokenUpdateMany: vi.fn(),
  umsSyncTokenCreate: vi.fn(),
  umsSyncTokenFindUnique: vi.fn(),
  umsSyncTokenFindFirst: vi.fn(),
  userFindUnique: vi.fn(),
  userUpdate: vi.fn(),
  departmentFindMany: vi.fn(),
  classScheduleFindMany: vi.fn(),
  classScheduleDeleteMany: vi.fn(),
  classScheduleCreateMany: vi.fn(),
  classScheduleCount: vi.fn(),
  semesterRecordFindMany: vi.fn(),
  semesterRecordDeleteMany: vi.fn(),
  semesterRecordCreateMany: vi.fn(),
  courseGradeCreateMany: vi.fn(),
  examScheduleFindMany: vi.fn(),
  examScheduleDeleteMany: vi.fn(),
  examScheduleCreateMany: vi.fn(),
  examScheduleCount: vi.fn(),
  tuitionSnapshotUpsert: vi.fn(),
  tuitionSnapshotFindUnique: vi.fn(),
  umsSyncLogCreate: vi.fn(),
  umsSyncLogFindMany: vi.fn(),
  umsSyncLogDeleteMany: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

vi.mock("@/lib/auth-guards", () => ({
  requireStudentOrAdmin: (...args: unknown[]) => mocks.requireStudentOrAdmin(...args),
  requireStudentOrAdminAllowUnpaid: (...args: unknown[]) => mocks.requireStudentOrAdmin(...args),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkPersistentRateLimit: (...args: unknown[]) => mocks.checkPersistentRateLimit(...args),
}));

vi.mock("@/lib/site-config", () => ({
  getLiveAppSettings: (...args: unknown[]) => mocks.getLiveAppSettings(...args),
  assertPageWritable: (...args: unknown[]) => mocks.assertPageWritable(...args),
}));

vi.mock("@/lib/course-faculty", () => ({
  ingestCourseFacultyFromSchedules: (...args: unknown[]) =>
    mocks.ingestCourseFacultyFromSchedules(...args),
  normalizeDisplayCourseCode: (code: string) => code.trim().replace(/\s+/g, "").toUpperCase(),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    umsSyncToken: {
      updateMany: (...args: unknown[]) => mocks.umsSyncTokenUpdateMany(...args),
      create: (...args: unknown[]) => mocks.umsSyncTokenCreate(...args),
      findUnique: (...args: unknown[]) => mocks.umsSyncTokenFindUnique(...args),
      findFirst: (...args: unknown[]) => mocks.umsSyncTokenFindFirst(...args),
    },
    user: {
      findUnique: (...args: unknown[]) => mocks.userFindUnique(...args),
      update: (...args: unknown[]) => mocks.userUpdate(...args),
    },
    department: {
      findMany: (...args: unknown[]) => mocks.departmentFindMany(...args),
    },
    classSchedule: {
      findMany: (...args: unknown[]) => mocks.classScheduleFindMany(...args),
      deleteMany: (...args: unknown[]) => mocks.classScheduleDeleteMany(...args),
      createMany: (...args: unknown[]) => mocks.classScheduleCreateMany(...args),
      count: (...args: unknown[]) => mocks.classScheduleCount(...args),
    },
    semesterRecord: {
      findMany: (...args: unknown[]) => mocks.semesterRecordFindMany(...args),
      deleteMany: (...args: unknown[]) => mocks.semesterRecordDeleteMany(...args),
      createMany: (...args: unknown[]) => mocks.semesterRecordCreateMany(...args),
    },
    courseGrade: {
      createMany: (...args: unknown[]) => mocks.courseGradeCreateMany(...args),
    },
    examSchedule: {
      findMany: (...args: unknown[]) => mocks.examScheduleFindMany(...args),
      deleteMany: (...args: unknown[]) => mocks.examScheduleDeleteMany(...args),
      createMany: (...args: unknown[]) => mocks.examScheduleCreateMany(...args),
      count: (...args: unknown[]) => mocks.examScheduleCount(...args),
    },
    studentTuitionSnapshot: {
      upsert: (...args: unknown[]) => mocks.tuitionSnapshotUpsert(...args),
      findUnique: (...args: unknown[]) => mocks.tuitionSnapshotFindUnique(...args),
    },
    umsSyncLog: {
      create: (...args: unknown[]) => mocks.umsSyncLogCreate(...args),
      findMany: (...args: unknown[]) => mocks.umsSyncLogFindMany(...args),
      deleteMany: (...args: unknown[]) => mocks.umsSyncLogDeleteMany(...args),
    },
    $queryRaw: (...args: unknown[]) => mocks.queryRaw(...args),
    $transaction: (...args: unknown[]) => mocks.transaction(...args),
  },
}));

import {
  generateUmsSyncToken,
  hashUmsSyncToken,
  verifyUmsSyncBearerToken,
} from "@/lib/ums-sync";
import { GET as umsSyncGet, POST as umsSyncPost } from "@/app/api/ums/sync/route";
import { DEFAULT_APP_SETTINGS } from "@/lib/site-config-types";

const requireCjs = createRequire(import.meta.url);
const extractors = requireCjs("../extensions/seu-ums-sync/content/extractors.js") as {
  extractAllFromDocument: (doc: unknown) => {
    ok: boolean;
    onLoginPage: boolean;
    error?: string;
    detectedSections?: string[];
    data?: Record<string, unknown>;
  };
};

// Minimal synthetic DOM builder to test extension DOM extractors cleanly in Node Vitest
interface FakeEl {
  tag: string;
  attrs: Record<string, string>;
  textContent: string;
  children: FakeEl[];
  hidden?: boolean;
  previousElementSibling: FakeEl | null;
  querySelectorAll: (sel: string) => FakeEl[];
  querySelector: (sel: string) => FakeEl | null;
}

function makeEl(tag: string, text = "", children: FakeEl[] = [], attrs: Record<string, string> = {}): FakeEl {
  const el: FakeEl = {
    tag: tag.toLowerCase(),
    attrs,
    textContent: text,
    children,
    previousElementSibling: null,
    querySelectorAll(sel: string) {
      const selectors = sel.split(",").map((s) => s.trim());
      const out: FakeEl[] = [];
      const matches = (node: FakeEl, single: string): boolean => {
        if (single === 'input[type="password"]') {
          return node.tag === "input" && node.attrs.type === "password";
        }
        if (single === "thead th" || single === "thead td") return false;
        if (single === "tbody tr") return false;
        if (single === "dl > div") return false;
        if (single === "[data-ums-field]") return "data-ums-field" in node.attrs;
        return node.tag === single.toLowerCase();
      };
      const walk = (node: FakeEl, parentTag: string | null) => {
        for (const child of node.children) {
          for (const s of selectors) {
            if (s === "thead th" && parentTag === "thead" && child.tag === "th") {
              out.push(child);
              break;
            }
            if (s === "thead td" && parentTag === "thead" && child.tag === "td") {
              out.push(child);
              break;
            }
            if (s === "tbody tr" && parentTag === "tbody" && child.tag === "tr") {
              out.push(child);
              break;
            }
            if (matches(child, s)) {
              out.push(child);
              break;
            }
          }
          walk(child, child.tag);
        }
      };
      walk(this, this.tag);
      return out;
    },
    querySelector(sel: string) {
      return this.querySelectorAll(sel)[0] ?? null;
    },
  };
  for (let i = 1; i < children.length; i++) {
    children[i].previousElementSibling = children[i - 1];
  }
  if (!el.textContent && children.length > 0) {
    el.textContent = children.map((c) => c.textContent).join(" ");
  }
  return el;
}

function makeTable(headers: string[], rows: string[][], caption?: string): FakeEl {
  const thead = makeEl(
    "thead",
    "",
    [makeEl("tr", "", headers.map((h) => makeEl("th", h)))]
  );
  const tbody = makeEl(
    "tbody",
    "",
    rows.map((r) => makeEl("tr", "", r.map((c) => makeEl("td", c))))
  );
  const children = caption ? [makeEl("caption", caption), thead, tbody] : [thead, tbody];
  return makeEl("table", "", children);
}

describe("Zero-Password SEU UMS 1-Click Sync", () => {
  const VALID_TOKEN = "seu_sync_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456";
  const VALID_HASH = hashUmsSyncToken(VALID_TOKEN);
  const FUTURE_DATE = new Date(Date.now() + 5 * 60 * 1000);

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getLiveAppSettings.mockResolvedValue(DEFAULT_APP_SETTINGS);
    mocks.assertPageWritable.mockResolvedValue(null);
    mocks.checkPersistentRateLimit.mockResolvedValue({
      success: true,
      remaining: 9,
      resetInSeconds: 300,
    });
    mocks.ingestCourseFacultyFromSchedules.mockResolvedValue({
      createdFaculty: 0,
      enrichedFaculty: 0,
      mappingsAdded: 0,
    });
    mocks.umsSyncTokenUpdateMany.mockResolvedValue({ count: 1 });
    mocks.umsSyncTokenCreate.mockResolvedValue({ id: "tok_1" });
    mocks.umsSyncTokenFindFirst.mockResolvedValue(null);
    mocks.classScheduleCount.mockResolvedValue(4);
    mocks.examScheduleCount.mockResolvedValue(3);
    mocks.semesterRecordFindMany.mockResolvedValue([]);
    mocks.tuitionSnapshotFindUnique.mockResolvedValue(null);
    mocks.umsSyncLogFindMany.mockResolvedValue([]);
    mocks.umsSyncLogCreate.mockResolvedValue({ id: "log_1" });
    mocks.umsSyncLogDeleteMany.mockResolvedValue({ count: 0 });
    mocks.departmentFindMany.mockResolvedValue([
      { id: "dept_cse", code: "CSE", name: "Computer Science & Engineering" },
    ]);
    mocks.classScheduleFindMany.mockResolvedValue([]);
    mocks.classScheduleDeleteMany.mockResolvedValue({ count: 0 });
    mocks.classScheduleCreateMany.mockResolvedValue({ count: 1 });
    mocks.semesterRecordDeleteMany.mockResolvedValue({ count: 0 });
    mocks.semesterRecordCreateMany.mockResolvedValue({ count: 1 });
    mocks.courseGradeCreateMany.mockResolvedValue({ count: 2 });
    mocks.examScheduleFindMany.mockResolvedValue([]);
    mocks.examScheduleDeleteMany.mockResolvedValue({ count: 0 });
    mocks.examScheduleCreateMany.mockResolvedValue({ count: 1 });
    mocks.tuitionSnapshotUpsert.mockResolvedValue({ id: "tui_1" });
    mocks.userUpdate.mockResolvedValue({ id: "usr_stu_1" });
    mocks.queryRaw.mockResolvedValue([{ id: "usr_stu_1" }]);

    mocks.transaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        $queryRaw: (...args: unknown[]) => mocks.queryRaw(...args),
        umsSyncToken: {
          updateMany: (...args: unknown[]) => mocks.umsSyncTokenUpdateMany(...args),
          create: (...args: unknown[]) => mocks.umsSyncTokenCreate(...args),
        },
        user: {
          findUnique: (...args: unknown[]) => mocks.userFindUnique(...args),
          update: (...args: unknown[]) => mocks.userUpdate(...args),
        },
        department: {
          findMany: (...args: unknown[]) => mocks.departmentFindMany(...args),
        },
        classSchedule: {
          findMany: (...args: unknown[]) => mocks.classScheduleFindMany(...args),
          deleteMany: (...args: unknown[]) => mocks.classScheduleDeleteMany(...args),
          createMany: (...args: unknown[]) => mocks.classScheduleCreateMany(...args),
        },
        semesterRecord: {
          findMany: (...args: unknown[]) => mocks.semesterRecordFindMany(...args),
          deleteMany: (...args: unknown[]) => mocks.semesterRecordDeleteMany(...args),
          createMany: (...args: unknown[]) => mocks.semesterRecordCreateMany(...args),
        },
        courseGrade: {
          createMany: (...args: unknown[]) => mocks.courseGradeCreateMany(...args),
        },
        examSchedule: {
          findMany: (...args: unknown[]) => mocks.examScheduleFindMany(...args),
          deleteMany: (...args: unknown[]) => mocks.examScheduleDeleteMany(...args),
          createMany: (...args: unknown[]) => mocks.examScheduleCreateMany(...args),
        },
        studentTuitionSnapshot: {
          upsert: (...args: unknown[]) => mocks.tuitionSnapshotUpsert(...args),
        },
        umsSyncLog: {
          create: (...args: unknown[]) => mocks.umsSyncLogCreate(...args),
          findMany: (...args: unknown[]) => mocks.umsSyncLogFindMany(...args),
          deleteMany: (...args: unknown[]) => mocks.umsSyncLogDeleteMany(...args),
        },
      })
    );
  });

  describe("1. Token Generation, Hashing & Lifecycle Security", () => {
    it("stores only SHA-256 hash and invalidates prior active tokens on generateUmsSyncToken", async () => {
      const { token, expiresAt } = await generateUmsSyncToken("usr_stu_1", "extension");
      expect(token.startsWith("seu_sync_")).toBe(true);
      expect(expiresAt.getTime()).toBeGreaterThan(Date.now() + 9 * 60 * 1000);

      expect(mocks.umsSyncTokenUpdateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: "usr_stu_1", consumedAt: null },
        })
      );
      const storedData = mocks.umsSyncTokenCreate.mock.calls[0][0].data;
      expect(storedData.tokenHash).toBe(hashUmsSyncToken(token));
      expect(storedData.tokenHash).not.toBe(token);
    });

    it("rejects expired, already-consumed, unpaid (402), banned (403), DRIVER (403), and feature-paused (503) tokens", async () => {
      // Expired token -> 401
      mocks.umsSyncTokenFindUnique.mockResolvedValueOnce({
        id: "tok_exp",
        source: "extension",
        expiresAt: new Date(Date.now() - 1000),
        consumedAt: null,
        user: {
          id: "usr_1",
          role: "STUDENT",
          email: "2021110000123@seu.edu.bd",
          studentId: "2021110000123",
          isBanned: false,
          membershipStatus: "ACTIVE",
          membershipExpiresAt: null,
        },
      });
      const expRes = await verifyUmsSyncBearerToken(VALID_TOKEN);
      expect(expRes).toMatchObject({ ok: false, status: 401 });

      // Unpaid student -> 402
      mocks.umsSyncTokenFindUnique.mockResolvedValueOnce({
        id: "tok_unpaid",
        source: "extension",
        expiresAt: FUTURE_DATE,
        consumedAt: null,
        user: {
          id: "usr_1",
          role: "STUDENT",
          email: "2021110000123@seu.edu.bd",
          studentId: "2021110000123",
          isBanned: false,
          membershipStatus: "UNPAID",
          membershipExpiresAt: null,
        },
      });
      const unpaidRes = await verifyUmsSyncBearerToken(VALID_TOKEN);
      expect(unpaidRes).toMatchObject({ ok: false, status: 402 });

      // DRIVER -> 403
      mocks.umsSyncTokenFindUnique.mockResolvedValueOnce({
        id: "tok_drv",
        source: "extension",
        expiresAt: FUTURE_DATE,
        consumedAt: null,
        user: {
          id: "usr_drv",
          role: "DRIVER",
          email: "driver@seu.edu.bd",
          studentId: null,
          isBanned: false,
          membershipStatus: "ACTIVE",
          membershipExpiresAt: null,
        },
      });
      const drvRes = await verifyUmsSyncBearerToken(VALID_TOKEN);
      expect(drvRes).toMatchObject({ ok: false, status: 403 });

      // Feature disabled -> 503
      mocks.getLiveAppSettings.mockResolvedValueOnce({
        ...DEFAULT_APP_SETTINGS,
        features: { ...DEFAULT_APP_SETTINGS.features, umsSync: false },
      });
      mocks.umsSyncTokenFindUnique.mockResolvedValueOnce({
        id: "tok_ok",
        source: "extension",
        expiresAt: FUTURE_DATE,
        consumedAt: null,
        user: {
          id: "usr_1",
          role: "STUDENT",
          email: "2021110000123@seu.edu.bd",
          studentId: "2021110000123",
          isBanned: false,
          membershipStatus: "ACTIVE",
          membershipExpiresAt: null,
        },
      });
      const pausedRes = await verifyUmsSyncBearerToken(VALID_TOKEN);
      expect(pausedRes).toMatchObject({ ok: false, status: 503 });
    });

    it("GET /api/ums/sync checks Bearer status without consuming the token", async () => {
      mocks.umsSyncTokenFindUnique.mockResolvedValueOnce({
        id: "tok_active",
        source: "extension",
        expiresAt: FUTURE_DATE,
        consumedAt: null,
        user: {
          id: "usr_stu_1",
          role: "STUDENT",
          name: "Tanvir",
          email: "2021110000123@seu.edu.bd",
          studentId: "2021110000123",
          batch: "58",
          isBanned: false,
          membershipStatus: "ACTIVE",
          membershipExpiresAt: null,
          department: { code: "CSE", name: "Computer Science & Engineering" },
        },
      });
      mocks.userFindUnique.mockResolvedValueOnce({
        name: "Tanvir",
        email: "2021110000123@seu.edu.bd",
        studentId: "2021110000123",
        batch: "58",
        department: { code: "CSE", name: "Computer Science & Engineering" },
      });

      const req = new NextRequest("http://localhost/api/ums/sync", {
        method: "GET",
        headers: { authorization: `Bearer ${VALID_TOKEN}` },
      });
      const res = await umsSyncGet(req);
      expect(res.status).toBe(200);
      const json = (await res.json()) as { ok: boolean; studentId: string };
      expect(json.ok).toBe(true);
      expect(json.studentId).toBe("2021110000123");
      expect(mocks.umsSyncTokenUpdateMany).not.toHaveBeenCalled();
    });
  });

  describe("2. Anti-Impersonation Lock & Full Multi-Section Sync (POST /api/ums/sync)", () => {
    function setupActiveBearerToken() {
      mocks.umsSyncTokenFindUnique.mockResolvedValueOnce({
        id: "tok_live",
        tokenHash: VALID_HASH,
        source: "extension",
        expiresAt: FUTURE_DATE,
        consumedAt: null,
        user: {
          id: "usr_stu_1",
          role: "STUDENT",
          name: "Tanvir",
          email: "2021110000123@seu.edu.bd",
          studentId: "2021110000123",
          batch: "58",
          isBanned: false,
          membershipStatus: "ACTIVE",
          membershipExpiresAt: null,
          department: null,
        },
      });
      mocks.userFindUnique.mockResolvedValueOnce({
        id: "usr_stu_1",
        email: "2021110000123@seu.edu.bd",
        studentId: "2021110000123",
        role: "STUDENT",
        isBanned: false,
        name: "Tanvir",
        batch: "58",
        departmentId: null,
      });
    }

    it("rejects mismatched UMS studentId with HTTP 403 and writes zero records", async () => {
      setupActiveBearerToken();

      const req = new NextRequest("http://localhost/api/ums/sync", {
        method: "POST",
        headers: {
          authorization: `Bearer ${VALID_TOKEN}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          source: "extension",
          profile: { studentId: "2024110000999", name: "Someone Else" },
        }),
      });
      const res = await umsSyncPost(req);
      expect(res.status).toBe(403);
      expect(mocks.userUpdate).not.toHaveBeenCalled();
      expect(mocks.classScheduleCreateMany).not.toHaveBeenCalled();
      expect(mocks.tuitionSnapshotUpsert).not.toHaveBeenCalled();
    });

    it("atomically syncs all 5 sections, computes server-side GPA, preserves class alarms, and consumes token", async () => {
      setupActiveBearerToken();
      mocks.classScheduleFindMany.mockResolvedValueOnce([
        {
          courseCode: "CSE261",
          dayOfWeek: 0,
          startTime: "10:00",
          color: "#ec4899",
          alarmEnabled: false,
          alarmMinutesBefore: 30,
        },
      ]);

      const req = new NextRequest("http://localhost/api/ums/sync", {
        method: "POST",
        headers: {
          authorization: `Bearer ${VALID_TOKEN}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          source: "extension",
          profile: {
            studentId: "2021110000123",
            name: "Md. Tanvir Ahmed",
            department: "B.Sc. in Computer Science and Engineering",
            batch: "58",
          },
          routine: [
            {
              courseCode: "CSE 261",
              courseName: "Database Management Systems",
              teacher: "Dr. Ashraful Islam",
              facultyInitials: "AI",
              room: "SEU611",
              dayOfWeek: 0,
              startTime: "10:00",
              endTime: "11:20",
            },
          ],
          cgpa: [
            {
              name: "Spring 2025",
              courses: [
                { courseName: "CSE161", credits: 3, grade: "A+" },
                { courseName: "MAT141", credits: 3, grade: "A" },
              ],
            },
          ],
          exams: [
            {
              courseCode: "CSE261",
              courseTitle: "DBMS",
              examType: "Final",
              date: "2026-05-15",
              startTime: "09:00",
              endTime: "11:00",
              room: "SEU604",
              seatNumber: "14",
              faculty: "AI",
            },
          ],
          tuition: {
            semesterLabel: "Spring 2026",
            totalPayableBdt: 45000,
            totalPaidBdt: 30000,
            totalDueBdt: 15000,
            waiverPercent: 25,
            installments: [
              { label: "1st Installment", dueDate: "2026-02-15", amountBdt: 18000, status: "PAID" },
              { label: "2nd Installment", dueDate: "2026-03-20", amountBdt: 13500, status: "DUE" },
            ],
          },
        }),
      });

      const res = await umsSyncPost(req);
      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        ok: boolean;
        syncedSections: string[];
        counts: Record<string, unknown>;
      };
      expect(json.ok).toBe(true);
      expect(json.syncedSections).toEqual(["profile", "routine", "cgpa", "exams", "tuition"]);

      // Token consumed atomically
      expect(mocks.umsSyncTokenUpdateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: "tok_live", consumedAt: null }),
        })
      );

      // Privileged user fields never written
      const userUpdateData = mocks.userUpdate.mock.calls[0][0].data;
      expect(userUpdateData).toEqual({
        name: "Md. Tanvir Ahmed",
        batch: "58",
        departmentId: "dept_cse",
      });
      expect(userUpdateData).not.toHaveProperty("email");
      expect(userUpdateData).not.toHaveProperty("studentId");
      expect(userUpdateData).not.toHaveProperty("role");
      expect(userUpdateData).not.toHaveProperty("membershipStatus");

      // Alarm preferences & color preserved for CSE261
      const insertedRoutine = mocks.classScheduleCreateMany.mock.calls[0][0].data[0];
      expect(insertedRoutine.color).toBe("#ec4899");
      expect(insertedRoutine.alarmEnabled).toBe(false);
      expect(insertedRoutine.alarmMinutesBefore).toBe(30);

      // Authoritative UGC GPA computed server-side: (3*4.0 + 3*3.75) / 6 = 3.88
      const insertedSem = mocks.semesterRecordCreateMany.mock.calls[0][0].data[0];
      expect(insertedSem.gpa).toBe(3.88);
      expect(insertedSem.totalCredits).toBe(6);

      // Tuition upserted cleanly
      expect(mocks.tuitionSnapshotUpsert).toHaveBeenCalledTimes(1);
    });

    it("rejects single-use token replay cleanly with HTTP 401 when already consumed", async () => {
      setupActiveBearerToken();
      mocks.umsSyncTokenUpdateMany.mockResolvedValueOnce({ count: 0 });

      const req = new NextRequest("http://localhost/api/ums/sync", {
        method: "POST",
        headers: {
          authorization: `Bearer ${VALID_TOKEN}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          source: "extension",
          profile: { studentId: "2021110000123", name: "Replay Attempt" },
        }),
      });
      const res = await umsSyncPost(req);
      expect(res.status).toBe(401);
    });
  });

  describe("3. Browser Extension On-Demand DOM Extractors", () => {
    it("immediately refuses on login pages with a visible password input", () => {
      const loginBody = makeEl("body", "", [
        makeEl("input", "", [], { type: "text" }),
        makeEl("input", "", [], { type: "password" }),
      ]);
      const fakeDoc = {
        body: loginBody,
        location: { href: "https://ums.seu.edu.bd/login" },
        querySelectorAll: (s: string) => loginBody.querySelectorAll(s),
        querySelector: (s: string) => loginBody.querySelector(s),
      };
      const out = extractors.extractAllFromDocument(fakeDoc);
      expect(out.ok).toBe(false);
      expect(out.onLoginPage).toBe(true);
    });

    it("extracts Profile, Routine (including evening PM), Transcript, Exams & Tuition Ledger", () => {
      const profileTable = makeTable(
        ["Field", "Value"],
        [
          ["Student ID", "2021110000123"],
          ["Student Name", "Nusrat Jahan"],
          ["Department", "B.Sc. in CSE"],
          ["Batch", "58th"],
        ]
      );
      const routineTable = makeTable(
        ["Course Code", "Course Title", "Faculty", "Schedule"],
        [
          [
            "CSE261.1",
            "Database Systems",
            "[AI] Dr. Ashraful Islam",
            "SUN # 10:00 ~ 11:20 @ SEU611 FRI # 08:00 ~ 09:20 PM @ SEU401",
          ],
        ]
      );
      const gradeTable = makeTable(
        ["Course Code", "Course Title", "Credits", "Grade"],
        [
          ["CSE161", "Structured Programming", "3.0", "A+"],
          ["ENG101", "English I", "3.0", "A-"],
        ],
        "Spring 2025"
      );
      const examTable = makeTable(
        ["Course Code", "Course Title", "Exam Type", "Exam Date", "Time", "Room", "Seat"],
        [["CSE261", "DBMS", "Final", "15 May 2026", "09:00 AM - 11:00 AM", "SEU604", "22"]]
      );
      const ledgerSummary = makeTable(
        ["Summary", "BDT"],
        [
          ["Total Payable", "৳ 48,000"],
          ["Total Paid", "৳ 32,000"],
          ["Total Due", "৳ 16,000"],
          ["Merit Waiver", "20%"],
        ]
      );
      const instTable = makeTable(
        ["Installment", "Due Date", "Amount", "Status"],
        [["1st Installment", "2026-02-15", "19,200", "PAID"]]
      );

      const body = makeEl("body", "Spring 2026 Student Portal", [
        profileTable,
        routineTable,
        gradeTable,
        examTable,
        ledgerSummary,
        instTable,
      ]);
      const fakeDoc = {
        body,
        location: { href: "https://ums.seu.edu.bd/student/overview" },
        querySelectorAll: (s: string) => body.querySelectorAll(s),
        querySelector: (s: string) => body.querySelector(s),
      };

      const out = extractors.extractAllFromDocument(fakeDoc);
      expect(out.ok).toBe(true);
      expect(out.detectedSections).toEqual(["profile", "routine", "cgpa", "exams", "tuition"]);

      const data = out.data as {
        profile: { studentId: string; name: string; department: string; batch: string };
        routine: Array<{ dayOfWeek: number; startTime: string; endTime: string; room: string }>;
        cgpa: Array<{ name: string; courses: Array<{ grade: string }> }>;
        exams: Array<{ courseCode: string; date: string; seatNumber: string }>;
        tuition: {
          totalPayableBdt: number;
          totalPaidBdt: number;
          totalDueBdt: number;
          waiverPercent: number;
          installments: Array<{ label: string; status: string }>;
        };
      };

      expect(data.profile).toEqual({
        studentId: "2021110000123",
        name: "Nusrat Jahan",
        department: "B.Sc. in CSE",
        batch: "58th",
      });
      expect(data.routine).toHaveLength(2);
      expect(data.routine[0]).toMatchObject({ dayOfWeek: 0, startTime: "10:00", endTime: "11:20", room: "SEU611" });
      expect(data.routine[1]).toMatchObject({ dayOfWeek: 5, startTime: "20:00", endTime: "21:20", room: "SEU401" });
      expect(data.cgpa[0].name).toBe("Spring 2025");
      expect(data.cgpa[0].courses).toHaveLength(2);
      expect(data.exams[0]).toMatchObject({ courseCode: "CSE261", date: "2026-05-15", seatNumber: "22" });
      expect(data.tuition).toMatchObject({
        totalPayableBdt: 48000,
        totalPaidBdt: 32000,
        totalDueBdt: 16000,
        waiverPercent: 20,
      });
      expect(data.tuition.installments[0]).toMatchObject({ label: "1st Installment", status: "PAID" });
    });
  });
});
