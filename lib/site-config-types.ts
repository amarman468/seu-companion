import { z } from "zod";
import {
  getMembershipPlans,
  getPaymentChannels,
  type MembershipPlan,
  type PaymentChannels,
  type PlanCode,
} from "@/lib/membership";
import { SEU_BUS_SCHEDULES, type BusRoute } from "@/lib/bus-schedules";
import { BANGLADESH_HACKATHONS, type HackathonEvent } from "@/lib/hackathons-data";
import {
  SEU_CAMPUS_PLACES,
  SEU_CLUBS,
  SEU_POLICY_FAQ,
  type CampusPlace,
  type SeuClubInfo,
  type SeuPolicyFaqItem,
} from "@/lib/campus-guide-data";
import { ALLOWED_CHAT_REACTIONS, UNICHAT_ROOMS } from "@/lib/unichat-utils";

export const SITE_CONFIG_KEYS = {
  appSettings: "app_settings",
  membershipConfig: "membership_config",
  busRoutes: "bus_routes",
  hackathons: "hackathons",
  campusGuide: "campus_guide",
  unichatConfig: "unichat_config",
} as const;

export type SiteConfigKey = (typeof SITE_CONFIG_KEYS)[keyof typeof SITE_CONFIG_KEYS];

// ─── 1. Global App Settings, Maintenance & Feature Flags ────────────────────

export const featureFlagsSchema = z.object({
  registrations: z.boolean(),
  paymentSubmissions: z.boolean(),
  aiChat: z.boolean(),
  floatingAiWidget: z.boolean(),
  uniChat: z.boolean(),
  campusMart: z.boolean(),
  questionBank: z.boolean(),
  forum: z.boolean(),
  resources: z.boolean(),
  bloodDonors: z.boolean(),
  cpLeaderboard: z.boolean(),
  codeShare: z.boolean(),
  busLiveTracking: z.boolean(),
});

export type FeatureFlags = z.infer<typeof featureFlagsSchema>;
export type FeatureFlagKey = keyof FeatureFlags;

export const safeLinkSchema = z
  .string()
  .trim()
  .max(300)
  .refine(
    (v) => !v || v.startsWith("/") || /^https:\/\//i.test(v),
    "Link must be a relative /path or https:// URL"
  );

export const appSettingsSchema = z.object({
  maintenanceMode: z.boolean(),
  maintenanceMessage: z.string().trim().max(400),
  banner: z.object({
    enabled: z.boolean(),
    message: z.string().trim().max(260),
    variant: z.enum(["info", "warning", "urgent"]),
    href: safeLinkSchema.optional().default(""),
    ctaLabel: z.string().trim().max(40).optional().default(""),
  }),
  features: featureFlagsSchema,
  currentSemesterOverride: z.string().trim().max(40).default(""),
  ai: z.object({
    geminiModelOverride: z.string().trim().max(80).default(""),
    openAiModelOverride: z.string().trim().max(80).default(""),
    chatDailyLimitOverride: z.number().int().min(1).max(1000).nullable().default(null),
  }),
});

export type AppSettings = z.infer<typeof appSettingsSchema>;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  maintenanceMode: false,
  maintenanceMessage:
    "SEU Companion is undergoing scheduled maintenance. Please check back in a few minutes.",
  banner: {
    enabled: false,
    message: "",
    variant: "info",
    href: "",
    ctaLabel: "",
  },
  features: {
    registrations: true,
    paymentSubmissions: true,
    aiChat: true,
    floatingAiWidget: true,
    uniChat: true,
    campusMart: true,
    questionBank: true,
    forum: true,
    resources: true,
    bloodDonors: true,
    cpLeaderboard: true,
    codeShare: true,
    busLiveTracking: true,
  },
  currentSemesterOverride: "",
  ai: {
    geminiModelOverride: "",
    openAiModelOverride: "",
    chatDailyLimitOverride: null,
  },
};

export function mergeAppSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== "object") return DEFAULT_APP_SETTINGS;
  const obj = raw as Record<string, unknown>;
  const candidate = {
    ...DEFAULT_APP_SETTINGS,
    ...obj,
    banner: {
      ...DEFAULT_APP_SETTINGS.banner,
      ...(obj.banner && typeof obj.banner === "object" ? (obj.banner as Record<string, unknown>) : {}),
    },
    features: {
      ...DEFAULT_APP_SETTINGS.features,
      ...(obj.features && typeof obj.features === "object"
        ? (obj.features as Record<string, unknown>)
        : {}),
    },
    ai: {
      ...DEFAULT_APP_SETTINGS.ai,
      ...(obj.ai && typeof obj.ai === "object" ? (obj.ai as Record<string, unknown>) : {}),
    },
  };
  const parsed = appSettingsSchema.safeParse(candidate);
  return parsed.success ? parsed.data : DEFAULT_APP_SETTINGS;
}

// ─── 2. Membership Plans & Payment Channels Config ──────────────────────────

export const membershipConfigSchema = z.object({
  semesterPriceBdt: z.number().int().min(1).max(100_000),
  semesterDurationDays: z.number().int().min(1).max(1095),
  semesterName: z.string().trim().min(2).max(60),
  semesterBadge: z.string().trim().max(30),
  semesterDescription: z.string().trim().max(260),
  lifetimePriceBdt: z.number().int().min(1).max(100_000),
  lifetimeName: z.string().trim().min(2).max(60),
  lifetimeBadge: z.string().trim().max(30),
  lifetimeDescription: z.string().trim().max(260),
  bkashNumber: z.string().trim().max(30),
  bkashType: z.string().trim().max(30),
  nagadNumber: z.string().trim().max(30),
  nagadType: z.string().trim().max(30),
  supportWhatsapp: z.string().trim().max(40),
  supportEmail: z.string().trim().max(120),
});

export type MembershipConfig = z.infer<typeof membershipConfigSchema>;

export function getDefaultMembershipConfig(): MembershipConfig {
  const plans = getMembershipPlans();
  const channels = getPaymentChannels();
  return {
    semesterPriceBdt: plans.SEMESTER.priceBdt,
    semesterDurationDays: plans.SEMESTER.durationDays ?? 120,
    semesterName: plans.SEMESTER.name,
    semesterBadge: plans.SEMESTER.badge,
    semesterDescription: plans.SEMESTER.description,
    lifetimePriceBdt: plans.LIFETIME.priceBdt,
    lifetimeName: plans.LIFETIME.name,
    lifetimeBadge: plans.LIFETIME.badge,
    lifetimeDescription: plans.LIFETIME.description,
    bkashNumber: channels.bkashNumber,
    bkashType: channels.bkashType,
    nagadNumber: channels.nagadNumber,
    nagadType: channels.nagadType,
    supportWhatsapp: channels.supportWhatsapp,
    supportEmail: channels.supportEmail,
  };
}

export function mergeMembershipConfig(raw: unknown): MembershipConfig {
  const defaults = getDefaultMembershipConfig();
  if (!raw || typeof raw !== "object") return defaults;
  const parsed = membershipConfigSchema.safeParse({
    ...defaults,
    ...(raw as Record<string, unknown>),
  });
  return parsed.success ? parsed.data : defaults;
}

export function buildPlansFromConfig(cfg: MembershipConfig): Record<PlanCode, MembershipPlan> {
  return {
    SEMESTER: {
      code: "SEMESTER",
      name: cfg.semesterName,
      badge: cfg.semesterBadge,
      priceBdt: cfg.semesterPriceBdt,
      durationDays: cfg.semesterDurationDays,
      durationLabel: `${cfg.semesterDurationDays} days (1 full SEU semester)`,
      description: cfg.semesterDescription,
    },
    LIFETIME: {
      code: "LIFETIME",
      name: cfg.lifetimeName,
      badge: cfg.lifetimeBadge,
      priceBdt: cfg.lifetimePriceBdt,
      durationDays: null,
      durationLabel: "One-time payment · Never expires",
      description: cfg.lifetimeDescription,
    },
  };
}

export function buildChannelsFromConfig(cfg: MembershipConfig): PaymentChannels {
  return {
    bkashNumber: cfg.bkashNumber,
    bkashType: cfg.bkashType || "Personal",
    nagadNumber: cfg.nagadNumber,
    nagadType: cfg.nagadType || "Personal",
    supportWhatsapp: cfg.supportWhatsapp,
    supportEmail: cfg.supportEmail,
  };
}

// ─── 3. Bus Routes, Hackathons & Campus Guide Schemas ───────────────────────

export const busStopSchema = z.object({
  name: z.string().trim().min(1).max(120),
  location: z.string().trim().max(160).optional(),
  time: z.string().trim().min(1).max(40),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const busRouteSchema = z.object({
  id: z.string().trim().min(1).max(40),
  name: z.string().trim().min(2).max(140),
  shortName: z.string().trim().min(1).max(100),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Use #RRGGBB hex color"),
  returnTime: z.string().trim().min(1).max(40),
  returnLocation: z.string().trim().min(1).max(120),
  stops: z.array(busStopSchema).min(1).max(80),
});

export const busRoutesArraySchema = z.array(busRouteSchema).min(1).max(30);

export const hackathonEventSchema = z.object({
  id: z.string().trim().min(1).max(120),
  title: z.string().trim().min(2).max(180),
  organizer: z.string().trim().min(2).max(140),
  dateStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  dateEnd: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  venue: z.string().trim().min(2).max(160),
  mode: z.enum(["In-Person", "Online", "Hybrid"]),
  category: z.enum(["Hackathon", "ICPC / CP", "AI / ML", "Datathon", "CTF / Cyber"]),
  prizePool: z.string().trim().max(140).optional(),
  registrationUrl: z
    .string()
    .trim()
    .max(400)
    .refine((v) => !v || /^https:\/\//i.test(v), "Registration URL must start with https://")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  summary: z.string().trim().min(5).max(600),
  tags: z.array(z.string().trim().min(1).max(40)).max(10),
});

export const hackathonsArraySchema = z.array(hackathonEventSchema).max(150);

export const campusPlaceSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(2).max(140),
  floor: z.string().trim().min(1).max(80),
  room: z.string().trim().min(1).max(100),
  category: z.enum(["Administration", "Student Facilities", "Academic & Labs", "Support"]),
  description: z.string().trim().min(3).max(500),
  hours: z.string().trim().max(80).optional(),
});

export const seuPolicyFaqSchema = z.object({
  id: z.string().trim().min(1).max(80),
  category: z.enum([
    "Waivers & Tuition",
    "Registration & Drop",
    "Exams & Grading",
    "Campus & Records",
  ]),
  question: z.string().trim().min(4).max(260),
  answer: z.string().trim().min(5).max(1500),
});

export const seuClubSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(2).max(140),
  shortName: z.string().trim().min(1).max(60),
  badge: z.string().trim().min(1).max(12),
  category: z.enum(["Tech & Engineering", "Culture & Debate", "Sports & Welfare", "Business & Law"]),
  description: z.string().trim().min(5).max(600),
  activities: z.array(z.string().trim().min(1).max(120)).max(12),
  facebookUrl: z
    .string()
    .trim()
    .max(400)
    .refine((v) => !v || /^https:\/\//i.test(v), "URL must start with https://")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  websiteUrl: z
    .string()
    .trim()
    .max(400)
    .refine((v) => !v || /^https:\/\//i.test(v), "URL must start with https://")
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export const campusGuideDataSchema = z.object({
  places: z.array(campusPlaceSchema).max(100),
  clubs: z.array(seuClubSchema).max(80),
  faqs: z.array(seuPolicyFaqSchema).max(100),
});

export interface CampusGuideConfig {
  places: CampusPlace[];
  clubs: SeuClubInfo[];
  faqs: SeuPolicyFaqItem[];
}

export const DEFAULT_CAMPUS_GUIDE: CampusGuideConfig = {
  places: SEU_CAMPUS_PLACES,
  clubs: SEU_CLUBS,
  faqs: SEU_POLICY_FAQ,
};

export function mergeBusRoutes(raw: unknown): BusRoute[] {
  const parsed = busRoutesArraySchema.safeParse(raw);
  return parsed.success ? parsed.data : SEU_BUS_SCHEDULES;
}

export function mergeHackathons(raw: unknown): HackathonEvent[] {
  const parsed = hackathonsArraySchema.safeParse(raw);
  return parsed.success ? parsed.data : BANGLADESH_HACKATHONS;
}

export function mergeCampusGuide(raw: unknown): CampusGuideConfig {
  const parsed = campusGuideDataSchema.safeParse(raw);
  return parsed.success ? parsed.data : DEFAULT_CAMPUS_GUIDE;
}

// ─── 4. UniChat Live Messenger Configuration ────────────────────────────────

export const UNICHAT_ACCENT_PRESETS = [
  "from-amber-400 to-amber-500",
  "from-blue-400 to-indigo-500",
  "from-rose-400 to-pink-500",
  "from-emerald-400 to-teal-500",
  "from-violet-400 to-purple-500",
  "from-cyan-400 to-sky-500",
  "from-orange-400 to-red-500",
] as const;

export type UniChatAccentPreset = (typeof UNICHAT_ACCENT_PRESETS)[number];

export const uniChatRoomConfigSchema = z.object({
  id: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Room ID must be at least 2 characters")
    .max(24, "Room ID must be 24 characters or fewer")
    .regex(/^[a-z0-9-]+$/, "Room ID must use lowercase letters, numbers, or hyphens"),
  label: z.string().trim().min(2).max(32),
  shortDesc: z.string().trim().min(2).max(80),
  desc: z.string().trim().min(2).max(180),
  accent: z.enum(UNICHAT_ACCENT_PRESETS).default("from-amber-400 to-amber-500"),
  isReadOnly: z.boolean().default(false),
  isHidden: z.boolean().default(false),
});

export type UniChatRoomConfig = z.infer<typeof uniChatRoomConfigSchema>;

export const uniChatConfigSchema = z.object({
  rooms: z
    .array(uniChatRoomConfigSchema)
    .min(1, "Keep at least one UniChat channel")
    .max(20, "Maximum 20 UniChat channels")
    .refine(
      (rooms) => new Set(rooms.map((r) => r.id)).size === rooms.length,
      "Room IDs must be unique"
    )
    .refine(
      (rooms) => rooms.some((r) => !r.isHidden),
      "At least one room must remain visible"
    ),
  maxMessageLength: z.number().int().min(100).max(2000),
  slowModeSeconds: z.number().int().min(0).max(300),
  editWindowMinutes: z.number().int().min(0).max(1440),
  pollIntervalSeconds: z.number().int().min(2).max(30),
  allowedReactions: z.array(z.string().trim().min(1).max(8)).min(1).max(10),
  blockedWords: z.array(z.string().trim().toLowerCase().min(2).max(40)).max(100),
  welcomeNotice: z.string().trim().max(240),
});

export type UniChatConfig = z.infer<typeof uniChatConfigSchema>;

export const DEFAULT_UNICHAT_CONFIG: UniChatConfig = {
  rooms: UNICHAT_ROOMS.map((r) => ({
    id: r.id,
    label: r.label,
    shortDesc: r.shortDesc,
    desc: r.desc,
    accent: r.accent,
    isReadOnly: false,
    isHidden: false,
  })),
  maxMessageLength: 800,
  slowModeSeconds: 0,
  editWindowMinutes: 15,
  pollIntervalSeconds: 3,
  allowedReactions: [...ALLOWED_CHAT_REACTIONS],
  blockedWords: [],
  welcomeNotice: "",
};

export function mergeUniChatConfig(raw: unknown): UniChatConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_UNICHAT_CONFIG;
  const candidate = {
    ...DEFAULT_UNICHAT_CONFIG,
    ...(raw as Record<string, unknown>),
  };
  const parsed = uniChatConfigSchema.safeParse(candidate);
  return parsed.success ? parsed.data : DEFAULT_UNICHAT_CONFIG;
}
