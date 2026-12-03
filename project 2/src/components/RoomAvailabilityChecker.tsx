import { useState, useMemo } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock,
  DoorClosed,
  Users,
  MapPin,
  Ban,
  CalendarClock,
  Sparkles,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import {
  rooms,
  validateInterval,
  minutesToLabel,
  DAY_MINUTES,
  MAX_BOOKING_MINUTES,
  type Room,
  type IntervalValidation,
} from '@/lib/rooms';
import {
  explainAvailability,
  createRunGuard,
  deriveReasonCode,
  type MockMode,
  type ExplainResult,
} from '@/lib/explain';
import { validateRequest } from '@/lib/request';

export default function RoomAvailabilityChecker() {
  const [currentTime, setCurrentTime] = useState<number>(540);
  const [selectedRoomId, setSelectedRoomId] = useState<string>('room-a');
  const [start, setStart] = useState<number>(660);
  const [duration, setDuration] = useState<number>(60);
  const [result, setResult] = useState<IntervalValidation | null>(null);
  const [mockMode, setMockMode] = useState<MockMode>('normal');
  const [explainState, setExplainState] = useState<
    | { status: 'idle' }
    | { status: 'loading' }
    | { status: 'done'; result: ExplainResult }
    | { status: 'error'; message: string }
  >({ status: 'idle' });
  const [explainGuard] = useState(() => createRunGuard());

  const selectedRoom = useMemo<Room>(
    () => rooms.find((r) => r.id === selectedRoomId) ?? rooms[0],
    [selectedRoomId]
  );

  const request = validateRequest(start, duration);
  const end = request.ok ? request.end : NaN;

  function handleCheck() {
    if (!request.ok) {
      setResult({ valid: false, reason: request.error });
      explainGuard.invalidate();
      setExplainState({ status: 'idle' });
      return;
    }
    const validation = validateInterval(request.start, request.end, currentTime, selectedRoom);
    setResult(validation);
    explainGuard.invalidate();
    setExplainState({ status: 'idle' });
  }

  async function handleExplain() {
    if (!result) return;
    const runId = explainGuard.beginRun();
    setExplainState({ status: 'loading' });
    const explainResult = await explainAvailability(
      {
        roomLabel: selectedRoom.name,
        start,
        end,
        isAvailable: result.valid,
        reasonCode: deriveReasonCode(start, end, currentTime, selectedRoom),
      },
      mockMode
    );
    if (!explainGuard.isCurrent(runId)) return;
    setExplainState({ status: 'done', result: explainResult });
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-6 py-5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600 flex items-center justify-center shrink-0">
            <CalendarClock className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 leading-tight">
              Smart Campus Room Availability Checker
            </h1>
            <p className="text-xs text-slate-500">
              Check if a campus room is free for your time slot (times in minutes from midnight).
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        {/* ── Left: Inputs ── */}
        <section className="space-y-6">
          {/* Room selection */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
              <DoorClosed className="w-4 h-4 text-teal-600" />
              Select a Room
            </h2>
            <div className="space-y-2.5">
              {rooms.map((room) => {
                const isSelected = room.id === selectedRoomId;
                return (
                  <button
                    key={room.id}
                    onClick={() => {
                      setSelectedRoomId(room.id);
                      setResult(null);
                      explainGuard.invalidate();
                      setExplainState({ status: 'idle' });
                    }}
                    className={`w-full text-left rounded-xl border p-3.5 transition-all ${
                      isSelected
                        ? 'border-teal-500 bg-teal-50 ring-1 ring-teal-200'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-800">{room.name}</span>
                      {room.blocked ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                          <Ban className="w-3 h-3" /> Blocked
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" /> Open
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {room.building}
                      </span>
                      <span className="flex items-center gap-1">
                        <Users className="w-3 h-3" /> {room.capacity} seats
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Time inputs */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
              <Clock className="w-4 h-4 text-teal-600" />
              Time Interval (minutes from midnight)
            </h2>
            <div className="space-y-4">
              <NumberInput
                label="Current time"
                value={currentTime}
                onChange={setCurrentTime}
                helper={`${minutesToLabel(currentTime)} now`}
                min={0}
                max={DAY_MINUTES}
              />
              <div className="grid grid-cols-2 gap-3">
                <NumberInput
                  label="Start"
                  value={start}
                  onChange={setStart}
                  helper={minutesToLabel(start)}
                  min={0}
                  max={DAY_MINUTES}
                />
                <NumberInput
                  label="Duration (minutes)"
                  value={duration}
                  onChange={setDuration}
                  helper={
                    Number.isInteger(start) && Number.isInteger(duration) && duration > 0
                      ? `ends ${minutesToLabel(start + duration)}`
                      : '1–120'
                  }
                  min={1}
                  max={MAX_BOOKING_MINUTES}
                />
              </div>
            </div>

            <button
              onClick={handleCheck}
              className="mt-5 w-full bg-teal-600 text-white text-sm font-semibold py-2.5 rounded-xl hover:bg-teal-700 active:scale-[0.99] transition-all shadow-sm"
            >
              Check Availability
            </button>
          </div>
        </section>

        {/* ── Right: Result + Timeline ── */}
        <section className="space-y-6">
          {/* Result */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-700 mb-4">Result</h2>
            {result ? (
              <div
                className={`rounded-xl p-4 flex items-start gap-3 transition-all ${
                  result.valid
                    ? 'bg-emerald-50 border border-emerald-200'
                    : 'bg-red-50 border border-red-200'
                }`}
              >
                {result.valid ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <p
                    className={`text-base font-bold ${
                      result.valid ? 'text-emerald-800' : 'text-red-800'
                    }`}
                  >
                    {result.valid ? 'Available' : 'Unavailable'}
                  </p>
                  <p
                    className={`text-sm mt-0.5 ${
                      result.valid ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {result.reason}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl p-4 bg-slate-50 border border-dashed border-slate-300 text-center">
                <p className="text-sm text-slate-400">
                  Select a room and time interval, then press “Check Availability”.
                </p>
              </div>
            )}
          </div>

          {/* AI explanation (mock) */}
          {result && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-500" />
                  Explanation
                </h2>
                <label className="flex items-center gap-2 text-xs text-slate-500">
                  Mock mode
                  <select
                    value={mockMode}
                    onChange={(e) => setMockMode(e.target.value as MockMode)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-300"
                  >
                    <option value="normal">normal</option>
                    <option value="timeout">timeout</option>
                    <option value="error">error</option>
                    <option value="no-key">no-key</option>
                  </select>
                </label>
              </div>

              <button
                onClick={handleExplain}
                disabled={explainState.status === 'loading'}
                className="mt-3 w-full border border-slate-300 text-slate-700 text-sm font-semibold py-2 rounded-xl hover:bg-slate-50 active:scale-[0.99] transition-all disabled:opacity-60 disabled:cursor-wait flex items-center justify-center gap-2"
              >
                {explainState.status === 'loading' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Explaining…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-indigo-500" />
                    Explain availability
                  </>
                )}
              </button>

              {explainState.status === 'done' && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    AI-generated explanation (mock) — not a booking confirmation
                  </p>
                  <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">
                    {explainState.result.explanation}
                  </p>
                  {explainState.result.usedFallback && (
                    <p className="mt-2 text-[11px] text-amber-700 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Shown from the built-in fallback (mock mode: {mockMode}).
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Timeline */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-sm font-semibold text-slate-700">
                Timeline — {selectedRoom.name}
              </h2>
            </div>
            <p className="text-xs text-slate-400 mb-4">
              Existing bookings shown in slate; your candidate interval shown in teal.
            </p>

            <Timeline
              room={selectedRoom}
              candidateStart={start}
              candidateEnd={end}
              currentTime={currentTime}
            />

            {/* Existing bookings list */}
            <div className="mt-5">
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                Existing Bookings
              </h3>
              {selectedRoom.blocked ? (
                <p className="text-sm text-red-600 flex items-center gap-1.5">
                  <Ban className="w-4 h-4" /> Room is blocked — no bookings accepted.
                </p>
              ) : selectedRoom.bookings.length === 0 ? (
                <p className="text-sm text-slate-400">No existing bookings for this room.</p>
              ) : (
                <ul className="space-y-2">
                  {selectedRoom.bookings.map((b, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between text-sm bg-slate-50 rounded-lg px-3 py-2 border border-slate-100"
                    >
                      <span className="font-medium text-slate-700">{b.label}</span>
                      <span className="text-slate-500 tabular-nums">
                        {b.start}–{b.end} ({minutesToLabel(b.start)}–{minutesToLabel(b.end)})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="max-w-5xl mx-auto px-6 pb-8 text-center">
        <p className="text-xs text-slate-400">
          Fictional sample data · Times are minutes from midnight (0–1440) · No bookings are saved.
        </p>
      </footer>
    </div>
  );
}

// ── Number input with helper ──
function NumberInput({
  label,
  value,
  onChange,
  helper,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  helper: string;
  min: number;
  max: number;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-slate-600">{label}</span>
      <div className="mt-1 flex items-center gap-2">
        <input
          type="number"
          value={Number.isNaN(value) ? '' : value}
          min={min}
          max={max}
          onChange={(e) => {
            const v = e.target.value;
            onChange(v === '' ? NaN : parseInt(v, 10));
          }}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-teal-400 tabular-nums"
          placeholder="0–1440"
        />
        <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap w-12 text-right">
          {helper}
        </span>
      </div>
    </label>
  );
}

// ── Timeline visualisation ──
function isDrawableInterval(start: number, end: number): boolean {
  return (
    !Number.isNaN(start) && !Number.isNaN(end) && start >= 0 && end <= DAY_MINUTES && start < end
  );
}

function Timeline({
  room,
  candidateStart,
  candidateEnd,
  currentTime,
}: {
  room: Room;
  candidateStart: number;
  candidateEnd: number;
  currentTime: number;
}) {
  const pct = (m: number) => `${(m / DAY_MINUTES) * 100}%`;

  const hours: number[] = [];
  for (let h = 0; h <= 24; h += 4) hours.push(h * 60);

  return (
    <div>
      {/* hour labels */}
      <div className="relative h-4 mb-1">
        {hours.map((m) => (
          <span
            key={m}
            className="absolute text-[10px] text-slate-400 tabular-nums -translate-x-1/2"
            style={{ left: pct(m) }}
          >
            {minutesToLabel(m)}
          </span>
        ))}
      </div>

      {/* track */}
      <div className="relative h-12 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden">
        {/* hour grid lines */}
        {hours.map((m) => (
          <div
            key={m}
            className="absolute top-0 bottom-0 w-px bg-slate-200"
            style={{ left: pct(m) }}
          />
        ))}

        {/* current time marker */}
        {!Number.isNaN(currentTime) && currentTime >= 0 && currentTime <= DAY_MINUTES && (
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-amber-400"
            style={{ left: pct(currentTime) }}
            title={`Current time: ${currentTime}`}
          />
        )}

        {/* existing bookings */}
        {room.bookings.map((b, i) => (
          <div
            key={i}
            className="absolute top-1.5 bottom-1.5 bg-slate-400 rounded flex items-center justify-center overflow-hidden"
            style={{ left: pct(b.start), width: `calc(${pct(b.end)} - ${pct(b.start)})` }}
            title={`${b.label}: ${b.start}–${b.end}`}
          >
            <span className="text-[10px] text-white font-medium px-1 truncate">{b.label}</span>
          </div>
        ))}

        {/* candidate interval */}
        {isDrawableInterval(candidateStart, candidateEnd) && (
            <div
              className="absolute top-1.5 bottom-1.5 bg-teal-500/70 border border-teal-500 rounded flex items-center justify-center overflow-hidden"
              style={{
                left: pct(candidateStart),
                width: `calc(${pct(candidateEnd)} - ${pct(candidateStart)})`,
              }}
              title={`Candidate: ${candidateStart}–${candidateEnd}`}
            >
              <span className="text-[10px] text-white font-semibold px-1 truncate">
                {candidateStart}–{candidateEnd}
              </span>
            </div>
          )}

        {room.blocked && (
          <div className="absolute inset-0 bg-red-100/60 flex items-center justify-center">
            <span className="text-xs font-semibold text-red-600 flex items-center gap-1">
              <Ban className="w-3.5 h-3.5" /> Blocked
            </span>
          </div>
        )}
      </div>

      {/* Full-label captions so narrow bars are still readable */}
      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
        {room.bookings.map((b, i) => (
          <span key={`cap-${i}`} className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="w-2.5 h-2.5 rounded-sm bg-slate-400 shrink-0" />
            {b.label} — {b.start}–{b.end} ({minutesToLabel(b.start)}–{minutesToLabel(b.end)})
          </span>
        ))}
        {isDrawableInterval(candidateStart, candidateEnd) && (
            <span className="flex items-center gap-1.5 text-xs text-slate-600">
              <span className="w-2.5 h-2.5 rounded-sm bg-teal-500/70 border border-teal-500 shrink-0" />
              Candidate — {candidateStart}–{candidateEnd} ({minutesToLabel(candidateStart)}–{minutesToLabel(candidateEnd)})
            </span>
          )}
      </div>

      <div className="flex items-center gap-4 mt-3 flex-wrap">
        <LegendDot className="bg-slate-400" label="Existing booking" />
        <LegendDot className="bg-teal-500/70 border border-teal-500" label="Candidate interval" />
        <LegendDot className="bg-amber-400" label="Current time" />
      </div>
    </div>
  );
}

function LegendDot({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-slate-500">
      <span className={`w-3 h-3 rounded-sm ${className}`} />
      {label}
    </span>
  );
}
