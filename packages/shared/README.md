# @boardbuddy/shared

Platform-neutral TypeScript for both `apps/web` (Vite) and `apps/mobile` (Expo). The package is
consumed as source, so there is no build step. Import modules by path:

```ts
import { getSeasonStays } from '@boardbuddy/shared/services/seasonStays';
import type { ApiResponse } from '@boardbuddy/shared/types/api';
```

## Contents

- `types/`: API response types and the generated public feature-flag keys.
- `lib/axios.ts`, `lib/session.ts`: the authenticated API client with single-flight token refresh,
  and session credential storage.
- `lib/publicApiClient.ts`: clients for public endpoints that never touch the session.
- `lib/hydratedStorage.ts`: synchronous storage over an async secure store (mobile credentials).
- `lib/appVersion.ts`, `services/appConfig.ts`: the native release policy from `/api/app-config`.
- `services/authSession.ts`: sign out and revoke the refresh-token family.
- `services/`: API calls that have no browser dependency.
- `lib/`, `constants/`: date, reservation, settlement, roster and copy helpers.

## Platform binding

Shared code never touches `window`, `localStorage`, `navigator` or `import.meta.env`. Each app calls
`configurePlatform()` once at startup, before any shared service runs:

- `storage`: synchronous key-value storage for credentials. Web uses `localStorage`; mobile uses
  `hydrateStorage()` over `expo-secure-store`, loaded before the first render.
- `apiBaseUrl()`, `isDev()`: environment.
- `onSessionExpired()`, `onSessionInvalidated()`: session events for the UI (web dispatches
  `boardbuddy:session-expired` and returns to `/`).
- `withExclusiveLock()`: optional cross-context lock for refresh-token rotation (web: Web Locks).

The web binding is `apps/web/src/platform.ts` (also the web Vitest setup file); the mobile binding
is `apps/mobile/src/lib/platform.ts`.
`eslint.config.js` rejects browser-only globals, `import.meta`, React and React Native imports in `src/`.

## Scripts

`pnpm --filter @boardbuddy/shared run typecheck | lint | test | test:coverage`. Tests use
`test/setup.ts`, a browser-like binding, and opt into jsdom per file.

## What stays in apps/web

Modules that use the DOM, `sessionStorage` intents, file downloads, `devMocks`, Vite build constants
or React stay in the web app for now. They can move once their browser parts are injected too.
