# BlinkMail

**Email. Instantly. Privately.**

A fast, lightweight, privacy-focused temporary email platform built with Svelte 5, Tailwind CSS, Hono, SQLite (Drizzle ORM), and Cloudflare Email Workers.

## Project Structure

- `frontend/` — Svelte 5 + Vite + Tailwind CSS SPA
- `backend/` — Hono + TypeScript + SQLite (Drizzle ORM) API server
- `email-worker/` — Cloudflare Email Worker for catch-all inbound mail
- `shared/` — Shared TypeScript types and API contracts
- `deployment/` — Caddyfile, systemd units, backup/restore & setup scripts
- `docs/` — Architecture, API, Database, Security, Deployment, and Cost docs

## Quick Start (Development)

```bash
cp .env.example .env
npm install
npm run dev:backend
npm run dev:frontend
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for architecture and feasibility details.
