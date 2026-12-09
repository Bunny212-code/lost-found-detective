# Deployment Guide — The Lost & Found Detective

## 1. Local Development & Docker Compose

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Start both Postgres (`pgvector/pgvector:pg16`) and the built app:
   ```bash
   docker compose up --build
   ```
3. Verify `http://localhost:3000/health` returns `{ "status": "ok", "db": "ok", ... }` and `http://localhost:3000/` loads the web UI.

To run migrations manually against a local Postgres instance:

```bash
npm run db:migrate
```

---

## 2. Production Deployment (Neon + Render Free Tier)

### Step A — Create a Neon Postgres Database

1. Sign in at [neon.tech](https://neon.tech) and create a free project.
2. Copy the pooled connection string (`postgresql://...?sslmode=verify-full`). Use `sslmode=verify-full` to silence `pg` SSL warnings.
3. Ensure `pgvector` is enabled (the first migration automatically runs `CREATE EXTENSION IF NOT EXISTS vector;`).

### Step B — Deploy on Render

1. Sign in at [render.com](https://render.com) and choose **New → Blueprint** (or **New → Web Service**).
2. Connect the GitHub repository (`Bunny212-code/lost-found-detective`) on branch `main`.
3. Render reads `render.yaml`, builds from `Dockerfile`, and configures `/health` as the health check path.
4. Set the secret environment variables in the Render dashboard:
   - `DATABASE_URL`: your Neon Postgres connection string
   - `JWT_SECRET`: a long random secret (at least 16 characters)
   - `GEMINI_API_KEY`: your Google AI Studio / Gemini API key
5. Confirm non-secret defaults from `render.yaml`:
   - `NODE_ENV=production`
   - `DB_DRIVER=neon`
   - `PORT=3000`
   - `APP_VERSION=0.1.0`
   - `GEMINI_MODEL=gemini-2.5-flash`
   - `GEMINI_EMBED_MODEL=text-embedding-004`

On startup in production, the server runs Drizzle migrations automatically before listening. Pushing to `main` triggers an automatic redeploy on Render.
