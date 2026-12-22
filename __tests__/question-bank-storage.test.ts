import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockRequireStudentOrAdmin = vi.fn();
const mockRateLimit = vi.fn();
const mockPutPrivateFile = vi.fn();
const mockReadPrivateFile = vi.fn();
const mockDeleteStoredFile = vi.fn();
const mockIsPrivateStorageReady = vi.fn();
const mockPaperCreate = vi.fn();
const mockPaperFindFirst = vi.fn();
const mockPaperDeleteMany = vi.fn();
const mockPaperFileFindUnique = vi.fn();
const mockIngestCourseFaculty = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

vi.mock("@/lib/site-config", () => ({
  isFeatureEnabledForRole: vi.fn().mockResolvedValue(true),
  assertPageWritable: vi.fn().mockResolvedValue(null),
  getLiveUiConfig: vi.fn().mockResolvedValue({
    pageOverrides: {},
    modules: {
      questionBank: {
        maxFilesPerUpload: 5,
        allowedExamTypes: ["Midterm", "Final", "Quiz", "Lab Exam"],
        uploadGuideline: "",
      },
    },
  }),
}));

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: vi.fn(),
  };
});

vi.mock("@/lib/auth-guards", () => ({
  requireStudentOrAdmin: (...args: unknown[]) => mockRequireStudentOrAdmin(...args),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkPersistentRateLimit: (...args: unknown[]) => mockRateLimit(...args),
}));

vi.mock("@/lib/storage", () => ({
  putPrivateFile: (...args: unknown[]) => mockPutPrivateFile(...args),
  readPrivateFile: (...args: unknown[]) => mockReadPrivateFile(...args),
  deleteStoredFile: (...args: unknown[]) => mockDeleteStoredFile(...args),
  isPrivateStorageReady: () => mockIsPrivateStorageReady(),
}));

vi.mock("@/lib/course-faculty", () => ({
  inferDepartmentCodeFromCourseCode: () => "CSE",
  ingestCourseFacultyFromSchedules: (...args: unknown[]) => mockIngestCourseFaculty(...args),
  normalizeDisplayCourseCode: (code: string) => code.trim().toUpperCase(),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    questionPaper: {
      create: (...args: unknown[]) => mockPaperCreate(...args),
      findFirst: (...args: unknown[]) => mockPaperFindFirst(...args),
      deleteMany: (...args: unknown[]) => mockPaperDeleteMany(...args),
      update: vi.fn(),
    },
    questionPaperFile: {
      findUnique: (...args: unknown[]) => mockPaperFileFindUnique(...args),
    },
  },
}));

import { POST as uploadPost } from "@/app/api/question-bank/upload/route";
import { GET as fileGet } from "@/app/api/question-bank/file/[fileId]/route";
import { deleteQuestionPaper } from "@/app/dashboard/question-bank/actions";

const VALID_CUID = "clx1234567890abcdefghijkl";
const PDF_BYTES = new Uint8Array(Buffer.from("%PDF-1.7\n%sample\n", "ascii"));

function makeUploadRequest(fileBytes: Uint8Array, fileName = "midterm.pdf"): NextRequest {
  const form = new FormData();
  form.set("courseCode", "CSE261");
  form.set("examType", "Midterm");
  form.set("semester", "Fall 2026");
  form.append(
    "files",
    new File([fileBytes as unknown as BlobPart], fileName, { type: "application/pdf" })
  );
  return new NextRequest("http://localhost/api/question-bank/upload", {
    method: "POST",
    body: form,
  });
}

describe("Question Bank Private Blob Offload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireStudentOrAdmin.mockResolvedValue({
      ok: true,
      user: { id: VALID_CUID, role: "STUDENT", name: "SEU Student" },
    });
    mockRateLimit.mockResolvedValue({ success: true, remaining: 10, resetInSeconds: 60 });
    mockIsPrivateStorageReady.mockReturnValue(true);
    mockDeleteStoredFile.mockResolvedValue(undefined);
    mockIngestCourseFaculty.mockResolvedValue({
      createdFaculty: 0,
      enrichedFaculty: 0,
      mappingsAdded: 0,
    });
  });

  it("uploads PDF to private object storage with storageKey set and Postgres BYTEA null", async () => {
    mockPutPrivateFile.mockResolvedValueOnce({ key: "question-bank/abc-123.pdf" });
    mockPaperCreate.mockResolvedValueOnce({
      id: VALID_CUID,
      courseCode: "CSE261",
      title: "CSE261 Midterm Question (Fall 2026)",
    });

    const res = await uploadPost(makeUploadRequest(PDF_BYTES));
    expect(res.status).toBe(200);
    expect(mockPutPrivateFile).toHaveBeenCalledTimes(1);
    expect(mockPutPrivateFile).toHaveBeenCalledWith(
      expect.any(Buffer),
      "application/pdf",
      "question-bank"
    );

    const createArg = mockPaperCreate.mock.calls[0][0];
    expect(createArg.data.files.create).toEqual([
      expect.objectContaining({
        fileName: "midterm.pdf",
        mimeType: "application/pdf",
        storageKey: "question-bank/abc-123.pdf",
        data: null,
      }),
    ]);
  });

  it("rolls back uploaded blobs if Prisma create fails", async () => {
    mockPutPrivateFile.mockResolvedValueOnce({ key: "question-bank/orphan-1.pdf" });
    mockPaperCreate.mockRejectedValueOnce(new Error("DB write failed"));

    const res = await uploadPost(makeUploadRequest(PDF_BYTES));
    expect(res.status).toBe(500);
    expect(mockDeleteStoredFile).toHaveBeenCalledWith("question-bank/orphan-1.pdf");
  });

  it("falls back gracefully to Postgres BYTEA when private storage throws", async () => {
    mockPutPrivateFile.mockRejectedValueOnce(new Error("Blob store not linked"));
    mockPaperCreate.mockResolvedValueOnce({
      id: VALID_CUID,
      courseCode: "CSE261",
      title: "CSE261 Midterm Question (Fall 2026)",
    });

    const res = await uploadPost(makeUploadRequest(PDF_BYTES));
    expect(res.status).toBe(200);
    const createArg = mockPaperCreate.mock.calls[0][0];
    expect(createArg.data.files.create[0].storageKey).toBeNull();
    expect(Buffer.isBuffer(createArg.data.files.create[0].data)).toBe(true);
  });

  it("streams Blob-backed files from readPrivateFile without querying BYTEA", async () => {
    mockPaperFileFindUnique.mockResolvedValueOnce({
      id: VALID_CUID,
      fileName: "midterm.pdf",
      mimeType: "application/pdf",
      sizeBytes: PDF_BYTES.byteLength,
      storageKey: "question-bank/abc-123.pdf",
      paper: { id: VALID_CUID, isApproved: true },
    });
    mockReadPrivateFile.mockResolvedValueOnce({
      stream: new ReadableStream({
        start(c) {
          c.enqueue(PDF_BYTES);
          c.close();
        },
      }),
      contentType: "application/pdf",
    });

    const req = new NextRequest(`http://localhost/api/question-bank/file/${VALID_CUID}`);
    const res = await fileGet(req, { params: Promise.resolve({ fileId: VALID_CUID }) });

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(mockReadPrivateFile).toHaveBeenCalledWith("question-bank/abc-123.pdf");
    // Only 1 findUnique call (metadata only, no second BYTEA lookup)
    expect(mockPaperFileFindUnique).toHaveBeenCalledTimes(1);
    const buf = new Uint8Array(await res.arrayBuffer());
    expect(Buffer.from(buf).toString("ascii")).toContain("%PDF-1.7");
  });

  it("serves legacy Postgres BYTEA files when storageKey is null", async () => {
    mockPaperFileFindUnique
      .mockResolvedValueOnce({
        id: VALID_CUID,
        fileName: "legacy.png",
        mimeType: "image/png",
        sizeBytes: 8,
        storageKey: null,
        paper: { id: VALID_CUID, isApproved: true },
      })
      .mockResolvedValueOnce({
        data: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      });

    const req = new NextRequest(`http://localhost/api/question-bank/file/${VALID_CUID}`);
    const res = await fileGet(req, { params: Promise.resolve({ fileId: VALID_CUID }) });

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Security-Policy")).toBe("default-src 'none'; sandbox");
    expect(mockReadPrivateFile).not.toHaveBeenCalled();
    expect(mockPaperFileFindUnique).toHaveBeenCalledTimes(2);
  });

  it("hides unapproved files from students while allowing ADMIN preview", async () => {
    mockPaperFileFindUnique.mockResolvedValueOnce({
      id: VALID_CUID,
      fileName: "pending.pdf",
      mimeType: "application/pdf",
      sizeBytes: PDF_BYTES.byteLength,
      storageKey: "question-bank/pending.pdf",
      paper: { id: VALID_CUID, isApproved: false },
    });

    const req = new NextRequest(`http://localhost/api/question-bank/file/${VALID_CUID}`);
    const studentRes = await fileGet(req, { params: Promise.resolve({ fileId: VALID_CUID }) });
    expect(studentRes.status).toBe(404);

    mockRequireStudentOrAdmin.mockResolvedValueOnce({
      ok: true,
      user: { id: VALID_CUID, role: "ADMIN", name: "Admin" },
    });
    mockPaperFileFindUnique.mockResolvedValueOnce({
      id: VALID_CUID,
      fileName: "pending.pdf",
      mimeType: "application/pdf",
      sizeBytes: PDF_BYTES.byteLength,
      storageKey: "question-bank/pending.pdf",
      paper: { id: VALID_CUID, isApproved: false },
    });
    mockReadPrivateFile.mockResolvedValueOnce({
      stream: new ReadableStream({
        start(c) {
          c.enqueue(PDF_BYTES);
          c.close();
        },
      }),
      contentType: "application/pdf",
    });

    const adminRes = await fileGet(req, { params: Promise.resolve({ fileId: VALID_CUID }) });
    expect(adminRes.status).toBe(200);
  });

  it("cleans up stored blobs when deleting a question paper", async () => {
    mockPaperFindFirst.mockResolvedValueOnce({
      id: VALID_CUID,
      files: [
        { storageKey: "question-bank/page-1.pdf" },
        { storageKey: null },
        { storageKey: "question-bank/page-2.jpg" },
      ],
    });
    mockPaperDeleteMany.mockResolvedValueOnce({ count: 1 });

    const res = await deleteQuestionPaper(VALID_CUID);
    expect(res).toEqual({ ok: true });
    expect(mockDeleteStoredFile).toHaveBeenCalledTimes(2);
    expect(mockDeleteStoredFile).toHaveBeenCalledWith("question-bank/page-1.pdf");
    expect(mockDeleteStoredFile).toHaveBeenCalledWith("question-bank/page-2.jpg");
  });
});
