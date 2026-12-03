import { describe, test, expect } from 'vitest';
import { validateRequest } from './request';
import { MAX_BOOKING_MINUTES } from './rooms';

describe('validateRequest', () => {
  test('accepts a valid start and duration and computes the end', () => {
    const result = validateRequest(660, 60);
    expect(result).toEqual({ ok: true, start: 660, end: 720 });
  });

  test('accepts a duration of exactly 120 minutes', () => {
    const result = validateRequest(600, MAX_BOOKING_MINUTES);
    expect(result).toEqual({ ok: true, start: 600, end: 720 });
  });

  test('rejects a duration of 0', () => {
    const result = validateRequest(660, 0);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/greater than 0/i);
  });

  test('rejects a duration of 121 minutes with the new message', () => {
    const result = validateRequest(600, MAX_BOOKING_MINUTES + 1);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe(
        'Duration must be 120 minutes or less (you entered 121). Please choose a shorter booking.'
      );
    }
  });

  test('accepts a duration of 0 minutes is rejected', () => {
    const result = validateRequest(660, 0);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/greater than 0/i);
  });

  test('rejects an empty duration (NaN)', () => {
    const result = validateRequest(660, NaN);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/integer/i);
  });

  test('rejects a non-integer duration', () => {
    const result = validateRequest(660, 45.5);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/integer/i);
  });

  test('rejects an empty start (NaN)', () => {
    const result = validateRequest(NaN, 60);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/start/i);
  });

  test('rejects a non-integer start', () => {
    const result = validateRequest(660.5, 60);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/start/i);
  });
});
