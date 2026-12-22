import "server-only";
import { headers } from "next/headers";
import { after } from "next/server";
import prisma from "@/lib/prisma";
import { checkPersistentRateLimit, resolveClientIp } from "@/lib/rate-limit";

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

export async function getCodeSnippetBySlug(slug: string): Promise<PublicCodeSnippet | null> {
  const clean = String(slug || "")
    .trim()
    .toLowerCase();
  if (!/^[a-z0-9]{4,16}$/.test(clean)) return null;

  try {
    const snippet = await prisma.codeSnippet.findUnique({ where: { slug: clean } });
    if (!snippet) return null;
    if (snippet.expiresAt.getTime() < Date.now()) {
      const snippetId = snippet.id;
      const deleteExpired = async () => {
        try {
          await prisma.codeSnippet.delete({ where: { id: snippetId } });
        } catch {
          // Ignore already-deleted or transient DB errors during expired cleanup
        }
      };
      try {
        after(deleteExpired);
      } catch {
        // Fallback outside Next.js request scope (e.g. unit tests)
        void deleteExpired();
      }
      return null;
    }

    let views = snippet.views;
    try {
      const hdrs = await headers();
      const ip = resolveClientIp(hdrs) || "anon";
      const rl = await checkPersistentRateLimit(`codeshare-view:${ip}:${clean}`, {
        maxRequests: 1,
        windowSeconds: 1800,
      });
      if (rl.success) {
        const updated = await prisma.codeSnippet.update({
          where: { id: snippet.id },
          data: { views: { increment: 1 } },
          select: { views: true },
        });
        views = updated.views;
      }
    } catch {
      // Non-fatal view counter skip
    }

    return {
      slug: snippet.slug,
      title: snippet.title,
      language: snippet.language,
      code: snippet.code,
      authorName: snippet.authorName,
      views,
      expiresAt: snippet.expiresAt.toISOString(),
      createdAt: snippet.createdAt.toISOString(),
    };
  } catch {
    return null;
  }
}
