# COMMONLY Security

**Know your risks. Fix them before they become incidents.**

Commonly Security is an AI-powered Security Intelligence & Risk Management Platform built for software companies, startups, agencies, and engineering teams—integrated alongside Commonly’s company operations toolkit.

## Core Security Workflow

`DISCOVER -> ANALYSE -> PRIORITISE -> ASSIGN -> RESOLVE -> VERIFY`

## Architecture & Key Modules

- **Security Dashboard (`/security`)**: Connected repositories, severity counts, exposed secrets, vulnerable dependencies, misconfigurations, transparent documented health calculation, scan risk trends, and latest audit activity.
- **GitHub App Integration (`/security/integrations`)**: Server-side RS256 GitHub App JWT authentication (`GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`), installation repository sync, HMAC-SHA256 webhook verification (`GITHUB_WEBHOOK_SECRET`), revocable access, and honest unconfigured fallback + explicit Demonstration Mode.
- **Isolated Security Scanners**: Normalized parsing and `execFile` (`shell: false`) execution of **Trivy** (CVEs, secrets, IaC misconfigs) and **OSV-Scanner** (open-source dependency advisories) in restricted temporary workspaces without executing customer build/install scripts.
- **Vulnerability Management (`/security/findings`)**: Searchable, paginated findings registry with developer assignment, remediation deadlines, discussion comments, admin-approved risk acceptance, and verification via rescan.
- **AI Security Assistant (`/security/assistant`)**: Grounded strictly on redacted scanner findings using `@google/genai` (`ai.interactions.create`), returning 7 structured sections (simple explanation, technical explanation, potential impact, affected component, recommended fix, verification steps, trusted references).
- **Risk Prioritisation Engine**: Weighted transparent scoring combining severity, public exploits, active exploitation, environment (`production`/`staging`/`internal`), internet exposure, upstream fix availability, and business criticality.
- **Multi-Tenant RBAC & Audit Logs (`/security/team`, `/security/reports`, `/security/settings`)**: PostgreSQL + Drizzle ORM multi-tenant isolation (`org_id` scoped on all queries), Firebase Authentication, Admin/Developer roles, and executive A4 PDF / JSON reports clearly distinguishing real scan results from demonstration data.

## Local Setup

```bash
npm install
```

### 1. Environment Variables
Copy `.env.example` to `.env` (or configure secrets in AI Studio / Cloud Run):
- `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`
- `GEMINI_API_KEY` (server-side AI Security Assistant)
- `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET` (optional for real GitHub App sync; otherwise public repos, JSON upload, and Demonstration Mode work cleanly)

### 2. Push Database Schema
```bash
npx drizzle-kit push --config=src/db/drizzle.config.ts
```

### 3. Install Optional Host Scanners
For live host-side scanning in `Repositories`:
- Install [Trivy](https://aquasecurity.github.io/trivy/) (`trivy --version`)
- Install [OSV-Scanner](https://google.github.io/osv-scanner/) (`osv-scanner --version`)

Or upload `trivy fs --format json` / `osv-scanner --format json` reports directly per repository.

## Development & Production

```bash
npm run dev       # Express + Vite middleware on port 3000
npm run lint      # TypeScript type-check
npm run build     # Vite production bundle -> dist/
npm test          # Node test suite (or npx tsx --test tests/security.test.ts)
```
