# SEU Companion

An academic and campus portal built for Southeast University (SEU) students and faculty in Dhaka, Bangladesh.

Live app: [https://seu-companion.vercel.app](https://seu-companion.vercel.app)

---

## Features

### Public Tools (13 Tools · No Sign-In Required)

- **Calculators:** Official UGC 4.00 CGPA calculator, 75% attendance tracker, tuition and waiver installment estimator (40/30/30), and course marks target calculator.
- **Documents, Coding & Academics:** Vector PDF cover page generator, instant CodeShare lab snippet sharing, Bangladesh Hackathons & Contests tracker, all-department course catalog with crowdsourced faculty links, and 20 official SEU program curricula with prerequisite mapping.
- **Campus & Community:** Interactive 8-route Dhaka shuttle bus map, unified SEU Quick Hub & Campus Guide (synced notices, Trimester and Bi-Semester calendars with `.ics` export, verified portals, contacts, Tejgaon room directory, prayer times, clubs, and policy FAQ), privacy-protected blood donor directory, and Codeforces CP leaderboard.

### Cloud Student Pass Workspace

- **Advising Clash Solver:** Parse UMS advising tables or upload up to 10 screenshots via AI OCR. Rank clash-free routines by time window, gap limits, preferred days, and favourite faculty, then compare side by side or save to Class Routine.
- **Exam Routine Studio:** Extract exam schedules from up to 10 screenshots, auto-match enrolled classes, detect clashes, and export `.ics` alarms, PNGs, and PDFs.
- **Past Question Bank:** Browse, preview inline (images & PDFs), and contribute course midterm, final, quiz, and lab exam papers.
- **ATS Resume Studio:** Autofill your SEU profile, cloud CGPA, and Codeforces rank, polish bullets with AI, and export selectable-text A4 PDFs across three templates.
- **CGPA History & AI Study Studio:** Track fractional lab credits (1.5, 0.75), parse transcripts via Gemini or OpenAI OCR, chat with an AI assistant grounded in SEU grading rules, and generate interactive MCQ quizzes from slides or PDFs.
- **Live Bus GPS, UniChat, Campus Mart, Forum & Faculty Reviews:** Follow real-time driver GPS shuttles (authenticated with HMAC-SHA256 session tokens), chat in UniChat campus rooms, buy/sell books & gadgets in Campus Mart, join student discussions, and browse moderated faculty ratings.
- **Admin Portal:** Manage users, review Student Pass payments and access codes, moderate reviews, posts, resources, question papers, and mart listings, trigger live SEU syncs, and publish campus announcements.

---

## Tech Stack

- **Framework:** [Next.js 16.4.5](https://nextjs.org/) (Turbopack, App Router, `proxy.ts` convention)
- **UI:** [React 19](https://react.dev/), [Tailwind CSS v4](https://tailwindcss.com/), [Framer Motion](https://www.framer.com/motion)
- **Database & ORM:** [PostgreSQL](https://www.postgresql.org/), [Prisma ORM 5.22](https://www.prisma.io/)
- **Auth:** [Auth.js (NextAuth v5)](https://authjs.dev/) with Credentials and Google OAuth
- **Testing:** [Vitest](https://vitest.dev/)
- **Icons & Maps:** [Lucide React](https://lucide.dev/), [Leaflet](https://leafletjs.com/) with React-Leaflet

---

## Getting Started

### 1. Prerequisites

- Node.js `v20.19` or later
- npm `v10.x` or later
- A running PostgreSQL database (local or hosted such as Neon or Supabase)

### 2. Installation

```bash
git clone <repository-url>
cd seu-companion
npm install
```

### 3. Environment Variables

Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

| Variable | Description | Example |
| :--- | :--- | :--- |
| `DATABASE_URL` | Pooled PostgreSQL connection string | `postgresql://user:pass@localhost:5432/seu_companion` |
| `DIRECT_URL` | Direct (non-pooled) PostgreSQL URL for Prisma Migrate | Same as `DATABASE_URL` locally |
| `NEXTAUTH_SECRET` | 32-character Auth.js encryption key (or `AUTH_SECRET`) | `openssl rand -base64 32` |
| `DRIVER_TOKEN_SECRET` | HMAC secret for bus driver session tokens (required) | `openssl rand -base64 32` |
| `CRON_SECRET` | Bearer token for `GET`/`POST /api/cron/sync-seu` | `openssl rand -hex 32` |
| `NEXT_PUBLIC_SITE_URL` | Public site origin for canonical URLs and sitemap | `https://seu-companion.vercel.app` |
| `TRUST_CLOUDFLARE` | Set `true` or `1` only behind Cloudflare proxy for client IP rate-limiting | `false` |
| `NEXT_PUBLIC_BKASH_NUMBER` | Merchant/personal bKash number shown on `/activate` | `01XXXXXXXXX` |
| `NEXT_PUBLIC_NAGAD_NUMBER` | Merchant/personal Nagad number shown on `/activate` | `01XXXXXXXXX` |
| `NEXT_PUBLIC_SUPPORT_WHATSAPP` | Optional WhatsApp number for fast-track payment verification | `8801XXXXXXXXX` |
| `NEXT_PUBLIC_PLAN_SEMESTER_BDT` | Semester Student Pass price in BDT (default `99`) | `99` |
| `NEXT_PUBLIC_PLAN_LIFETIME_BDT` | Lifetime Student Pass price in BDT (default `399`) | `399` |
| `STORAGE_DRIVER` | Upload backend (`local` or `vercel`) | `local` |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob token when `STORAGE_DRIVER=vercel` | `vercel_blob_rw_...` |
| `GOOGLE_CLIENT_ID` | Optional Google OAuth client ID | `...apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET` | Optional Google OAuth client secret | `GOCSPX-...` |
| `GEMINI_API_KEY` | Google Gemini API key for AI chat, quizzes, and OCR | `AIzaSy...` |
| `GEMINI_MODEL` | Gemini model name | `gemini-3.5-flash-lite` |
| `OPENAI_API_KEY` | Optional OpenAI key for CGPA and exam OCR fallback | `sk-proj-...` |
| `NVIDIA_API_KEY` | Optional NVIDIA NIM key for AI chat fallback | `nvapi-...` |
| `NVIDIA_MODEL` | NVIDIA NIM model used for chat fallback | `nvidia/nemotron-3.5-lightning-30b-a3b` |
| `OPENROUTER_API_KEY` | Optional OpenRouter key for second AI chat fallback | `sk-or-v1-...` |
| `OPENROUTER_MODEL` | OpenRouter model used for chat fallback | `nvidia/nemotron-3.5-lightning:free` |

### 4. Database Setup & Sync

```bash
# Apply migrations (use `npx prisma migrate deploy` in CI and production)
npx prisma migrate dev

# Seed departments, programs, courses, and faculty
npx prisma db seed

# Sync live seu.edu.bd notices, calendars, and tuition snapshots
npm run sync:seu
```

### 5. Running the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the app, or check `/api/health` to verify database readiness.

### 6. Deploying to Vercel

1. Import this repository in Vercel, select `master` as the production branch, and keep the detected Next.js build settings.
2. Create a PostgreSQL database on Neon or Supabase and set `DATABASE_URL` (pooled) and `DIRECT_URL` (direct) in Vercel production environment variables.
3. Add production secrets from `.env.example` without surrounding quotes. Set at least `NEXTAUTH_SECRET` (or `AUTH_SECRET`), `DRIVER_TOKEN_SECRET`, and `CRON_SECRET`.
4. Attach a Vercel Blob store and set `BLOB_READ_WRITE_TOKEN`. Use Vercel Blob storage in production instead of `STORAGE_DRIVER=local`. New Question Bank PDF/image uploads automatically store binaries in private Vercel Blob (falling back gracefully to Postgres `BYTEA` if no store is attached); to backfill legacy `BYTEA` rows into Vercel Blob, run `npm run migrate:qbank-blobs -- --dry-run` and then `npm run migrate:qbank-blobs`.

The `vercel-build` script runs `prisma generate`, (on production) `prisma migrate deploy`, and then `next build` so prerendered pages always match the latest schema. Preview builds skip migrations, so configure a separate preview database if previews need database access.

---

## Testing & Quality Checks

```bash
# Unit tests (Vitest)
npm run test

# ESLint validation
npm run lint

# TypeScript type check
npx tsc --noEmit

# Production build
npm run build
```

---

## Security Architecture

- **Driver Portal:** HMAC-SHA256 session signatures protect live GPS updates against spoofing, and public endpoints never expose internal session IDs.
- **Session Tokens:** The app streams user avatars through `/api/avatar/[userId]` instead of packing them into JWT cookies, keeping cookies under 1 KB and avoiding HTTP 431 errors.
- **Ban Enforcement:** The JWT callback returns `null` immediately for banned accounts, clearing their session cookies on the next request.
- **Rate Limiting:** Atomic PostgreSQL rate-limit buckets (`RateLimitBucket`) protect login, AI chat, OCR routes, and mutating server actions.
- **Security Headers:** Responses enforce Content Security Policy, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, HSTS, and a strict referrer policy.

---

## Acknowledgements

- **[SEU Course Routine Generator](https://seuroutineplan.netlify.app/)** by Imtiaj Ahmed: inspiration for the advising clash solver and timetable matrix.
- **[SEU Routine Builder](https://seu-routine-builder.ai.studio/):** inspiration for UMS advising table import, routine ranking, bookmarks, and side-by-side comparison.
- **[SEU CampusMate](https://campusmate.app):** inspiration for the zero-login public SEU student toolkit, tuition calculator, cover page builder, CSE catalog and curriculum, blood donor privacy gate, and Codeforces CP leaderboard.
