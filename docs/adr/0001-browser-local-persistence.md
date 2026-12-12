# Browser-Local Persistence Without Authentication

Status: accepted

The application previously used Supabase authentication (`app/users/`) and server-side PostgreSQL persistence via SQLAlchemy and Alembic. To eliminate user accounts, login/signup flows, and database/credential dependencies while keeping personal data isolated per user, we decided to store all tasks, sub-task checklists, and completed Focus Sessions directly in the user's browser using `IndexedDB` (with UI preferences in `localStorage`), while retaining FastAPI strictly as a thin web server for HTML shells, static assets, and a `/health` probe.

## Considered Options

- **Browser `IndexedDB` + Thin FastAPI Server (Chosen)**: Removes all authentication, database, Alembic, and Supabase dependencies; keeps existing container/Kubernetes/Argo CD hosting shape intact; supports large structured task and 26-week focus histories asynchronously without `localStorage`'s 5 MB cap.
- **Browser `localStorage` Only**: Simpler to write initially, but synchronous, limited to ~5 MB, and poorly suited for growing multi-month Focus Session analytics.
- **Browser Workspace ID Cookie + Server PostgreSQL**: Preserves HTMX/SQLAlchemy backend endpoints, but keeps data on the server and retains database infrastructure, migrations, and secrets.
- **100% Static Hosting (Drop FastAPI)**: Smallest runtime footprint, but requires replacing the existing `uvicorn` Docker image, Jenkins pipeline, and Kubernetes deployment setup.

## Consequences

- **Zero Auth & Zero Database Secrets**: `/login`, `/signup`, `/dev-login`, `/logout`, `app/users/`, `alembic/`, SQLAlchemy, PostgreSQL, and `SUPABASE_*` / `DATABASE_URL` secrets (`todoapp-secret` in Kubernetes/Infisical) are removed.
- **Backup & Portability Required**: Because clearing browser site data wipes `IndexedDB`, the UI must provide schema-validated JSON **Export** and **Import** (offering **Replace** vs. **Merge**) for user backups.
- **Client-Side Rendering & Analytics**: Task CRUD, safe DOM rendering (preventing XSS), per-browser sort state, Focus Session logging on countdown completion, and `/performance` rolling 26-week chart calculations move from Jinja2/HTMX server endpoints to browser JavaScript.
- **Kubernetes Health Probes**: Deployment `livenessProbe` and `readinessProbe` must target `/health` instead of `/login`.
