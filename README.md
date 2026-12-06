# SiteManager: Multi-tenant Construction Site & Contractor Management

A multi-tenant platform where construction companies coordinate sites, contractors, tasks, materials, budgets and
approvals, with live updates for everyone connected.

- **Backend:** Node.js, Express, TypeScript, MongoDB (Mongoose), Socket.IO, Zod, JWT
- **Frontend:** Next.js (App Router), TypeScript, Tailwind, shadcn/ui, TanStack Query, Zustand, dnd-kit, Recharts
- **Tests:** Jest + Supertest + an in-memory MongoDB replica set (server), Vitest (client)

Next.js is used only for the UI. **All data and all business rules live in the Express API.**
All demo data is fake.

## Quick start (7 commands)

```bash
git clone https://github.com/AYAZALAM19/construction-platform.git && cd construction-platform
pnpm setup                                  # installs root, server and client dependencies
cp server/.env.example server/.env          # then put any 32+ character random string in JWT_SECRET
cp client/.env.example client/.env.local
docker compose up -d mongo                  # MongoDB as a single-node replica set (transactions need one)
pnpm seed                                   # all demo data (3 organizations, 20 users, 100 tasks ...)
pnpm dev                                    # API on :4000, web app on :3000
```

Requirements: Node 22+, pnpm 10, Docker (only for MongoDB; the tests do not need it).

**Everything in containers instead:** `cp .env.example .env`, set `JWT_SECRET`, then `docker compose up --build -d`
and open http://localhost:3000. Seed the Docker database from your machine with
`MONGO_URI="mongodb://localhost:27017/construction?directConnection=true" pnpm seed`
(the containers run with `NODE_ENV=production`, and the seed refuses to run there, on purpose).

## Test logins

Password for every user: `Password123!`

| Email | Role | Organization |
|---|---|---|
| `super@demo.com` | SUPER_ADMIN | none (sees all) |
| `admin@acme.com` | ORG_ADMIN | Acme Construction |
| `pm@acme.com` | PROJECT_MANAGER | Acme Construction |
| `engineer@acme.com` | SITE_ENGINEER | Acme Construction |
| `contractor@acme.com` | CONTRACTOR | Acme Construction |
| `admin@beta.com` | ORG_ADMIN | Beta Builders (to see isolation) |
| `admin@gamma.com` | ORG_ADMIN | Gamma Infra |

The seed creates 13 more users (`pm2@acme.com`, `engineer2@acme.com`, `pm@beta.com` ... same password).

## What is in it (against the brief)

| Brief item | Status |
|---|---|
| 5 roles, API-level permissions, full data isolation per organization | Done, see "Where each rule is enforced" |
| Dashboard: projects, active sites, contractors, pending tasks, delayed milestones, material requests, budget, expenses, progress, charts, project filter | Done (`GET /api/dashboard/stats?projectId=`) |
| Projects with location, description, budget, dates, team, status; phases and milestones | Done (a phase is a group name on each milestone) |
| Kanban board with drag and drop, priorities, deadlines, assignees, dependencies, comments, status | Done |
| Attachments on tasks | Skipped, see Decisions |
| A dependent task cannot be DONE before its prerequisites | Done, enforced by the API |
| Real time: task, comment and project updates, optimistic UI, conflict strategy | Done (Socket.IO, version check, 409) |
| Connection recovery | Socket.IO reconnects by itself; every event makes the client refetch the affected lists |
| Contractor profiles and assigned projects; contractors see only what is assigned | Done |
| Contractor agreed cost, progress submissions, invoices | Partly: invoices go through approvals (type INVOICE). Agreed cost and progress submissions skipped |
| Inventory: quantities, allocation, restock, no negative stock, no double allocation under concurrency | Done, tested |
| Reserved quantity and consumption | Skipped, see Decisions |
| Approvals for material requests, invoices and milestones, with history, comments, timestamps | Done (types MATERIAL, EXPENSE, CHANGE_ORDER, INVOICE, MILESTONE, OTHER) |
| Budget and expenses: estimated vs actual, utilization, over-budget highlight | Done |
| Documents with validation and permissions | Partly: metadata and a link, validated, with project-level access. No file upload |
| Notifications and audit trail | Done (in-app notifications with a live bell; audit log with actor, action, resource, time) |
| Server-side search, sort, filter, pagination, with indexes | Done for projects, contractors, tasks and inventory |
| Seeder with the sizes asked for | Done: 3 orgs, 20 users, 10 projects, 100 tasks, 20 contractors, 50 materials, 30 approvals |
| Automated tests | Done: about 430 server tests and 200 client tests |
| Docker for local development | Done (`docker-compose.yml`) |

## The important engineering scenario: two engineers, one limited stock

Two site engineers request the same limited material at the same moment, for different projects.

- **How it is prevented:** the allocation is ONE conditional MongoDB update,
  `findOneAndUpdate({ _id, orgId, quantity: { $gte: requested } }, { $inc: { quantity: -requested } })`.
  MongoDB applies it atomically, so only requests that still fit can match. The others get `409 INSUFFICIENT_STOCK`.
  The stock update and the allocation record are written in one **transaction**, so they succeed or fail together.
- **Proof in the tests** (`server/tests/inventory.test.ts`, block *allocation under concurrency*):
  - stock 10, five simultaneous requests of 3: exactly 3 succeed, stock ends at 1
  - stock 5, twelve simultaneous requests of 1: exactly 5 succeed, stock ends at 0, never below
  - if saving the allocation record fails, the stock is **not** reduced
- **Run just those:** `pnpm --dir server test -- tests/inventory.test.ts -t "concurrency"`

## Roles

| Role | Can do |
|---|---|
| SUPER_ADMIN | create organizations, read data of every organization |
| ORG_ADMIN | everything inside their own organization (users, projects, money, inventory, approvals, audit log) |
| PROJECT_MANAGER | manage projects, milestones, expenses, tasks, inventory, contractors; decide approvals |
| SITE_ENGINEER | create and edit tasks, allocate inventory, request approvals, comment |
| CONTRACTOR | only what is assigned to them: their projects, their tasks (can move their own), comments; never money |

## Where each rule is enforced (all in the API, never only in the UI)

| Rule | Where |
|---|---|
| `orgId` always comes from the JWT | `server/src/lib/tenant.ts` (`tenantFilter`, `findByIdScoped`, `createScoped`); Zod strips any `orgId` in a body |
| Another org's resource returns 404, not 403 | `findByIdScoped` and the per-module `find...` functions |
| Roles checked in middleware | `server/src/middleware/auth.ts` (`authenticate`, `requireRole`) |
| Contractor sees only assigned resources | `visibleProjectFilter` in `modules/project/project.service.ts` |
| Money (budget, expenses) only for ORG_ADMIN and PROJECT_MANAGER | `modules/expense/expense.routes.ts` and `GET /projects/:id/budget`; the dashboard returns 0 for contractors |
| Stock never goes negative | `modules/inventory/inventory.service.ts`: one conditional `$inc` plus the allocation record in a transaction |
| Task optimistic concurrency | `modules/task/task.service.ts`: the update matches `{ _id, version }` and does `$inc: { version: 1 }`; no match gives 409 `VERSION_CONFLICT` |
| A task cannot be DONE before its dependencies | `modules/task/task.service.ts` (`assertDependenciesDone`), plus circular and self-dependency checks |
| Requester cannot approve own request; one decision only; full history | `modules/approval/approval.service.ts`: one conditional update (`status: PENDING`, `requestedBy != reviewer`) pushes a history entry |
| Audit log for important actions | `modules/audit/audit.service.ts` (`recordAudit`); the API has no edit or delete route for it |
| A user's notifications are private | `modules/notification/`: the filter is always the caller's `userId`; sockets get a private `user:<id>` room |
| Same error shape everywhere: `{ error: { code, message } }` | `server/src/middleware/errorHandler.ts` |
| Live updates stay inside one organization | `server/src/socket/` (JWT-authenticated sockets join room `org:<orgId>`) |
| Search text is never a regular expression; only whitelisted sort fields | `server/src/lib/listing.ts` |

## Architecture

```
Browser (Next.js, React Query, Zustand)
   |  REST  /api/...   JWT in the Authorization header
   |  WebSocket        JWT in the Socket.IO handshake
   v
Express API --> middleware: authenticate -> requireRole -> Zod validation
   |                |
   |            modules/<name>: routes -> controller -> service -> model
   |                |                                      |
   |                |                       lib/tenant.ts (orgId from the JWT only)
   v                v
Socket.IO       MongoDB replica set (transactions, indexes)
 org:<orgId> room    + AuditLog and Notification collections
 user:<id> room
```

Each module has `model`, `schema` (Zod), `service` (business rules), `controller` and `routes`.
Modules: auth, organization, user, project, task, comment, inventory, approval, contractor, document, expense,
notification, audit, dashboard.

```
server/src         config/ lib/ middleware/ socket/ modules/<name>/ scripts/ (seed)
server/tests       Jest + Supertest + mongodb-memory-server (one shared in-memory replica set)
client/app         login and the (dashboard) pages; proxy.ts redirects to /login without a token
client/lib         axios instance, one *-api.ts per resource, pure helpers (all unit tested)
client/components  layout, board, project cards, shadcn/ui
explain/           animated explainer of the system (open system-overview.html)
```

## List endpoints (search, filter, sort, pages)

`GET /api/projects`, `/api/contractors`, `/api/tasks?projectId=` and `/api/inventory/items` accept
`search`, `sort`, `order=asc|desc`, `page` and `limit` (max 100), plus module filters
(`status`, `trade`, `active`, `priority`, `assigneeId`, `lowStock`). The answer is `{ items, total, page, limit }`.
Without `limit` everything is returned, which the Kanban board needs. Compound indexes match these filters and sorts.

## Tests

```bash
pnpm test                                  # server (Jest), then client (Vitest)
pnpm --dir server test                     # server only: starts its own in-memory MongoDB, no Docker needed
pnpm --dir server test -- tests/tasks.test.ts
pnpm --dir client test
```

Covered: role permissions, organization isolation, task dependencies, inventory allocation under concurrency,
optimistic concurrency on tasks (409), the approval workflow (self-approval block, double decision), budgets,
notifications, search and pagination, socket authentication and rooms, and the seed data itself.

## Decisions

**What I chose, and why**

- **Organization id only from the JWT, through one helper.** Every query goes through `tenant.ts`, so forgetting
  the filter is hard. Another organization's data answers 404, so ids cannot be probed.
- **Atomic updates instead of "read, check, write".** Inventory, task versions and approval decisions are each one
  conditional MongoDB update. This is easier to reason about than locks and is correct under concurrency.
- **Optimistic concurrency for tasks (a `version` number).** Two people editing the same card is rare, so locking
  would only slow people down. The loser gets a 409, the board refreshes and a toast explains it.
- **Socket.IO rooms per organization, plus a private room per user.** The server decides the room from the JWT;
  a client cannot ask to join another one. Events only say "something changed"; the client refetches through the
  normal, permission-checked API, so a socket can never leak data.
- **Money is its own module and role-gated.** Contractors and engineers never receive budgets or expenses.
- **Milestones live inside the project document**, grouped by a phase name, because they are always read with the project.
- **Notifications are created by the services that cause them** (assignment, comments, approvals, membership),
  never for the person who did the action, and a failing notification never breaks the action.
- **Invoices and milestone sign-off reuse the approval flow** (types INVOICE and MILESTONE), so they get the same
  history, comments and "cannot approve your own" rule for free.
- **Seeded random data** (a small generator with a fixed seed), so a demo or a recording is repeatable.

**What I skipped, and why** (one person, limited time)

- **File upload.** Documents are metadata plus a link. Real upload needs storage, virus scanning and size/type
  limits that a local demo cannot do honestly. The API validates the fields and enforces project-level access.
- **Task attachments**, for the same reason.
- **Reserved quantity and consumption tracking** in inventory. Allocation reduces stock directly; the allocation
  history shows where it went.
- **Contractor agreed costs and progress submissions.** Invoices are covered by the approval flow.
- **Deadline reminders** (they need a scheduler). Assignment, comment and approval notifications are real.
- **Bonus items** (offline sync, Gantt, recurring tasks, custom roles, Redis, CI/CD): not attempted.
- **No rate limiting on login and no token revocation before expiry.** A deactivated user is still blocked at once,
  because the API checks the user in the database on every request.
- **Tasks without a due date sort first in ascending order** (MongoDB behaviour). Accepted.
