# BoardBuddy Web Agent Instructions

Start feature/fix branches from an up-to-date `develop`, and target `develop` for their PRs.
Follow existing branch types such as `feat/...` and `fix/...`; do not use `codex/...`.
After validation, open a PR for a maintainer to review and merge. Do not merge it yourself unless
the user explicitly authorizes that merge. Pushes to `develop` trigger staging deployment.
After an authorized merge, follow the staging deployment to completion, verify the deployment
and test the affected journeys before handoff. Production promotion to `main` is separate.

BoardBuddy Web is deployed only through Vercel: `develop` is staging and `main` is production. Do
not add a web Docker container or server-side web deployment to the backend hosts.

The backend database is an implementation detail managed declaratively by Atlas Open Source. It is
intentionally view-free. Web code must depend on documented HTTP API contracts, never database
tables, database views, or assumptions that would require adding a backend database view.

The authoritative backend decision is
`BoardBuddy_Backend/docs/architecture-decisions/0001-atlas-without-database-views.md` in the sibling
repository.

## Workspace layout

This repository is a pnpm workspace. The web client lives in `apps/web`, the Expo iOS/Android
app in `apps/mobile` (see its README), the backend route snapshot in `packages/contracts`, and
platform-neutral code for web and mobile in `packages/shared`. Run commands from the repository
root (`test`, `test:coverage`, `typecheck` and `lint` run in every package; other root scripts
forward to `@boardbuddy/web`). Keep `packages/shared` free of DOM, `import.meta.env` and React
Native imports; platform services are injected through `configurePlatform()` (web binding:
`apps/web/src/platform.ts`, mobile binding: `apps/mobile/src/lib/platform.ts`). Put new
platform-neutral API calls and helpers in `packages/shared`. Vercel builds from the repository
root through `vercel.json` and installs only `@boardbuddy/web` and its workspace dependencies; do
not move that file into `apps/web` without changing the Vercel project's Root Directory in the
same release. Mobile v1 covers member journeys only; do not port admin or desktop tools.
