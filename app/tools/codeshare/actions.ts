"use server";

import { randomInt } from "crypto";
import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { checkPersistentRateLimit, resolveClientIp } from "@/lib/rate-limit";
import {
  assertPageWritable,
  getLiveAppSettings,
  isFeatureEnabledForRole,
} from "@/lib/site-config";
import { CODESHARE_LANGUAGES } from "./constants";

const VALID_LANG_IDS = new Set<string>(CODESHARE_LANGUAGES.map((l) => l.id));

const createSnippetSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(100, "Title is too long"),
  language: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => VALID_LANG_IDS.has(v), "Unsupported language"),
  code: z
    .string()
    .min(1, "Code cannot be empty")
    .max(50_000, "Code must be under 50,000 characters")
    .refine((v) => v.trim().length > 0, "Code cannot be only whitespace"),
  authorName: z.string().trim().max(50).optional().default(""),
  expiryHours: z.enum(["24", "168", "720"]).default("168"),
});

const SLUG_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function generateSlug(length = 7): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += SLUG_ALPHABET[randomInt(0, SLUG_ALPHABET.length)];
  }
  return out;
}

export async function createCodeSnippetAction(
  raw: z.input<typeof createSnippetSchema>
): Promise<{ ok: true; slug: string } | { ok: false; error: string }> {
  try {
    let role: string | null = null;
    let isBanned = false;
    try {
      const session = await auth();
      if (session?.user?.id) {
        const dbUser = await prisma.user.findUnique({
          where: { id: session.user.id },
          select: { role: true, isBanned: true },
        });
        if (dbUser) {
          isBanned = dbUser.isBanned;
          role = dbUser.isBanned ? null : dbUser.role;
        }
      }
    } catch {
      // Public CodeShare works without a session even if auth() fails outside request context
    }

    if (isBanned) {
      return { ok: false, error: "Account is unavailable or suspended." };
    }

    if (role !== "ADMIN" && typeof getLiveAppSettings === "function") {
      const appSettings = await getLiveAppSettings();
      if (appSettings?.maintenanceMode) {
        return {
          ok: false,
          error:
            appSettings.maintenanceMessage ||
            "SEU Companion is undergoing scheduled maintenance. Please check back shortly.",
        };
      }
    }

    const featureEnabled =
      typeof isFeatureEnabledForRole === "function"
        ? await isFeatureEnabledForRole("codeShare", role)
        : role === "ADMIN" ||
          (typeof getLiveAppSettings === "function"
            ? (await getLiveAppSettings()).features.codeShare !== false
            : true);
    if (!featureEnabled) {
      return { ok: false, error: "CodeShare creation is temporarily paused by the administrator." };
    }

    if (typeof assertPageWritable === "function") {
      const readOnlyErr = await assertPageWritable("/tools/codeshare", role, "CodeShare");
      if (readOnlyErr) {
        return { ok: false, error: readOnlyErr };
      }
    }

    const parsed = createSnippetSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || "Invalid snippet input" };
    }

    const hdrs = await headers();
    const ip = resolveClientIp(hdrs) || "unknown";
    const rl = await checkPersistentRateLimit(`codeshare-create:${ip}`, {
      maxRequests: 20,
      windowSeconds: 3600,
    });
    if (!rl.success) {
      return {
        ok: false,
        error: `Share limit reached. Try again in ${Math.ceil(rl.resetInSeconds / 60)} min.`,
      };
    }

    const hours = Number(parsed.data.expiryHours);
    const expiresAt = new Date(Date.now() + hours * 3600_000);

    // Opportunistic bounded expired snippet cleanup (~5% of creates, capped at 200 rows)
    if (Math.random() < 0.05) {
      const cleanup = async () => {
        try {
          const stale = await prisma.codeSnippet.findMany({
            where: { expiresAt: { lt: new Date() } },
            select: { id: true },
            take: 200,
          });
          if (stale.length > 0) {
            await prisma.codeSnippet.deleteMany({
              where: { id: { in: stale.map((s) => s.id) } },
            });
          }
        } catch {
          // Non-fatal cleanup error
        }
      };
      try {
        if (typeof after === "function") {
          after(cleanup);
        } else {
          void cleanup();
        }
      } catch {
        // Ignore if called outside Next.js request scope
      }
    }

    for (let attempt = 0; attempt < 5; attempt++) {
      const slug = generateSlug(7);
      try {
        await prisma.codeSnippet.create({
          data: {
            slug,
            title: parsed.data.title,
            language: parsed.data.language,
            code: parsed.data.code,
            authorName: parsed.data.authorName || null,
            expiresAt,
          },
        });
        return { ok: true, slug };
      } catch (err) {
        if (
          err &&
          typeof err === "object" &&
          "code" in err &&
          (err as { code: string }).code === "P2002"
        ) {
          continue;
        }
        throw err;
      }
    }

    return { ok: false, error: "Could not allocate a unique share link. Please try again." };
  } catch (err) {
    console.error("createCodeSnippetAction error:", err);
    return { ok: false, error: "Failed to save code snippet." };
  }
}
