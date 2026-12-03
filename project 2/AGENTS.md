# AGENTS.md — Smart Campus Room Availability Checker

## Project

Smart Campus room availability checker (React + TypeScript + Vite). Fictional rooms and bookings, availability decision only. The current time is a user-controllable input that defaults to 540 (09:00); it is not fixed. One selected room is checked at a time; rooms A–D are fictional fixtures.

## Structure

- src/lib/rooms.ts — pure booking rules (validateInterval, intervalsOverlap), constants and fixture data (rooms)
- src/components/RoomAvailabilityChecker.tsx — UI
- src/lib/rooms.test.ts — Vitest regression tests (26 tests)

## Commands

- Run tests: npm test  (vitest run)
- Build: npm run build
- Lint: npm run lint
- Typecheck: npm run typecheck

## Constraints

Preserve AC1–AC6: reject start >= end, past requests, and times outside 0–1440; max 120 minutes; reject blocked room; reject overlaps but allow touching endpoints; do not mutate booking data; keep clear desktop/mobile feedback.

No backend, login, database or booking creation.
Do not add secrets, API keys, or credentials to any file. The .env file and @supabase/supabase-js dependency are unused leftovers — do not wire up Supabase or any external service.
Do not add deployment scripts, webhooks, or external API calls. Only the human owner may publish via Bolt; agents must not publish or deploy.

## Engineering rules

Prefer pure functions and minimal changes; use at most 2 justified patterns (zero is fine).

Do not mutate booking fixtures; keep the existing UI and responsive feedback.

Do not delete or weaken existing test assertions.

## Verification

Run `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build` before proposing acceptance. All four must pass.
Add focused regression tests for any logic change.

Report changed files, rationale and real test output. Never claim tests passed without showing the output.
