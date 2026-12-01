# Nuryco Agency Management System

Management system for Nuryco Agency.

## Tech Stack

### Frontend
- React
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui

### Backend
- Node.js
- Express
- TypeScript
- Prisma ORM

### Database
- PostgreSQL 16

## Project Structure

- `frontend/`: React application
- `backend/`: REST API (Express + Prisma)
- `docs/`: project documentation (UML/Figma alignment notes)
- `CLOUD_DEPLOYMENT_GUIDE.md`: deployment (Vercel is the primary target;
  `render.yaml` is an optional alternative for the backend)

## Local development

```bash
cd backend && cp .env.example .env && npm ci && npm run dev
cd frontend && cp .env.example .env && npm ci && npm run dev
```

The frontend reads the API URL from `VITE_API_URL` (see `frontend/.env.example`).
A production build without `VITE_API_URL` fails at startup with a clear error.
