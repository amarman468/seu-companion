// Vitest setup file - runs before each test file
import { vi } from "vitest";

// Mock Prisma client for all tests (both default and named export)
vi.mock("@/lib/prisma", () => {
  const prismaMock = {
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
    user: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    department: {
      findUnique: vi.fn(),
    },
    classSchedule: {
      findMany: vi.fn(),
    },
  };
  return {
    default: prismaMock,
    prisma: prismaMock,
  };
});
