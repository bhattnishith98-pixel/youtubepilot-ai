# YouTubePilot AI

Production-oriented AI-powered YouTube Channel Management Platform built with **React + TypeScript + Vite + Capacitor (Android)**, **Node.js/TypeScript backend**, **PostgreSQL**, and **FFmpeg**.

## Structure
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — Complete system architecture, multi-agent design, API contract, and security model
- [`server/`](./server) — Express/TypeScript API, AES-256-GCM credential vault, Manager + 8 specialized agents, official YouTube OAuth/Data/Analytics services, FFmpeg command builder, and PostgreSQL schema (`server/src/db/schema.sql`)
- [`client/`](./client) — Responsive dark creator studio UI (mobile bottom nav + desktop sidebar) configured for Capacitor Android

## Quick Start

### 1. Backend
```bash
cd server
cp .env.example .env
# Edit .env with DATABASE_URL, ENCRYPTION_KEY (openssl rand -hex 32), and Google OAuth 2.0 keys
npm install
npm run db:migrate   # When PostgreSQL is running
npm run dev          # Starts API at http://localhost:4000
```

### 2. Frontend
```bash
cd client
npm install
npm run dev          # Starts Vite dev server at http://localhost:5173
```

### 3. Build for Android (Capacitor)
```bash
cd client
VITE_API_BASE_URL=https://your-backend.example.com npm run build
npx cap add android
npx cap sync android
npx cap open android
```

## Security & Platform Safeguards
- **No Auto-Publishing**: Uploads are blocked server-side until the user explicitly approves metadata (verified via timestamp + SHA-256 payload hash).
- **No Frontend Secrets**: API keys and OAuth tokens are encrypted at rest with AES-256-GCM and never returned to the client.
- **No Fake Analytics**: Unconnected channels clearly show an unconnected state instead of mock metrics.
- **Official API Transparency**: Community Posts are marked unavailable because YouTube Data API v3 provides no public creation endpoint.
- **Correlation ≠ Causation**: Self-Improving AI learning records explicitly flag observational hypotheses.
