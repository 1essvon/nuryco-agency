# Cloud Deployment Guide — Vercel + Neon

This guide covers a manually configured Vercel frontend and Express backend
using Neon PostgreSQL. It does not authorize or perform deployment, migration,
or seeding.

## Vercel backend

Create a Vercel project from the repository with:

- **Root Directory:** `backend`
- **Framework Preset:** Express (auto-detected from `server.ts`)
- **Node.js Version:** 22.x
- **Build Command:** `npm run build`
- **Output Directory:** leave unset; Vercel bundles the Express app as a
  Function.

The build runs `prisma generate` and `tsc`. It does not run migrations or seed
data. `backend/server.ts` exports the Express app and does not open a listener;
`npm run dev` and `npm start` continue to use the local server with graceful
shutdown.

Set these backend environment variables in Vercel:

- `NODE_ENV=production`
- `DATABASE_URL`: Neon pooled PostgreSQL URL (hostname includes `-pooler`),
  with TLS enabled. Add Prisma's `connection_limit=1` URL parameter to limit
  connections per serverless instance; adjust only after reviewing Neon limits
  and observed traffic.
- `JWT_SECRET`: unique cryptographically random secret of at least 32 bytes.
- `CORS_ORIGINS`: exact HTTPS frontend origin(s), comma-separated, no path or
  trailing slash.
- `TRUST_PROXY_HOPS=1`.
- `JWT_EXPIRES_IN` is optional and defaults to `1d`.

`PORT` is only used by the local Node server; Vercel invokes the exported
handler. Do not configure migration or seed commands in Vercel's build or
deployment hooks. Run any future, approved migration separately with the
appropriate direct Neon connection and reviewed operational procedure.

## Vercel frontend

Create a separate Vercel project with **Root Directory** `frontend`. Keep the
existing `frontend/vercel.json` SPA rewrite, build command `npm run build`, and
output directory `dist`.

Set the build-time variable `VITE_API_URL` to the backend's HTTPS URL including
`/api`, for example `https://your-backend.vercel.app/api`. The checked-in
`frontend/.env.example` keeps `http://localhost:5000/api` for local development;
do not use that value in the Vercel production environment. Add the exact
frontend HTTPS origin to backend `CORS_ORIGINS`, then rebuild the frontend
after changing `VITE_API_URL`.

## Verify after setup

- `GET https://<backend-domain>/api/health` checks API liveness.
- `GET https://<backend-domain>/api/health/db` checks database connectivity.
- Confirm login, role authorization, rate limiting, and browser CORS behavior
  with approved test accounts. Do not expose credentials or sensitive logs.
- Rate-limit counters are process-local. Vercel instances do not share counters,
  so global quotas across instances require a shared store; do not assume the
  in-memory limits are deployment-wide.

No deployment, database connection, migration, or seed was performed for this
change.
