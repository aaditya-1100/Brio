# BugSnap

**From bug spotted to bug understood.**

[**Live App**](https://bugsnap-flow.vercel.app) · [**Download Extension (Latest Release)**](https://github.com/aaditya-1100/Bugsnap/releases/latest)

![BugSnap 30s Demo](docs/demo.gif)

BugSnap is a visual bug-reporting tool for people who build and test websites. Capture a screenshot in the browser, annotate or redact sensitive areas locally, generate a structured AI report, and export directly to GitHub Issues or share a scoped link.

## Install the Extension (60 seconds)

Works on **Chrome · Brave · Arc · Edge**.

1. Download and unzip `bugsnap-extension-store.zip` from the [**latest release**](https://github.com/aaditya-1100/Bugsnap/releases/latest).
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the unzipped folder.

## Permissions Transparency

| Permission | Why it's needed |
|---|---|
| `activeTab` | Captures a screenshot of the current tab only when you click capture—never in the background. |
| `sidePanel` | Opens the BugSnap sidepanel for AI report generation and GitHub Issue export without leaving the page. |
| `storage` | Saves your local extension session and preferences. |
| `scripting` | Injects the on-demand region-snip overlay and console error reader only when you trigger a capture. |
| `<all_urls>` | Allows capturing and annotating bugs on any website or `localhost` app you are testing. |

## What you can do with Bugsnap

- **Capture bugs in context** — take screenshots of the page you are testing from the Chrome extension.
- **Annotate the evidence** — point out the problem and add visual context; redact sensitive areas before submitting.
- **Add useful details** — include a description and supporting context so the issue is easier to understand.
- **Generate structured reports with AI** — turn the capture and description into a clearer bug report with reproduction guidance.
- **Organize work** — keep reports in workspaces, manage their status, and collaborate through comments.
- **Share reports** — create a shareable report link when you need to send an issue to someone else.
- **Connect GitHub when needed** — export a report to GitHub Issues through an explicit integration.

Bugsnap is designed to make bug reporting easier. It does not replace your issue tracker; it helps get better information into it.

## How it works

1. **Spot a bug** on a website in Chrome.
2. **Capture it** using the Bugsnap extension.
3. **Mark it up** with annotations or redactions and add a description.
4. **Generate the report** with AI assistance.
5. **Review and share** the report from your Bugsnap workspace, or export it to GitHub Issues.

## Product components

| Component | Purpose | Technology |
|---|---|---|
| Web app | Account, workspaces, reports, sharing and settings | Next.js 15, React, TypeScript, Tailwind CSS |
| Chrome extension | Browser-based capture and annotation workflow | Manifest V3, React, TypeScript, Vite, Fabric.js |
| API | Authentication, reports, workspaces, attachments, AI and integrations | FastAPI, Python, SQLAlchemy, Alembic |
| Database | Application records | PostgreSQL (hosted with Supabase) |
| File storage | Screenshot and attachment storage | Supabase Storage |
| AI | Report structuring and assistance | Google Gemini |
| Issue tracking integration | User-initiated issue export | GitHub OAuth and GitHub Issues |

## Repository structure

```text
apps/
  web/                 Next.js web application
  extension/            Chrome extension
packages/
  api/                  FastAPI backend
    app/
    alembic/             Database migrations
    tests/               Automated tests
docs/                   Product and engineering documentation
```

## Getting started

### Prerequisites

- Node.js 18 or later
- pnpm 9 or later
- Python 3.11 or later
- A Supabase project (PostgreSQL and Storage)
- A Google Gemini API key for AI report generation
- A GitHub OAuth app if you want to develop and test GitHub integration

### 1. Clone and install

```bash
git clone https://github.com/aaditya-1100/Bugsnap.git
cd Bugsnap

pnpm install
```

### 2. Configure environment variables

Copy `.env.example` to the appropriate local environment file(s), then configure the values for your development setup. Never commit real credentials or production secrets.

The project uses configuration for:

- **Database and storage:** `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`
- **API security:** `SECRET_KEY`, `ENCRYPTION_KEY`, `CORS_ORIGINS`, and `ALLOWED_EXTENSION_IDS`
- **AI:** `GEMINI_API_KEY`
- **GitHub integration:** `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `GITHUB_REDIRECT_URI`
- **Web app:** `NEXT_PUBLIC_API_URL` and the public Supabase URL/key variables

Use strong, unique secrets for any non-local environment. Keep service-role keys, OAuth secrets, encryption keys, and database credentials on the server only.

### 3. Run the web app

From the repository root:

```bash
pnpm dev:web
```

The Next.js development server runs at [http://localhost:3000](http://localhost:3000) by default.

### 4. Run the API

In a separate terminal:

```bash
cd packages/api

python -m venv .venv
```

Activate the virtual environment:

```bash
# Windows PowerShell
.venv\\Scripts\\Activate.ps1

# macOS / Linux
source .venv/bin/activate
```

Install the API dependencies and start the server:

```bash
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

The API is available at [http://localhost:8000](http://localhost:8000). FastAPI's interactive API documentation is available at [http://localhost:8000/docs](http://localhost:8000/docs).

### 5. Build the Chrome extension

```bash
pnpm build:ext
```

Then open `chrome://extensions` in Chrome, enable **Developer mode**, choose **Load unpacked**, and select the generated extension build directory (normally `apps/extension/dist`).

For extension development, use:

```bash
pnpm dev:ext
```

## Database migrations

The API uses Alembic for schema changes. Migration files are in `packages/api/alembic/versions`.

For a local or development database, review the migration history and configure the correct `DATABASE_URL` before running Alembic commands from `packages/api`:

```bash
alembic upgrade head
```

**Do not run migrations against a production database unless you have reviewed the migration and confirmed the target database.** Back up important data first.

## Privacy and security

Bugsnap handles screenshots and report content that may include information from the page being tested.

- Review screenshots and redact sensitive information before submitting.
- Do not intentionally capture passwords, authentication secrets, or other sensitive information.
- Console-error collection, where available, should be used only when relevant to the report.
- GitHub access is connected by the user and used for the selected integration workflow.
- Keep API keys and server credentials out of the browser extension and web client.
- Read the product's Terms of Service and Privacy Policy in the deployed application before using it.

## Current project status

Bugsnap is an actively developed V1 product. Features, setup steps, and integrations may evolve as the project is tested and released. Contributions and issue reports are welcome; please include clear reproduction steps and avoid posting credentials, private screenshots, or personal data in public issues.

## Contributing

1. Fork the repository.
2. Create a feature branch.
3. Make a focused change and add or update tests where appropriate.
4. Run the relevant checks before opening a pull request.
5. Describe the problem, the change, and how it was verified.

For security-sensitive issues, do not publish exploit details or secrets in a public issue. Contact the repository owner privately.

## License

Bugsnap is released under the [MIT License](LICENSE).
