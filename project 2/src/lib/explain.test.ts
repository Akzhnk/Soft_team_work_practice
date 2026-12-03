import { describe, test, expect, vi } from 'vitest';
import {
  SYSTEM_PROMPT,
  deriveReasonCode,
  mockLlmAdapter,
  validateExplainInput,
  validateExplanation,
  fallbackExplanation,
  explainAvailability,
  createRunGuard,
  withTimeout,
  DEFAULT_TIMEOUT_MS,
  type ExplainInput,
  type ExplainResult,
} from './explain';
import { rooms, validateInterval } from './rooms';

const validInput: ExplainInput = {
  roomLabel: 'Room A — Lecture Hall',
  start: 700,
  end: 760,
  isAvailable: true,
  reasonCode: 'AVAILABLE',
};

describe('SYSTEM_PROMPT', () => {
  test('instructs max two sentences and forbids changing the status', () => {
    expect(SYSTEM_PROMPT).toMatch(/at most two sentences/i);
    expect(SYSTEM_PROMPT).toMatch(/never change the status/i);
  });

  test('restricts the model to the supplied facts', () => {
    expect(SYSTEM_PROMPT).toMatch(/only the supplied facts/i);
  });
});

describe('deriveReasonCode', () => {
  const room = rooms[0];
  const base = { start: 700, end: 760, currentTime: 540 };

  test('returns AVAILABLE for a free slot', () => {
    expect(deriveReasonCode(base.start, base.end, base.currentTime, room)).toBe('AVAILABLE');
  });

  test('returns OVERLAP for an existing booking', () => {
    expect(deriveReasonCode(620, 650, 540, room)).toBe('OVERLAP');
  });

  test('returns BLOCKED for the blocked room', () => {
    expect(deriveReasonCode(700, 760, 540, rooms[2])).toBe('BLOCKED');
  });

  test('returns PAST_TIME when the start is not after the current time', () => {
    expect(deriveReasonCode(540, 600, 540, room)).toBe('PAST_TIME');
  });

  test('returns INVALID_RANGE for start >= end or out-of-day times', () => {
    expect(deriveReasonCode(700, 700, 540, room)).toBe('INVALID_RANGE');
    expect(deriveReasonCode(700, 690, 540, room)).toBe('INVALID_RANGE');
    expect(deriveReasonCode(-5, 100, 540, room)).toBe('INVALID_RANGE');
    expect(deriveReasonCode(1400, 1500, 540, room)).toBe('INVALID_RANGE');
  });

  test('returns TOO_LONG for bookings over 120 minutes', () => {
    expect(deriveReasonCode(700, 900, 540, room)).toBe('TOO_LONG');
  });

  test('returns INVALID_INPUT for non-numeric times', () => {
    expect(deriveReasonCode(NaN, 760, 540, room)).toBe('INVALID_INPUT');
  });
});

describe('validateExplainInput', () => {
  test('accepts a valid input', () => {
    expect(validateExplainInput(validInput).valid).toBe(true);
  });

  test('rejects an empty room label', () => {
    const result = validateExplainInput({ ...validInput, roomLabel: '   ' });
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/empty/i);
  });

  test('rejects an 81-character room label', () => {
    const result = validateExplainInput({ ...validInput, roomLabel: 'R'.repeat(81) });
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/80 characters/);
  });

  test('accepts an 80-character room label', () => {
    expect(validateExplainInput({ ...validInput, roomLabel: 'R'.repeat(80) }).valid).toBe(true);
  });

  test('rejects non-integer times', () => {
    expect(validateExplainInput({ ...validInput, start: 700.5 }).valid).toBe(false);
    expect(validateExplainInput({ ...validInput, end: NaN }).valid).toBe(false);
  });

  test('rejects out-of-range times', () => {
    expect(validateExplainInput({ ...validInput, start: -1 }).valid).toBe(false);
    expect(validateExplainInput({ ...validInput, end: 1441 }).valid).toBe(false);
  });
});

describe('mockLlmAdapter', () => {
  test('resolves with an explanation in normal mode', async () => {
    const result = await mockLlmAdapter(validInput, 'normal');
    expect(typeof result.explanation).toBe('string');
    expect(result.explanation.length).toBeGreaterThan(0);
  });

  test('never rejects in normal mode and makes no network calls', async () => {
    const result = await mockLlmAdapter(validInput, 'normal');
    expect(Object.keys(result)).toEqual(['explanation']);
  });

  test('hangs forever in timeout mode', async () => {
    vi.useFakeTimers();
    try {
      let settled = false;
      const promise = mockLlmAdapter(validInput, 'timeout').then(() => {
        settled = true;
      });
      await vi.advanceTimersByTimeAsync(60_000);
      expect(settled).toBe(false);
      expect(promise).toBeInstanceOf(Promise);
    } finally {
      vi.useRealTimers();
    }
  });

  test('rejects in error mode', async () => {
    await expect(mockLlmAdapter(validInput, 'error')).rejects.toThrow(/adapter failure/i);
  });

  test('rejects in no-key mode', async () => {
    await expect(mockLlmAdapter(validInput, 'no-key')).rejects.toThrow(/missing api key/i);
  });
});

describe('withTimeout', () => {
  test('rejects when the wrapped promise exceeds the deadline', async () => {
    vi.useFakeTimers();
    try {
      const slow = new Promise<string>((resolve) => setTimeout(() => resolve('late'), 5_000));
      const wrapped = withTimeout(slow, 1_000);
      const expectation = expect(wrapped).rejects.toThrow(/timed out/i);
      await vi.advanceTimersByTimeAsync(1_000);
      await expectation;
    } finally {
      vi.useRealTimers();
    }
  });

  test('resolves when the wrapped promise beats the deadline', async () => {
    vi.useFakeTimers();
    try {
      const fast = Promise.resolve('quick');
      await expect(withTimeout(fast, DEFAULT_TIMEOUT_MS)).resolves.toBe('quick');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('validateExplanation', () => {
  test('accepts a clean available-status explanation', () => {
    const result = validateExplanation('The room is free at that time.', true);
    expect(result.valid).toBe(true);
  });

  test('accepts a clean unavailable-status explanation', () => {
    const result = validateExplanation('The room is not available due to a booking.', false);
    expect(result.valid).toBe(true);
  });

  test('rejects an empty explanation', () => {
    expect(validateExplanation('   ', true).valid).toBe(false);
  });

  test('rejects explanations over 300 characters', () => {
    const long = 'Sentence one. '.repeat(25);
    expect(long.length).toBeGreaterThan(300);
    expect(validateExplanation(long, true).valid).toBe(false);
  });

  test('rejects more than two sentences', () => {
    const result = validateExplanation('One. Two. Three.', true);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/2 sentences/i);
  });

  test('rejects contradictions for an available slot', () => {
    const result = validateExplanation('The room is unavailable at that time.', true);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/contradicts/i);
  });

  test('rejects contradictions for an unavailable slot', () => {
    const result = validateExplanation('The room is available at that time.', false);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/contradicts/i);
  });

  test('does not flag negated phrases as contradictions for unavailable slots', () => {
    const result = validateExplanation('The room is not available then.', false);
    expect(result.valid).toBe(true);
  });
});

describe('fallbackExplanation', () => {
  const codes = [
    'AVAILABLE',
    'OVERLAP',
    'BLOCKED',
    'PAST_TIME',
    'INVALID_RANGE',
    'TOO_LONG',
    'INVALID_INPUT',
  ] as const;

  test.each(codes)('produces a valid explanation for %s', (code) => {
    const input: ExplainInput = {
      ...validInput,
      isAvailable: code === 'AVAILABLE',
      reasonCode: code,
    };
    const text = fallbackExplanation(input);
    const check = validateExplanation(text, code === 'AVAILABLE');
    expect(check.valid).toBe(true);
    expect(text.length).toBeLessThanOrEqual(300);
  });

  test('produces status-consistent text for every code', () => {
    for (const code of codes) {
      const input: ExplainInput = {
        ...validInput,
        isAvailable: code === 'AVAILABLE',
        reasonCode: code,
      };
      const check = validateExplanation(fallbackExplanation(input), code === 'AVAILABLE');
      expect(check.valid).toBe(true);
    }
  });
});

describe('createRunGuard', () => {
  test('isCurrent is true only for the latest run id', () => {
    const guard = createRunGuard();
    const first = guard.beginRun();
    expect(guard.isCurrent(first)).toBe(true);
    const second = guard.beginRun();
    expect(guard.isCurrent(first)).toBe(false);
    expect(guard.isCurrent(second)).toBe(true);
  });

  test('invalidate makes every outstanding run id stale', () => {
    const guard = createRunGuard();
    const runId = guard.beginRun();
    guard.invalidate();
    expect(guard.isCurrent(runId)).toBe(false);
    expect(guard.isCurrent(guard.beginRun())).toBe(true);
  });
});

describe('explainAvailability', () => {
  test('returns the adapter explanation in normal mode', async () => {
    const result = await explainAvailability(validInput, 'normal');
    expect(result.usedFallback).toBe(false);
    expect(result.explanation.length).toBeGreaterThan(0);
  });

  test('falls back on timeout mode', async () => {
    vi.useFakeTimers();
    try {
      const pending = explainAvailability(validInput, 'timeout', 50);
      const expectation = expect(pending).resolves.toMatchObject({ usedFallback: true });
      await vi.advanceTimersByTimeAsync(1_000);
      await expectation;
    } finally {
      vi.useRealTimers();
    }
  });

  test('falls back on error mode', async () => {
    const result = await explainAvailability(validInput, 'error');
    expect(result.usedFallback).toBe(true);
    expect(result.explanation).toMatch(/unavailable|available/i);
  });

  test('falls back on no-key mode', async () => {
    const result = await explainAvailability(validInput, 'no-key');
    expect(result.usedFallback).toBe(true);
    expect(result.explanation).toMatch(/unavailable|available/i);
  });

  test('falls back on invalid model output', async () => {
    const badAdapter = async () => ({
      explanation: 'The room is available all day. Book it now. Right away.',
    });
    const result = await explainAvailability(validInput, 'normal', DEFAULT_TIMEOUT_MS, badAdapter);
    expect(result.usedFallback).toBe(true);
    expect(validateExplanation(result.explanation, true).valid).toBe(true);
  });

  test('falls back immediately when the input itself is invalid', async () => {
    const result = await explainAvailability({ ...validInput, roomLabel: '' }, 'normal');
    expect(result.usedFallback).toBe(true);
    expect(result.explanation.length).toBeGreaterThan(0);
  });

  test('the explanation never contradicts isAvailable across all modes', async () => {
    const modes = ['normal', 'timeout', 'error', 'no-key'] as const;
    const scenarios: ExplainInput[] = [
      { ...validInput, isAvailable: true, reasonCode: 'AVAILABLE' },
      { ...validInput, isAvailable: false, reasonCode: 'OVERLAP' },
      { ...validInput, isAvailable: false, reasonCode: 'BLOCKED' },
    ];
    for (const scenario of scenarios) {
      for (const mode of modes) {
        if (mode === 'timeout') {
          vi.useFakeTimers();
          try {
            const pending = explainAvailability(scenario, 'timeout', 10);
            await vi.advanceTimersByTimeAsync(1_000);
            const result = await pending;
            expect(result.usedFallback).toBe(true);
            expect(validateExplanation(result.explanation, scenario.isAvailable).valid).toBe(true);
          } finally {
            vi.useRealTimers();
          }
        } else {
          const result = await explainAvailability(scenario, mode);
          const check = validateExplanation(result.explanation, scenario.isAvailable);
          expect(check.valid).toBe(true);
          expect(result.explanation.length).toBeLessThanOrEqual(300);
        }
      }
    }
  });

  test('an older request cannot overwrite a newer one (stale-explanation race)', async () => {
    const guard = createRunGuard();

    const delayedAdapter = (delayMs: number, explanation: string) =>
      async (): Promise<ExplainResult> => {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        return { explanation, usedFallback: false };
      };

    const stale = delayedAdapter(200, 'STALE — Room A is available.');
    const fresh = delayedAdapter(20, 'FRESH — Room B is unavailable.');

    const runIdOld = guard.beginRun();
    const staleRun = explainAvailability(
      { ...validInput, isAvailable: true },
      'normal',
      DEFAULT_TIMEOUT_MS,
      stale
    );

    await new Promise((resolve) => setTimeout(resolve, 10));

    const runIdNew = guard.beginRun();
    const freshRun = explainAvailability(
      { ...validInput, roomLabel: 'Room B — Seminar Room', isAvailable: false, reasonCode: 'OVERLAP' },
      'normal',
      DEFAULT_TIMEOUT_MS,
      fresh
    );

    const freshResult = await freshRun;
    expect(guard.isCurrent(runIdNew)).toBe(true);
    expect(freshResult.explanation).toBe('FRESH — Room B is unavailable.');
    expect(guard.isCurrent(runIdOld)).toBe(false);

    const staleResult = await staleRun;
    expect(guard.isCurrent(runIdOld)).toBe(false);
    expect(staleResult.explanation).toBe('STALE — Room A is available.');

    expect(guard.isCurrent(runIdNew)).toBe(true);
    expect(staleResult.explanation).not.toBe(freshResult.explanation);
  });
});

describe('deriveReasonCode agrees with validateInterval (rules cross-check)', () => {
  const times = [539, 540, 541, 599, 600, 660, 661, 720, 840, 841, 1439, 1440, NaN];
  const currentTimes = [539, 540, 541, 720, 840, 1439];

  for (const room of rooms) {
    for (const currentTime of currentTimes) {
      for (const start of times) {
        for (const end of times) {
          test(`room ${room.id} cur=${currentTime} start=${start} end=${end}`, () => {
            const interval = validateInterval(start, end, currentTime, room);
            const code = deriveReasonCode(start, end, currentTime, room);
            expect(interval.valid).toBe(code === 'AVAILABLE');
          });
        }
      }
    }
  }
});
