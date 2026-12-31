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
  uiConfig: "ui_config",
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
  toLet: z.boolean(),
  questionBank: z.boolean(),
  forum: z.boolean(),
  resources: z.boolean(),
  bloodDonors: z.boolean(),
  cpLeaderboard: z.boolean(),
  codeShare: z.boolean(),
  busLiveTracking: z.boolean(),
  umsSync: z.boolean(),
});

export type FeatureFlags = z.infer<typeof featureFlagsSchema>;
export type FeatureFlagKey = keyof FeatureFlags;

export const safeLinkSchema = z
  .string()
  .trim()
  .max(300)
  .refine(
    (v) => !v || /^\/(?![/\\])/.test(v) || /^https:\/\//i.test(v),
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
    toLet: true,
    questionBank: true,
    forum: true,
    resources: true,
    bloodDonors: true,
    cpLeaderboard: true,
    codeShare: true,
    busLiveTracking: true,
    umsSync: true,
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
  if (!parsed.success) {
    console.error("[site-config] Invalid app_settings payload; falling back to defaults:", parsed.error.issues[0]);
    return DEFAULT_APP_SETTINGS;
  }
  return parsed.data;
}

// ─── 2. Membership Plans & Payment Channels Config ──────────────────────────

export const membershipConfigSchema = z.object({
  semesterPriceBdt: z.number().int().min(1).max(100_000),
  semesterDurationDays: z.number().int().min(1).max(1095),
  freeFirstSemesterEnabled: z.boolean().default(true),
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
  supportEmail: z
    .string()
    .trim()
    .max(120)
    .refine(
      (v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
      "Invalid support email format"
    ),
});

export type MembershipConfig = z.infer<typeof membershipConfigSchema>;

export function getDefaultMembershipConfig(): MembershipConfig {
  const plans = getMembershipPlans();
  const channels = getPaymentChannels();
  return {
    semesterPriceBdt: plans.SEMESTER.priceBdt,
    semesterDurationDays: plans.SEMESTER.durationDays ?? 120,
    freeFirstSemesterEnabled: true,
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
  if (!parsed.success) {
    console.error("[site-config] Invalid membership_config payload; falling back to defaults:", parsed.error.issues[0]);
    return defaults;
  }
  return parsed.data;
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

// ─── 5. Global Studio Design, Branding, Page Overrides & Module Policies ───

export const UI_ACCENT_IDS = ["amber", "emerald", "indigo", "cyan", "rose", "violet"] as const;
export type UiAccentId = (typeof UI_ACCENT_IDS)[number];

export interface UiAccentPresetMeta {
  id: UiAccentId;
  label: string;
  description: string;
  swatch: string;
  darkAccent: string;
  lightAccent: string;
}

export const UI_ACCENT_PRESETS: readonly UiAccentPresetMeta[] = [
  {
    id: "amber",
    label: "SEU Gold",
    description: "Classic Southeast University navy & warm amber",
    swatch: "from-amber-400 to-amber-500",
    darkAccent: "#f59e0b",
    lightAccent: "#b45309",
  },
  {
    id: "emerald",
    label: "Emerald Studio",
    description: "Crisp academic emerald & slate workspace",
    swatch: "from-emerald-400 to-teal-500",
    darkAccent: "#10b981",
    lightAccent: "#047857",
  },
  {
    id: "indigo",
    label: "Royal Indigo",
    description: "Executive midnight slate & electric indigo",
    swatch: "from-indigo-400 to-blue-500",
    darkAccent: "#818cf8",
    lightAccent: "#4338ca",
  },
  {
    id: "cyan",
    label: "Ocean Cyan",
    description: "High-clarity teal-cyan technical studio",
    swatch: "from-cyan-400 to-sky-500",
    darkAccent: "#22d3ee",
    lightAccent: "#0369a1",
  },
  {
    id: "rose",
    label: "Crimson Rose",
    description: "Editorial coral-rose accent with crisp dark ink",
    swatch: "from-rose-400 to-pink-500",
    darkAccent: "#fb7185",
    lightAccent: "#be123c",
  },
  {
    id: "violet",
    label: "Violet Pro",
    description: "Modern AI studio violet highlight",
    swatch: "from-violet-400 to-purple-500",
    darkAccent: "#a78bfa",
    lightAccent: "#6d28d9",
  },
] as const;

export const UI_SURFACE_STYLES = ["studio", "glass", "contrast"] as const;
export type UiSurfaceStyle = (typeof UI_SURFACE_STYLES)[number];

export const UI_RADIUS_SCALES = ["compact", "studio", "plush"] as const;
export type UiRadiusScale = (typeof UI_RADIUS_SCALES)[number];

export const UI_DENSITIES = ["compact", "comfortable", "spacious"] as const;
export type UiDensity = (typeof UI_DENSITIES)[number];

export const UI_DEFAULT_MODES = ["dark", "light", "system"] as const;
export type UiDefaultMode = (typeof UI_DEFAULT_MODES)[number];

export interface ManagedPageCatalogEntry {
  path: string;
  group: "Dashboard" | "Academics" | "Community" | "Public Tools";
  defaultTitle: string;
  defaultSubtitle: string;
}

export const MANAGED_PAGES_CATALOG: readonly ManagedPageCatalogEntry[] = [
  { path: "/dashboard", group: "Dashboard", defaultTitle: "Student Dashboard", defaultSubtitle: "Daily classes, deadlines, CGPA snapshot, and live campus updates." },
  { path: "/dashboard/ums-sync", group: "Dashboard", defaultTitle: "UMS 1-Click Sync", defaultSubtitle: "Zero-password sync for your SEU profile, routine, CGPA, exams & tuition ledger." },
  { path: "/dashboard/profile", group: "Dashboard", defaultTitle: "Student Profile", defaultSubtitle: "Identity, department settings, avatar, and Student Pass status." },
  { path: "/dashboard/routine", group: "Academics", defaultTitle: "Class Routine", defaultSubtitle: "Weekly timetable, room alerts, and live class reminders." },
  { path: "/dashboard/advising", group: "Academics", defaultTitle: "Advising Planner", defaultSubtitle: "Zero-clash section builder and schedule comparison studio." },
  { path: "/dashboard/exams", group: "Academics", defaultTitle: "Exam Routine Studio", defaultSubtitle: "AI screenshot parser, clash checker, and seat-plan timeline." },
  { path: "/dashboard/question-bank", group: "Academics", defaultTitle: "Question Bank", defaultSubtitle: "Past midterm and final exam papers contributed by SEU students." },
  { path: "/dashboard/cgpa", group: "Academics", defaultTitle: "CGPA Tracker", defaultSubtitle: "Cloud-synced semester records, UMS OCR import, and target forecasting." },
  { path: "/dashboard/assignments", group: "Academics", defaultTitle: "Assignments & Deadlines", defaultSubtitle: "Track coursework, lab reports, and due dates across courses." },
  { path: "/dashboard/ai", group: "Academics", defaultTitle: "AI Study Studio", defaultSubtitle: "Instant course tutoring, note summaries, and smart practice quizzes." },
  { path: "/dashboard/resume", group: "Academics", defaultTitle: "ATS Resume Studio", defaultSubtitle: "Live editor, AI bullet polishing, and vector PDF export." },
  { path: "/dashboard/resources", group: "Academics", defaultTitle: "Study Resources", defaultSubtitle: "Curated slides, lab manuals, books, and lecture sheets." },
  { path: "/dashboard/chat", group: "Community", defaultTitle: "UniChat", defaultSubtitle: "Real-time SEU campus channels and department rooms." },
  { path: "/dashboard/mart", group: "Community", defaultTitle: "Campus Mart", defaultSubtitle: "Buy, sell, and discover student-run campus shops safely." },
  { path: "/dashboard/to-let", group: "Community", defaultTitle: "Campus To-Let", defaultSubtitle: "Verified student seats, rooms, sublets, flats & roommates near SEU Tejgaon." },
  { path: "/dashboard/forum", group: "Community", defaultTitle: "Student Forum", defaultSubtitle: "Department discussions, advising Q&A, and peer help." },
  { path: "/dashboard/faculty", group: "Community", defaultTitle: "Faculty Reviews", defaultSubtitle: "Student ratings, grading insights, and teaching style reviews." },
  { path: "/dashboard/events", group: "Community", defaultTitle: "Campus Events", defaultSubtitle: "Workshops, club fests, seminars, and SEU calendar events." },
  { path: "/dashboard/bus", group: "Community", defaultTitle: "Live Bus Tracker", defaultSubtitle: "Real-time SEU shuttle telemetry, stops, and route alerts." },
  { path: "/tools", group: "Public Tools", defaultTitle: "SEU Student Toolkit", defaultSubtitle: "Free instant calculators, academic references, and campus utilities." },
  { path: "/tools/cgpa", group: "Public Tools", defaultTitle: "Quick CGPA Calculator", defaultSubtitle: "Instant semester GPA and cumulative CGPA projection." },
  { path: "/tools/attendance", group: "Public Tools", defaultTitle: "75% Attendance Tracker", defaultSubtitle: "Know exactly how many classes you can skip or must attend." },
  { path: "/tools/tuition", group: "Public Tools", defaultTitle: "Tuition & Waiver Calculator", defaultSubtitle: "Official SEU per-credit tuition and merit waiver estimator." },
  { path: "/tools/marks", group: "Public Tools", defaultTitle: "Marks Target Tracker", defaultSubtitle: "Calculate the final exam score needed for your target grade." },
  { path: "/tools/cover-page", group: "Public Tools", defaultTitle: "Cover Page PDF Generator", defaultSubtitle: "Print-ready SEU assignment and lab report cover sheets." },
  { path: "/tools/codeshare", group: "Public Tools", defaultTitle: "CodeShare", defaultSubtitle: "Instant shareable links for lab assignments and snippets." },
  { path: "/tools/course-catalog", group: "Public Tools", defaultTitle: "Course Catalog", defaultSubtitle: "Search official SEU courses, credits, and faculty history." },
  { path: "/tools/curriculum", group: "Public Tools", defaultTitle: "Department Curricula", defaultSubtitle: "Interactive degree progress roadmap across 20 SEU programs." },
  { path: "/tools/hackathons", group: "Public Tools", defaultTitle: "Hackathons Bangladesh", defaultSubtitle: "Upcoming national hackathons, ICPC contests, and AI datathons." },
  { path: "/tools/bus", group: "Public Tools", defaultTitle: "SEU Bus Routes & Map", defaultSubtitle: "Interactive 8-route campus shuttle map and stop timings." },
  { path: "/tools/seu-hub", group: "Public Tools", defaultTitle: "SEU Hub & Campus Guide", defaultSubtitle: "Official notices, campus floors, clubs, policies, and prayer times." },
  { path: "/tools/blood-donors", group: "Public Tools", defaultTitle: "SEU Blood Donors", defaultSubtitle: "Verified student blood donor directory for emergencies." },
  { path: "/tools/cp-leaderboard", group: "Public Tools", defaultTitle: "CP Leaderboard", defaultSubtitle: "Codeforces standings for Southeast University competitive programmers." },
] as const;

export const MANAGED_PAGE_PATH_SET = new Set<string>(
  MANAGED_PAGES_CATALOG.map((p) => p.path)
);

export const pageOverrideConfigSchema = z.object({
  customTitle: z.string().trim().max(80).default(""),
  customSubtitle: z.string().trim().max(180).default(""),
  noticeBanner: z.string().trim().max(240).default(""),
  noticeVariant: z.enum(["info", "warning", "accent"]).default("info"),
  isHiddenInNav: z.boolean().default(false),
  isReadOnly: z.boolean().default(false),
});

export type PageOverrideConfig = z.infer<typeof pageOverrideConfigSchema>;

export const uiConfigSchema = z.object({
  brand: z.object({
    siteNamePrefix: z.string().trim().min(1).max(24),
    siteNameAccent: z.string().trim().min(1).max(24),
    tagline: z.string().trim().max(140),
    badgeText: z.string().trim().max(32),
    footerNote: z.string().trim().max(220),
    landingHeadline: z.string().trim().min(4).max(140),
    landingSubheadline: z.string().trim().max(320),
    landingPrimaryCta: z.string().trim().min(2).max(40),
    landingSecondaryCta: z.string().trim().min(2).max(40),
  }),
  theme: z.object({
    accentPreset: z.enum(UI_ACCENT_IDS),
    surfaceStyle: z.enum(UI_SURFACE_STYLES),
    radiusScale: z.enum(UI_RADIUS_SCALES),
    density: z.enum(UI_DENSITIES),
    defaultMode: z.enum(UI_DEFAULT_MODES),
    reducedMotion: z.boolean(),
    showQuickJump: z.boolean(),
  }),
  dashboardHome: z.object({
    welcomeSubtitle: z.string().trim().max(160),
    showPrayerTimes: z.boolean(),
    showOfficialNotices: z.boolean(),
    showQuickActions: z.boolean(),
    groupedSidebar: z.boolean(),
    defaultQuickActionIds: z.array(z.string().trim().min(1).max(40)).max(16),
  }),
  modules: z.object({
    forum: z.object({
      allowAnonymous: z.boolean(),
      maxPostLength: z.number().int().min(200).max(10000),
      welcomeNotice: z.string().trim().max(240),
    }),
    mart: z.object({
      maxActiveListingsPerUser: z.number().int().min(1).max(50),
      disclaimerNotice: z.string().trim().max(240),
    }),
    toLet: z.object({
      maxActiveListingsPerUser: z.number().int().min(1).max(20),
      maxPhotosPerListing: z.number().int().min(1).max(4),
      requireApproval: z.boolean(),
      safetyNotice: z.string().trim().max(240),
    }),
    questionBank: z.object({
      maxFilesPerSubmission: z.number().int().min(1).max(10),
      uploadNotice: z.string().trim().max(240),
    }),
    faculty: z.object({
      allowAnonymousReviews: z.boolean(),
      reviewGuideline: z.string().trim().max(240),
    }),
    toolsHub: z.object({
      title: z.string().trim().max(80),
      subtitle: z.string().trim().max(240),
      hiddenToolSlugs: z.array(z.string().trim().min(1).max(40)).max(20),
    }),
  }),
  pageOverrides: z
    .record(z.string().max(80), pageOverrideConfigSchema)
    .refine(
      (record) => Object.keys(record).length <= 60,
      "Maximum 60 page overrides allowed"
    )
    .default({}),
});

export type UiConfig = z.infer<typeof uiConfigSchema>;

export const DEFAULT_UI_CONFIG: UiConfig = {
  brand: {
    siteNamePrefix: "SEU",
    siteNameAccent: "Companion",
    tagline: "All-in-One Student Workspace for Southeast University",
    badgeText: "SEU Studio",
    footerNote:
      "Independent student-built academic workspace for Southeast University (Permanent Campus, Tejgaon, Dhaka).",
    landingHeadline: "Your entire SEU semester, unified in one fast workspace.",
    landingSubheadline:
      "13 free zero-login calculators & campus tools, plus the SEU Student Pass for cloud routine sync, Question Bank, UniChat, Campus To-Let, Exam OCR, ATS Resume Studio & Live Bus GPS.",
    landingPrimaryCta: "Open Free Toolkit",
    landingSecondaryCta: "Activate Student Pass",
  },
  theme: {
    accentPreset: "amber",
    surfaceStyle: "studio",
    radiusScale: "studio",
    density: "comfortable",
    defaultMode: "dark",
    reducedMotion: false,
    showQuickJump: true,
  },
  dashboardHome: {
    welcomeSubtitle: "",
    showPrayerTimes: true,
    showOfficialNotices: true,
    showQuickActions: true,
    groupedSidebar: true,
    defaultQuickActionIds: [
      "question-bank",
      "chat",
      "mart",
      "ai",
      "exams",
      "faculty",
      "advising",
      "bus",
    ],
  },
  modules: {
    forum: {
      allowAnonymous: true,
      maxPostLength: 4000,
      welcomeNotice: "",
    },
    mart: {
      maxActiveListingsPerUser: 12,
      disclaimerNotice: "",
    },
    toLet: {
      maxActiveListingsPerUser: 5,
      maxPhotosPerListing: 4,
      requireApproval: false,
      safetyNotice:
        "Visit rooms in person and verify NID/landlord agreement before paying any advance.",
    },
    questionBank: {
      maxFilesPerSubmission: 5,
      uploadNotice: "",
    },
    faculty: {
      allowAnonymousReviews: true,
      reviewGuideline: "",
    },
    toolsHub: {
      title: "",
      subtitle: "",
      hiddenToolSlugs: [],
    },
  },
  pageOverrides: {},
};

export function mergeUiConfig(raw: unknown): UiConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_UI_CONFIG;
  const obj = raw as Record<string, unknown>;
  const rawModules =
    obj.modules && typeof obj.modules === "object"
      ? (obj.modules as Record<string, unknown>)
      : {};

  const rawOverrides =
    obj.pageOverrides && typeof obj.pageOverrides === "object"
      ? (obj.pageOverrides as Record<string, unknown>)
      : {};
  const cleanOverrides: Record<string, PageOverrideConfig> = Object.create(null);
  for (const [k, v] of Object.entries(rawOverrides)) {
    if (!MANAGED_PAGE_PATH_SET.has(k)) continue;
    const parsedOverride = pageOverrideConfigSchema.safeParse(v);
    if (parsedOverride.success) {
      const o = parsedOverride.data;
      if (
        o.customTitle ||
        o.customSubtitle ||
        o.noticeBanner ||
        o.isHiddenInNav ||
        o.isReadOnly
      ) {
        cleanOverrides[k] = o;
      }
    }
  }

  const candidate = {
    brand: {
      ...DEFAULT_UI_CONFIG.brand,
      ...(obj.brand && typeof obj.brand === "object"
        ? (obj.brand as Record<string, unknown>)
        : {}),
    },
    theme: {
      ...DEFAULT_UI_CONFIG.theme,
      ...(obj.theme && typeof obj.theme === "object"
        ? (obj.theme as Record<string, unknown>)
        : {}),
    },
    dashboardHome: {
      ...DEFAULT_UI_CONFIG.dashboardHome,
      ...(obj.dashboardHome && typeof obj.dashboardHome === "object"
        ? (obj.dashboardHome as Record<string, unknown>)
        : {}),
    },
    modules: {
      forum: {
        ...DEFAULT_UI_CONFIG.modules.forum,
        ...(rawModules.forum && typeof rawModules.forum === "object"
          ? (rawModules.forum as Record<string, unknown>)
          : {}),
      },
      mart: {
        ...DEFAULT_UI_CONFIG.modules.mart,
        ...(rawModules.mart && typeof rawModules.mart === "object"
          ? (rawModules.mart as Record<string, unknown>)
          : {}),
      },
      toLet: {
        ...DEFAULT_UI_CONFIG.modules.toLet,
        ...(rawModules.toLet && typeof rawModules.toLet === "object"
          ? (rawModules.toLet as Record<string, unknown>)
          : {}),
      },
      questionBank: {
        ...DEFAULT_UI_CONFIG.modules.questionBank,
        ...(rawModules.questionBank && typeof rawModules.questionBank === "object"
          ? (rawModules.questionBank as Record<string, unknown>)
          : {}),
      },
      faculty: {
        ...DEFAULT_UI_CONFIG.modules.faculty,
        ...(rawModules.faculty && typeof rawModules.faculty === "object"
          ? (rawModules.faculty as Record<string, unknown>)
          : {}),
      },
      toolsHub: {
        ...DEFAULT_UI_CONFIG.modules.toolsHub,
        ...(rawModules.toolsHub && typeof rawModules.toolsHub === "object"
          ? (rawModules.toolsHub as Record<string, unknown>)
          : {}),
      },
    },
    pageOverrides: { ...cleanOverrides },
  };

  const parsed = uiConfigSchema.safeParse(candidate);
  if (!parsed.success) {
    console.error("[site-config] Invalid ui_config payload; falling back to defaults:", parsed.error.issues[0]);
    return DEFAULT_UI_CONFIG;
  }
  return parsed.data;
}
