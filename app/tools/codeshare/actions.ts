"use server";

import { randomBytes } from "crypto";
import { headers } from "next/headers";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { checkPersistentRateLimit, resolveClientIp } from "@/lib/rate-limit";
import { getLiveAppSettings } from "@/lib/site-config";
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
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += SLUG_ALPHABET[bytes[i] % SLUG_ALPHABET.length];
  }
  return out;
}

export async function createCodeSnippetAction(
  raw: z.input<typeof createSnippetSchema>
): Promise<{ ok: true; slug: string } | { ok: false; error: string }> {
  try {
    const settings = await getLiveAppSettings();
    if (!settings.features.codeShare) {
      return { ok: false, error: "CodeShare creation is temporarily paused by the administrator." };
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
      void prisma.codeSnippet
        .findMany({
          where: { expiresAt: { lt: new Date() } },
          select: { id: true },
          take: 200,
        })
        .then((stale) => {
          if (stale.length > 0) {
            return prisma.codeSnippet.deleteMany({
              where: { id: { in: stale.map((s) => s.id) } },
            });
          }
        })
        .catch(() => {});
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
