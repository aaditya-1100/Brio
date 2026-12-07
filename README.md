<!--
Screenshot assets:
  docs/assets/hero.webp          <- landing page.webp
  docs/assets/github-issue.webp  <- screenshot-3-github.webp

Keep the live URL below easy to replace when Brio moves to a custom domain.
-->

<div align="center">

# Brio

**Capture the bug. Keep the evidence. Ship the fix.**

A free, GitHub-first bug reporter for indie developers and small teams.

[![Live App](https://img.shields.io/badge/Live_App-Open_Brio-111111?style=for-the-badge&logo=vercel&logoColor=white)](https://bugsnap-flow.vercel.app)
[![Chrome Extension](https://img.shields.io/badge/Chrome-Manifest_V3-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](#install-the-extension)
[![Stack](https://img.shields.io/badge/Stack-Next.js_%7C_React_%7C_FastAPI-111111?style=for-the-badge)](#tech-stack)
[![License](https://img.shields.io/badge/License-MIT-2ea44f?style=for-the-badge)](LICENSE)

<br />

<img src="docs/assets/hero.webp" alt="Brio browser bug reporting product interface showing a captured issue and AI-structured report" width="900" />

*From a browser capture to a bug report your team can act on.*

[Open Brio](https://bugsnap-flow.vercel.app) · [Install the extension](#install-the-extension) · [Contribute](#contributing)

</div>

---

## Bugs are easy to spot. Good bug reports are not.

A screenshot rarely tells the whole story. Developers still need to ask for reproduction steps, browser details, console output, network activity, and a way to reproduce the problem.

Brio collects that context in the browser and turns it into a structured report you can review, share, or send straight to GitHub Issues.

- **Stop chasing reproduction steps.** Capture user actions, the page URL, viewport, and browser metadata with the report.
- **Keep the evidence together.** Add annotated screenshots and browser-tab recordings alongside console and network activity.
- **Skip the manual ticket writing.** Use AI-assisted drafting to turn captured context into a readable bug report.
- **Stay in your existing workflow.** Export the report to GitHub Issues instead of moving your team into another heavyweight tracker.

Built for indie developers, solo builders, and college or hackathon teams who work from GitHub Issues.

## The workflow

### 1. Capture what happened

Use the Chrome Manifest V3 side-panel extension to capture a screenshot, annotate the problem, or record the browser tab. Capture bugs in the page where they occur, including local development environments.

### 2. Inspect the technical context

Brio collects the details that are easy to lose when a bug is reported second-hand:

- Console logs and JavaScript errors
- Network requests
- User click steps
- Viewport dimensions
- Page URL
- Browser and environment metadata
- Video playback context synchronized with captured telemetry

This gives the person fixing the bug more than a screenshot and a vague description.

### 3. Create a GitHub Issue

Review the captured report, use AI assistance to draft its structure, and export it to GitHub Issues in one click. The report can include the description, observed and expected behavior, reproduction steps, technical context, and evidence.

<img src="docs/assets/github-issue.webp" alt="Example GitHub issue created from a Brio bug report with structured description, reproduction steps, browser metadata and attached evidence" width="900" />

*An example of the structured issue format produced from a browser report.*

## Feature set

| Area | What Brio provides |
|---|---|
| Browser capture | Chrome MV3 side panel, screenshot capture, annotation, and browser-tab video recording |
| Developer telemetry | Console logs and errors, network requests, click steps, viewport, URL, and browser metadata |
| Report drafting | AI-assisted bug report drafting with captured context |
| GitHub workflow | One-click GitHub Issue export with report context and evidence |
| Web workspace | Shareable report links and workspace/project organization |
| Authentication | Google OAuth sign-in |

## Brio vs. alternatives

Brio is designed around a specific workflow: collect useful browser evidence and put it into GitHub Issues. Jam.dev and Loom solve adjacent problems, but have different product and pricing models.

| | **Brio** | **Jam.dev** | **Loom + screenshots** |
|---|---|---|---|
| Primary focus | Browser bug reports for GitHub workflows | Bug reporting and team QA | Async video communication |
| Screenshot capture | Built in | Built in | Usually separate/manual |
| Browser-tab recording | Built in | Built in | Built in |
| Console and network context | Automatically captured | Available through Jam's bug-reporting workflow | Not automatically collected as structured telemetry |
| User action context | Captured steps | Bug-report context | Explained verbally or manually |
| GitHub workflow | One-click issue export | GitHub integration | Manual issue creation |
| Product model | Free, GitHub-first tool | Free and paid plans | Free and paid plans |

This is a workflow comparison, not a claim that the products have identical feature sets or limits. Check each product's current plan details before choosing.

- [Jam.dev](https://jam.dev/)
- [Jam.dev pricing](https://jam.dev/pricing)
- [Loom](https://www.loom.com/)

## Install the extension

Brio's extension works with Chromium-based browsers including **Chrome, Brave, Arc, and Edge**.

1. Open the [Brio web app](https://bugsnap-flow.vercel.app) and sign in.
2. Download the latest extension package from the [GitHub Releases page](https://github.com/aaditya-1100/Brio/releases/latest).
3. Unzip the package, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the extracted extension folder.

## Run Brio locally

### Prerequisites

- Node.js 18 or later
- pnpm 9 or later
- Python 3.11 or later
- A Supabase project for PostgreSQL and Storage
- A Google Gemini API key for AI report generation
- Google OAuth credentials
- A GitHub OAuth app if you want to test GitHub export

### 1. Clone the repository

```bash
git clone https://github.com/aaditya-1100/Brio.git
cd Brio
pnpm install
```

### 2. Configure environment variables

Copy the relevant `.env.example` file(s) and configure the values for your local setup. The application uses configuration for:

| Area | Variables |
|---|---|
| Database and storage | `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| API security | `SECRET_KEY`, `ENCRYPTION_KEY`, `CORS_ORIGINS`, `ALLOWED_EXTENSION_IDS` |
| AI | `GEMINI_API_KEY` |
| GitHub | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_REDIRECT_URI` |
| Web app | `NEXT_PUBLIC_API_URL` and the public Supabase URL/key variables |

Keep service-role keys, OAuth secrets, encryption keys, and database credentials on the server. Never commit real credentials.

### 3. Start the web app

From the repository root:

```bash
pnpm dev:web
```

The Next.js app runs at [http://localhost:3000](http://localhost:3000) by default.

### 4. Start the API

In a separate terminal:

```bash
cd packages/api
python -m venv .venv

# Windows PowerShell
.venv\Scripts\Activate.ps1

# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

The API runs at [http://localhost:8000](http://localhost:8000). FastAPI's interactive documentation is at [http://localhost:8000/docs](http://localhost:8000/docs).

### 5. Build and load the extension

From the repository root:

```bash
pnpm build:ext
```

Then open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `apps/extension/dist`.

For extension watch builds during development:

```bash
pnpm dev:ext
```

To build the web app:

```bash
pnpm build:web
```

## Architecture

The browser extension captures the report and its supporting context. The API handles application operations, Supabase stores report data and files, the web app provides the workspace, and GitHub receives the issue when the user exports it.

```text
┌──────────────────────────┐
│    Chrome Extension      │
│                          │
│ Screenshot + Annotation  │
│ Tab Video Recording      │
│ Console / Network Data   │
│ User Steps + Metadata    │
└────────────┬─────────────┘
             │
             ▼
┌──────────────────────────┐
│       FastAPI API        │
│                          │
│ Reports + Auth           │
│ Telemetry + Integrations │
│ AI-assisted Drafting     │
└────────────┬─────────────┘
             │
             ▼
┌──────────────────────────┐
│   Supabase Platform      │
│                          │
│ PostgreSQL Database      │
│ Supabase Storage         │
└────────────┬─────────────┘
             │
             ▼
┌──────────────────────────┐
│   Next.js Web Dashboard  │
│                          │
│ Reports + History        │
│ Workspaces + Projects    │
│ Shareable Report Links   │
└────────────┬─────────────┘
             │ User exports report
             ▼
┌──────────────────────────┐
│       GitHub Issues      │
│                          │
│ Structured Issue +       │
│ Captured Report Context  │
└──────────────────────────┘
```

## Tech stack

| Component | Technology |
|---|---|
| Web application | Next.js 15, React, TypeScript, Tailwind CSS |
| Chrome extension | React, TypeScript, Vite, Chrome Manifest V3, Fabric.js |
| API | FastAPI, Python, SQLAlchemy, Alembic |
| Database | PostgreSQL, hosted with Supabase |
| File storage | Supabase Storage |
| AI assistance | Google Gemini |
| Authentication | Google OAuth |
| Issue tracking | GitHub OAuth and GitHub Issues |
| Deployment | Vercel |

## Repository structure

```text
Brio/
├── apps/
│   ├── web/                 # Next.js web dashboard
│   └── extension/           # Chrome Manifest V3 extension
├── packages/
│   └── api/                 # FastAPI backend
│       ├── app/
│       ├── alembic/         # Database migrations
│       └── tests/
├── docs/                    # Product and engineering documentation
│   └── assets/              # README screenshots
├── package.json
└── pnpm-workspace.yaml
```

## Permissions transparency

The Chrome extension requests browser permissions to perform capture and reporting actions.

| Permission | Why it is needed |
|---|---|
| `activeTab` | Captures the current tab when you trigger a capture. |
| `sidePanel` | Opens the reporting workflow alongside the page being tested. |
| `storage` | Stores the local extension session and preferences. |
| `scripting` | Runs on-demand capture overlays and console-reading functionality. |
| `<all_urls>` | Supports reporting bugs on websites and local development URLs you choose to test. |

Brio's capture workflow is user-initiated. Review the extension's permission prompts and the project's privacy documentation before installing it.

## Privacy and security

Bug reports can contain page content, screenshots, logs, and other information from the site being tested.

- Review captures before sharing them.
- Avoid capturing passwords, access tokens, or other secrets.
- Share report links only with the people who need access.
- Keep server credentials and OAuth secrets out of the extension and web client.
- Use the product's Privacy Policy and Terms of Service for details about data handling.

For a security-sensitive report, contact the maintainer privately rather than publishing exploit details or credentials in a public issue.

## Contributing

Contributions from developers are welcome.

1. Fork the repository.
2. Create a focused feature branch.
3. Make your change and add or update tests where appropriate.
4. Run the relevant checks.
5. Open a pull request describing the change and how you verified it.

For bug reports, include clear reproduction steps and remove secrets or private user data from any attached evidence.

## License

Brio is released under the [MIT License](LICENSE).

---

<div align="center">

**Built for developers who ship.**

If Brio is useful to your workflow, consider giving the project a star.

[Star Brio on GitHub](https://github.com/aaditya-1100/Brio) · [Open the live app](https://bugsnap-flow.vercel.app)

</div>
