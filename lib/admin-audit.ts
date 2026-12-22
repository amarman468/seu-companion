import "server-only";

import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";

export interface RecordAdminAuditInput {
  adminId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  summary: string;
  metadata?: Record<string, unknown> | null;
}

/**
 * Records an immutable audit trail entry for admin mutations.
 * Non-fatal: logging failures are warned and never block a legitimate admin mutation.
 */
export async function recordAdminAudit(input: RecordAdminAuditInput): Promise<void> {
  try {
    await prisma.adminAuditLog.create({
      data: {
        adminId: input.adminId || null,
        action: input.action.slice(0, 80),
        targetType: input.targetType.slice(0, 60),
        targetId: input.targetId ? input.targetId.slice(0, 120) : null,
        summary: input.summary.slice(0, 300),
        metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  } catch (err) {
    console.warn("[admin-audit] Failed to record audit log:", err);
  }
}
