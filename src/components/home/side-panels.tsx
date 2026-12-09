import {
  Books,
  CalendarDots,
  Crown,
  Exam,
  FilePdf,
  HandWaving,
  Notebook,
  PencilLine,
  SquaresFour,
} from "@phosphor-icons/react/dist/ssr";
import { cn } from "@/lib/utils";
import { card } from "./home-blocks";

/* Home's extra boxes (src/app/(dashboard)/dashboard/page.tsx): the exam calendar full width under
   the columns; who needs a nudge (left); the 90 days or the top performers, then the Library (right). */

const SHELVES = [
  {
    label: "Subject notes",
    icon: Notebook,
    tone: "bg-[#EEF0F8] text-[#3c4a9e]",
  },
  { label: "Previous papers", icon: Exam, tone: "bg-[#FDECEE] text-[#c2412d]" },
  {
    label: "Study materials",
    icon: FilePdf,
    tone: "bg-[#FFF2D4] text-[#a86a00]",
  },
  {
    label: "Practice sets",
    icon: PencilLine,
    tone: "bg-[#E2F4EC] text-[#0f5a40]",
  },
] as const;

/**
 * The Library: subject materials in one place. Not built yet: a navy shelf with what it will hold
 * and a "Coming soon" tag. When it is built, link each shelf to its page.
 */
export function LibraryTeaser() {
  return (
    <section className="overflow-hidden rounded-2xl bg-[#14153b] bg-[radial-gradient(90%_80%_at_100%_0%,rgba(242,183,5,0.22),transparent_60%),radial-gradient(80%_80%_at_0%_100%,rgba(91,107,192,0.45),transparent_60%)] p-4 text-white shadow-[0_18px_36px_-20px_rgba(20,21,59,0.7)]">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-white/10 text-[#f2b705]">
            <Books weight="duotone" className="size-[18px]" />
          </span>
          <h2 className="text-base font-extrabold tracking-tight">Library</h2>
        </div>
        <span className="rounded-full bg-[#f2b705] px-2.5 py-0.5 text-[10.5px] font-extrabold tracking-wide text-[#14153b] uppercase">
          Coming soon
        </span>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-2.5">
        {SHELVES.map((s) => (
          <li
            key={s.label}
            className="flex flex-col gap-2.5 rounded-xl bg-white/[0.07] p-3"
          >
            <span
              className={cn(
                "flex size-9 items-center justify-center rounded-lg",
                s.tone,
              )}
            >
              <s.icon weight="duotone" className="size-5" />
            </span>
            <span className="text-[13px] leading-tight font-bold">
              {s.label}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Head({
  icon: Icon,
  title,
  tone,
}: {
  icon: typeof Crown;
  title: string;
  tone: string;
}) {
  return (
    <div className="mb-3.5 flex items-center gap-2.5">
      <span
        className={cn(
          "flex size-8 items-center justify-center rounded-lg",
          tone,
        )}
      >
        <Icon weight="duotone" className="size-[18px]" />
      </span>
      <h2 className="text-base font-extrabold tracking-tight">{title}</h2>
    </div>
  );
}

export interface CalendarExam {
  id: string;
  title: string;
  place: string | null;
  /** "DEC" */
  month: string;
  /** "9" */
  day: string;
  daysLeft: number;
}

/** The PSC exams after the next one: a date tile, the exam, and how far off it is. */
export function ExamCalendar({ exams }: { exams: CalendarExam[] }) {
  return (
    <section className={cn(card, "p-4")}>
      <Head
        icon={CalendarDots}
        title="Exam calendar"
        tone="bg-[#FDECEE] text-[#c2412d]"
      />
      <ol className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {exams.map((e) => (
          <li
            key={e.id}
            className="flex items-center gap-3 rounded-xl bg-[#F6F7FB] p-2.5"
          >
            <span className="w-11 shrink-0 overflow-hidden rounded-lg bg-white text-center shadow-[0_4px_10px_-6px_rgba(20,21,59,0.4)]">
              <span className="block bg-[#e0533d] py-0.5 text-[9px] font-extrabold tracking-[0.1em] text-white">
                {e.month}
              </span>
              <span className="block py-1 text-lg leading-none font-extrabold text-[#14153b]">
                {e.day}
              </span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-[13.5px] leading-snug font-bold">
                {e.title}
              </span>
              {e.place && (
                <span className="block truncate text-xs text-muted-foreground">
                  {e.place}
                </span>
              )}
            </span>
            <span className="shrink-0 rounded-full bg-[#EEF0F8] px-2 py-0.5 text-[11px] font-bold text-[#3c4a9e]">
              {e.daysLeft === 0 ? "Today" : `${e.daysLeft}d`}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

type DayState = "locked" | "today" | "read" | "behind";

const CELL: Record<DayState, string> = {
  read: "bg-[#5B6BC0]",
  behind: "bg-[#E88A9A]",
  today: "bg-[#f2b705] ring-2 ring-[#f2b705]/40 ring-offset-1",
  locked: "bg-[#E6E8F1]",
};

/** A student's whole programme at a glance: one square a day, coloured by how it went. */
export function NinetyDays({
  days,
}: {
  days: { dayNumber: number; state: DayState }[];
}) {
  const done = days.filter((d) => d.state === "read").length;
  const missed = days.filter((d) => d.state === "behind").length;
  return (
    <section className={cn(card, "p-4")}>
      <div className="flex items-start justify-between gap-3">
        <Head
          icon={SquaresFour}
          title={`Your ${days.length} days`}
          tone="bg-[#EEF0F8] text-[#3c4a9e]"
        />
        <p className="text-right text-xs font-semibold text-muted-foreground">
          <span className="text-lg font-extrabold text-[#14153b]">{done}</span>{" "}
          done
        </p>
      </div>
      <ol
        className="grid grid-cols-[repeat(15,minmax(0,1fr))] gap-1"
        aria-label={`${done} days done, ${missed} missed`}
      >
        {days.map((d) => (
          <li
            key={d.dayNumber}
            title={`Day ${d.dayNumber}`}
            className={cn("aspect-square rounded-[3px]", CELL[d.state])}
          />
        ))}
      </ol>
      <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-[#5B6BC0]" />
          Done
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-[#E88A9A]" />
          Missed
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-[#f2b705]" />
          Today
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-[#E6E8F1]" />
          Coming
        </li>
      </ul>
    </section>
  );
}

export interface RankedStudent {
  id: string;
  name: string;
  /** The 0–100 reading from the analysis. */
  score: number;
  attendancePct: number | null;
  missed: number;
}

const MEDAL = [
  "bg-[#f2b705] text-[#14153b]",
  "bg-[#C9D0EE] text-[#14153b]",
  "bg-[#E8B98A] text-[#14153b]",
];

/** For staff: the five strongest students by their Smart Topics score. */
export function TopPerformers({ students }: { students: RankedStudent[] }) {
  if (students.length === 0) return null;
  const top = [...students]
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, 5);
  return (
    <section className={cn(card, "p-4")}>
      <Head
        icon={Crown}
        title="Top performers"
        tone="bg-[#FFF2D4] text-[#a86a00]"
      />
      <ol className="space-y-2">
        {top.map((s, i) => (
          <li key={s.id} className="flex items-center gap-3">
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold",
                MEDAL[i] ?? "bg-[#EEF0F8] text-[#3c4a9e]",
              )}
            >
              {i + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold">{s.name}</span>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[#EEF0F5]">
                <span
                  className="block h-full rounded-full bg-[#5B6BC0]"
                  style={{ width: `${s.score}%` }}
                />
              </span>
            </span>
            <span className="w-9 shrink-0 text-right text-sm font-extrabold tabular-nums">
              {s.score}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** For staff: up to four students who have missed the most days. */
export function NeedsNudge({ students }: { students: RankedStudent[] }) {
  const nudge = students
    .filter((s) => s.missed > 0)
    .sort((a, b) => b.missed - a.missed || a.name.localeCompare(b.name))
    .slice(0, 4);
  if (nudge.length === 0) return null;
  return (
    <section className={cn(card, "p-4")}>
      <Head
        icon={HandWaving}
        title="Needs a nudge"
        tone="bg-[#FDECEE] text-[#b3263a]"
      />
      <ul className="space-y-2">
        {nudge.map((s) => (
          <li
            key={s.id}
            className="flex items-center justify-between gap-3 rounded-xl bg-[#FDF5F6] px-3 py-2"
          >
            <span className="min-w-0 truncate text-sm font-bold">{s.name}</span>
            <span className="shrink-0 text-xs font-bold text-[#b3263a]">
              {s.missed} {s.missed === 1 ? "day" : "days"} missed
              {s.attendancePct !== null && (
                <span className="ml-1.5 font-semibold text-muted-foreground">
                  · {Math.round(s.attendancePct)}%
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
