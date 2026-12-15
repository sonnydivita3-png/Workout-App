# AGENTS.md

Standing project rules and engineering guidelines for **Durata**.

## Standing Product & Architecture Rules

1. **Ultra-clean, modern, minimalist UI:** Follow a Linear / Apple Fitness aesthetic—generous whitespace, high-contrast typography, subtle borders, tabular numerals (`tabular-nums`), and zero clutter. Use theme tokens from `src/index.css` (no stray hex values) and maintain WCAG AA contrast in both light and dark themes.
2. **Mobile-first gym usability:** Logging a set (weight, reps, RIR) must take **≤ 2 taps** with large thumb targets (≥ 44×44 px), zero horizontal scroll at `360–430 px` width, and quick pre-fill from previous sessions.
3. **Decoupled data layers:** Never couple workout logs to a hardcoded plan. Keep immutable/versioned **Program Blueprints** (`programs`) strictly separate from **Workout Logs & Set Logs** (`workout_logs`, `set_logs`) and **Daily Check-Ins & Benchmark Logs** (`daily_checkins`, `benchmark_logs`).
4. **Canonical exercise history:** Link all exercise history by a canonical `exercise_key` (e.g., `trap_bar_deadlift`) in `exercises` so PRs, e1RM, and prior working sets carry seamlessly across plan changes.
5. **Non-destructive adaptability:** Mid-plan edits, exercise swaps (`today` or `future`), day rescheduling/shifts, or importing/activating a new plan must **NEVER** delete or overwrite prior logged sessions.

## Required Checks (All Must Pass Before Finishing)

1. `npx tsc -b`
2. `npm run lint`
3. `npx vitest run`
4. `npm run build`
5. End-to-end tests:
   - Serve the built app with `npx vite preview --port $PORT --strictPort`.
   - Run `PW_PORT=$PORT npx playwright test --reporter=line --workers=4` (set `PW_CHROMIUM` to a local Chromium/Chrome binary if available).
   - Rebuild and restart the preview server after code changes so it serves the latest build.
   - Stop the server with `fuser -k $PORT/tcp`—never `pkill -f "vite preview"`, which can match your own shell.

## Engineering, Testing & Repo Rules

- **Root-cause fixes & regression tests:** Fix bugs at the root in domain logic (`src/lib/`) and include a test that proves the fix.
- **Date & migration rigor:** Test week boundaries, month ends, time zones, midnight rollovers, and non-destructive migrations from prior `localStorage` (`durata-v2`) versions.
- **Accessibility & copy:** Keep wording plain, short, sentence case, and consistent; use real buttons with labels, semantic headings, visible focus, and dialogs that trap and restore focus. Respect `prefers-reduced-motion`.
- **Security & Git hygiene:**
  - Never put a secret in the app or the repository, and never print secret values.
  - Never ask for or handle anyone's password.
  - Never include AI model identifiers in commits, code, or comments.
  - Commit in small, focused commits locally; do not push, create remote branches, or open pull requests unless explicitly asked.
