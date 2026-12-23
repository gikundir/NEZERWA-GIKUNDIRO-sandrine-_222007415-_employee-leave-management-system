# Employee Leave Management System

A separate Next.js frontend and Django REST API for employee leave management.

## Deployment architecture

- **Frontend:** Next.js, TypeScript and Tailwind CSS, deployed from `frontend/` to Vercel.
- **Backend:** Django REST Framework API, deployed separately to Render.
- **Database and identity:** Supabase PostgreSQL and Supabase Auth.
- The browser sends Supabase access tokens to Django. Django verifies each token, enforces employee/manager/admin permissions, and uses PostgreSQL Row Level Security for API requests. The database connection string and any legacy JWT signing secret are server-only.
- Django uses SQLite only as a local fallback when `DATABASE_URL` is unset. Production must set `DATABASE_URL` to the Supabase PostgreSQL connection string.

The Next.js application in `frontend/` is the only end-user frontend. Django serves the REST API and its administration site; the former server-rendered leave pages have been removed.

## Local development

### Django API

Use Python 3.11 or newer:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Set `DJANGO_SECRET_KEY` and `SUPABASE_URL` in `.env`. For a local-only run, the default SQLite database is used and Supabase RLS context switching is disabled. To exercise PostgreSQL/RLS locally, set `DATABASE_URL` to your Supabase PostgreSQL URL and `SUPABASE_RLS_ENABLED=True`.

Run migrations, create initial leave types, and start the API:

```powershell
python manage.py migrate
python manage.py runserver
```

The API health endpoint is `http://127.0.0.1:8000/api/health/`.

### Next.js frontend

Use Node.js 20.9 or newer:

```powershell
Set-Location frontend
Copy-Item .env.example .env.local
npm.cmd install
npm.cmd run dev
```

Set `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `frontend/.env.local`. The publishable key is intended for browser use; never put the Supabase secret key or PostgreSQL connection string in a `NEXT_PUBLIC_` variable.

## Supabase setup

1. Create a Supabase project and enable Supabase Auth email/password sign-in.
2. Copy the project URL and publishable/anon key into the frontend environment.
3. Configure Supabase Auth's site URL and redirect allowlist for the Vercel site, including `/reset-password`.
4. Copy the PostgreSQL connection string into the **backend-only** `DATABASE_URL` environment variable. Use SSL (`sslmode=require`) and a PostgreSQL connection that can run migrations and `SET LOCAL ROLE authenticated`.
5. Deploy the API so Django runs the migrations. Migration `0003` enables RLS, restricts direct table access, and creates the protected submission/review database functions.

The configured Supabase project publishes an ES256 signing key through its JWKS endpoint, and Django validates those tokens there. Keep `SUPABASE_JWT_SECRET` blank. Only set it if Auth is deliberately changed to legacy HS256 signing; it must be that project's exact JWT signing secret, not a generated value or an API key. Keep it on the backend only.

## Render backend deployment

1. Push the repository to GitHub.
2. In Render, create a Blueprint from the repository; `render.yaml` defines the Django web service.
3. Set the Blueprint's `DATABASE_URL` to Supabase PostgreSQL, `SUPABASE_URL` to the Supabase project URL, `FRONTEND_ORIGIN` to the exact Vercel origin, and `DJANGO_ALLOWED_HOSTS` to the Render API hostname. Set `LEAVEWISE_SITE_URL` to the Vercel **Admin Center** URL if the Django admin's **View site** link should point to a different frontend URL. The current ES256 setup does not need `SUPABASE_JWT_SECRET`.
4. Keep `DJANGO_DEBUG=False` and `SUPABASE_RLS_ENABLED=True` in production. Do not expose `DATABASE_URL`, `DJANGO_SECRET_KEY`, or `SUPABASE_JWT_SECRET` to the frontend.
5. Confirm `https://<your-api-host>/api/health/` returns `{"status":"ok"}`.

The Render build installs `requirements.txt`, collects static files, and runs migrations. The start command serves Django with Gunicorn on Render's assigned port.

## Vercel frontend deployment

1. Import the GitHub repository into Vercel.
2. Set **Root Directory** to `frontend` and use the Next.js preset.
3. Add these environment variables:
   - `NEXT_PUBLIC_API_URL=https://<your-api-host>`
   - `NEXT_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>`
4. Add the deployed Vercel origin to Supabase Auth's redirect allowlist.
5. Set Render's `FRONTEND_ORIGIN` to the Vercel production origin and redeploy the API.

If you use Vercel preview deployments, update the API CORS configuration to allow the exact preview origin(s); do not use a wildcard with authorization headers.

## First administrator setup

1. Register and sign in to the frontend once. The first authenticated API call creates an employee profile and initial leave balances.
2. Create a Django superuser from the Render Shell with `python manage.py createsuperuser`.
3. Sign in to `https://<your-api-host>/admin/` using that Django admin account. On the Vercel site, use the same sign-in form: enter the Django username for administrator access or a work email for an employee account. Administrator API tokens are short-lived.
4. In **Profiles**, change the Supabase user's role to **Administrator**. The first authenticated API-created user has a username beginning `supabase_`.
5. Use **Employees** to assign manager roles, departments, and reporting relationships. Use **Leave settings** to configure leave types, holidays, departments, and employee balances.

Employee registration captures a self-reported position for the administrator's employee directory and always assigns the employee role. Users cannot grant themselves manager or administrator access. Because email confirmation is disabled, neither the email address nor the stated position is independently verified.

## Validation

Backend checks and tests:

```powershell
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run
.\.venv\Scripts\python.exe manage.py test
```

Frontend checks:

```powershell
Set-Location frontend
npm.cmd run lint
npm.cmd run build
```

The repository's existing `db.sqlite3` is local and ignored by Git. It is not automatically copied to Supabase; if it contains records you need, migrate/export them separately before production use.
