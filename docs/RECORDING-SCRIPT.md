# Screen recording script (about 8 minutes)

Record in a normal window plus an Incognito window (they keep separate logins).
Before starting: `docker compose up -d`, `pnpm seed`, open http://localhost:3000.
Passwords are all `Password123!`.

| Time | What to show | What to say |
|---|---|---|
| 0:00 | README and the folder structure (server modules, client) | "Express API with one module per feature. Next.js is only the UI. All rules live in the API." |
| 0:45 | Login `admin@acme.com`. Dashboard: cards, charts, project filter, budget-used chart with the over-budget project | "Every number comes from one endpoint. Harbor Residency is over budget and is highlighted." |
| 1:45 | Incognito: login `contractor@acme.com`. Show the smaller menu, only assigned projects, no money. Open `/users` | "The menu is only a hint. The API enforces this: let me show the API says 403/404 too." |
| 2:30 | Incognito: login `admin@beta.com`. Paste an Acme project URL | "Another organization's id answers 404, never 403, so ids cannot be probed." |
| 3:00 | Acme admin: project page: budget card, add an expense, milestones (a delayed one is red) | "Budget is estimated versus real expenses. Contractors never get these endpoints." |
| 3:45 | Task board of Skyline Tower. Drag "Wall plastering" to Done: refused. Finish Plumbing and Build columns, then it works | "A task cannot be DONE before its prerequisites. The API checks it, not the UI." |
| 4:30 | Two windows side by side (admin and pm) on the same board: drag in one, the other updates. Edit the same task in both: the second save shows the conflict toast | "Optimistic UI, live sync, and a version number so nobody silently overwrites someone else." |
| 5:15 | Add a comment in one window, the assignee's bell lights up in the other | "Comments and notifications arrive over the socket. Notifications go only to the person they are for." |
| 5:45 | Inventory: allocate more than the stock (error), then in the terminal run `pnpm --dir server test -- tests/inventory.test.ts -t "concurrency"` | "Two engineers asking for the same limited stock at once: the update is one conditional `$inc`, so only requests that fit succeed. Five requests of 3 against 10: exactly 3 succeed." |
| 6:45 | Approvals: request as engineer, try to approve it as the same user (button missing; API gives 403), approve as `pm@acme.com` with a comment, open History | "No self-approval, one decision only, and every decision keeps reviewer, comment and time." |
| 7:30 | Audit logs page, then search/sort/pagination on Projects | "Every important action is logged. Lists are searched, sorted and paged on the server, with indexes." |
| 8:00 | `pnpm test` summary, README "Decisions" section | "What I built, what I skipped (file upload, reserved stock) and why." |

Tips: zoom the browser to 110%, close other tabs, keep the terminal font large.
Upload the video to Google Drive and share it as "Anyone with the link: Viewer".
