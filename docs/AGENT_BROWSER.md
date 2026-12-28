# EDUVLE Agent Browser Verification Protocol

Standard headless Chromium / Playwright verification protocol for AI agents verifying frontend changes on `main`. See [AGENTS.md](../AGENTS.md) for repo workflow rules and [frontend/playwright.config.js](../frontend/playwright.config.js) for runner configuration.

## 1. When to Run

Run browser verification for any edit touching routes, layouts, navigation, interactive physics/graph/quiz components, auth/forms, Dark/Light theme tokens, or KaTeX/Markdown student copy.

## 2. Standard Commands

Build the production bundle first, then run Playwright against `vite preview`:

```bash
npm --prefix frontend run build
npm --prefix frontend run test:desktop
npm --prefix frontend run test:tablet
VITE_OPEN_PREVIEW_MODE=true npm --prefix frontend run test:desktop
```

## 3. Required Viewports & Themes

Verify every touched route in **both Dark and Light themes** across all four viewports:

| Target | Viewport | Focus |
|---|---|---|
| **Desktop** | `1440x900` | Above-the-fold hero/CTA visibility, studio split-pane balance, nav alignment |
| **Laptop** | `1366x768` | Above-the-fold primary CTA and graph/lesson controls without vertical clipping |
| **Tablet Portrait** | `768x1024` | Drawer/sidebar collapse, touch targets (`>= 24x24px`), readable KaTeX |
| **Mobile** | `390x844` | Single-column reflow, zero horizontal overflow, operable top controls |

## 4. Zero-Tolerance Assertions

Every browser pass MUST confirm:
1. **Zero runtime/security errors:** `0` `console.error`, `0` uncaught `pageerror`, `0` CSP violations, `0` unexpected `401`/`403` calls in Open Preview Mode, and `0` dead `#` anchor links.
2. **Zero horizontal overflow:** `document.documentElement.scrollWidth <= document.documentElement.clientWidth` at all four viewports.
3. **Above-the-fold integrity:** Primary heading, hero CTA, or active learning/lab controls render cleanly above the fold without clipped text or overlapping fixed bars.
4. **Accessibility & keyboard pass:** Landmarks (`<header>`, `<nav>`, `<main>`, `<footer>`), single `<h1>`, unique `<title>`, full `Tab`/`Shift+Tab`/`Enter`/`Space`/`Esc` operability with visible `:focus-visible` rings, zero `aria-hidden="true"` on focusable elements, and proper `<dialog>`/`inert` overlay containment.
5. **Curriculum & mode fidelity:** Zero ADR-0005 out-of-spec terms, zero ADR-0006 em dashes (`—`), intact stacked KaTeX `.katex .mfrac` fractions, and zero internal citation tags or Teacher/Dev badges in Student Mode.

## 5. Screenshot & Evidence Hygiene

- **Save screenshots strictly outside the repo** (for example `D:\eduvle-qa-screenshots\<issue-id>\`). Never write PNGs, ZIPs, traces, or ad-hoc `frontend/dbg*.mjs` scripts into tracked directories.
- **Post concise evidence on the tracking GitHub issue:** exact commands run, viewports/themes checked, pass counts, and any regressions fixed.
