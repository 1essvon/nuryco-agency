# Cloud Deployment Guide — Vercel + Render + Neon

This guide prepares a **manual-testing environment**, not production. No cloud
resources, deployments, or database changes have been performed by this
preparation.

Provider reference documentation:

- [Render Blueprint specification](https://render.com/docs/blueprint-spec)
- [Render Shell and SSH access](https://render.com/docs/ssh)
- [Vercel `vercel.json` configuration](https://vercel.com/docs/project-configuration/vercel-json)
- [Neon connection pooling](https://neon.com/docs/connect/connection-pooling)

## What you will create

- Frontend: Vercel static site, with project root set to `frontend`.
- Backend: Render Node.js Web Service, configured by the repository-root
  `render.yaml` with service root `backend`.
- Database: Neon PostgreSQL, separate from local/development and any production
  database.

Do not use production credentials or data for this environment. Keep the
Vercel, Render, and Neon dashboards private to the team.

## 1. Prepare GitHub

1. Review the intended release changes and make sure
   `backend/prisma/migrations/20261130101500_prevent_duplicate_pending_submissions/migration.sql`
   is included in the repository. This migration file must be committed along
   with the migration lock/history; never change its SQL after it has been
   applied to an environment.
2. Confirm `render.yaml`, `frontend/vercel.json`, and this guide are included
   in the same branch that you will select on both providers.
3. Keep `.env`, `.env.*` files (except `.env.example`), and all real credentials
   out of Git. Do not paste credentials into issues, chat, source, build logs,
   or screenshots.
4. The Render Blueprint has automatic deploys turned off. Trigger a deploy
   manually only after the staging database variables and allowlist are
   reviewed.

## 2. Create a Neon testing database

1. Create a new Neon project/branch exclusively for manual testing. Choose a
   region close to the Render service.
2. In Neon **Connect**, copy both connection URLs without sharing them:
   - Runtime `DATABASE_URL`: use the pooled URL (host includes `-pooler`).
   - Migration `DIRECT_URL`: use the direct URL (host does not include
     `-pooler`).
3. Keep SSL enabled. Use the SSL mode and any channel-binding parameter
   provided by Neon's connection dialog; Neon URLs commonly include
   `sslmode=require`. Do not remove TLS options to work around connection
   errors.
4. The API uses the pooled URL. `render.yaml`'s pre-deploy command temporarily
   uses `DIRECT_URL` as `DATABASE_URL` for Prisma migrations, then the running
   backend uses the pooled `DATABASE_URL`.
5. Do not manually create tables or execute the partial-index SQL. Prisma
   migration history owns schema changes.

The app currently uses Prisma's default connection pool. Start with one Render
instance for this small testing environment. Avoid scaling replicas until
Neon's connection budget, Prisma pool size, and aggregate connections have been
reviewed.

## 3. Configure the Render backend

1. In Render, create a Blueprint from the GitHub repository and select the
   reviewed branch. Review the proposed service configuration before confirming
   resource creation.
2. The Blueprint uses `backend/` as its root directory:
   - Build: `npm ci --include=dev && npx prisma generate && npm run build`
   - Pre-deploy migration: `DATABASE_URL="$DIRECT_URL" npm run db:migrate:deploy` (the script runs the preflight first)
   - Start: `npm start`
   - Health check: `/api/health/db`
3. Add the values through Render's protected Environment page. Names only:
   - `NODE_ENV` = `production`
   - `DATABASE_URL` = Neon pooled PostgreSQL URL
   - `DIRECT_URL` = Neon direct PostgreSQL URL
   - `JWT_SECRET` = unique random value of at least 32 bytes
   - `JWT_EXPIRES_IN` = e.g. `1d`
   - `CORS_ORIGINS` = exact HTTPS Vercel site origin, e.g.
     `https://your-team-project.vercel.app` (replace with your assigned domain)
   - `PORT` is supplied by Render; do not hardcode it.
   - `TRUST_PROXY_HOPS` = `1`, set by the Blueprint.
4. Generate the JWT secret locally with a cryptographically secure generator
   and paste it directly into Render. Do not put its output in this repository
   or deployment notes.
5. The Blueprint sets `TRUST_PROXY_HOPS=1`, so Express trusts exactly the
   network peer directly in front of the service and uses the nearest
   forwarded client address for rate limiting. This is safe only when the
   service is reachable exclusively through Render web-service ingress and
   that ingress supplies the client address in its forwarding headers. Verify
   this behavior against current Render networking documentation and with a
   staging request before inviting testers. Do not set this to `true`, increase
   the hop count, or permit a direct path that bypasses Render's ingress.
   Locally, the default is `TRUST_PROXY_HOPS=0`, which ignores forwarded
   headers.
6. Pre-deploy commands are supported only on Render paid web services. If using
   a plan without that feature, do not move migrations into the start command.
   Instead use a separately reviewed, one-off migration runner with the direct
   URL, verify the target is the testing database, then start the web service.
   Never run a migration command against production as part of this guide.

### Migration safety

Before the first staging deployment:

1. Confirm the Neon project and branch are the intended disposable testing
   target and contain no data that must be retained.
2. Verify the migration file is in the Git release commit.
3. Take a backup/snapshot if the testing data needs preservation.
4. Run the read-only duplicate-pending preflight against the direct URL for
   this exact target: `DATABASE_URL="$DIRECT_URL" npm run db:preflight`. The
   preflight reports duplicate group and row counts plus task, freelancer, and
   submission IDs; it does not report names, emails, or submission content.
   Stop if duplicates exist or target identity is uncertain.
5. Resolve any duplicates manually after deciding how to preserve the intended
   records. The preflight does not modify data. Run it again and continue only
   when it passes.
6. Deploy manually. Render runs the migration script with the direct URL; the
   script reruns the preflight immediately before applying committed Prisma
   migrations. On subsequent deployments Prisma applies only migrations
   missing from that database's migration history, but the preflight is
   repeated.
7. Verify migration status and the index before testing app workflows.

Do not use `prisma db push`, `prisma migrate reset`, seed scripts, or manual SQL
to apply the migration. After backup, successful preflight, and manual
duplicate resolution if needed, run
`DATABASE_URL="$DIRECT_URL" npm run db:migrate:deploy`. This command performs
the read-only preflight again and stops before migration if duplicates remain.

## 4. Configure the Vercel frontend

1. Import the same reviewed GitHub repository into Vercel.
2. Set **Root Directory** to `frontend`.
3. Use the configuration in `frontend/vercel.json`:
   - Build command: `npm run build`
   - Output directory: `dist`
   - Rewrite all browser routes to `/index.html`, so refreshing React Router
     routes does not return a static-host 404.
4. Add this Vercel environment variable for the manual-testing environment:
   - `VITE_API_URL` = `https://your-render-service.onrender.com/api`
     (replace with the Render service URL)
5. Trigger a new Vercel deployment after changing `VITE_API_URL`. Vite embeds
   this value at build time.
6. Copy the exact Vercel HTTPS origin, without a path or trailing slash, into
   Render's `CORS_ORIGINS`. If using a stable custom domain, use that domain.
   Avoid wildcard origins. Vercel preview deployment domains are different
   origins; add only specific preview origins if your team actually needs them.

The Vercel static app calls Render directly, so the browser's API origin and
Render's CORS allowlist must match exactly.

## 5. Verify the testing deployment

1. Confirm Render's build logs show Prisma Client generation and TypeScript
   build succeeded. Do not post logs containing environment values.
2. Confirm the pre-deploy migration command succeeded and the service becomes
   healthy. `/api/health/db` checks the database, unlike `/api/health`, which is
   liveness only.
3. From Render Shell (paid service) or a controlled migration runner, inspect
   migration status and the index using read-only queries. Do not print the
   connection URL.
4. Open the Vercel HTTPS URL, sign in with approved testing accounts, and test
   the intended founder/management/freelancer workflows. Use disposable
   records and do not enter real personal or client data.
5. Refresh a nested React route directly, verify API calls target the Render
   service, and verify browser devtools show no CORS or certificate errors.
6. Confirm unauthorized roles are denied and freelancer task data stays
   isolated. The deployment is a manual-testing environment, not production
   approval.

## Troubleshooting

- **Render fails at startup with environment validation:** check that every
  required variable is set, the URLs are PostgreSQL URLs, the JWT secret is
  unique and sufficiently long, and production CORS contains only exact HTTPS
  origins. Do not paste values into logs or support messages.
- **Render health check fails:** inspect sanitized logs, verify the database
  endpoint and network/SSL settings, and confirm migrations completed. The
  `/api/health/db` check requires database connectivity.
- **Migration command cannot connect:** confirm `DIRECT_URL` is the Neon direct
  URL, includes TLS settings, and belongs to the testing branch. Do not change
  the migration SQL or switch to `db push`.
- **Prisma pool/connection errors:** keep one Render instance, use Neon's pooled
  URL for runtime, and review Neon connection limits before scaling.
- **Vercel nested route returns 404:** confirm root directory is `frontend`,
  `frontend/vercel.json` is present, and a new deployment includes its rewrite.
- **Browser reports CORS failure:** compare the exact HTTPS Vercel origin with
  Render `CORS_ORIGINS`; no path, trailing slash, HTTP scheme, or wildcard.
- **Frontend calls localhost or the wrong API:** set the correct Vercel
  `VITE_API_URL` and redeploy because it is a build-time variable.
- **API returns 429 for several testers:** verify `TRUST_PROXY_HOPS=1`, confirm
  the request is traversing the verified Render ingress path, and compare the
  resolved client IPs with controlled requests. Do not set `trust proxy=true`
  or increase the hop count without verifying the actual network topology.
- **Neon connection appears asleep/slow:** wait for compute wake-up and inspect
  sanitized provider status. Do not treat a delayed first request as proof that
  the database is unavailable.

## Not included in this preparation

No GitHub repository changes were pushed; no provider account was connected;
no Vercel, Render, or Neon resources were created; no deployment or database
operation was run. Provider setup, secrets entry, staging E2E, backup checks,
and deployment approval remain manual.
