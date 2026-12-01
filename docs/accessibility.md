# Accessibility: WCAG 2.2 AA

BoardBuddy targets **WCAG 2.2 Level AA** on every member and manager screen. This page lists the rules we
apply in code and how CI checks them.

## How it is checked

`pnpm run test:a11y` (`scripts/test/run-a11y-axe.mjs`):

- **What it runs**: it starts the localhost-only synthetic preview, which uses no staging and no real accounts.
- **What it scans**: it runs [axe-core](https://github.com/dequelabs/axe-core) with the tags `wcag2a`, `wcag2aa`,
  `wcag21a`, `wcag21aa` and `wcag22aa`, on the main screens at 390px and 1440px.
- **When it fails**: on any violation. The full report is written to `output/a11y/axe-report.json`, and CI
  uploads it as the `a11y-axe-report` artifact.
- **Adding a screen**: add it to `scenarios` in the runner.

axe only catches part of WCAG. Keyboard order, screen-reader wording and focus being hidden behind sticky UI
still need a manual pass before a release.

The scan excludes two things:

- the preview-only banner
- the brand wordmark (`data-a11y-logotype`), because WCAG 1.4.3 exempts logotypes from contrast

## Rules

### Contrast (1.4.3, 1.4.11)

Body and label text must reach 4.5:1. Large text (24px, or 18.66px bold) and meaningful icons need 3:1.

| On | Use for text | Avoid |
|---|---|---|
| white | `zinc-500` or darker | `zinc-300/400`, `slate-400` |
| gray surfaces (`zinc/slate/gray-50/100`, `#f4f5f7`) and `brand-cream` | `zinc-600`, `slate-600` | `zinc-500`, `slate-500` |
| tinted surfaces (`rose-50`, `emerald-50`, `amber-50`) | `-600` neutrals, or `-700`/`-800` of the tint | `-500` neutrals |
| colored text on white | `emerald-700`, `amber-700`, `red-600`, `rose-600` | `emerald/amber-500/600`, `red/rose-400/500` |
| white text on a fill | `emerald-700`, `red-600`, `rose-600`, `brand-navy` | `emerald-500/600`, `red/rose-500`, `#03C75A` (Naver: use dark text) |

- `zinc-400` and `zinc-300` are for disabled states, dividers and decorative icons only.
- Use `text-xs` (12px) as the smallest size. The one exception is fixed-size count badges and matrix headers,
  which may use 11px.

### Names and labels (1.1.1, 4.1.2, 1.3.1, 3.3.2)

- An icon-only button needs an `aria-label`: back is `뒤로 가기`, close is `닫기`, and edit/delete name the object
  (`이벤트 수정`).
- An icon next to visible text gets `aria-hidden="true"`.
- Every `input` and `select` needs a visible `<label>`, or an `aria-label` when the context already makes the
  purpose clear. A placeholder does not count as a label.

### Focus (2.4.7, 2.4.11 Focus Not Obscured)

- Never remove focus styles without replacing them. Use `focus-visible:ring-2 focus-visible:ring-brand-navy/30`
  plus a border, or the `Button` defaults.
- Sticky headers and the bottom menu bar must not cover the focused control. Scrollable content reserves
  padding for them.

### Target size (2.5.8)

- Pointer targets are at least 24×24 CSS px.
- Primary touch actions stay at 44px (`min-h-11`), the project standard.

### Status and errors (4.1.3, 3.3.1)

- A load failure uses `ErrorState`, which is `role="alert"` and has a retry. It never shows as an empty list.
- Loading uses `LoadingState` or `Skeleton`, which use `role="status"` with a label.
- Toasts and inline results that appear without a page change use `role="status"`.

### Not by color alone (1.4.1)

Status, such as waitlist, payment or occupancy, always carries text or an icon, never only a color dot.

### Motion (2.3.3, AAA, adopted)

Animations respect `prefers-reduced-motion`. The scan runs with reduced motion on.
