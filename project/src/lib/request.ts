import { MAX_BOOKING_MINUTES } from './rooms';

export type RequestValidation =
  | { ok: true; start: number; end: number }
  | { ok: false; error: string };

/**
 * Validates a booking request expressed as a start time and a duration,
 * before the interval is handed to validateInterval. Range, past-time,
 * blocked-room and overlap rules remain in rooms.ts.
 */
export function validateRequest(start: number, duration: number): RequestValidation {
  if (!Number.isInteger(start)) {
    return { ok: false, error: 'Start must be an integer number of minutes.' };
  }
  if (!Number.isInteger(duration)) {
    return { ok: false, error: 'Duration must be an integer number of minutes.' };
  }
  if (duration <= 0) {
    return { ok: false, error: 'Duration must be greater than 0 minutes.' };
  }
  if (duration > MAX_BOOKING_MINUTES) {
    return {
      ok: false,
                error: `Duration must be ${MAX_BOOKING_MINUTES} minutes or less (you entered ${duration}). Please choose a shorter booking.`,
    };
  }
  return { ok: true, start, end: start + duration };
}
