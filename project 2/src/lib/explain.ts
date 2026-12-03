import { DAY_MINUTES, MAX_BOOKING_MINUTES, minutesToLabel, type Room } from './rooms';

export type ReasonCode =
  | 'AVAILABLE'
  | 'OVERLAP'
  | 'BLOCKED'
  | 'PAST_TIME'
  | 'INVALID_RANGE'
  | 'TOO_LONG'
  | 'INVALID_INPUT';

export type MockMode = 'normal' | 'timeout' | 'error' | 'no-key';

export interface ExplainInput {
  roomLabel: string;
  start: number;
  end: number;
  isAvailable: boolean;
  reasonCode: ReasonCode;
}

export interface ValidationResult {
  valid: boolean;
  reason: string;
}

export interface ExplainResult {
  explanation: string;
  usedFallback: boolean;
}

export const SYSTEM_PROMPT =
  'You explain a room availability decision to a student. ' +
  'Explain the decision in at most two sentences, using only the supplied facts. ' +
  'Never change the status: if the room is available, say so; if it is unavailable, say so. ' +
  'Do not invent bookings, policies or times that were not supplied.';

export const MAX_EXPLANATION_LENGTH = 300;
export const DEFAULT_TIMEOUT_MS = 3000;

const ROOM_LABEL_MAX = 80;

function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && aEnd > bStart;
}

/**
 * Mirrors the decision order of validateInterval so the code always matches
 * the authoritative result. rooms.ts itself is untouched.
 */
export function deriveReasonCode(
  start: number,
  end: number,
  currentTime: number,
  room: Room
): ReasonCode {
  if (Number.isNaN(start) || Number.isNaN(end) || Number.isNaN(currentTime)) {
    return 'INVALID_INPUT';
  }
  if (currentTime < 0 || currentTime > 1439) {
    return 'INVALID_INPUT';
  }
  if (start < 0 || end > DAY_MINUTES) {
    return 'INVALID_RANGE';
  }
  if (start >= end) {
    return 'INVALID_RANGE';
  }
  if (start <= currentTime) {
    return 'PAST_TIME';
  }
  if (end - start > MAX_BOOKING_MINUTES) {
    return 'TOO_LONG';
  }
  if (room.blocked) {
    return 'BLOCKED';
  }
  for (const b of room.bookings) {
    if (intervalsOverlap(start, end, b.start, b.end)) {
      return 'OVERLAP';
    }
  }
  return 'AVAILABLE';
}

export function validateExplainInput(input: ExplainInput): ValidationResult {
  if (typeof input.roomLabel !== 'string' || input.roomLabel.trim().length === 0) {
    return { valid: false, reason: 'Room label must not be empty.' };
  }
  if (input.roomLabel.length > ROOM_LABEL_MAX) {
    return { valid: false, reason: `Room label must be at most ${ROOM_LABEL_MAX} characters.` };
  }
  for (const [name, value] of [
    ['start', input.start],
    ['end', input.end],
  ] as const) {
    if (!Number.isInteger(value)) {
      return { valid: false, reason: `${name} must be an integer number of minutes.` };
    }
    if (value < 0 || value > DAY_MINUTES) {
      return { valid: false, reason: `${name} must be within 0–${DAY_MINUTES}.` };
    }
  }
  return { valid: true, reason: 'OK.' };
}

export function validateExplanation(text: string, isAvailable: boolean): ValidationResult {
  if (typeof text !== 'string' || text.trim().length === 0) {
    return { valid: false, reason: 'Explanation must not be empty.' };
  }
  if (text.length > MAX_EXPLANATION_LENGTH) {
    return {
      valid: false,
      reason: `Explanation must be at most ${MAX_EXPLANATION_LENGTH} characters.`,
    };
  }
  const sentenceCount = text
    .split(/[.!?]+/)
    .filter((s) => s.trim().length > 0).length;
  if (sentenceCount > 2) {
    return { valid: false, reason: 'Explanation must be at most 2 sentences.' };
  }
  if (isAvailable && /\bunavailable\b|\bnot\s+available\b/i.test(text)) {
    return { valid: false, reason: 'Explanation contradicts the available status.' };
  }
  if (!isAvailable) {
    const withoutNegation = text
      .replace(/\bnot\s+available\b/gi, '')
      .replace(/\bunavailable\b/gi, '');
    if (/\bavailable\b/i.test(withoutNegation)) {
      return { valid: false, reason: 'Explanation contradicts the unavailable status.' };
    }
  }
  return { valid: true, reason: 'OK.' };
}

export function fallbackExplanation(input: ExplainInput): string {
  const room = input.roomLabel || 'The selected room';
  const slot =
    Number.isInteger(input.start) && Number.isInteger(input.end)
      ? ` from ${minutesToLabel(input.start)} to ${minutesToLabel(input.end)}`
      : '';
  switch (input.reasonCode) {
    case 'AVAILABLE':
      return `${room} is available${slot} because it is open and the slot overlaps no existing booking.`;
    case 'OVERLAP':
      return `${room} is unavailable${slot} because the interval overlaps an existing booking.`;
    case 'BLOCKED':
      return `${room} is unavailable because the room is currently blocked and accepts no bookings.`;
    case 'PAST_TIME':
      return `${room} is unavailable${slot} because the start time is not after the current time.`;
    case 'INVALID_RANGE':
      return `The request was rejected because the times are outside the 0–${DAY_MINUTES} range or the start is not before the end.`;
    case 'TOO_LONG':
      return `${room} is unavailable${slot} because the booking would be longer than ${MAX_BOOKING_MINUTES} minutes.`;
    case 'INVALID_INPUT':
      return 'The request could not be processed because the supplied times are not valid numbers.';
  }
}

function buildModelExplanation(input: ExplainInput): string {
  return fallbackExplanation(input);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function mockLlmAdapter(
  input: ExplainInput,
  mode: MockMode
): Promise<{ explanation: string }> {
  await delay(10);
  if (mode === 'timeout') {
    return new Promise<never>(() => {});
  }
  if (mode === 'no-key') {
    throw new Error('Missing API key (mock).');
  }
  if (mode === 'error') {
    throw new Error('LLM adapter failure (mock).');
  }
  return { explanation: buildModelExplanation(input) };
}

export function withTimeout<T>(promise: Promise<T>, ms: number = DEFAULT_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('LLM request timed out')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

export interface RunGuard {
  beginRun(): number;
  isCurrent(runId: number): boolean;
  invalidate(): void;
}

export function createRunGuard(): RunGuard {
  let latest = 0;
  return {
    beginRun: () => ++latest,
    isCurrent: (runId: number) => runId === latest,
    invalidate: () => {
      latest++;
    },
  };
}

export async function explainAvailability(
  input: ExplainInput,
  mode: MockMode = 'normal',
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
  adapter: typeof mockLlmAdapter = mockLlmAdapter
): Promise<ExplainResult> {
  const inputCheck = validateExplainInput(input);
  if (!inputCheck.valid) {
    return { explanation: fallbackExplanation(input), usedFallback: true };
  }
  try {
    const response = await withTimeout(adapter(input, mode), timeoutMs);
    const outputCheck = validateExplanation(response.explanation, input.isAvailable);
    if (!outputCheck.valid) {
      return { explanation: fallbackExplanation(input), usedFallback: true };
    }
    return { explanation: response.explanation, usedFallback: false };
  } catch {
    return { explanation: fallbackExplanation(input), usedFallback: true };
  }
}
