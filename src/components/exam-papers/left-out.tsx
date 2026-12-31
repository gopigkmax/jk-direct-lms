import type { LeftOut, LeftOutReason } from '@/modules/exam-papers/domain/paper-reading'

const REASON: Record<LeftOutReason, string> = {
  no_answer: 'no sure answer found',
  incomplete: 'the four choices could not be read',
  repeat: 'the same question is already in this paper',
  in_exam: 'already added before',
  no_room: 'there is no room for more',
  not_read: 'could not be read',
  page_unread: 'could not be read, or only partly',
}

/** What a reading could not add, by number, so nothing goes missing without a word. */
export function LeftOutList({ leftOut }: { leftOut: LeftOut[] }) {
  if (leftOut.length === 0) return null
  const pages = leftOut.filter((q) => q.reason === 'page_unread')
  const questions = leftOut.filter((q) => q.reason !== 'page_unread')
  return (
    <div role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-left text-sm text-amber-950 ring-1 ring-amber-200">
      <p className="font-bold">{questions.length > 0 ? `${questions.length} ${questions.length === 1 ? 'question was' : 'questions were'} not added` : 'Some questions may be missing'}</p>
      <ul className="mt-1.5 max-h-60 space-y-1.5 overflow-y-auto">
        {[...pages, ...questions].map((q, i) => (
          <li key={i} className="[overflow-wrap:anywhere]">
            <span className="font-semibold">{q.reason === 'page_unread' ? q.text : q.number ? `Question ${q.number}` : 'A question'}</span>: {REASON[q.reason]}
            {q.reason !== 'page_unread' && q.text && <span className="block truncate text-xs opacity-80">{q.text}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs">Check these against the file and add any that are needed by hand.</p>
    </div>
  )
}
