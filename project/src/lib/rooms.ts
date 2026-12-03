export interface Booking {
  start: number;
  end: number;
  label: string;
}

export interface Room {
  id: string;
  name: string;
  building: string;
  capacity: number;
  blocked: boolean;
  bookings: Booking[];
}

export const rooms: Room[] = [
  {
    id: 'room-a',
    name: 'Room A — Lecture Hall',
    building: 'Science Block',
    capacity: 120,
    blocked: false,
    bookings: [
      { start: 600, end: 660, label: 'Physics 101' },
    ],
  },
  {
    id: 'room-b',
    name: 'Room B — Seminar Room',
    building: 'Science Block',
    capacity: 30,
    blocked: false,
    bookings: [
      { start: 540, end: 600, label: 'Faculty Meeting' },
      { start: 780, end: 840, label: 'Research Seminar' },
    ],
  },
  {
    id: 'room-c',
    name: 'Room C — Computer Lab',
    building: 'Tech Wing',
    capacity: 40,
    blocked: true,
    bookings: [],
  },
  {
    id: 'room-d',
    name: 'Room D — Study Lounge',
    building: 'Library',
    capacity: 20,
    blocked: false,
    bookings: [],
  },
];

export interface IntervalValidation {
  valid: boolean;
  reason: string;
}

export const DAY_MINUTES = 1440;
export const MAX_BOOKING_MINUTES = 120;

function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && aEnd > bStart;
}

export function validateInterval(
  start: number,
  end: number,
  currentTime: number,
  room: Room
): IntervalValidation {
  if (isNaN(start) || isNaN(end) || isNaN(currentTime)) {
    return { valid: false, reason: 'Please enter valid numeric times.' };
  }
  // Current time must be within the valid minute-of-day range 0–1439
  if (currentTime < 0 || currentTime > 1439) {
    return { valid: false, reason: 'Current time must be within 0–1439.' };
  }
  // AC1: 0 <= start < end <= 1440, and start must be after current time
  if (start < 0 || end > DAY_MINUTES) {
    return { valid: false, reason: 'Times must be within 0–1440 (minutes from midnight).' };
  }
  if (start >= end) {
    return { valid: false, reason: 'Start time must be earlier than end time.' };
  }
  if (start <= currentTime) {
    return { valid: false, reason: 'Start time must be after the current time.' };
  }

  // AC2: Reject bookings longer than 120 minutes
  if (end - start > MAX_BOOKING_MINUTES) {
    return { valid: false, reason: 'Booking cannot be longer than 120 minutes.' };
  }

  // AC3: Reject when room is blocked
  if (room.blocked) {
    return { valid: false, reason: 'This room is currently blocked and unavailable.' };
  }

  // AC4: Reject overlapping intervals; touching endpoints allowed
  for (const b of room.bookings) {
    if (intervalsOverlap(start, end, b.start, b.end)) {
      return {
        valid: false,
        reason: `Overlaps existing booking "${b.label}" (${b.start}–${b.end}).`,
      };
    }
  }

  return { valid: true, reason: 'This room is available for the selected interval.' };
}

export function minutesToLabel(min: number): string {
  if (isNaN(min) || min < 0 || min > 1440) {
    return '—';
  }
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
