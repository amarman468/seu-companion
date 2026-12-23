import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { DEFAULT_UI_CONFIG } from "@/lib/site-config-types";

const mockRequireStudentOrAdmin = vi.fn();
const mockRateLimit = vi.fn();
const mockIsFeatureEnabled = vi.fn();
const mockAssertPageWritable = vi.fn();
const mockGetLiveUiConfig = vi.fn();
const mockPutPrivateImage = vi.fn();
const mockReadPrivateFile = vi.fn();
const mockDeleteStoredFile = vi.fn();
const mockIsPrivateStorageReady = vi.fn();

const mockListingCreate = vi.fn();
const mockListingCount = vi.fn();
const mockListingFindUnique = vi.fn();
const mockListingUpdate = vi.fn();
const mockListingDelete = vi.fn();
const mockPhotoFindUnique = vi.fn();
const mockFlagFindUnique = vi.fn();
const mockFlagCreate = vi.fn();
const mockQueryRaw = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

vi.mock("@/lib/auth-guards", () => ({
  requireStudentOrAdmin: (...args: unknown[]) => mockRequireStudentOrAdmin(...args),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkPersistentRateLimit: (...args: unknown[]) => mockRateLimit(...args),
}));

vi.mock("@/lib/site-config", () => ({
  isFeatureEnabledForRole: (...args: unknown[]) => mockIsFeatureEnabled(...args),
  assertPageWritable: (...args: unknown[]) => mockAssertPageWritable(...args),
  getLiveUiConfig: (...args: unknown[]) => mockGetLiveUiConfig(...args),
}));

vi.mock("@/lib/storage", () => ({
  putPrivateImage: (...args: unknown[]) => mockPutPrivateImage(...args),
  readPrivateFile: (...args: unknown[]) => mockReadPrivateFile(...args),
  deleteStoredFile: (...args: unknown[]) => mockDeleteStoredFile(...args),
  isPrivateStorageReady: () => mockIsPrivateStorageReady(),
}));

vi.mock("@/lib/prisma", () => {
  const client = {
    toLetListing: {
      create: (...args: unknown[]) => mockListingCreate(...args),
      count: (...args: unknown[]) => mockListingCount(...args),
      findUnique: (...args: unknown[]) => mockListingFindUnique(...args),
      update: (...args: unknown[]) => mockListingUpdate(...args),
      delete: (...args: unknown[]) => mockListingDelete(...args),
    },
    toLetPhoto: {
      findUnique: (...args: unknown[]) => mockPhotoFindUnique(...args),
    },
    toLetFlag: {
      findUnique: (...args: unknown[]) => mockFlagFindUnique(...args),
      create: (...args: unknown[]) => mockFlagCreate(...args),
    },
    $queryRaw: (...args: unknown[]) => mockQueryRaw(...args),
    $transaction: async (cb: (tx: unknown) => Promise<unknown>) => cb(client),
  };
  return { default: client };
});

import { POST as uploadToLetPost } from "@/app/api/to-let/upload/route";
import { GET as photoGet } from "@/app/api/to-let/photo/[photoId]/route";
import {
  deleteToLetListing,
  flagToLetListing,
  toggleToLetBooked,
} from "@/app/dashboard/to-let/actions";

const STUDENT_ID = "clx1000000000000000000001";
const OTHER_STUDENT_ID = "clx1000000000000000000002";
const ADMIN_ID = "clx1000000000000000000003";
const LISTING_ID = "clx2000000000000000000001";
const PHOTO_ID = "clx3000000000000000000001";

function buildPngWithTextChunk(secret: string): Uint8Array {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const makeChunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    return Buffer.concat([len, Buffer.from(type, "ascii"), data, Buffer.alloc(4)]);
  };
  const ihdr = makeChunk("IHDR", Buffer.alloc(13));
  const text = makeChunk("tEXt", Buffer.from(`Comment\0${secret}`, "ascii"));
  const idat = makeChunk("IDAT", Buffer.from([0x78, 0x9c, 0x03, 0x00, 0x00, 0x00, 0x00, 0x01]));
  const iend = makeChunk("IEND", Buffer.alloc(0));
  return new Uint8Array(Buffer.concat([sig, ihdr, text, idat, iend]));
}

function makeUploadRequest(opts?: {
  photos?: Array<{ bytes: Uint8Array; name: string; type: string }>;
  overrides?: Record<string, string>;
}): NextRequest {
  const fd = new FormData();
  fd.set("listingMode", "OFFERING");
  fd.set("propertyType", "Seat");
  fd.set("genderPreference", "Male");
  fd.set("title", "1 Male Seat Available in Tejgaon Kunipara");
  fd.set(
    "description",
    "5 minutes walking distance from SEU Permanent Campus. Bright room with Wi-Fi and meal system."
  );
  fd.set("area", "Tejgaon");
  fd.set("addressHint", "Kunipara Mosque Lane");
  fd.set("distanceToCampus", "Walking (≤ 10 min)");
  fd.set("rentBdt", "4500");
  fd.set("advanceBdt", "4500");
  fd.set("utilitiesIncluded", "true");
  fd.set("availableFrom", "Jan 2027");
  fd.set("seatsCount", "1");
  fd.set("amenities", JSON.stringify(["Wi-Fi", "Meal System"]));
  fd.set("contactInfo", "WhatsApp 01700000000");

  for (const [k, v] of Object.entries(opts?.overrides ?? {})) {
    fd.set(k, v);
  }
  for (const p of opts?.photos ?? []) {
    fd.append(
      "photos",
      new File([p.bytes as unknown as BlobPart], p.name, { type: p.type })
    );
  }

  return new NextRequest("http://localhost/api/to-let/upload", {
    method: "POST",
    body: fd,
  });
}

describe("Campus To-Let Paid Feature — Upload, Photos & Moderation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireStudentOrAdmin.mockResolvedValue({
      ok: true,
      user: { id: STUDENT_ID, role: "STUDENT", name: "SEU Student" },
    });
    mockRateLimit.mockResolvedValue({ success: true, remaining: 7, resetInSeconds: 60 });
    mockIsFeatureEnabled.mockResolvedValue(true);
    mockAssertPageWritable.mockResolvedValue(null);
    mockGetLiveUiConfig.mockResolvedValue(DEFAULT_UI_CONFIG);
    mockIsPrivateStorageReady.mockReturnValue(true);
    mockDeleteStoredFile.mockResolvedValue(undefined);
    mockListingCount.mockResolvedValue(0);
    mockQueryRaw.mockResolvedValue([{ id: STUDENT_ID }]);
  });

  it("enforces Student Pass paywall (402) and feature flag / read-only locks (403)", async () => {
    mockRequireStudentOrAdmin.mockResolvedValueOnce({
      ok: false,
      status: 402,
      error: "SEU Student Pass required.",
    });
    const unpaidRes = await uploadToLetPost(makeUploadRequest());
    expect(unpaidRes.status).toBe(402);

    mockIsFeatureEnabled.mockResolvedValueOnce(false);
    const pausedRes = await uploadToLetPost(makeUploadRequest());
    expect(pausedRes.status).toBe(403);

    mockAssertPageWritable.mockResolvedValueOnce("Campus To-Let is currently set to read-only.");
    const readOnlyRes = await uploadToLetPost(makeUploadRequest());
    expect(readOnlyRes.status).toBe(403);
  });

  it("strips PNG metadata, uploads to private storage, and creates approved listing by default", async () => {
    const pngWithExif = buildPngWithTextChunk("PrivateRoomGPSCoords");
    mockPutPrivateImage.mockResolvedValueOnce({ key: "to-let/room-1.png" });
    mockListingCreate.mockResolvedValueOnce({ id: LISTING_ID });

    const res = await uploadToLetPost(
      makeUploadRequest({
        photos: [{ bytes: pngWithExif, name: "room1.png", type: "image/png" }],
      })
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ success: true, id: LISTING_ID, pendingApproval: false });

    expect(mockPutPrivateImage).toHaveBeenCalledTimes(1);
    const [uploadedBuf, uploadedMime, uploadedPrefix] = mockPutPrivateImage.mock.calls[0];
    expect(uploadedMime).toBe("image/png");
    expect(uploadedPrefix).toBe("to-let");
    expect((uploadedBuf as Buffer).includes(Buffer.from("PrivateRoomGPSCoords"))).toBe(false);

    const createData = mockListingCreate.mock.calls[0][0].data;
    expect(createData.isApproved).toBe(true);
    expect(createData.photos.create[0]).toEqual(
      expect.objectContaining({
        storageKey: "to-let/room-1.png",
        data: null,
      })
    );
  });

  it("rejects disguised non-image files and enforces requireApproval when toggled by Admin", async () => {
    const fakeImg = new Uint8Array(Buffer.from("<svg onload=alert(1)></svg>", "utf8"));
    const badRes = await uploadToLetPost(
      makeUploadRequest({
        photos: [{ bytes: fakeImg, name: "evil.png", type: "image/png" }],
      })
    );
    expect(badRes.status).toBe(400);
    expect(mockPutPrivateImage).not.toHaveBeenCalled();

    mockGetLiveUiConfig.mockResolvedValueOnce({
      ...DEFAULT_UI_CONFIG,
      modules: {
        ...DEFAULT_UI_CONFIG.modules,
        toLet: { ...DEFAULT_UI_CONFIG.modules.toLet, requireApproval: true },
      },
    });
    mockListingCreate.mockResolvedValueOnce({ id: LISTING_ID });

    const pendingRes = await uploadToLetPost(makeUploadRequest());
    expect(pendingRes.status).toBe(200);
    const pendingBody = await pendingRes.json();
    expect(pendingBody.pendingApproval).toBe(true);
    expect(mockListingCreate.mock.calls[0][0].data.isApproved).toBe(false);
  });

  it("rolls back uploaded photo blobs if active listing quota is exceeded", async () => {
    const pngBytes = buildPngWithTextChunk("meta");
    mockPutPrivateImage.mockResolvedValueOnce({ key: "to-let/rollback-1.png" });
    mockListingCount.mockResolvedValueOnce(5); // equals default maxActiveListingsPerUser (5)

    const res = await uploadToLetPost(
      makeUploadRequest({
        photos: [{ bytes: pngBytes, name: "room.png", type: "image/png" }],
      })
    );
    expect(res.status).toBe(400);
    expect(mockDeleteStoredFile).toHaveBeenCalledWith("to-let/rollback-1.png");
    expect(mockListingCreate).not.toHaveBeenCalled();
  });

  it("streams private room photos with sandbox CSP and hides unapproved photos from other students", async () => {
    const pngBytes = buildPngWithTextChunk("clean");
    mockPhotoFindUnique.mockResolvedValueOnce({
      id: PHOTO_ID,
      fileName: "room.png",
      mimeType: "image/png",
      sizeBytes: pngBytes.byteLength,
      storageKey: "to-let/room.png",
      listing: { id: LISTING_ID, posterId: OTHER_STUDENT_ID, isApproved: false },
    });

    const req = new NextRequest(`http://localhost/api/to-let/photo/${PHOTO_ID}`);
    const hiddenRes = await photoGet(req, { params: Promise.resolve({ photoId: PHOTO_ID }) });
    expect(hiddenRes.status).toBe(404);

    // Admin can preview unapproved listing photo
    mockRequireStudentOrAdmin.mockResolvedValueOnce({
      ok: true,
      user: { id: ADMIN_ID, role: "ADMIN", name: "Admin" },
    });
    mockPhotoFindUnique.mockResolvedValueOnce({
      id: PHOTO_ID,
      fileName: "room.png",
      mimeType: "image/png",
      sizeBytes: pngBytes.byteLength,
      storageKey: "to-let/room.png",
      listing: { id: LISTING_ID, posterId: OTHER_STUDENT_ID, isApproved: false },
    });
    mockReadPrivateFile.mockResolvedValueOnce({
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue(pngBytes);
          controller.close();
        },
      }),
      contentType: "image/png",
    });

    const adminRes = await photoGet(req, { params: Promise.resolve({ photoId: PHOTO_ID }) });
    expect(adminRes.status).toBe(200);
    expect(adminRes.headers.get("Content-Security-Policy")).toBe("default-src 'none'; sandbox");
    expect(adminRes.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("cleans up stored photo blobs on delete and enforces ownership on booked toggle", async () => {
    mockListingFindUnique.mockResolvedValueOnce({
      id: LISTING_ID,
      posterId: OTHER_STUDENT_ID,
      isBooked: false,
    });
    const notOwnerRes = await toggleToLetBooked(LISTING_ID, true);
    expect(notOwnerRes.error).toMatch(/own listings/i);

    mockListingFindUnique.mockResolvedValueOnce({
      id: LISTING_ID,
      posterId: STUDENT_ID,
      photos: [
        { storageKey: "to-let/p1.jpg" },
        { storageKey: null },
        { storageKey: "to-let/p2.webp" },
      ],
    });
    mockListingDelete.mockResolvedValueOnce({ id: LISTING_ID });

    const delRes = await deleteToLetListing(LISTING_ID);
    expect(delRes).toEqual({ success: true });
    expect(mockDeleteStoredFile).toHaveBeenCalledTimes(2);
    expect(mockDeleteStoredFile).toHaveBeenCalledWith("to-let/p1.jpg");
    expect(mockDeleteStoredFile).toHaveBeenCalledWith("to-let/p2.webp");
  });

  it("blocks self-flagging and duplicate flags while marking reported listings for Admin review", async () => {
    mockListingFindUnique.mockResolvedValueOnce({
      id: LISTING_ID,
      posterId: STUDENT_ID,
      isApproved: true,
    });
    const selfFlag = await flagToLetListing(LISTING_ID, "test");
    expect(selfFlag.error).toMatch(/cannot report your own/i);

    mockListingFindUnique.mockResolvedValueOnce({
      id: LISTING_ID,
      posterId: OTHER_STUDENT_ID,
      isApproved: true,
    });
    mockFlagFindUnique.mockResolvedValueOnce(null);
    mockFlagCreate.mockResolvedValueOnce({ id: "flag1" });
    mockListingUpdate.mockResolvedValueOnce({ id: LISTING_ID });

    const okFlag = await flagToLetListing(LISTING_ID, "Fake broker listing");
    expect(okFlag).toEqual({ success: true });
    expect(mockListingUpdate).toHaveBeenCalledWith({
      where: { id: LISTING_ID },
      data: { isFlagged: true },
    });

    mockListingFindUnique.mockResolvedValueOnce({
      id: LISTING_ID,
      posterId: OTHER_STUDENT_ID,
      isApproved: true,
    });
    mockFlagFindUnique.mockResolvedValueOnce({ id: "flag1" });
    const dupFlag = await flagToLetListing(LISTING_ID, "Duplicate");
    expect(dupFlag.error).toMatch(/already reported/i);
  });
});
