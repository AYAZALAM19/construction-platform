# Construction Site & Contractor Management Platform

Multi-tenant MERN app: `server/` (Express, TypeScript, Mongoose, Socket.IO) and `client/` (Next.js 16).

## Requirements

- Node.js 22.12+
- pnpm 10
- MongoDB on `127.0.0.1:27017`

## Run locally (PowerShell)

```powershell
pnpm run setup
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env.local
pnpm dev
```

- Client: http://localhost:3000
- API health: http://localhost:4000/api/health

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Runs API and client together |
| `pnpm build` | Production build of both |
| `pnpm test` | Server (Jest) and client (Vitest) tests |
| `pnpm seed` | Seed script (no data yet) |

Server tests use an in-memory MongoDB replica set; the first run downloads a MongoDB binary.

## Not done yet

- Docker Compose and Dockerfiles (single-node replica set `rs0`).
- Local MongoDB must run as a replica set before transaction features are added.
