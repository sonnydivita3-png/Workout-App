# AGENTS.md

Project guidelines for working on **Durata** (consolidated from `.claude/agents/app-tester.md` and `.claude/agents/app-designer.md`).

## The App

Durata is a personal training tracker PWA built with React 19, TypeScript, Vite, and Tailwind CSS v4. It follows one training plan (a JSON file matching `docs/plan-format.md`; the bundled plan is `src/plans/recomp-vo2max.json`) and tracks completed sessions. There are no accounts or backend servers—all state persists in `localStorage` (`durata-v2`).

- `src/components/`: Today, Calendar, Weight, and Plan tabs (`TodayView`, `CalendarView`, `WeightView`, `PlanView`), activity cards (`ItemCards.tsx`), `SettingsSheet`, and `Sheet`.
- `src/lib/`: `plan.ts` (plan types, validation, lookups by date), `store.ts` (logs keyed by plan id and date), `progress.ts` (day status, weekly miles and weight averages, times/pace), `backup.ts`, `labels.ts`, and `dates.ts`.
- Styling: theme tokens live in `src/index.css` (dark default, light supported), including `--color-run` and `--color-strength` matching the printed calendar.
- `e2e/app.spec.ts`: Playwright specs that control time via `page.clock.install` and read/seed `localStorage` (`durata-v2`).

## Required Checks (All Must Pass Before Finishing)

1. `npx tsc -b`
2. `npm run lint`
3. `npx vitest run`
4. `npm run build`
5. End-to-end tests:
   - Serve the built app with `npx vite preview --port $PORT --strictPort`.
   - Run `PW_PORT=$PORT npx playwright test --reporter=line --workers=4` (set `PW_CHROMIUM` to a local Chromium/Chrome binary if the environment provides one).
   - Rebuild and restart the preview server after code changes so it serves the latest build.
   - Stop the server with `fuser -k $PORT/tcp`—never `pkill -f "vite preview"`, which can match your own shell.

## Engineering & Testing Guidelines

- **Root-cause fixes:** Fix bugs in the smallest correct way, preferring fixes in domain logic (`src/lib/`) over patching UI symptoms.
- **Regression tests:** Every bug fix must include a regression test that fails without the fix and passes with it.
- **Edge cases:** Pay close attention to dates (week starts, month ends, time zones, midnight rollover while the app is open), migrations for older saved data, and exact fidelity between the bundled plan JSON and the printed plan.
- **Stable selectors:** Many E2E tests locate elements by text or accessible name—keep labels stable, or update affected tests in the same commit when wording intentionally changes.
- **Browser verification:** Walk UI changes in Playwright at phone width (`390×844`) in both light and dark themes across empty, typical, and heavy states, and across plan boundaries (before start, rest days, each phase, race day, after end). Watch for console errors and horizontal overflow.
- **Commits:** Commit in small, focused commits whose messages clearly explain what changed and why (or what was broken and how it was fixed).

## Design & Accessibility Guidelines

- **System first:** Update theme tokens (`src/index.css`) and shared components before individual screens so improvements apply consistently.
- **Visual consistency:** Use a single type scale, spacing rhythm, and set of radii/shadows; pull all colors from theme tokens with no stray hex values; use the accent color sparingly.
- **Both themes:** Maintain WCAG AA contrast (4.5:1 for normal text, 3:1 for large text and UI components) in both light and dark themes with no washed-out greys.
- **One-handed mobile ergonomics:** Keep touch targets at least `44×44 px`, primary actions within thumb reach, common flows minimal, and zero horizontal scrolling at `360–430 px` width.
- **Helpful states & motion:** Provide clear empty, loading, and error states, confirmation before destructive actions, and undo where possible. Keep motion subtle, quick, and disabled under `prefers-reduced-motion`.
- **Copy:** Keep UI wording plain, short, friendly, sentence case, and consistent across screens.
- **Accessibility:** Use semantic headings, real buttons with accessible labels, visible focus indicators, dialogs that trap focus and restore it on close, and announced status changes.

## Rules

- Never put a secret in the app or the repository, and never print secret values.
- Never ask for or handle anyone's password.
- Never include AI model identifiers in commits, code, or comments.
- Do not push, create remote branches, or open pull requests unless explicitly asked—commit locally and report.
