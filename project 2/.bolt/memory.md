# Project memory

## Product intent & audience

- Vite + React + TypeScript app (`vite-react-typescript-starter@0.0.0`): a room availability checker validating bookings against time-range rules, 120-minute max duration, blocked rooms, and overlapping bookings. Fictional-data-only scope; AI explanation feature is mocked.
- Six acceptance criteria (AC1–AC6) documented in README: start in the future; 0 < duration ≤ 120; overlap unavailable (touching endpoints allowed); blocked room unavailable; clear result with bookings unchanged; invalid input shows understandable feedback.
- Repository is being prepared for public GitHub release (README, .gitignore hygiene done).

## Brand personality & voice

- Not yet specified by the user. Awaiting explicit direction.

## Visual design & UX direction

- Single-page app; UI entry point is `RoomAvailabilityChecker` component; result feedback shown in a red result panel with "Unavailable" heading + reason body.
- Stack conventions (JSX + Tailwind, Lucide icons, `@/` alias) live in `.bolt/prompt`; authoritative there, not restated.

## Decisions, constraints & rationale

- Tooling: Vite 5.4.8, Vitest 2.1.9, ESLint, `tsc --noEmit -p tsconfig.app.json`.
- Verification workflow: run `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` and paste verbatim outputs; all pass clean. Current suite: **4143 tests / 3 files** (`rooms.test.ts` 31, `explain.test.ts` 4104, `request.test.ts` 8).
- Layers: `validateRequest` in `src/lib/request.ts` (what the UI surfaces, via `handleCheck` in `RoomAvailabilityChecker.tsx`); `validateInterval` in `src/lib/rooms.ts` as defense in depth. `MAX_BOOKING_MINUTES = 120` defined at `rooms.ts` line 62. Duration >120 shows "Duration cannot be longer than 120 minutes." (request.ts line 25); rooms.ts line 94 has a secondary message not normally reached.
- Public-repo prep (no logic/UI/data/test changes): added `README.md` (description, setup/run/test/build, AC1–AC6); `.gitignore` now excludes `node_modules`, `dist`, `dist-ssr`, `coverage`, `*.local`, `*.log`, `.env`, `.env.*`, editor/OS files.
- No `import.meta.env` or `supabase` usage anywhere in `src/`; no `.env` file exists (nothing to delete). `@supabase/supabase-js` sits unused in `package.json` — candidate for removal.
- Agent guidance for the repo lives in `AGENTS.md` at project root.

## Open questions & assumptions

- Product scope beyond room availability undefined (full booking flow? multiple resources? auth?); audience and brand direction not provided.
- No backend/API or persistence layer visible; data source assumptions unconfirmed.
- Unused `@supabase/supabase-js` dependency — should it be removed?
- Responsive/accessibility requirements not yet specified.
- `caniuse-lite` outdated warning during build; low priority update.