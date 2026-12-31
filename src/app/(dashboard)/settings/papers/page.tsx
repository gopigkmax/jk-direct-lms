import Link from 'next/link'
import { ModuleHeader } from '@/components/app-shell/module-ui'
import { DownloadSimple, Exam, FilePlus, PencilSimple } from '@phosphor-icons/react/dist/ssr'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { StickerIcon } from '@/components/sticker-icon'
import { Chip, Panel } from '@/components/exam-papers/look'
import { AddPaperForm, PscImportButton } from '@/components/exam-papers/staff-forms'
import { examPaperRepository } from '@/modules/exam-papers/infrastructure/prisma-exam-paper-repository'
import { getExamPage, listExams } from '@/modules/exam-papers/application/use-cases'

/**
 * Configure → Previous year papers: every exam with its papers (drafts too), a form to add a paper,
 * and the way into each paper's editor. Students read and take the papers under /exams.
 */
export default async function ConfigurePapersPage() {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'exam-paper:manage')) return <NotInYourRole what="managing previous year papers" />
  const who = { canManage: true, appUserId: null }
  const exams = await listExams(examPaperRepository, who)
  const pages = await Promise.all(exams.map((e) => getExamPage(examPaperRepository, e.key, who, e.name)))

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <ModuleHeader href="/settings" eyebrow="Settings · Previous papers" title="Previous year papers" back={{ href: '/settings', label: 'Settings' }} />
      <AgentNotes place="configure-papers" label="Previous year papers (configure)" permission="exam-paper:manage" />

      <Panel title="From Kerala PSC" icon={DownloadSimple}>
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Brings in the newest paper with a final answer key, as a draft. Check it, then publish.</p>
          <PscImportButton />
        </div>
      </Panel>

      <Panel title="Add a paper" icon={FilePlus}>
        <AddPaperForm />
      </Panel>

      {pages.length === 0 ? (
        <div className="rounded-3xl bg-surface p-6 text-center shadow-soft">
          <StickerIcon icon={Exam} tone="gold" className="mx-auto size-14" />
          <p className="mt-3 font-bold">No papers yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Add the first paper above.</p>
        </div>
      ) : (
        pages.map((page, i) => (
          <Panel key={exams[i].key} title={page.name} icon={Exam} right={page.papers.length}>
            {page.papers.length === 0 ? (
              <p className="text-sm text-muted-foreground">No papers for {page.name} yet.</p>
            ) : (
              <ul className="divide-y divide-[#e6e7ef]">
                {page.papers.map((p) => (
                  <li key={p.id}>
                    <Link href={`/settings/papers/${encodeURIComponent(exams[i].key)}/${p.id}`} className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0 hover:opacity-80">
                      <span className="flex h-12 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#fff6dc] ring-1 ring-[#f2b705]/40">
                        <span className="serif text-lg leading-none font-bold text-[#14153b]">{p.year}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 font-bold">{p.title}</span>
                        <span className="mt-1 flex flex-wrap gap-1.5">
                          <Chip tone={p.published ? 'live' : 'draft'}>{p.published ? 'Live' : 'Draft'}</Chip>
                          <Chip>{p.questionCount} questions{p.cancelledCount > 0 && ` · ${p.cancelledCount} cancelled by PSC`}</Chip>
                          {p.hasFile && <Chip>PDF</Chip>}
                        </span>
                      </span>
                      <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-sm font-semibold max-sm:w-9 max-sm:justify-center max-sm:px-0">
                        <PencilSimple className="size-4" aria-hidden /> <span className="max-sm:sr-only">Edit</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        ))
      )}
    </div>
  )
}
