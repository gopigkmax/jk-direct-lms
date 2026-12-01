import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

/** The teacher's written notes. Markdown, no raw HTML (react-markdown never renders it). */
const components: Components = {
  h1: ({ children }) => <h2 className="mt-6 mb-2 text-xl font-bold tracking-tight first:mt-0">{children}</h2>,
  h2: ({ children }) => <h2 className="mt-6 mb-2 text-xl font-bold tracking-tight first:mt-0">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-5 mb-1.5 text-base font-bold first:mt-0">{children}</h3>,
  p: ({ children }) => <p className="my-3 leading-relaxed first:mt-0 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="my-3 list-disc space-y-1.5 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="my-3 list-decimal space-y-1.5 pl-5">{children}</ol>,
  strong: ({ children }) => <strong className="hl font-semibold">{children}</strong>,
  blockquote: ({ children }) => <blockquote className="my-3 border-l-4 border-[#2757b8] pl-3 text-muted-foreground">{children}</blockquote>,
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border border-border bg-muted px-2 py-1.5 text-left font-semibold">{children}</th>,
  td: ({ children }) => <td className="border border-border px-2 py-1.5">{children}</td>,
}

export function NotesMarkdown({ children }: { children: string }) {
  return (
    <div className="ml">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  )
}
