import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "fs/promises";
import path from "path";

vi.mock("server-only", () => ({}));

import { putPrivateImage, readPrivateFile, deleteStoredFile } from "@/lib/storage";

describe("Local Storage Path Traversal Protection", () => {
  const prevDriver = process.env.STORAGE_DRIVER;
  const createdKeys: string[] = [];

  beforeEach(() => {
    process.env.STORAGE_DRIVER = "local";
  });

  afterEach(async () => {
    for (const key of createdKeys.splice(0)) {
      await deleteStoredFile(key).catch(() => {});
    }
    if (prevDriver === undefined) delete process.env.STORAGE_DRIVER;
    else process.env.STORAGE_DRIVER = prevDriver;
  });

  it("stores, reads, and deletes a valid private image while rejecting path traversal keys", async () => {
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const stored = await putPrivateImage(pngBytes, "image/png", "test-suite");
    createdKeys.push(stored.key);

    const loaded = await readPrivateFile(stored.key);
    expect(loaded).not.toBeNull();
    expect(loaded?.contentType).toBe("image/png");

    // Attempt traversal outside .uploads
    expect(await readPrivateFile("../../package.json")).toBeNull();
    expect(await readPrivateFile("../.uploads-sibling/secret.png")).toBeNull();
    expect(await readPrivateFile("https://evil.example/file.png")).toBeNull();

    // Attempt traversal delete on package.json — package.json MUST remain untouched
    await deleteStoredFile("../../package.json");
    const pkgStat = await fs.stat(path.join(process.cwd(), "package.json"));
    expect(pkgStat.isFile()).toBe(true);

    // Legitimate delete removes the stored private file
    await deleteStoredFile(stored.key);
    expect(await readPrivateFile(stored.key)).toBeNull();
  });
});
