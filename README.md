# 🎓 SEU Companion

An all-in-one academic and campus companion portal built specifically for Southeast University (SEU) students and faculty in Dhaka, Bangladesh.

**Live App:** [https://seu-companion.vercel.app](https://seu-companion.vercel.app)

---

## ✨ Features

- **📅 Routine Planner & Advising Clash Solver:** Direct UMS advising table and compact text parsing, AI screenshot extraction, preference-based ranking (time window, gap limit, preferred days, favourite faculty, and sort modes), device-local routine bookmarks, side-by-side A/B comparison, PNG/PDF export, and one-click save to Class Routine with alarms.
- **📊 CGPA Calculator & Academic History:** Full semester and course credit tracking with support for fractional lab credits (1.5, 0.75) and OCR transcript extraction via Google Gemini or OpenAI.
- **🤖 AI Academic Assistant:** Intelligent campus assistant powered by Google Gemini equipped with SEU grading rules, syllabus policies, resource search, and automated task scheduling, plus offline fallback.
- **🚌 Live GPS Bus Tracking:** Real-time university bus tracking with driver authentication (HMAC-signed session tokens), photo validation, and student live map tracking.
- **💬 Community Forum & Discussions:** Student peer discussions with verified tags, anonymous posting, and atomic per-user upvoting/downvoting.
- **⭐ Faculty Directory & Reviews:** Faculty ratings across teaching quality, grading fairness, and helpfulness with moderation.
- **🛡️ Comprehensive Admin Portal:** Live user management, moderation queue, and campus-wide urgent/event announcement broadcasting.

---

## 🛠️ Tech Stack

- **Framework:** [Next.js 16.4.5](https://nextjs.org/) (Turbopack, App Router, Proxy convention)
- **UI Library:** [React 19](https://react.dev/), [Tailwind CSS v4](https://tailwindcss.com/), [Framer Motion](https://www.framer.com/motion)
- **Database & ORM:** [PostgreSQL](https://www.postgresql.org/), [Prisma ORM 5.22](https://www.prisma.io/)
- **Authentication:** [Auth.js (NextAuth v5)](https://authjs.dev/) with Credentials & Google OAuth
- **Testing:** [Vitest](https://vitest.dev/)
- **Icons & Maps:** [Lucide React](https://lucide.dev/), [Leaflet](https://leafletjs.com/) with React-Leaflet

---

## 🚀 Getting Started

### 1. Prerequisites
- Node.js `v20.x` or later
- npm `v10.x` or later
- A running PostgreSQL database (local or hosted e.g. Neon, Supabase)

### 2. Installation
```bash
git clone <repository-url>
cd seu-companion
npm install
```

### 3. Environment Variables
Copy `.env.example` to `.env` and configure your credentials:
```bash
cp .env.example .env
```

| Variable | Description | Default / Example |
| :--- | :--- | :--- |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@localhost:5432/seu_companion` |
| `DIRECT_URL` | Direct (non-pooled) PostgreSQL URL used by Prisma Migrate | Same as `DATABASE_URL` locally |
| `NEXTAUTH_SECRET` | 32-character encryption key for Auth.js | Generated via `openssl rand -base64 32` |
| `DRIVER_TOKEN_SECRET` | HMAC secret for driver session tokens (required) | Generated via `openssl rand -base64 32` |
| `STORAGE_DRIVER` | Upload backend (`local` or `vercel`) | `local` |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob token (when `STORAGE_DRIVER=vercel`) | `vercel_blob_rw_...` |
| `GEMINI_API_KEY` | Google Gemini API key for AI & OCR | `AIzaSy...` |
| `GEMINI_MODEL` | Gemini model name | `gemini-3.5-flash-lite` |
| `OPENAI_API_KEY` | OpenAI API key (optional CGPA OCR fallback) | `sk-proj-...` |
| `NVIDIA_API_KEY` | NVIDIA NIM key (optional text fallback for the AI chat) | `nvapi-...` |
| `NVIDIA_MODEL` | NVIDIA NIM model used for the chat fallback | `nvidia/nemotron-3.5-lightning-30b-a3b` |
| `OPENROUTER_API_KEY` | OpenRouter key (optional second text fallback) | `sk-or-v1-...` |
| `OPENROUTER_MODEL` | OpenRouter model used for the chat fallback | `nvidia/nemotron-3.5-lightning:free` |

### 4. Database Setup & Seeding
```bash
# Apply migrations (use `migrate deploy` in CI/production)
npx prisma migrate dev

# Seed departments, programs, courses and faculty
npx prisma db seed
```

### 5. Running Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) to view the application.

### 6. Deploying to Vercel
1. Import this GitHub repository in Vercel, select `master` as the production branch, and keep the detected Next.js build settings. Pushes to `master` will then create production deployments.
2. Create a PostgreSQL database with Neon or Supabase. Set `DATABASE_URL` to its pooled connection URL and `DIRECT_URL` to its direct connection URL in the Vercel production environment.
3. Configure the production secrets from `.env.example` in Vercel (without surrounding quotes). At minimum, set `NEXTAUTH_SECRET` (or `AUTH_SECRET`) and `DRIVER_TOKEN_SECRET`. AI and Google OAuth credentials are optional.
4. Add a Vercel Blob store and configure its `BLOB_READ_WRITE_TOKEN`. Do not set `STORAGE_DRIVER=local` in Vercel; uploads need persistent Blob storage.

Vercel runs `prisma generate`, `next build`, and (on production) `prisma migrate deploy` through the `vercel-build` script. Preview builds skip migrations; configure a separate preview database if previews need database access.

---

## 🧪 Testing & Quality Assurance

```bash
# Run unit tests with Vitest
npm run test

# Run ESLint validation
npm run lint

# Run TypeScript type check
npx tsc --noEmit

# Test production build
npm run build
```

---

## 🔒 Security Architecture

- **Driver Portal:** Cryptographic HMAC SHA-256 session signatures prevent GPS spoofing and session hijacking. Internal database session IDs are never exposed to public endpoints.
- **Session Tokens:** User avatars are streamed through `/api/avatar/[userId]` rather than packed into JWT cookies, keeping cookie payloads under 1KB and avoiding HTTP 431 / cookie overflow errors.
- **Ban Enforcement:** Banned users are rejected immediately on token evaluation by returning `null` from the JWT callback, cleanly clearing browser session cookies.
- **Rate Limiting:** Atomic PostgreSQL-backed rate limit buckets (`RateLimitBucket`) protect authentication, AI chat, OCR extraction, and mutating server actions from abuse.
- **Security Headers:** Content Security Policy (CSP), frame guard (`X-Frame-Options: DENY`), content sniffing protection (`X-Content-Type-Options: nosniff`), HSTS, and strict referrer policy.

---

## 🙏 Acknowledgements

- **[SEU Course Routine Generator](https://seuroutineplan.netlify.app/)** by Imtiaj Ahmed — inspiration for the advising clash solver and timetable matrix.
- **[SEU Routine Builder](https://seu-routine-builder.ai.studio/)** — inspiration for UMS advising table import, preference-based routine ranking, saved routine bookmarks, and side-by-side routine comparison.
- **[SEU CampusMate](https://campusmate.app)** — inspiration for the zero-login public SEU student toolkit, tuition installment calculator, cover page & resume builders, CSE catalog/curriculum, blood donor privacy gate, and Codeforces CP leaderboard.
