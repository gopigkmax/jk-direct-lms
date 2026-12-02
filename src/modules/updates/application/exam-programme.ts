import { PROGRAMME_RECHECK_MS, PROGRAMME_SOURCE, PROGRAMME_SOURCE_ID, examDays, parseProgramme, pickProgrammes, programmeLinks, type PdfLine, type ProgrammeLink } from '../domain/exam-programme'
import type { GatherRepository } from './gather'
import type { UpdatesRepository } from './use-cases'

/** Reads Kerala PSC's site. Throws `FeedFetchError` (from ./gather) with a message safe to show staff. */
export interface ProgrammeReader {
  /** The listing pages' HTML, newest first. */
  listing(): Promise<string[]>
  /** A programme PDF's text lines with their positions. */
  lines(url: string): Promise<PdfLine[]>
}

export interface ProgrammeDeps {
  /** For the "checked recently?" claim, shared with the news feeds. */
  gather: Pick<GatherRepository, 'claimSource' | 'finishSource'>
  updates: Pick<UpdatesRepository, 'replaceSourcedExamDates'>
  reader: ProgrammeReader
}

const lastDayOf = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`
}

/**
 * Fill the exam calendar from Kerala PSC's finalised examination programmes, this month on.
 * Each month read replaces that month's earlier import (a changed or modified programme wins);
 * a month whose PDF could not be read keeps what it had. Staff's own dates are never touched.
 * Returns how many exam days were saved, or null when it was checked recently.
 */
export async function syncExamProgramme(deps: ProgrammeDeps, today: string, now: Date, { force = false } = {}): Promise<{ days: number; error: string | null } | null> {
  if (!(await deps.gather.claimSource(PROGRAMME_SOURCE_ID, now, force ? 60_000 : PROGRAMME_RECHECK_MS))) return null
  let saved = 0
  let error: string | null = null
  try {
    const links: ProgrammeLink[] = pickProgrammes((await deps.reader.listing()).flatMap((html) => programmeLinks(html)), today.slice(0, 7))
    if (!links.length) error = 'No finalised examination programme found on the Kerala PSC site'
    for (const link of links) {
      try {
        const lines = await deps.reader.lines(link.url)
        const days = examDays(parseProgramme(lines), today)
        // A month that reads as empty is more likely a changed layout than a month without exams — keep what we had.
        if (!days.length) {
          console.warn(`[exam-programme] ${link.month}: no exams read from ${lines.length} text lines`)
          error = `Could not read the ${link.month} programme`
          continue
        }
        const from = today > `${link.month}-01` ? today : `${link.month}-01`
        await deps.updates.replaceSourcedExamDates(PROGRAMME_SOURCE, from, lastDayOf(link.month), days)
        saved += days.length
      } catch (err) {
        console.error(`[exam-programme] ${link.month}`, err)
        error = `Could not read the ${link.month} programme`
      }
    }
  } catch (err) {
    console.error('[exam-programme]', err)
    error = 'Could not reach the Kerala PSC site — will try again'
  }
  await deps.gather.finishSource(PROGRAMME_SOURCE_ID, { found: saved, error })
  return { days: saved, error }
}
