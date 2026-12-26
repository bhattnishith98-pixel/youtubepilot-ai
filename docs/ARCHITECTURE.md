# YouTubePilot AI — System Architecture

## 1. Overview
YouTubePilot AI is a production-oriented Android application (React + TypeScript + Vite + Capacitor) backed by a Node.js/TypeScript API server, PostgreSQL database, and FFmpeg video processing engine.

### Core Principles
1. **Explicit User Approval Gate**: No video can be uploaded or published to YouTube without an explicit user approval record (`approved_by_user_at` and matching payload hash) stored on the server.
2. **Zero Frontend Secrets**: All Google OAuth tokens and user-provided AI API keys are encrypted at rest with AES-256-GCM on the backend and never exposed to client bundles or API responses.
3. **Official APIs & Quota Respect**: Integrates strictly with Google OAuth 2.0, YouTube Data API v3, and YouTube Analytics API v2. Quota consumption is tracked per endpoint in PostgreSQL.
4. **Honest Data & Feature Flags**: Never substitutes mock analytics as real YouTube data. Unavailable features (such as YouTube Community Posts, which have no public YouTube Data API v3 endpoint) are clearly surfaced in the UI and API.
5. **Correlation ≠ Causation**: The Self-Improving AI module records historical patterns and hypotheses alongside explicit statistical disclaimers.

---

## 2. Folder Structure

```text
youtubepilot-ai/
├── docs/
│   └── ARCHITECTURE.md          # Complete architecture, API & schema reference
├── server/                      # Node.js + TypeScript Express API
│   ├── src/
│   │   ├── config/              # Env validation & constants
│   │   ├── db/                  # PostgreSQL pool, schema.sql & migration runner
│   │   ├── middleware/          # Auth, error handler, request logger, rate limits
│   │   ├── routes/              # REST API routes per module
│   │   ├── services/            # OAuth, YouTube Data/Analytics, AI Providers, FFmpeg, Planner, Learning
│   │   ├── agents/              # Manager Agent + 8 specialized agents
│   │   └── utils/               # Crypto (AES-256-GCM), logger, quota estimator
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
└── client/                      # React + TypeScript + Vite + Capacitor (Android)
    ├── src/
    │   ├── api/                 # Typed backend API client
    │   ├── components/          # Shell, layout, UI primitives, approval modal, charts
    │   ├── pages/               # 8 modular app views
    │   ├── hooks/               # Auth, polling, audio recorder hooks
    │   ├── styles/              # Design tokens & responsive dark studio CSS
    │   └── types/               # Shared TypeScript interfaces
    ├── capacitor.config.ts      # Android packaging config
    ├── index.html
    ├── package.json
    └── vite.config.ts
```

---

## 3. Multi-Agent Architecture

A **Manager Agent** coordinates 8 specialized agents in a DAG/pipeline with structured JSON outputs stored in `agent_runs` and `agent_run_steps`:

1. **Research Agent** — Topic angles, keyword clusters, audience questions, and competitive framing.
2. **Script Writer Agent** — Hook variations, narrative arc, pacing markers, and full voiceover script.
3. **Video Director Agent** — Shot-by-shot storyboard, camera directions, B-roll cues, aspect ratio framing.
4. **Video Editor Agent** — Edit decision list (EDL), transitions, subtitle timing, audio ducking & SFX cues.
5. **Thumbnail Designer Agent** — High-contrast thumbnail concepts, text overlay hierarchy, visual composition prompts.
6. **SEO Agent** — Titles, descriptions, chapter timestamps, tags, and hashtag sets.
7. **Analytics Agent** — Evaluates real stored YouTube Analytics snapshots to surface retention drops and CTR patterns.
8. **Quality Checker Agent** — Policy, pacing, factual hedging, metadata completeness, and pre-publish readiness check.

Users can configure their own AI provider API keys (OpenAI, Anthropic, Google Gemini, or OpenAI-compatible endpoints) and choose models per provider or per individual agent.

---

## 4. API Design

| Prefix | Endpoints | Purpose |
| :--- | :--- | :--- |
| `/api/health` | `GET /` | Server, DB, FFmpeg, and OAuth readiness diagnostics |
| `/api/auth` | `GET /google/url`, `GET /google/callback`, `GET /session`, `POST /logout` | Google OAuth 2.0 flow & session |
| `/api/channels` | `GET /`, `GET /:id/profile`, `PUT /:id/profile`, `POST /sync` | Connected YouTube channels & niche config |
| `/api/credentials` | `GET /`, `POST /`, `DELETE /:id`, `GET /providers` | Encrypted AI API keys (masked metadata only) |
| `/api/agents` | `GET /configs`, `PUT /configs/:agent`, `POST /runs`, `GET /runs`, `GET /runs/:id` | Manager Agent & 8 specialized agents |
| `/api/planner` | `GET /ideas`, `POST /ideas`, `POST /ideas/generate`, `GET /series`, `POST /series`, `GET /calendar`, `POST /calendar` | Content planner, ideas, series & calendar |
| `/api/production` | `GET /projects`, `POST /projects`, `GET /projects/:id`, `POST /projects/:id/script`, `POST /projects/:id/storyboard`, `POST /projects/:id/assets` | Scripts, storyboards, assets & aspect ratios |
| `/api/editor` | `GET /timelines/:projectId`, `PUT /timelines/:projectId`, `POST /render`, `GET /render/:jobId`, `GET /ffmpeg-status` | Multi-track timeline & FFmpeg HD export |
| `/api/youtube` | `GET /uploads`, `POST /uploads/prepare`, `POST /uploads/:id/approve`, `POST /uploads/:id/publish`, `GET /playlists`, `POST /playlists`, `GET /capabilities`, `GET /quota` | Approval-gated upload, playlists, quota & API capability flags |
| `/api/analytics` | `GET /summary`, `GET /videos`, `POST /sync`, `GET /suggestions`, `GET /learning-history`, `POST /compare` | Official YouTube Analytics, retention & Self-Improving AI |

---

## 5. UI Navigation

Responsive Android-first layout with a compact bottom navigation bar on mobile and a studio sidebar on tablet/desktop:

1. **Dashboard** — Channel connection, real KPI summary, pending approvals, quota gauge.
2. **Agents** — Dedicated AI Agent Control Center (Manager + 8 agents, traces, model overrides).
3. **Planner** — Niche setup, idea/series generator, custom ideas, content calendar.
4. **Studio** — Script & storyboard production, voiceover/music/SFX, aspect ratio switcher.
5. **Editor** — Built-in multi-track timeline editor with HD FFmpeg export.
6. **Publish** — Approval-gated YouTube uploads, metadata, playlists, scheduling, API limits.
7. **Analytics** — Real YouTube metrics charts, Shorts insights, Self-Improving AI learning history.
8. **Settings** — Google OAuth, encrypted AI API keys, quota usage, system diagnostics.

---

## 6. Security & Compliance Checklist
- AES-256-GCM encryption with authenticated tag for all OAuth tokens and AI API keys (`ENCRYPTION_KEY`).
- Strict `httpOnly` session cookie (with optional signed bearer header for Capacitor Android WebView).
- Explicit server-side approval check (`approval_status === 'approved'` + payload SHA-256 match) before YouTube upload.
- Parameterized SQL queries throughout.
- Redacted logging for Authorization headers, cookies, tokens, and API keys.
- YouTube Data API v3 daily quota tracking (10,000 default units/day).
- Clear feature availability notice for Community Posts (unsupported via public YouTube Data API v3).

---

## 7. Building for Android (Capacitor)

```bash
cd client
npm install
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

Set `VITE_API_BASE_URL` to your deployed HTTPS backend URL before building the Android APK/AAB.
