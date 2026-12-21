import { DEFAULT_GEMINI_MODEL } from "@/lib/constants";

export const DEFAULT_OPENAI_MODEL = "gpt-4.1-mini";

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

export function getOpenAiModel(): string {
  return process.env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL;
}

interface GeminiPartLike {
  text?: unknown;
  thought?: unknown;
}

interface GeminiCandidateResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiPartLike[];
    };
  }>;
}

/**
 * Extracts non-thinking text parts from raw Gemini REST generateContent responses.
 * Safely skips Gemini 2.5/3.x `{ thought: true }` parts so JSON/OCR parsing never breaks.
 */
export function extractGeminiCandidateText(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const parts = (data as GeminiCandidateResponse).candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .filter(
      (part): part is { text: string; thought?: unknown } =>
        Boolean(part) && part.thought !== true && typeof part.text === "string"
    )
    .map((part) => part.text)
    .join("")
    .trim();
}

export function isTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = "name" in err ? String((err as { name?: unknown }).name) : "";
  const message = "message" in err ? String((err as { message?: unknown }).message) : "";
  return (
    name === "TimeoutError" ||
    name === "AbortError" ||
    /timeout|timed out|aborted/i.test(message)
  );
}
