"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Flame,
  Lightbulb,
  Loader2,
  PauseCircle,
  PencilLine,
  RotateCcw,
  Timer,
  Trophy,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  formatStudyTime,
  PASS_POINTS,
  RIGHT_POINTS,
  WRONG_PENALTY,
  type Medal,
} from "@/modules/mentorship/domain/gamification";
import { splitAtBlank } from "@/modules/mentorship/domain/blank-answer";
import { pickQuiz } from "@/modules/mentorship/domain/quiz";
import { MedalBadge, StreakFire } from "./badges";
import { NotesViewer, type ViewerFile } from "./notes-viewer";

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const FLUSH_EVERY_SECONDS = 10;
const MEDAL_NAME: Record<Medal, string> = {
  gold: "Gold",
  silver: "Silver",
  bronze: "Bronze",
};

type Step = "read" | "facts" | "quiz";

interface QuizQuestion {
  id: string;
  kind: "blank" | "choice";
  text: string;
  options: string[];
}

interface ReviewItem {
  kind: "blank" | "choice";
  text: string;
  given: string | number | null;
  right: boolean;
  answer: string;
  options: string[];
  correctIndex: number;
  explanation: string | null;
}

interface CheckResult {
  correct: number;
  total: number;
  passMark: number;
  passed: boolean;
  justPassed: boolean;
  studySeconds: number | null;
  pointsEarned: number;
  speedBonus: number;
  fastestRank: number | null;
  medal: Medal | null;
  streak: number;
  review: ReviewItem[];
}

export interface FastPerson {
  name: string;
  seconds: number;
  mine: boolean;
  medal: Medal | null;
  streak: number;
}

export interface BankQuestion {
  text: string;
  answer: string | null;
  acceptedAnswers: string[];
  options: string[];
  correctIndex: number;
  explanation: string | null;
}

const clock = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/**
 * The study clock. It counts only while the day is really on screen: the tab is in front and the window has
 * focus. Switch tab, minimise or lock the phone and it pauses; coming back resumes (the server keeps the total,
 * and never adds more than really elapsed). It runs through the notes, the key facts and the quick check, and
 * stops when the day is saved: that total is the time that ranks the batch for the speed medals.
 */
function useStudyClock({
  dayNumber,
  enabled,
  initialSeconds,
}: {
  dayNumber: number;
  enabled: boolean;
  initialSeconds: number;
}) {
  const [seconds, setSeconds] = useState(initialSeconds);
  const [paused, setPaused] = useState(false);
  const pending = useRef(0);

  const flush = useCallback(
    async (useBeacon = false) => {
      const add = pending.current;
      if (add <= 0) return;
      pending.current = 0;
      const body = JSON.stringify({ seconds: add });
      const url = `/api/smart-topics/days/${dayNumber}/tick`;
      if (useBeacon && typeof navigator.sendBeacon === "function") {
        navigator.sendBeacon(
          url,
          new Blob([body], { type: "application/json" }),
        );
        return;
      }
      await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {});
    },
    [dayNumber],
  );

  useEffect(() => {
    if (!enabled) return;
    const isActive = () =>
      document.visibilityState === "visible" && document.hasFocus();
    const sync = () => setPaused(!isActive());
    sync();
    const id = window.setInterval(() => {
      if (!isActive()) return setPaused(true);
      setPaused(false);
      pending.current += 1;
      setSeconds((s) => s + 1);
      if (pending.current >= FLUSH_EVERY_SECONDS) void flush();
    }, 1000);
    const leave = () => void flush(true);
    const onVisibility = () => {
      sync();
      if (document.visibilityState === "hidden") leave();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", leave);
    window.addEventListener("blur", sync);
    window.addEventListener("focus", sync);
    window.addEventListener("pagehide", leave);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", leave);
      window.removeEventListener("blur", sync);
      window.removeEventListener("focus", sync);
      window.removeEventListener("pagehide", leave);
      void flush(true);
    };
  }, [enabled, flush]);

  return { seconds, paused, flush };
}

/** The compact clock that rides along on the key facts and the quick check. */
function MiniTimer({
  seconds,
  paused,
  stopped,
}: {
  seconds: number;
  paused: boolean;
  stopped?: boolean;
}) {
  return (
    <span
      role="timer"
      aria-label={`Time on this day ${clock(seconds)}`}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-black tabular-nums",
        stopped
          ? "bg-[#EEF0F8] text-[#3c4a9e]"
          : paused
            ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
            : "bg-[#14153b] text-white",
      )}
    >
      {paused && !stopped ? (
        <PauseCircle className="size-3.5" aria-hidden />
      ) : (
        <span
          className={cn(
            "size-1.5 rounded-full",
            stopped ? "bg-[#5B6BC0]" : "animate-pulse bg-[#f2b705]",
          )}
          aria-hidden
        />
      )}
      {clock(seconds)}
    </span>
  );
}

/** The three steps of a day, as a rail. Done steps get a tick; the current one is navy. */
function StepRail({
  step,
  done,
  canGo,
  onGo,
  timer,
}: {
  step: Step;
  done: Record<Step, boolean>;
  canGo: (s: Step) => boolean;
  onGo: (s: Step) => void;
  timer: React.ReactNode;
}) {
  const steps: { key: Step; label: string; short: string }[] = [
    { key: "read", label: "Notes", short: "Notes" },
    { key: "facts", label: "Key facts", short: "Facts" },
    { key: "quiz", label: "Quick check", short: "Quiz" },
  ];
  return (
    <div className="sticky top-[calc(var(--view-as-h,0px)+3.75rem)] z-10 lg:top-[calc(var(--view-as-h,0px)+0.75rem)] flex items-center gap-1.5 rounded-2xl bg-white/95 p-1.5 shadow-[0_8px_24px_-16px_rgba(20,21,59,0.4)] ring-1 ring-[#E6E8F0] backdrop-blur sm:gap-2">
      <ol className="flex min-w-0 flex-1 items-center gap-0.5 sm:gap-1">
        {steps.map((s, i) => {
          const on = s.key === step;
          const ok = done[s.key];
          return (
            <li
              key={s.key}
              className={cn('flex min-w-0 items-center gap-0.5 sm:flex-1 sm:gap-1', on ? 'flex-[2.4]' : 'flex-1')}
            >
              <button
                type="button"
                disabled={!canGo(s.key)}
                onClick={() => onGo(s.key)}
                aria-current={on ? "step" : undefined}
                aria-label={s.label}
                className={cn(
                  "flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-1.5 text-[13px] font-extrabold transition sm:px-2",
                  on
                    ? "bg-[#14153b] text-white"
                    : ok
                      ? "text-[#3c4a9e] hover:bg-[#EEF0F8]"
                      : "text-[#8a8a9c] hover:bg-[#F7F8FB]",
                  "disabled:cursor-not-allowed disabled:hover:bg-transparent",
                )}
              >
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-full text-[10px]",
                    on
                      ? "bg-[#f2b705] text-[#14153b]"
                      : ok
                        ? "bg-[#5B6BC0] text-white"
                        : "bg-[#EEF0F5] text-[#8a8a9c]",
                  )}
                >
                  {ok && !on ? (
                    <Check className="size-3" strokeWidth={3} aria-hidden />
                  ) : (
                    i + 1
                  )}
                </span>
                <span className={cn('truncate', !on && 'max-sm:sr-only')}>
                  <span className="sm:hidden">{s.short}</span>
                  <span className="hidden sm:inline">{s.label}</span>
                </span>
              </button>
              {i < steps.length - 1 && (
                <span
                  className="h-px w-2 shrink-0 bg-[#E6E8F0] sm:w-4"
                  aria-hidden
                />
              )}
            </li>
          );
        })}
      </ol>
      {timer}
    </div>
  );
}

/** The quickest students to save this day, with their medals and streak fire. */
function Quickest({ people }: { people: FastPerson[] }) {
  if (people.length === 0) return null;
  return (
    <div className="flex items-center gap-3 overflow-x-auto rounded-2xl bg-white px-4 py-3 ring-1 ring-[#E6E8F0]">
      <span className="flex shrink-0 items-center gap-1.5 text-xs font-black tracking-[0.08em] text-[#5f6178] uppercase">
        <Trophy className="size-4 text-[#f2b705]" aria-hidden /> Quickest
      </span>
      {people.slice(0, 3).map((f, i) => (
        <span
          key={i}
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-full py-1 pr-3 pl-1 text-sm",
            f.mine
              ? "bg-[#FFF6DC] font-extrabold"
              : "bg-[#F7F8FB] font-semibold",
          )}
        >
          {f.medal ? (
            <MedalBadge medal={f.medal} size="sm" />
          ) : (
            <span className="size-5" />
          )}
          {f.mine ? "You" : f.name}
          <StreakFire streak={f.streak} showCount={false} />
          <span className="st-num text-xs font-bold text-[#5f6178]">
            {formatStudyTime(f.seconds)}
          </span>
        </span>
      ))}
    </div>
  );
}

/** Step 2: every key fact gets its own "Got it", so each one is really read. */
function FactsStep({
  facts,
  acked,
  onAck,
  onContinue,
  busy,
  finalLabel,
  error,
}: {
  facts: string[];
  acked: boolean[];
  onAck: (i: number) => void;
  onContinue: () => void;
  busy: boolean;
  finalLabel: string;
  error: string | null;
}) {
  const count = acked.filter(Boolean).length;
  const all = count === facts.length;
  return (
    <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-[#E6E8F0]">
      <header className="flex items-center gap-3 bg-[#14153b] px-4 py-3.5 text-white sm:px-5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f2b705] text-[#14153b]">
          <Lightbulb className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight font-extrabold">
            Must remember
          </h2>
          <p className="text-xs text-white/65">
            Tick each one once you know it
          </p>
        </div>
        <span className="st-num shrink-0 text-sm font-black text-[#f2b705]">
          {count}/{facts.length}
        </span>
      </header>
      <span className="block h-1 bg-[#EEF0F5]">
        <span
          className="block h-full bg-[#f2b705] transition-all duration-300"
          style={{ width: `${(count / Math.max(1, facts.length)) * 100}%` }}
        />
      </span>
      <ol className="space-y-2.5 p-3 sm:p-4">
        {facts.map((f, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => onAck(i)}
              aria-pressed={acked[i]}
              className={cn(
                "flex w-full items-start gap-3 rounded-xl p-3.5 text-left ring-1 transition sm:p-4",
                acked[i]
                  ? "bg-[#EEF0F8] ring-[#5B6BC0]/40"
                  : "bg-white ring-[#E6E8F0] hover:ring-[#5B6BC0]/60",
              )}
            >
              <span
                className={cn(
                  "st-num flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-black",
                  acked[i]
                    ? "bg-[#5B6BC0] text-white"
                    : "bg-[#F7F8FB] text-[#3c4a9e] ring-1 ring-[#E6E8F0]",
                )}
              >
                {acked[i] ? (
                  <Check
                    className="size-4 animate-[st-pop_0.3s_ease-out]"
                    strokeWidth={3}
                    aria-hidden
                  />
                ) : (
                  i + 1
                )}
              </span>
              <span className="ml min-w-0 flex-1 text-[15px] leading-snug font-semibold text-[#14153b]">
                {f}
              </span>
              <span
                className={cn(
                  "mt-0.5 shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold",
                  acked[i]
                    ? "bg-white text-[#3c4a9e]"
                    : "bg-[#14153b] text-white",
                )}
              >
                {acked[i] ? "Got it" : "Tick"}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="border-t border-[#EEF0F5] p-3 sm:p-4">
        <button
          type="button"
          onClick={onContinue}
          disabled={!all || busy}
          className="st-start w-full disabled:opacity-40 disabled:!shadow-none disabled:[animation:none]"
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : null}
          {all ? finalLabel : `Tick all ${facts.length} to continue`}
          {all && !busy && <ArrowRight className="size-4" aria-hidden />}
        </button>
        {error && (
          <p role="alert" className="mt-2 text-center text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

/** One fill-in-the-blank sentence with a text box where the gap is. */
function BlankSentence({
  text,
  value,
  onChange,
  onEnter,
  enterHint,
  disabled,
}: {
  text: string;
  value: string;
  onChange: (v: string) => void;
  onEnter: () => void;
  enterHint: "next" | "done";
  disabled?: boolean;
}) {
  const { before, after } = splitAtBlank(text);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), [text]);
  return (
    <p className="text-[17px] leading-[2.3] font-bold break-words sm:text-xl sm:leading-[2.4]">
      {before}
      <input
        ref={ref}
        value={value}
        readOnly={disabled}
        enterKeyHint={enterHint}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), onEnter())}
        aria-label="Your answer for the blank"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={120}
        placeholder="type here"
        style={{ width: `${Math.max(7, Math.min(22, value.length + 2))}ch` }}
        className="mx-1 inline-block h-10 max-w-full rounded-lg border-b-[3px] border-[#5B6BC0] bg-[#EEF0F8] px-2 align-middle text-base font-extrabold text-[#14153b] placeholder:font-semibold placeholder:text-[#8a8a9c] focus:border-[#f2b705] focus:bg-[#FFF6DC] focus:outline-none sm:text-lg"
      />
      {after}
    </p>
  );
}

/**
 * The review of one answered question. Once the day is saved: the sentence with the right answer in, what was
 * typed if wrong, and why. Before that (`answer` empty): only whether it was right, so a retry stays a real test.
 */
function ReviewRow({ q, i }: { q: ReviewItem; i: number }) {
  const { before, after } = splitAtBlank(q.text);
  const hidden = !q.answer;
  const shown = hidden ? (q.right ? String(q.given ?? "") : "_____") : q.answer;
  return (
    <li
      className={cn(
        "rounded-xl p-3.5 ring-1",
        q.right
          ? "bg-emerald-50/60 ring-emerald-200"
          : "bg-red-50/60 ring-red-200",
      )}
    >
      <div className="flex items-start gap-2.5">
        <span
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-full",
            q.right ? "bg-emerald-600 text-white" : "bg-red-600 text-white",
          )}
        >
          {q.right ? (
            <Check className="size-3.5" strokeWidth={3} aria-label="Right" />
          ) : (
            <X className="size-3.5" strokeWidth={3} aria-label="Wrong" />
          )}
        </span>
        <div className="min-w-0 flex-1 text-sm leading-relaxed">
          <span className="st-num mr-1.5 font-black text-[#8a8a9c]">
            {i + 1}.
          </span>
          {q.kind === "blank" ? (
            <>
              {before}
              <b
                className={cn(
                  "rounded px-1",
                  hidden && !q.right
                    ? "bg-red-100 text-red-900"
                    : "bg-emerald-100 text-emerald-900",
                )}
              >
                {shown}
              </b>
              {after}
            </>
          ) : (
            <>
              {q.text}{" "}
              {!hidden && (
                <b className="rounded bg-emerald-100 px-1 text-emerald-900">
                  {q.answer}
                </b>
              )}
            </>
          )}
          {!q.right && (
            <p className="mt-1 text-xs text-red-700">
              You{" "}
              {q.given === null || q.given === "" ? (
                "left it empty"
              ) : (
                <>
                  wrote{" "}
                  <s>
                    {q.kind === "choice" && typeof q.given === "number"
                      ? q.options[q.given]
                      : String(q.given)}
                  </s>
                </>
              )}
              {hidden && " · the right answer shows once you save the day"}
            </p>
          )}
          {q.explanation && (
            <p className="mt-1.5 text-xs text-[#5f6178]">{q.explanation}</p>
          )}
        </div>
      </div>
    </li>
  );
}

/** Step 3: the quick check, one sentence at a time. Passing 3 of 5 saves the day and stops the clock. */
function QuizStep({
  dayNumber,
  beforeSubmit,
  onPassed,
  onDone,
  onBackToNotes,
}: {
  dayNumber: number;
  beforeSubmit: () => Promise<void>;
  onPassed: () => void;
  onDone: () => void;
  onBackToNotes: () => void;
}) {
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | number>>({});
  const [at, setAt] = useState(0);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchQuestions = useCallback(async () => {
    try {
      const res = await fetch(`/api/smart-topics/days/${dayNumber}/quiz`, {
        cache: "no-store",
      });
      const body = (await res.json()) as {
        error?: string;
        questions?: QuizQuestion[];
      };
      if (!res.ok || !body.questions)
        return setError(body.error ?? "Could not load the questions");
      setQuestions(body.questions);
    } catch {
      setError(
        "Could not load the questions. Check your connection and try again.",
      );
    }
  }, [dayNumber]);

  /** A fresh try: clear the last one and draw the questions again. */
  function load() {
    setQuestions(null);
    setAnswers({});
    setAt(0);
    setResult(null);
    setError(null);
    void fetchQuestions();
  }

  // First draw on mount; state is set only once the request answers.
  useEffect(() => {
    let live = true;
    fetch(`/api/smart-topics/days/${dayNumber}/quiz`, { cache: "no-store" })
      .then(async (res) => {
        const body = (await res.json()) as {
          error?: string;
          questions?: QuizQuestion[];
        };
        if (!live) return;
        if (!res.ok || !body.questions)
          setError(body.error ?? "Could not load the questions");
        else setQuestions(body.questions);
      })
      .catch(() => {
        if (live)
          setError(
            "Could not load the questions. Check your connection and try again.",
          );
      });
    return () => {
      live = false;
    };
  }, [dayNumber]);

  // A second tap while the first is still being marked would count as a second try: one at a time.
  const sending = useRef(false);
  async function submit() {
    if (!questions || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      await beforeSubmit().catch(() => {});
      const payload = Object.fromEntries(
        questions.map((q) => [
          q.id,
          answers[q.id] ?? (q.kind === "blank" ? "" : null),
        ]),
      );
      const res = await fetch(`/api/smart-topics/days/${dayNumber}/check`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ answers: payload }),
      });
      if (!res.ok)
        return setError(
          ((await res.json().catch(() => ({}))) as { error?: string }).error ??
            "Something went wrong. Tap Check my answers again.",
        );
      const r = (await res.json()) as CheckResult;
      setResult(r);
      window.scrollTo({ top: 0, behavior: "smooth" });
      if (r.passed) onPassed();
    } catch {
      setError(
        "Could not reach the server. Check your connection and tap Check my answers again.",
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  if (error && !questions)
    return (
      <div className="rounded-2xl bg-red-50 p-5 text-sm text-red-700 ring-1 ring-red-200">
        <p role="alert">{error}</p>
        <button
          type="button"
          onClick={load}
          className="mt-2 font-bold underline"
        >
          Try again
        </button>
      </div>
    );
  if (!questions)
    return (
      <p className="flex items-center justify-center gap-3 rounded-2xl bg-white py-14 text-sm text-[#5f6178] ring-1 ring-[#E6E8F0]">
        <Loader2 className="size-5 animate-spin" aria-hidden /> Getting your
        questions…
      </p>
    );

  if (result) {
    const wrong = result.total - result.correct;
    return (
      <div className="space-y-4">
        <section
          className={cn(
            "relative overflow-hidden rounded-2xl p-5 text-white sm:p-6",
            result.passed ? "bg-[#14153b]" : "bg-[#3b4057]",
          )}
        >
          <div className="flex items-center gap-4">
            <span
              className={cn(
                "st-num flex size-20 shrink-0 flex-col items-center justify-center rounded-full ring-4",
                result.passed
                  ? "bg-[#f2b705] text-[#14153b] ring-[#f2b705]/30"
                  : "bg-white/10 text-white ring-white/15",
              )}
            >
              <span className="text-3xl leading-none font-black">
                {result.correct}
              </span>
              <span className="text-[11px] font-bold opacity-70">
                of {result.total}
              </span>
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold tracking-[0.16em] text-[#f2b705] uppercase">
                {result.passed ? "Day saved" : "Not yet"}
              </p>
              <p className="mt-0.5 text-xl leading-tight font-extrabold">
                {result.passed
                  ? result.justPassed
                    ? `+${result.pointsEarned} points`
                    : "Already saved"
                  : `You need ${result.passMark} right`}
              </p>
              {result.passed && result.justPassed && (
                <p className="st-num mt-1 text-xs text-white/70">
                  {PASS_POINTS} for the day + {RIGHT_POINTS}×{result.correct}{" "}
                  right{wrong > 0 ? ` − ${WRONG_PENALTY}×${wrong} wrong` : ""}
                  {result.speedBonus > 0 ? ` + ${result.speedBonus} speed` : ""}
                </p>
              )}
            </div>
            {result.medal && <MedalBadge medal={result.medal} size="lg" />}
          </div>
          {result.passed && (
            <div className="mt-4 flex flex-wrap gap-2">
              {result.studySeconds !== null && (
                <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/10 px-3 text-xs font-bold">
                  <Timer className="size-3.5" aria-hidden />{" "}
                  {formatStudyTime(result.studySeconds)}
                </span>
              )}
              <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/10 px-3 text-xs font-bold">
                <Flame
                  className={cn(
                    "size-3.5",
                    result.streak >= 5 && "fill-[#f2b705] text-[#e0533d]",
                  )}
                  aria-hidden
                />{" "}
                {result.streak} {result.streak === 1 ? "day" : "days"} in a row
              </span>
              {result.medal && (
                <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#f2b705] px-3 text-xs font-black text-[#14153b]">
                  {MEDAL_NAME[result.medal]} · #{result.fastestRank} quickest so
                  far
                </span>
              )}
            </div>
          )}
        </section>

        <ol className="space-y-2">
          {result.review.map((q, i) => (
            <ReviewRow key={i} q={q} i={i} />
          ))}
        </ol>

        {result.passed ? (
          <button type="button" onClick={onDone} className="st-start w-full">
            Done
          </button>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={load} className="st-start w-full">
              <RotateCcw className="size-4" aria-hidden /> Try again
            </button>
            <button
              type="button"
              onClick={onBackToNotes}
              className="inline-flex h-[3.25rem] items-center justify-center gap-1.5 rounded-full text-sm font-bold ring-1 ring-[#E6E8F0] hover:bg-[#F7F8FB]"
            >
              <ChevronLeft className="size-4" aria-hidden /> Back to the notes
            </button>
          </div>
        )}
      </div>
    );
  }

  const total = questions.length;
  const q = questions[at];
  const last = at === total - 1;
  const filled = (x: QuizQuestion) =>
    x.kind === "blank"
      ? String(answers[x.id] ?? "").trim().length > 0
      : answers[x.id] !== undefined;
  const answered = questions.filter(filled).length;
  const firstEmpty = questions.findIndex((x) => !filled(x));
  /** Next question; on the last one, mark them all, or go to the first one still empty. */
  const next = () => {
    if (busy) return;
    if (!last) return setAt(at + 1);
    if (firstEmpty < 0) return void submit();
    setAt(firstEmpty);
  };
  // Tapping a button while typing must not take the focus off the answer box first: on a phone that closes the
  // keyboard, the page jumps, and the tap lands on nothing (so it took two or three taps to go on).
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();

  return (
    <section className="relative overflow-hidden rounded-2xl bg-white ring-1 ring-[#E6E8F0]">
      <header className="flex items-center gap-3 border-b border-[#EEF0F5] px-4 py-3 sm:px-5">
        <span className="shrink-0 text-[11px] font-black tracking-[0.12em] text-[#5B6BC0] uppercase">
          <span className="st-num">{at + 1}</span> of{" "}
          <span className="st-num">{total}</span>
        </span>
        <div
          className="ml-auto flex items-center"
          role="tablist"
          aria-label="Questions"
        >
          {questions.map((x, i) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={i === at}
              aria-label={`Question ${i + 1}${filled(x) ? ", answered" : ""}`}
              onMouseDown={keepFocus}
              onClick={() => !busy && setAt(i)}
              className="flex h-9 items-center px-1"
            >
              <span
                className={cn(
                  "block h-2.5 rounded-full transition-all",
                  i === at
                    ? "w-6 bg-[#14153b]"
                    : filled(x)
                      ? "w-2.5 bg-[#5B6BC0]"
                      : "w-2.5 bg-[#E6E8F0]",
                )}
              />
            </button>
          ))}
        </div>
      </header>

      <div
        key={q.id}
        className="animate-in fade-in slide-in-from-right-4 px-4 py-5 duration-300 sm:px-6 sm:py-8"
      >
        {q.kind === "blank" ? (
          <BlankSentence
            text={q.text}
            value={String(answers[q.id] ?? "")}
            onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))}
            onEnter={next}
            enterHint={last ? "done" : "next"}
            disabled={busy}
          />
        ) : (
          <>
            <p className="text-lg leading-snug font-bold">{q.text}</p>
            <div className="mt-4 space-y-2" role="radiogroup">
              {q.options.map((o, oi) => {
                const chosen = answers[q.id] === oi;
                return (
                  <button
                    key={oi}
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    onClick={() => setAnswers((a) => ({ ...a, [q.id]: oi }))}
                    className={cn(
                      "flex min-h-12 w-full items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-sm",
                      chosen
                        ? "border-[#5B6BC0] bg-[#EEF0F8]"
                        : "border-[#E6E8F0] hover:border-[#5B6BC0]/50",
                    )}
                  >
                    <span
                      className={cn(
                        "st-num flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                        chosen ? "bg-[#5B6BC0] text-white" : "bg-[#F7F8FB]",
                      )}
                    >
                      {LETTERS[oi]}
                    </span>
                    {o}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      <footer className="flex items-center gap-2 border-t border-[#EEF0F5] p-3 sm:p-4">
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => setAt(Math.max(0, at - 1))}
          disabled={at === 0 || busy}
          aria-label="Previous question"
          className="flex size-12 shrink-0 items-center justify-center rounded-full ring-1 ring-[#E6E8F0] hover:bg-[#F7F8FB] disabled:opacity-30"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        {last && firstEmpty < 0 ? (
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={() => void submit()}
            disabled={busy}
            aria-busy={busy}
            className="st-start flex-1 disabled:!shadow-none disabled:[animation:none]"
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Check className="size-4" strokeWidth={3} aria-hidden />
            )}
            {busy ? "Checking…" : "Check my answers"}
          </button>
        ) : last ? (
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={next}
            className="inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-1 rounded-full bg-[#14153b] px-3 text-sm font-bold text-white hover:bg-[#25275e]"
          >
            <span className="truncate">
              {answered} of {total} answered · go to {firstEmpty + 1}
            </span>
            <ArrowRight className="size-4 shrink-0" aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={next}
            className="inline-flex h-12 flex-1 items-center justify-center gap-1 rounded-full bg-[#14153b] text-sm font-bold text-white hover:bg-[#25275e]"
          >
            Next <ArrowRight className="size-4" aria-hidden />
          </button>
        )}
      </footer>
      {error && (
        <p role="alert" className="px-4 pb-3 text-center text-sm text-red-700">
          {error}
        </p>
      )}
      {busy && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white/85 backdrop-blur-[2px]"
          role="status"
        >
          <Loader2 className="size-8 animate-spin text-[#5B6BC0]" aria-hidden />
          <p className="text-sm font-bold text-[#14153b]">
            Checking your answers…
          </p>
        </div>
      )}
    </section>
  );
}

/** For the director: the question bank with its answers, as a student would meet the sentences. */
function BankPreview({
  bank,
  editHref,
}: {
  bank: BankQuestion[];
  editHref?: string;
}) {
  const [drawn, setDrawn] = useState(() => pickQuiz(bank));
  return (
    <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-[#E6E8F0]">
      <header className="flex items-center gap-3 border-b border-[#EEF0F5] px-4 py-3">
        <span className="text-[11px] font-black tracking-[0.12em] text-[#5B6BC0] uppercase">
          Preview · nothing is saved
        </span>
        <button
          type="button"
          onClick={() => setDrawn(pickQuiz(bank))}
          className="ml-auto inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-bold ring-1 ring-[#E6E8F0] hover:bg-[#F7F8FB]"
        >
          <RotateCcw className="size-3.5" aria-hidden /> New draw
        </button>
      </header>
      {drawn.length === 0 ? (
        <p className="p-5 text-sm text-[#5f6178]">
          No questions yet. Read the notes with the AI on Configure.
        </p>
      ) : (
        <ol className="space-y-2 p-3 sm:p-4">
          {drawn.map((q, i) => (
            <ReviewRow
              key={i}
              i={i}
              q={{
                kind: q.answer ? "blank" : "choice",
                text: q.text,
                given: null,
                right: true,
                answer: q.answer ?? q.options[q.correctIndex] ?? "",
                options: q.options,
                correctIndex: q.correctIndex,
                explanation: q.explanation,
              }}
            />
          ))}
        </ol>
      )}
      {editHref && (
        <div className="border-t border-[#EEF0F5] p-3">
          <Link
            href={editHref}
            className="pill-btn pill-btn-yellow w-full justify-center"
          >
            <PencilLine className="size-4" aria-hidden /> Edit on Configure
          </Link>
        </div>
      )}
    </section>
  );
}

/**
 * One day in three steps: READ the notes (one page at a time, with your name on them), tick off the KEY FACTS
 * one by one, then the QUICK CHECK: five sentences with a blank to fill in. Three right saves the day. A clock
 * runs the whole time the day is on screen (shown small once you leave the notes) and stops at the save; the
 * three quickest in the batch win gold, silver and bronze.
 */
export function DayStudy(props: {
  dayNumber: number;
  files: ViewerFile[];
  watermark: string;
  keyFacts: string[];
  typedNotes: React.ReactNode;
  myNotes: React.ReactNode;
  quizSize: number;
  passMark: number;
  isRead: boolean;
  checkPassed: boolean;
  /** Active seconds already on the clock (so it resumes), or the saved time once the day is saved. */
  initialSeconds: number;
  backHref: string;
  fastest: FastPerson[];
  /** The student already ticked off every key fact. */
  factsAcknowledged: boolean;
  /** Once the day is saved: how it went. */
  saved?: {
    score: number;
    total: number;
    points: number | null;
    medal: Medal | null;
  } | null;
  /** Once the day is saved: the questions as the student answered them, with the right answers. */
  savedReview?: ReviewItem[] | null;
  /** A director looks the day over: no clock, nothing is saved, and the question bank shows its answers. */
  director?: boolean;
  review?: BankQuestion[];
  editHref?: string;
}) {
  const { dayNumber, files, keyFacts, director } = props;
  const router = useRouter();
  const savedOnLoad = props.checkPassed || props.isRead;
  const [saved, setSaved] = useState(savedOnLoad);
  const [step, setStepState] = useState<Step>("read");
  // Steps stay on the page once opened (only hidden), so going back to the notes keeps the answers typed so far.
  const [visited, setVisited] = useState<Record<Step, boolean>>({
    read: true,
    facts: false,
    quiz: false,
  });
  const setStep = (s: Step) => {
    setStepState(s);
    setVisited((v) => (v[s] ? v : { ...v, [s]: true }));
  };
  const [reachedEnd, setReachedEnd] = useState(
    files.length === 0 || saved || Boolean(director) || props.factsAcknowledged,
  );
  const [acked, setAcked] = useState<boolean[]>(() =>
    keyFacts.map(() => props.factsAcknowledged || saved),
  );
  const [factsDone, setFactsDone] = useState(
    props.factsAcknowledged || saved || keyFacts.length === 0,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timed = !director && !saved;
  const { seconds, paused, flush } = useStudyClock({
    dayNumber,
    enabled: timed,
    initialSeconds: props.initialSeconds,
  });

  useEffect(() => {
    if (!director && !props.checkPassed && !props.isRead)
      void fetch(`/api/smart-topics/days/${dayNumber}/open`, {
        method: "POST",
      }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayNumber]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  const hasQuiz = props.quizSize > 0 || Boolean(director);
  const done: Record<Step, boolean> = {
    read: reachedEnd && step !== "read",
    facts: factsDone,
    quiz: saved,
  };
  const canGo = (s: Step) =>
    director ||
    saved ||
    s === "read" ||
    (s === "facts" && (reachedEnd || factsDone)) ||
    (s === "quiz" && factsDone && hasQuiz);
  /** Facts already ticked: the notes lead straight to the quick check. */
  const straightToQuiz = factsDone && hasQuiz && !saved && !director;

  /** A day with no questions: ticking the facts (or reading) saves it. */
  async function saveWithoutQuiz() {
    setBusy(true);
    setError(null);
    await flush();
    const res = await fetch(`/api/smart-topics/days/${dayNumber}/read`, {
      method: "POST",
    });
    setBusy(false);
    if (!res.ok)
      return setError(
        ((await res.json().catch(() => ({}))) as { error?: string }).error ??
          "Something went wrong",
      );
    setSaved(true);
    router.push(props.backHref);
    router.refresh();
  }

  async function finishFacts() {
    if (director) return setStep("quiz");
    if (!hasQuiz) return saveWithoutQuiz();
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/smart-topics/days/${dayNumber}/facts`, {
      method: "POST",
    });
    setBusy(false);
    if (!res.ok)
      return setError(
        ((await res.json().catch(() => ({}))) as { error?: string }).error ??
          "Something went wrong",
      );
    setFactsDone(true);
    setStep("quiz");
  }

  function leaveNotes() {
    void flush();
    if (straightToQuiz) return setStep("quiz");
    if (keyFacts.length > 0) return setStep("facts");
    if (hasQuiz) return setStep("quiz");
    void saveWithoutQuiz();
  }

  const timer = director ? null : step !== "read" || saved ? (
    <MiniTimer
      seconds={saved && props.saved ? props.initialSeconds : seconds}
      paused={paused}
      stopped={saved}
    />
  ) : null;

  return (
    <div className="space-y-4 pb-28 sm:space-y-5">
      {saved && props.saved && (
        <div className="flex items-center gap-3 rounded-2xl bg-[#EEF0F8] px-4 py-3 ring-1 ring-[#C9D0EE]">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#5B6BC0] text-white">
            <Check className="size-5" strokeWidth={3} aria-hidden />
          </span>
          <p className="min-w-0 flex-1 text-sm font-bold text-[#3c4a9e]">
            Saved · {props.saved.score} of {props.saved.total} right
            {props.saved.points !== null
              ? ` · ${props.saved.points} points`
              : ""}
          </p>
          {props.saved.medal && (
            <MedalBadge medal={props.saved.medal} size="md" />
          )}
        </div>
      )}

      <StepRail
        step={step}
        done={done}
        canGo={canGo}
        onGo={setStep}
        timer={timer}
      />

      <div hidden={step !== "read"} className="space-y-4 sm:space-y-5">
        <Quickest people={props.fastest} />
        {files.length > 0 ? (
          <NotesViewer
            files={files}
            name={props.watermark}
            onReachedEnd={() => setReachedEnd(true)}
          />
        ) : (
          <p className="rounded-2xl bg-white p-6 text-sm text-[#5f6178] ring-1 ring-[#E6E8F0]">
            The handwritten notes for this day are not uploaded yet.
          </p>
        )}
        {props.typedNotes}
        {props.myNotes}

        <div className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-10">
          <div className="flex items-center gap-3 rounded-2xl bg-white/95 px-3 py-2.5 shadow-[0_12px_30px_-14px_rgba(20,21,59,0.45)] ring-1 ring-[#E6E8F0] backdrop-blur sm:px-4">
            {director ? (
              <span className="min-w-0 flex-1 truncate text-xs font-semibold text-[#5f6178]">
                Preview: students see a clock here
              </span>
            ) : saved ? (
              <span className="flex min-w-0 flex-1 items-center gap-2 text-sm font-bold text-[#3c4a9e]">
                <Check className="size-5 shrink-0" aria-hidden />
                <span className="truncate">
                  Saved
                  {props.initialSeconds > 0
                    ? ` · ${formatStudyTime(props.initialSeconds)}`
                    : ""}
                </span>
              </span>
            ) : (
              <span
                className="flex min-w-0 flex-1 items-center gap-2.5"
                aria-live="off"
              >
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-full",
                    paused
                      ? "bg-amber-50 text-amber-700"
                      : "bg-[#14153b] text-[#f2b705]",
                  )}
                >
                  {paused ? (
                    <PauseCircle className="size-5" aria-hidden />
                  ) : (
                    <Timer className="size-5" aria-hidden />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="st-num block text-xl leading-none font-black">
                    {clock(seconds)}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-[#5f6178]">
                    {paused
                      ? "Paused · come back to continue"
                      : straightToQuiz
                        ? "Key facts done · on to the quiz"
                        : reachedEnd
                          ? keyFacts.length > 0
                            ? "Ready for the key facts"
                            : "Ready for the quick check"
                          : "Read to the last page"}
                  </span>
                </span>
              </span>
            )}
            {saved && !director ? (
              <Link
                href={props.backHref}
                className="st-start !h-11 !px-5 !text-sm"
              >
                Back
              </Link>
            ) : (
              <button
                type="button"
                onClick={leaveNotes}
                disabled={!reachedEnd || busy}
                className="st-start !h-11 shrink-0 !px-4 !text-sm disabled:opacity-40 disabled:!shadow-none disabled:[animation:none] sm:!px-5"
              >
                {straightToQuiz || (keyFacts.length === 0 && hasQuiz) ? (
                  <>
                    <span className="hidden sm:inline">Next:</span> Quick check
                  </>
                ) : keyFacts.length > 0 ? (
                  <>
                    <span className="hidden sm:inline">Next:</span> Key facts
                  </>
                ) : (
                  "Save day"
                )}
                <ArrowRight className="size-4" aria-hidden />
              </button>
            )}
          </div>
          {error && (
            <p role="alert" className="mt-2 text-center text-sm text-red-700">
              {error}
            </p>
          )}
        </div>
      </div>

      {visited.facts && (
        <div hidden={step !== "facts"}>
          <FactsStep
            facts={keyFacts}
            acked={acked}
            onAck={(i) =>
              setAcked((a) => a.map((v, k) => (k === i ? true : v)))
            }
            onContinue={
              saved || (factsDone && hasQuiz)
                ? () => setStep("quiz")
                : finishFacts
            }
            busy={busy}
            finalLabel={
              director || saved
                ? "See the quick check"
                : factsDone && hasQuiz
                  ? "Go to the quick check"
                  : hasQuiz
                    ? "Start the quick check"
                    : "Save day"
            }
            error={error}
          />
        </div>
      )}

      {visited.quiz && (
        <div hidden={step !== "quiz"}>
          {director ? (
            <BankPreview bank={props.review ?? []} editHref={props.editHref} />
          ) : savedOnLoad ? (
            <div className="space-y-3">
              <div className="rounded-2xl bg-white p-5 text-center ring-1 ring-[#E6E8F0]">
                <p className="text-lg font-extrabold">This day is saved</p>
                <p className="mt-1 text-sm text-[#5f6178]">
                  {props.saved ? (
                    <>
                      You scored{" "}
                      <b className="st-num text-[#14153b]">
                        {props.saved.score}/{props.saved.total}
                      </b>
                      .{" "}
                    </>
                  ) : null}
                  {props.savedReview?.length
                    ? "Your answers are below, with the right ones."
                    : "The score that saved it stays. Go over the notes and facts any time."}
                </p>
              </div>
              {props.savedReview && props.savedReview.length > 0 && (
                <ol className="space-y-2">
                  {props.savedReview.map((q, i) => (
                    <ReviewRow key={i} q={q} i={i} />
                  ))}
                </ol>
              )}
              <Link
                href={props.backHref}
                className="st-start flex w-full !h-11 justify-center !text-sm"
              >
                Back to Smart Topics
              </Link>
            </div>
          ) : (
            <QuizStep
              dayNumber={dayNumber}
              beforeSubmit={() => flush()}
              onPassed={() => setSaved(true)}
              onDone={() => {
                router.push(props.backHref);
                router.refresh();
              }}
              onBackToNotes={() => setStep("read")}
            />
          )}
        </div>
      )}
    </div>
  );
}
