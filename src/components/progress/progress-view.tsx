import Link from 'next/link'
import { ArrowRight, Books, CalendarCheck, ChartBar, CheckSquareOffset, Exam, Target, Timer } from '@phosphor-icons/react/dist/ssr'
import { BAND } from '@/components/smart-topics/my-analysis'
import { GROUP_LOOK } from '@/components/subjects/look'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'
import { formatStudyTime } from '@/modules/mentorship/domain/gamification'
import type { ProgressData } from '@/modules/progress/application/student-progress'
import { BarRow, ChartPlaceholder, DayStrip, EmptyNote, MoreLink, Panel, PanelHead, ScoreBars, ScoreRing, SplitRing, StatTile, TrendChip } from './progress-ui'

const BLUE_HEX = '#5B6BC0'

const examName = (kind: string) => (kind === 'mega' ? 'Mega exam' : kind === 'final' ? 'Final exam' : 'Exam')
const pctText = (v: number | null | undefined) => (v == null ? '–' : `${Math.round(v)}%`)

/**
 * The body of My progress, below the header and tabs: the overall reading with its four figures and
 * the last fortnight; the weekly exam chart beside the tasks ring; then Smart Topics exams and subject
 * quizzes side by side. Everything stacks into one column on a phone.
 */
export function ProgressView({ enrolled, readCount, analysis, examScores, tasksDone, tasksMissed, quizzed }: ProgressData) {
  const smartExams = (analysis?.exams ?? []).filter((e) => e.pct !== null)
  const examTrend = examScores.length >= 2 ? examScores[examScores.length - 1].pct - examScores[examScores.length - 2].pct : null
  const band = analysis?.band ? { ...BAND[analysis.band], ...(analysis.band === 'on-track' ? { colour: BLUE_HEX } : {}) } : null
  const days = enrolled ? (readCount ?? 0) : null

  return (
    <div className="space-y-5">
      {/* Overall: the ring, what it means, the four figures and the last fortnight */}
      <Panel i={0} className="overflow-hidden p-0 sm:p-0">
        <div className="flex flex-col gap-6 p-5 sm:p-6 lg:flex-row lg:items-center">
          <div className="flex items-center gap-5 lg:w-[22rem] lg:shrink-0">
            <ScoreRing value={analysis?.score ?? null} colour={BLUE_HEX} />
            <div className="min-w-0">
              <p className="text-[11px] font-bold tracking-[0.14em] text-[#3c4a9e] uppercase">Overall</p>
              {band ? (
                <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-extrabold" style={{ background: `${band.colour}1a`, color: band.colour }}>
                  <span className="size-2 rounded-full" style={{ background: band.colour }} aria-hidden />
                  {band.label}
                </span>
              ) : (
                <p className="mt-1 text-[15px] font-extrabold">Not started yet</p>
              )}
              <p className="mt-2 text-[13px] leading-snug text-[#5f6178]">{band ? band.note : enrolled ? 'Your reading appears from day 1 of Smart Topics.' : 'Join a Smart Topics programme to see your reading here.'}</p>
            </div>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-4">
            <StatTile icon={CalendarCheck} label="Days done" value={days === null ? '–' : `${days}/${PROGRAMME_DAYS}`} pct={days === null ? null : (days / PROGRAMME_DAYS) * 100} tint="bg-[#EEF0F8] text-[#3c4a9e]" />
            <StatTile icon={Target} label="Attendance" value={pctText(analysis?.attendancePct)} pct={analysis?.attendancePct ?? null} tint="bg-[#14153b] text-[#f2b705]" />
            <StatTile icon={CheckSquareOffset} label="Quick checks" value={pctText(analysis?.quickCheckPct)} pct={analysis?.quickCheckPct ?? null} tint="bg-[#E2F4EC] text-[#16825d]" />
            <StatTile icon={Timer} label="Avg. time a day" value={analysis?.avgStudySeconds != null ? formatStudyTime(analysis.avgStudySeconds) : '–'} tint="bg-[#FFF2D4] text-[#a86a00]" />
          </div>
        </div>
        {analysis && analysis.recent.length > 0 && (
          <div className="border-t border-[#EEF0F5] bg-[#FBFCFE] px-5 py-4 sm:px-6">
            <DayStrip recent={analysis.recent} />
          </div>
        )}
      </Panel>

      {/* Weekly exams + weekly tasks */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Panel i={1} className="lg:col-span-2">
          <PanelHead title="Weekly exam scores" sub={examScores.length ? `Your last ${examScores.length} weekly ${examScores.length === 1 ? 'exam' : 'exams'}` : 'One bar for every weekly exam'} right={<TrendChip value={examTrend} />} />
          {examScores.length === 0 ? <ChartPlaceholder icon={ChartBar} title="No exam scores yet" sub="Your weekly exam scores show here after your first exam." /> : <ScoreBars scores={examScores} />}
        </Panel>

        <Panel i={2}>
          <PanelHead title="Weekly tasks" sub="Every week since you joined" />
          <div className="flex items-center gap-5">
            <SplitRing done={tasksDone} missed={tasksMissed} />
            <ul className="flex-1 space-y-2">
              <li className="flex items-center justify-between rounded-xl bg-[#EEF0F8] px-3 py-2.5">
                <span className="flex items-center gap-2 text-[13px] font-bold text-[#3c4a9e]">
                  <span className="size-2.5 rounded-full bg-[#5B6BC0]" aria-hidden /> Done
                </span>
                <b className="text-lg leading-none tabular-nums">{tasksDone}</b>
              </li>
              <li className="flex items-center justify-between rounded-xl bg-[#FDF0F2] px-3 py-2.5">
                <span className="flex items-center gap-2 text-[13px] font-bold text-[#b3263a]">
                  <span className="size-2.5 rounded-full bg-[#E88A9A]" aria-hidden /> Missed
                </span>
                <b className="text-lg leading-none tabular-nums">{tasksMissed}</b>
              </li>
            </ul>
          </div>
          <MoreLink href="/tasks">Open Tasks</MoreLink>
        </Panel>
      </div>

      {/* Smart Topics exams + subject quizzes */}
      <div className="grid gap-5 md:grid-cols-2">
        <Panel i={3}>
          <PanelHead title="Smart Topics exams" sub="The exams in your 90-day programme" right={<TrendChip value={analysis?.examTrend ?? null} />} />
          {smartExams.length === 0 ? (
            <div className="flex justify-center py-2">
              <EmptyNote icon={Exam} title="No exams taken yet" sub="The first one opens after day 5." />
            </div>
          ) : (
            <div className="-mx-3">
              {smartExams.slice(-6).map((e) => (
                <BarRow key={e.dayNumber} dot={e.kind === 'mega' || e.kind === 'final' ? 'bg-[#f2b705]' : 'bg-[#5B6BC0]'} name={`${examName(e.kind)} · after day ${e.dayNumber}`} pct={Math.round(e.pct ?? 0)} />
              ))}
            </div>
          )}
          <MoreLink href="/smart-topics">Open Smart Topics</MoreLink>
        </Panel>

        <Panel i={4}>
          <PanelHead title="Subject quizzes" sub={quizzed.length ? `Average of your best scores · ${quizzed.length} ${quizzed.length === 1 ? 'subject' : 'subjects'}` : 'Your best scores, by subject'} />
          {quizzed.length === 0 ? (
            <div className="flex justify-center py-2">
              <EmptyNote
                icon={Books}
                title="No quizzes taken yet"
                sub="Take a quiz in Subjects to see your scores here."
                action={
                  <Link href="/subjects" className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#5B6BC0] px-4 text-[13px] font-bold text-white transition hover:bg-[#3c4a9e]">
                    Open Subjects <ArrowRight className="size-3.5" weight="bold" aria-hidden />
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="-mx-3">
              {quizzed.map((s) => (
                <BarRow key={s.key} href={`/subjects/${s.key}?tab=quizzes`} dot={GROUP_LOOK[s.group].solid} name={s.name} meta={`${s.taken}/${s.quizzes} taken`} pct={s.bestAvg ?? 0} />
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}
