import { describe, test, expect } from 'vitest';
import { rooms, validateInterval, minutesToLabel, type Room } from './rooms';

// Default fixture: now = 09:00 (540), room not blocked,
// one booking 10:00–11:00 (600–660). Every test gets a FRESH room.
const NOW = 540;

function makeRoom(overrides: Partial<Room> = {}): Room {
  return {
    id: 'test-room',
    name: 'Test Room',
    building: 'Test Block',
    capacity: 10,
    blocked: false,
    bookings: [{ start: 600, end: 660, label: 'Physics 101' }],
    ...overrides,
  };
}

// Call the REAL function used by the page, assert the exact decision
// AND that the room's bookings are unchanged (AC5).
function check(start: number, end: number, room: Room, expected: boolean) {
  const before = JSON.stringify(room.bookings);
  const result = validateInterval(start, end, NOW, room);
  expect(result.valid).toBe(expected);
  expect(typeof result.reason).toBe('string');
  expect(result.reason.length).toBeGreaterThan(0);
  expect(JSON.stringify(room.bookings)).toBe(before);
}

describe('Boundaries (AC1, AC2, AC4)', () => {
  test('T01 AC4: 660–720 touching after is available', () => {
    check(660, 720, makeRoom(), true);
  });
  test('T02 AC1: 540–570 starting now is unavailable', () => {
    check(540, 570, makeRoom(), false);
  });
  test('T03 AC1: 720–720 zero duration is unavailable', () => {
    check(720, 720, makeRoom(), false);
  });
  test('T04 AC1: 750–720 reversed interval is unavailable', () => {
    check(750, 720, makeRoom(), false);
  });
  test('T05 AC1: 1380–1441 past day end is unavailable', () => {
    check(1380, 1441, makeRoom(), false);
  });
  test('T06 AC2: 720–840 exactly 120 minutes is available', () => {
    check(720, 840, makeRoom(), true);
  });
  test('T07 AC2: 720–841 121 minutes is unavailable', () => {
    check(720, 841, makeRoom(), false);
  });
});

describe('Overlap and state (AC3, AC4)', () => {
  test('T08 AC4: 570–600 touching before is available', () => {
    check(570, 600, makeRoom(), true);
  });
  test('T09 AC4: 630–690 partial overlap is unavailable', () => {
    check(630, 690, makeRoom(), false);
  });
  test('T10 AC4: 570–690 containing the booking is unavailable', () => {
    check(570, 690, makeRoom(), false);
  });
  test('T11 AC4: 615–645 inside the booking is unavailable', () => {
    check(615, 645, makeRoom(), false);
  });
  test('T12 AC4: 600–660 identical interval is unavailable', () => {
    check(600, 660, makeRoom(), false);
  });
  test('T13 AC3: 660–720 with blocked = true is unavailable', () => {
    check(660, 720, makeRoom({ blocked: true }), false);
  });
  test('T14 AC4: 630–690 with no bookings is available', () => {
    check(630, 690, makeRoom({ bookings: [] }), true);
  });
});

describe('Data preservation (AC5)', () => {
  test('T15 AC5: repeated checks leave bookings unchanged', () => {
    const room = makeRoom();
    const before = structuredClone(room.bookings);
    validateInterval(630, 690, NOW, room);
    validateInterval(660, 720, NOW, room);
    validateInterval(600, 660, NOW, room);
    expect(room.bookings).toEqual(before);
    expect(room.bookings).toHaveLength(1);
  });
});

describe('Own cases', () => {
  // Why: AC1 says "within the day". Exactly 24:00 (1440) is the last valid
  // boundary; catches a ">= 1440" bug instead of "> 1440".
  test('T16 AC1: 1380–1440 ending exactly at day end is available', () => {
    check(1380, 1440, makeRoom(), true);
  });
  // Why: Room B in the app has two bookings. Catches a bug where only
  // the first booking in the list is checked.
  test('T17 AC4: overlap with the second booking is unavailable', () => {
    const room = makeRoom({
      bookings: [
        { start: 600, end: 660, label: 'Physics 101' },
        { start: 780, end: 840, label: 'Research Seminar' },
      ],
    });
    check(800, 860, room, false);
  });
  test('T18 AC4: 659–720 overlaps last minute is unavailable', () => {
    check(659, 720, makeRoom(), false);
  });
  test('T19 AC4: 570–601 overlaps first minute is unavailable', () => {
    check(570, 601, makeRoom(), false);
  });
});

describe('Exact reason text (AC1–AC6)', () => {
  // Why: AC1 — start must be after the current time (540). 540 is not after 540.
  test('R01 AC1: 540–570 past start gives the "after the current time" reason', () => {
    expect(validateInterval(540, 570, NOW, makeRoom())).toEqual({
      valid: false,
      reason: 'Start time must be after the current time.',
    });
  });
  // Why: AC1 — start must be earlier than end; 750 is not before 720.
  test('R02 AC1: 750–720 reversed gives the "earlier than end" reason', () => {
    expect(validateInterval(750, 720, NOW, makeRoom())).toEqual({
      valid: false,
      reason: 'Start time must be earlier than end time.',
    });
  });
  // Why: AC2 — 720–841 spans 121 minutes, over the 120-minute maximum.
  test('R03 AC2: 720–841 (121 minutes) gives the "longer than 120 minutes" reason', () => {
    expect(validateInterval(720, 841, NOW, makeRoom())).toEqual({
      valid: false,
      reason: 'Booking cannot be longer than 120 minutes.',
    });
  });
  // Why: AC3 — a blocked room rejects any otherwise valid interval.
  test('R04 AC3: 660–720 in a blocked room gives the "blocked" reason', () => {
    expect(validateInterval(660, 720, NOW, makeRoom({ blocked: true }))).toEqual({
      valid: false,
      reason: 'This room is currently blocked and unavailable.',
    });
  });
  // Why: AC4 — 630–690 overlaps the 600–660 booking and must name it.
  test('R05 AC4: 630–690 overlap gives the overlap reason naming the booking', () => {
    expect(validateInterval(630, 690, NOW, makeRoom())).toEqual({
      valid: false,
      reason: 'Overlaps existing booking "Physics 101" (600–660).',
    });
  });
  // Why: AC4 — 660–720 starts exactly when the 600–660 booking ends, so it is allowed.
  test('R06 AC4: 660–720 touching the booking end is valid with the available reason', () => {
    expect(validateInterval(660, 720, NOW, makeRoom())).toEqual({
      valid: true,
      reason: 'This room is available for the selected interval.',
    });
  });
  // Why: AC5 — validating against the real fixtures must not change them.
  test('R07 AC5: real room fixtures are unchanged after validating many intervals', () => {
    const snapshot = structuredClone(rooms);
    const intervals: [number, number][] = [
      [630, 690],
      [660, 720],
      [540, 570],
      [750, 720],
      [720, 841],
      [800, 860],
    ];
    for (const room of rooms) {
      for (const [s, e] of intervals) {
        validateInterval(s, e, NOW, room);
      }
    }
    expect(rooms).toEqual(snapshot);
  });
});

describe('Current time bounds (C1)', () => {
  // Why: currentTime = -1 is below the valid 0–1439 range.
  test('R08 C1: currentTime -1 is invalid with the "within 0–1439" reason', () => {
    expect(validateInterval(0, 10, -1, makeRoom())).toEqual({
      valid: false,
      reason: 'Current time must be within 0–1439.',
    });
  });
  // Why: currentTime = 2000 is above the valid 0–1439 range.
  test('R09 C1: currentTime 2000 is invalid with the "within 0–1439" reason', () => {
    expect(validateInterval(540, 600, 2000, makeRoom())).toEqual({
      valid: false,
      reason: 'Current time must be within 0–1439.',
    });
  });
});

describe('minutesToLabel edge cases (C2)', () => {
  // Why: values outside 0–1440 and NaN must return the em dash placeholder.
  test('R10 C2: minutesToLabel(1500) returns "—"', () => {
    expect(minutesToLabel(1500)).toBe('—');
  });
  test('R11 C2: minutesToLabel(-5) returns "—"', () => {
    expect(minutesToLabel(-5)).toBe('—');
  });
  // Why: 1440 is the upper boundary and must remain "24:00" (unchanged).
  test('R12 C2: minutesToLabel(1440) stays "24:00"', () => {
    expect(minutesToLabel(1440)).toBe('24:00');
  });
});
