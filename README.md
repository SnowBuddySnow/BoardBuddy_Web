# BoardBuddy Web

BoardBuddy's frontend workspace, a pnpm monorepo for the web and native apps.

| Path | Contents |
| --- | --- |
| `apps/web` | The web client (React, TypeScript, Vite, Tailwind), deployed on Vercel |
| `apps/mobile` | The iOS and Android app (Expo, React Native); see `apps/mobile/README.md` |
| `packages/contracts` | Snapshot of the backend HTTP routes, checked by `check:contracts` |
| `packages/shared` | Platform-neutral TypeScript for web and mobile: API client, session, services, types and domain helpers |

Run the commands below from the repository root. `test`, `test:coverage`, `typecheck` and `lint` run
in every workspace package; the other root scripts forward to `apps/web`. To run any other web
script, use `pnpm --filter @boardbuddy/web run <script>`.

## Getting Started

1. With Node.js 22.13+ installed, activate pinned pnpm and install dependencies:
   ```bash
   corepack enable
   corepack prepare pnpm@11.9.0 --activate
   pnpm install --frozen-lockfile
   ```

2. Set up environment variables:
   Copy `apps/web/.env.example` to `apps/web/.env` and configure any necessary keys.
   ```bash
   test -e apps/web/.env || cp apps/web/.env.example apps/web/.env
   ```
   Vite reads env files from `apps/web/` only. If you have a `.env` or `.env.local` at the repository
   root from before the workspace move, move it into `apps/web/`. A root file is ignored.

3. Start the development server:
   ```bash
   pnpm run dev
   ```

## Scripts

- `pnpm run dev`: Starts the Vite development server.
- `pnpm run typecheck`: Type-checks the web app, the mobile app and `packages/shared`.
- `pnpm test`: Runs the unit tests of the web app and `packages/shared`.
- `pnpm run build`: Builds the app for production.
- `pnpm run lint`: Lints with ESLint. In `packages/shared` it also rejects browser-only globals and `import.meta`.
- `pnpm --filter @boardbuddy/web run preview`: Locally previews the production build.

## Hosting policy

Hosted web deployments use Vercel only. `apps/web/Dockerfile` and `apps/web/nginx/` are retained historical tooling
(build with `docker build -f apps/web/Dockerfile .` from the root),
not production instructions. Do not add web containers on backend hosts.

## Vercel environments

Vercel is the authoritative hosted web deployment. Configure `main` as the Production Branch and
keep `develop` as a long-lived Preview branch. On Vercel Pro or Enterprise, `develop` can instead
track a custom environment named `staging`.

Configure these public build-time variables in the Vercel project:

| Vercel target | Git branch | Variable |
| --- | --- | --- |
| Production | `main` | `VITE_API_BASE_URL=https://api.boardbuddy.kr/api` |
| Preview, scoped to branch | `develop` | `VITE_API_BASE_URL=https://api-stg.boardbuddy.kr/api` |

Set `VITE_KAKAO_JAVASCRIPT_KEY` separately for Production and for the `develop` Preview branch.
Assign `boardbuddy.kr` and `www.boardbuddy.kr` only to Production. A persistent domain such as
`stg.boardbuddy.kr` can be assigned to `develop`; feature branches keep their generated Preview
URLs.

The Vercel project's Root Directory stays the repository root. `vercel.json` installs the whole
workspace, builds with `pnpm --filter @boardbuddy/web run build` and publishes `apps/web/dist`, so
the monorepo layout needs no Vercel dashboard change.

`vercel.json` disables automatic Git-push deployments for all non-`main` branches
(`git.deploymentEnabled`), while Vercel Preview deployments remain enabled so pushes to `develop`
trigger a staging deployment from `.github/workflows/ci-cd.yml` after the build, unit and
synthetic browser checks pass. Configure the GitHub Actions secret
`VERCEL_STAGING_DEPLOY_HOOK_URL` (repository or `staging` environment) with a Vercel Deploy Hook
pointing at `develop`.

The staging job waits for `https://stg.boardbuddy.kr/build-info.json` to report the triggering
commit and verifies that the staging homepage serves that build's JavaScript entry module. Keep
Vercel's system environment variables enabled so the build records `VERCEL_GIT_COMMIT_SHA`.
The required `Verify & Build` check for production promotion PRs from `develop` to `main` runs
the same smoke test against the PR's head SHA.

`vercel.json` deliberately contains no API rewrite. A Vercel build fails when
`VITE_API_BASE_URL` is absent, preventing a frontend from silently using the wrong backend.

## Architecture and validation

Use Node.js 22.13 or newer and the `pnpm@11.9.0` version pinned in `package.json`.
Run `pnpm test`, `pnpm typecheck`, `pnpm lint`, and `pnpm build` before submitting changes.
Start with the sibling backend's [service onboarding guide](https://github.com/SnowBuddySnow/BoardBuddy_Backend/blob/develop/docs/onboarding.md)
and [the HTTP endpoint contract](docs/endpoint-migration.md). `apps/web/src/services` owns HTTP calls;
`apps/web/src/types/api.ts` describes their payloads. The web never connects to MySQL directly.
