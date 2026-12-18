# Feature flags

The backend owns the registry and operator state. Web reads only the public HTTP contract;
it never reads MySQL. See the backend `docs/feature-flags.md` for defaults, API and lifecycle.

`packages/shared/src/types/featureFlags.generated.ts` is copied from the backend's generated public contract.
There are initially no public RELEASE flags. Do not invent a placeholder production feature
just to populate this list. OPS flags must never enter the public response or generated keys.

For a new release:

1. Register a concrete RELEASE and implement the server guard in the backend.
2. Regenerate its contracts and copy `docs/contracts/feature-flags.generated.ts` to the path above.
3. Add the view's generated key to `apps/web/src/navigation/featureFlags.ts`.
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

## Developer center and existing controls

Developers enter **기능·운영 설정** from the desktop Developer section or mobile **내 정보**.
The `developer_center` view first checks the server's developer-only inventory endpoint;
a direct URL does not bypass authorization. The shared `apps/web/src/navigation/developer.ts` registry
also groups user permissions, crew reviews, school catalogs and signup diagnostics.

| Area | Controls | Change mechanism |
| --- | --- | --- |
| 출시·운영 플래그 | RELEASE registrations, SMS delivery and consent-expiration OPS, retired values | Audited operator API; exact key + reason confirmation; boolean compare-and-set |
| 가입 정책 | Regular/student signup, 070 phone allowance | Existing signup policy API and shared version compare-and-set |
| 배포 설정 | Existing web visibility, verification, transport and background-job settings | Read-only inventory; existing build/deployment configuration |
| 관리 도구 | User permissions, crew creation review, school catalog, signup diagnostics | Existing authorized screens |

Signup policy controls moved from user administration into the center without changing their
storage, defaults or security rules. They are permanent domain policies, not temporary RELEASE
registrations. Crew-scoped auto-join, guest, teaching and seasonal operating policies remain in
their own crew-management screens.

The deployment inventory shows these existing controls together so they are not mistaken for
live flags:

- Web: `VITE_EVENTS_ENABLED`, `VITE_SCHOOL_EMAIL_AUTH_AVAILABLE`, and the season-house UI constant.
- Server: season-house API access, crew school verification, event guest verification, school
  import, required phone verification, SOLAPI transport, school SMTP transport, and background jobs.

Web values describe the running browser build; server values describe the connected instance.
The private inventory returns only eight named booleans and the environment, never credentials.
Event visibility is a RELEASE migration candidate; this change does not turn build settings into
live switches. A migration needs a concrete release/removal ticket, supported-client rollout and
server guards for the paths that must be hidden. Infrastructure and verification controls retain
their original semantics.

The flag panel reads current operator values directly, without background polling that could
replace an edit. Every environment requires the exact key and a 1–500 code-point reason before
saving. A 409 reloads the list and requires a new choice. An ambiguous write failure retains the
draft and disables further writes until the current value is checked again. Success shows the
normal propagation reminder; it is not a guarantee during outages. Retired values are read-only
and retain their audit history. All operator requests use the authenticated client; public flag
polling remains anonymous and contains no OPS or deployment inventory.
