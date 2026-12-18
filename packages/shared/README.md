# @boardbuddy/shared

Platform-neutral TypeScript for both `apps/web` (Vite) and `apps/mobile` (Expo). The package is
consumed as source (`exports` points at `src/index.ts`), so there is no build step.

Rules:

- No DOM globals (`window`, `document`, `localStorage`), no `import.meta.env`, no React Native.
- Platform services such as token storage, environment and navigation are passed in by each app.
