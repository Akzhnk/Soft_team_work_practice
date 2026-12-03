# Smart Campus Room Availability Checker

A fictional campus room availability checker built with React, TypeScript, Vite and Tailwind CSS. Select a room, enter a start time and a duration, and the app tells you whether the room is available for that slot — with a timeline of existing bookings and an optional (mocked) AI-style explanation of the decision.

No backend, login, database or booking creation. All rooms and bookings are fictional sample data; nothing is saved.

## Getting started

```bash
npm install
```

## Run in development

```bash
npm run dev
```

## Run tests

```bash
npm test
```

## Build for production

```bash
npm run build
```

## How it works

- `src/lib/rooms.ts` — pure booking rules (`validateInterval`) plus fictional room/booking fixtures.
- `src/lib/request.ts` — pure validation of the start + duration form input, applied before the booking rules.
- `src/lib/explain.ts` — deterministic fallback explanations and a mocked LLM adapter (timeout / error / missing-key modes all fall back safely).
- `src/components/RoomAvailabilityChecker.tsx` — the UI: room picker, time inputs, result panel, timeline.

Times are minutes from midnight (0–1440). The current time is a user-controllable input that defaults to 540 (09:00) — it is not taken from the system clock.

## Acceptance criteria

- **AC1 — Start in the future:** the requested start time must be after the current time.
- **AC2 — Duration limit:** the duration must be greater than 0 and at most 120 minutes.
- **AC3 — Overlap:** a slot overlapping an existing booking is unavailable; touching endpoints (e.g. a booking ending at 11:00 and a request starting at 11:00) are allowed.
- **AC4 — Blocked room:** a blocked room is always unavailable.
- **AC5 — Clear result, bookings unchanged:** the result panel clearly states Available/Unavailable with the reason, and existing booking data is never mutated.
- **AC6 — Invalid input:** malformed input (empty, non-integer, out-of-range values) shows understandable feedback instead of a wrong answer.

## Scope and limitations

- Fictional data only; no real campus, room or booking information.
- Decisions are computed in the browser from in-memory fixtures; nothing persists across reloads.
- The "AI explanation" is a mock: it produces deterministic text and never calls an external service.
