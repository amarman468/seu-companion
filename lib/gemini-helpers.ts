import { DEFAULT_GEMINI_MODEL } from "@/lib/constants";
import { getLiveAppSettings, getLiveUiConfig } from "@/lib/site-config";
import { DEFAULT_APP_SETTINGS, DEFAULT_UI_CONFIG } from "@/lib/site-config-types";

export const DEFAULT_OPENAI_MODEL = "gpt-4.1-mini";

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

export function getOpenAiModel(): string {
  return process.env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL;
}

export async function resolveLiveAiModels(): Promise<{
  geminiModel: string;
  openAiModel: string;
}> {
  let settings = DEFAULT_APP_SETTINGS;
  try {
    if (typeof getLiveAppSettings === "function") {
      settings = await getLiveAppSettings();
    }
  } catch {
    // Fallback to env defaults
  }
  return {
    geminiModel: settings.ai.geminiModelOverride?.trim() || getGeminiModel(),
    openAiModel: settings.ai.openAiModelOverride?.trim() || getOpenAiModel(),
  };
}

export async function assertAiRouteAllowed(
  role?: string | null,
  routePaths?: string | string[]
): Promise<{ status: 403 | 503; error: string } | null> {
  if (role === "ADMIN") return null;

  let settings = DEFAULT_APP_SETTINGS;
  let ui = DEFAULT_UI_CONFIG;
  try {
    const [loadedSettings, loadedUi] = await Promise.all([
      typeof getLiveAppSettings === "function" ? getLiveAppSettings() : DEFAULT_APP_SETTINGS,
      typeof getLiveUiConfig === "function" ? getLiveUiConfig() : DEFAULT_UI_CONFIG,
    ]);
    settings = loadedSettings;
    ui = loadedUi;
  } catch {
    return null;
  }

  if (settings.maintenanceMode) {
    return {
      status: 503,
      error:
        settings.maintenanceMessage ||
        "SEU Companion is undergoing scheduled maintenance. Please check back shortly.",
    };
  }

  if (!settings.features.aiChat) {
    return {
      status: 503,
      error: "AI features are temporarily paused by Campus Admin.",
    };
  }

  if (routePaths) {
    const paths = Array.isArray(routePaths) ? routePaths : [routePaths];
    if (paths.some((p) => Boolean(ui.pageOverrides[p]?.isReadOnly))) {
      return {
        status: 403,
        error: "This workspace is currently set to read-only by Campus Admin.",
      };
    }
  }

  return null;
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
