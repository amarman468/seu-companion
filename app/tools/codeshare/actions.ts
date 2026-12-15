"use server";

import { randomBytes } from "crypto";
import { headers } from "next/headers";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { checkPersistentRateLimit, resolveClientIp } from "@/lib/rate-limit";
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
    .max(50_000, "Code must be under 50,000 characters"),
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

export interface PublicCodeSnippet {
  slug: string;
  title: string;
  language: string;
  code: string;
  authorName: string | null;
  views: number;
  expiresAt: string;
  createdAt: string;
}

export async function createCodeSnippetAction(
  raw: z.input<typeof createSnippetSchema>
): Promise<{ ok: true; slug: string } | { ok: false; error: string }> {
  try {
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

    // Opportunistic expired snippet cleanup (best effort, bounded)
    void prisma.codeSnippet
      .deleteMany({ where: { expiresAt: { lt: new Date() } } })
      .catch(() => {});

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

export async function getCodeSnippetBySlug(slug: string): Promise<PublicCodeSnippet | null> {
  const clean = String(slug || "")
    .trim()
    .toLowerCase();
  if (!/^[a-z0-9]{4,16}$/.test(clean)) return null;

  try {
    const snippet = await prisma.codeSnippet.findUnique({ where: { slug: clean } });
    if (!snippet) return null;
    if (snippet.expiresAt.getTime() < Date.now()) {
      void prisma.codeSnippet.delete({ where: { id: snippet.id } }).catch(() => {});
      return null;
    }

    const updated = await prisma.codeSnippet
      .update({
        where: { id: snippet.id },
        data: { views: { increment: 1 } },
        select: { views: true },
      })
      .catch(() => ({ views: snippet.views }));

    return {
      slug: snippet.slug,
      title: snippet.title,
      language: snippet.language,
      code: snippet.code,
      authorName: snippet.authorName,
      views: updated.views,
      expiresAt: snippet.expiresAt.toISOString(),
      createdAt: snippet.createdAt.toISOString(),
    };
  } catch {
    return null;
  }
}
