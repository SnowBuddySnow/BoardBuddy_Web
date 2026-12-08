# Feature flags

The backend owns the registry and operator state. Web reads only the public HTTP contract;
it never reads MySQL. See the backend `docs/feature-flags.md` for defaults, API and lifecycle.

`src/types/featureFlags.generated.ts` is copied from the backend's generated public contract.
There are initially no public RELEASE flags. Do not invent a placeholder production feature
just to populate this list. OPS flags must never enter the public response or generated keys.

For a new release:

1. Register a concrete RELEASE and implement the server guard in the backend.
2. Regenerate its contracts and copy `docs/contracts/feature-flags.generated.ts` here.
3. Add the view's generated key to `src/navigation/featureFlags.ts`.
4. App's common `FeatureFlagGate` blocks the screen while OFF. Desktop and bottom navigation
   use the same mapping through a `flag` field. Apply `isFlagVisible` to any additional links
   and gate parent-level data loading as needed.
5. Test both ON and OFF. Keep existing-data management accessible if the specification requires it.

The service uses an anonymous fetch with no HTTP cache and a three-second timeout, implemented
with `AbortController` and a cleared timer instead of `AbortSignal.timeout`. It validates the
response and ignores unknown keys. The shared memory store deduplicates requests and polls
every five seconds while UI consumers are mounted. Missing keys in a successful response and
failures before the first success evaluate as OFF. After a successful response, failed refreshes
retain its values so a transient network failure cannot unmount an enabled screen or erase input.
A later successful OFF response still closes the flag. It does not save flags in localStorage
or refresh authentication credentials. The first request shows a loading screen for a flagged
view until its result is known; unflagged views render immediately.
An empty public key registry performs no requests or polling. Unchanged refreshes retain the
snapshot object and do not notify subscribers, avoiding periodic navigation re-renders.

This SPA renders a not-found screen for an unavailable view; it cannot set a document HTTP
404 after the page has loaded. Server API guards remain authoritative. Polling can be throttled
in background tabs; do not treat ten seconds as a strict global shutdown guarantee.

The existing event and season environment settings keep their current behavior. Migrating them
requires a separate rollout decision. Hosted web deployments stay on Vercel; feature PRs target
`develop`, with a separate verified `develop` → `main` production promotion.

The event browser fixture explicitly returns all public flags OFF, so the existing event
journey remains covered with the new flag system in its hidden state. Unit/component tests
cover ON/OFF screen behavior, missing keys, failed refreshes and shared cache polling.

After launch, retain public retired keys until supported client versions no longer reference
them. A generated type intentionally continues accepting public retired keys, so reference
removal also needs a source search. Missing retired keys evaluate as OFF in older clients.
