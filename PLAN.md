# Social Media Command Center: rebuild plan

Source: developer brief of 2 Dec 2026. Fresh build, next to the old app (`../app`, live at sm.reyaldesign.com until this replaces it).

## Decisions so far
- Stack: Next.js 16, Postgres 17, Tailwind 4, Docker. Same VPS and nginx setup as the old app.
- Login: email and password per person now. Google sign-in later uses the same `users` table (invite only: a Google account signs in only if its email already exists and is active here).
- Roles: `admin` (every client, manages users and clients), `team` (edits inside assigned clients), `viewer` (read only, assigned clients).
- Brand profiles: edited in the app, imported from Excel, read from ClickUp. Needs a sample of each source.
- Metricool: no API on the current plan, so post-level and daily data comes in by CSV import (Phase 1) and, until a token exists, by Claude through the connector. Old data is migrated.
- Task management stays in ClickUp. Charts stay in Metricool. This app tells the team what to do next.

## Isolation rule (the one that must never break)
Every table that holds client data has `client_id`. Every query goes through `lib/access.ts`, which checks the signed-in user's access to that client first. The AI side later receives only one client's rows and profile per call.

## Phases
1. **Foundation (building now):** users, roles, per-client access, client switcher, client command center, brand profile editor, Excel import for profiles, CSV import for Metricool data, migration of the old data.
2. **Planning:** ideas engine and cards, approve/edit/reject with reason, production briefs, monthly calendar with relevant holidays, ClickUp task creation (one way).
3. **Intelligence:** trend and creator discovery, monthly analysis, running learnings per client, recommendations, brand check on every generation, idea to post link.

## Data model, Phase 1
users, clients, client_access, social_accounts, brand_profiles, daily_metrics, posts, imports.
Added in Phase 2 and 3: ideas, idea_feedback, calendar_items, holidays, clickup_links, watchlist (competitors and creators), trends, learnings, recommendations.

## Open items for the team
- Sample of where brand profiles live in ClickUp (list, doc or custom fields) and one Excel example.
- ClickUp API token and which list belongs to each client; default assignee per production type.
- Trend data source and its monthly cost (comparison needed before committing).
- Metricool API token (plan upgrade) to replace CSV import.
