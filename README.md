# SiteManager: Multi-tenant Construction Site & Contractor Management

Monorepo with an **Express + MongoDB API** (`/server`) and a **Next.js frontend** (`/client`).
Next.js is used only for the UI: all data and all business rules live in the Express API.

## Quick start

```bash
pnpm setup                     # installs root, server and client dependencies
cp server/.env.example server/.env      # then set JWT_SECRET (32+ random characters)
cp client/.env.example client/.env.local
docker compose up -d mongo     # MongoDB as a single-node replica set (needed for transactions)
pnpm seed                      # demo organizations, users and data
pnpm dev                       # API on :4000, web app on :3000
```

Or run everything in containers: copy `.env.example` to `.env`, set `JWT_SECRET`, then `docker compose up --build`.

Demo logins (password for all: `Password123!`): `super@demo.com` (SUPER_ADMIN), `admin@acme.com` (ORG_ADMIN),
`pm@acme.com` (PROJECT_MANAGER), `engineer@acme.com` (SITE_ENGINEER), `contractor@acme.com` (CONTRACTOR),
`admin@beta.com` (ORG_ADMIN of a second organization, to see tenant isolation).

| Script | What it does |
|---|---|
| `pnpm dev` | API and web app together |
| `pnpm build` | production build of both |
| `pnpm test` | all server (Jest) and client (Vitest) tests |
| `pnpm seed` | wipes the dev database and loads demo data |

Server tests start an in-memory MongoDB replica set, so Docker is not needed to run them.

## Roles

| Role | Can do |
|---|---|
| SUPER_ADMIN | create organizations, read data of every organization |
| ORG_ADMIN | everything inside their own organization (users, projects, inventory, approvals, audit log) |
| PROJECT_MANAGER | manage projects, tasks, inventory, contractors; decide approvals |
| SITE_ENGINEER | create and edit tasks, allocate inventory, request approvals |
| CONTRACTOR | only what is assigned to them: their projects and tasks, move their own tasks |

## Where each rule is enforced (all in the API, never only in the UI)

| Rule | Where |
|---|---|
| `orgId` always comes from the JWT | `server/src/lib/tenant.ts` (`tenantFilter`, `findByIdScoped`, `createScoped`); Zod strips any `orgId` in a body |
| Another org's resource returns 404, not 403 | `findByIdScoped` and the per-module `find...` functions |
| Roles checked in middleware | `server/src/middleware/auth.ts` (`authenticate`, `requireRole`) |
| Contractor sees only assigned resources | `visibleProjectFilter` in `modules/project/project.service.ts` |
| Stock never goes negative | `modules/inventory/inventory.service.ts`: one conditional `$inc` (`quantity >= requested`) plus the allocation record in a transaction |
| Task optimistic concurrency | `modules/task/task.service.ts`: update matches `{ _id, version }` and does `$inc: { version: 1 }`; no match gives 409 `VERSION_CONFLICT` |
| Task cannot be DONE before its dependencies | `modules/task/task.service.ts` (`assertDependenciesDone`), plus circular and self-dependency checks |
| Requester cannot approve own request; full decision history | `modules/approval/approval.service.ts`: one conditional update (`status: PENDING`, `requestedBy != reviewer`) pushes a history entry |
| Audit log for important actions | `modules/audit/audit.service.ts` (`recordAudit`), called by every service; the API has no edit or delete route |
| Same error shape everywhere: `{ error: { code, message } }` | `server/src/middleware/errorHandler.ts` |
| Live updates stay inside one organization | `server/src/socket/` (JWT-authenticated sockets join room `org:<orgId>`) |

## Folder structure

```
server/src
  config/        env loader (Zod), Mongo connection
  lib/           AppError, JWT, roles, tenant helper
  middleware/    authenticate, requireRole, error handler, request logger
  socket/        Socket.IO server and emitToOrg helper
  modules/<name>/  <name>.model.ts, .schema.ts (Zod), .service.ts (business logic), .controller.ts, .routes.ts
                 auth, organization, user, project, task, inventory, approval, contractor, document, audit, dashboard
  scripts/seed.ts
server/tests     Jest + Supertest + mongodb-memory-server (one shared in-memory replica set)

client
  app/login, app/(dashboard)/...   pages; the (dashboard) group shares the sidebar/topbar layout
  proxy.ts       redirects to /login when the token cookie is missing (middleware.ts in Next 16)
  components/    layout parts, board, and shadcn/ui in components/ui
  lib/           axios instance (JWT interceptor), one `*-api.ts` per resource, pure helpers
  stores/        Zustand auth store (token + user)
  tests/         Vitest
explain/         animated HTML explainer of how the system works (open system-overview.html)
```

## Design notes

- **Auth:** login returns a JWT (`sub`, `orgId`, `role`). The token is kept in a cookie so `proxy.ts` can check it;
  the API verifies it on every request and reloads the user, so deactivation and role changes apply immediately.
- **State on the client:** server data is cached by TanStack Query (query keys start with the resource name, so a
  socket event can invalidate them); only the token and current user live in Zustand.
- **Drag and drop:** the board uses `@dnd-kit` with optimistic updates; a 409 refreshes the board and shows a toast.
- **Documents** store metadata and a link (no file upload) to keep the scope small.
- **Known limits:** no rate limiting on login, tokens are not revocable before they expire (a deactivated user is blocked by the DB check).
