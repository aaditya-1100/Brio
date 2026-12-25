<div align="center">

# Brio — Visual Bug Reporter & 1-Click GitHub Issue Creator

**Capture visual bugs to GitHub Issues in one click.**

A free, open-source **Chrome extension for GitHub bug reporting** and web workspace for indie developers, small engineering teams, and student builders.

[![Live App](https://img.shields.io/badge/Live_App-brio--flow.vercel.app-111111?style=for-the-badge&logo=vercel&logoColor=white)](https://brio-flow.vercel.app)
[![Chrome Extension](https://img.shields.io/badge/Chrome-Manifest_V3-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](#install-the-brio-chrome-extension)
[![Chrome Web Store](https://img.shields.io/badge/Chrome_Web_Store-Coming_Soon-5E6AD2?style=for-the-badge&logo=googlechrome&logoColor=white)](#install-the-brio-chrome-extension)
[![Stack](https://img.shields.io/badge/Stack-Next.js_15_%7C_React_%7C_FastAPI-111111?style=for-the-badge)](#tech-stack)
[![License](https://img.shields.io/badge/License-MIT-2ea44f?style=for-the-badge)](LICENSE)

<br />

<img src="docs/assets/hero.webp" alt="Brio visual bug reporter showing an annotated capture and AI-structured GitHub Issue draft" width="900" />

*From a browser capture to a structured GitHub Issue your team can ship a fix for.*

[Open Brio](https://brio-flow.vercel.app) · [GitHub Bug Reporter Guide](https://brio-flow.vercel.app/github-bug-reporter) · [Tab Video Bug Recorder](https://brio-flow.vercel.app/free-chrome-bug-recorder) · [Brio vs Jam.dev](https://brio-flow.vercel.app/vs/jam) · [Latest Release](https://github.com/aaditya-1100/Brio/releases/latest)

</div>

---

## Why Brio Bug Reporter?

A plain screenshot rarely tells the whole story. Developers still end up asking for reproduction steps, console errors, network payloads, viewport dimensions, and browser versions.

**Brio bug reporter** captures that technical context automatically in Chrome and turns it into a clean, shareable report—or exports it straight to **GitHub Issues in one click**.

- **Capture visual bugs to GitHub Issues.** Snip annotated screenshots or record active-tab video and file the formatted issue without switching tabs.
- **Keep sensitive data private.** Pixelate emails, tokens, and API keys locally in the browser canvas before anything is uploaded.
- **Zero silent session replay.** Capture runs strictly on explicit user action via `activeTab` and `tabCapture` permissions.
- **Skip manual ticket writing.** AI-assisted drafting turns your capture and telemetry into observed behavior, expected behavior, and reproducible steps.
- **Free for developers & student teams.** No per-seat QA suite paywall.

## What's New

Recent updates across the web workspace, Chrome extension, and API:

- **Tab video bug recording + synchronized telemetry inspector** with hardened WebM seeking and duration fallback.
- **Project detail pages & linked workspace projects** for organizing captures by repository and feature area.
- **Google OAuth sign-in** with cross-site token exchange and automated welcome emails via Brevo.
- **Dedicated developer workflow pages** ([`/github-bug-reporter`](https://brio-flow.vercel.app/github-bug-reporter), [`/free-chrome-bug-recorder`](https://brio-flow.vercel.app/free-chrome-bug-recorder), [`/vs/jam`](https://brio-flow.vercel.app/vs/jam)) and complete technical SEO with static rendering, `SoftwareApplication` JSON-LD, dynamic `sitemap.xml`, and `robots.txt`.
- **Full Brio rebrand** across the live web app (`https://brio-flow.vercel.app`), Manifest V3 extension, and FastAPI backend.

## Capture Visual Bugs to GitHub Issues in 3 Steps

### 1. Capture & redact in Chrome

Use the **Brio Chrome MV3 side panel** to capture a region screenshot, annotate with Fabric.js drawing tools, pixelate PII locally, or record the active browser tab—including `localhost` development environments.

### 2. Inspect automatic console & network telemetry

Brio attaches the exact debugging context developers need:

- Console logs and uncaught JavaScript errors
- Network request metadata and failures
- User click steps
- Viewport dimensions, page URL, and browser metadata
- Video playback context synchronized with captured telemetry tabs

### 3. Export a structured GitHub Issue in one click

Review the AI-structured draft in the side panel, pick any public or private repository you connected via GitHub OAuth, and publish the formatted issue with attached evidence.

<img src="docs/assets/github-issue.webp" alt="Example GitHub Issue created by Brio visual bug reporter with reproduction steps, console errors, and visual evidence" width="900" />

*Example of a structured GitHub Issue generated directly from the Brio Chrome extension.*

## Feature Set & Workflow Capabilities

| Area | What Brio provides |
|---|---|
| **Browser capture** | Chrome MV3 side panel, full/region screenshots, Fabric.js annotations, local PII pixelation, and active-tab video recording |
| **Developer telemetry** | Console logs & errors, network requests, click steps, viewport size, URL, and browser metadata |
| **Video review editor** | Hardened WebM seeking, duration fallback, and synchronized telemetry inspector |
| **AI report drafting** | Google Gemini-powered bug report drafts built from captured context |
| **GitHub workflow** | 1-click GitHub Issue export for public and private repositories via GitHub OAuth |
| **Web workspace** | Projects, report history, triage dashboard, and revocable public share links |
| **Auth & onboarding** | Email/password + Google OAuth sign-in and automated Brevo welcome emails |

## Brio vs. Alternatives for GitHub Bug Reporting

| Capability | **Brio Bug Reporter** | **Jam.dev** | **Loom + Screenshots** |
|---|---|---|---|
| Primary focus | Free GitHub-first visual bug reporting | Multi-tracker QA suite | Async video messaging |
| Screenshot & PII redaction | Built-in + local canvas pixelation | Built-in screenshots & annotations | Separate OS screenshot tool |
| Browser-tab video recording | Built-in (`activeTab` / `tabCapture`) | Built-in + instant replay | Built-in (free tier capped) |
| Console & network logs | Automatically captured | Automatically captured | Not collected |
| GitHub Issues export | 1-click native in Chrome side panel | Workspace integration | Manual copy-paste |
| Pricing model | Free (`$0`, no per-seat paywall) | Free tier + paid per-seat plans | Free tier + paid plans |

Compare in detail on the live site: [Brio vs Jam.dev →](https://brio-flow.vercel.app/vs/jam)

## Install the Brio Chrome Extension

Brio works on Chromium-based browsers including **Google Chrome, Brave, Arc, and Microsoft Edge**.

- **Chrome Web Store:** *Listing pending review — this section will link directly to the Chrome Web Store once approved.*
- **Manual install (latest GitHub Release):**
  1. Sign in at [brio-flow.vercel.app](https://brio-flow.vercel.app).
  2. Download the latest extension zip from [GitHub Releases](https://github.com/aaditya-1100/Brio/releases/latest).
  3. Unzip the archive, open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the extracted folder.

## Run Brio Locally (Self-Hosting & Development)

### Prerequisites

- Node.js 18+
- pnpm 9+
- Python 3.11+
- Supabase project (PostgreSQL + Storage)
- Google Gemini API key (AI drafting)
- Google OAuth credentials
- GitHub OAuth app (for 1-click GitHub Issue export)

### 1. Clone and install

```bash
git clone https://github.com/aaditya-1100/Brio.git
cd Brio
pnpm install
```

### 2. Configure environment variables

Copy `.env.example` (and `packages/api/.env.example`) and configure:

| Area | Variables |
|---|---|
| Database & storage | `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| API security | `SECRET_KEY`, `ENCRYPTION_KEY`, `CORS_ORIGINS`, `ALLOWED_EXTENSION_IDS` |
| AI | `GEMINI_API_KEY` |
| GitHub | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_REDIRECT_URI` |
| Web app | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, public Supabase vars |

Never commit real credentials or service-role keys.

### 3. Run the web app, API, and extension

```bash
# Terminal 1 — Next.js web workspace (http://localhost:3000)
pnpm dev:web

# Terminal 2 — FastAPI backend (http://localhost:8000/docs)
cd packages/api
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Terminal 3 — Build Chrome MV3 extension (apps/extension/dist)
pnpm build:ext
```

To verify the production web build:

```bash
pnpm build:web
```

## Architecture

```text
┌──────────────────────────┐
│  Brio Chrome Extension   │  Screenshot + PII Redaction + Tab Video + Telemetry
└────────────┬─────────────┘
             ▼
┌──────────────────────────┐
│       FastAPI API        │  Reports, Auth, Telemetry, GitHub OAuth, Gemini AI
└────────────┬─────────────┘
             ▼
┌──────────────────────────┐
│    Supabase Platform     │  PostgreSQL Database + Private Object Storage
└────────────┬─────────────┘
             ▼
┌──────────────────────────┐
│  Next.js 15 Web App      │  Workspaces, Projects, Video Inspector, Share Links
└────────────┬─────────────┘
             ▼  1-click export
┌──────────────────────────┐
│      GitHub Issues       │  Structured issue with media, steps & debug logs
└──────────────────────────┘
```

## Tech Stack

| Component | Technology |
|---|---|
| Web application | Next.js 15 (App Router, SSG marketing pages), React, TypeScript, Tailwind CSS |
| Chrome extension | React, TypeScript, Vite, Chrome Manifest V3, Fabric.js |
| API backend | FastAPI, Python, SQLAlchemy, Alembic |
| Database & storage | PostgreSQL + Supabase Storage |
| AI drafting | Google Gemini |
| Auth & email | Google OAuth + Brevo welcome emails |
| Issue export | GitHub OAuth & GitHub Issues API |
| Deployment | Vercel |

## Repository Structure

```text
Brio/
├── apps/
│   ├── web/                 # Next.js 15 web workspace & SEO marketing pages
│   └── extension/           # Chrome Manifest V3 extension
├── packages/
│   └── api/                 # FastAPI backend, Alembic migrations & pytest suite
├── docs/
│   ├── assets/              # README & store screenshot assets
│   └── guides/              # Architecture, API, DB & product specs
├── package.json
└── pnpm-workspace.yaml
```

## Chrome Extension Permissions

| Permission | Purpose |
|---|---|
| `activeTab` | Captures only the current tab when you initiate a capture. |
| `sidePanel` | Opens the Brio reporting workflow alongside the page you are testing. |
| `storage` | Saves local extension session and preferences. |
| `scripting` | Injects on-demand capture overlays and console listeners. |
| `tabCapture` / `offscreen` | Powers user-initiated active-tab video recording. |
| `tabs` | Reads active tab metadata (URL/title) for bug reports. |
| `<all_urls>` | Enables reporting on websites and `localhost` dev servers you choose. |

## Privacy & Security

- Client-side pixelation/redaction runs locally before upload.
- Images are re-encoded server-side to strip EXIF metadata.
- Report attachments are served through short-lived signed URLs from private storage.
- Never capture passwords, API keys, or private tokens; report security issues privately.

See the live [Privacy Policy](https://brio-flow.vercel.app/privacy) and [Terms of Service](https://brio-flow.vercel.app/terms).

## Contributing

1. Fork [aaditya-1100/Brio](https://github.com/aaditya-1100/Brio).
2. Create a focused feature branch.
3. Make your changes and run relevant tests/builds.
4. Open a pull request describing your change and verification.

## License

Brio is released under the [MIT License](LICENSE).

---

<div align="center">

**Built for developers who ship.**

If Brio helps your team debug faster, give the repository a star and share it with fellow builders.

[Star Brio on GitHub](https://github.com/aaditya-1100/Brio) · [Open Brio Live App](https://brio-flow.vercel.app)

</div>
