'use client'

import { useState } from 'react'
import { Eye } from 'lucide-react'
import { NotesViewer, type ViewerFile } from './notes-viewer'

/** A student's own uploaded notes, opened in the same view-only viewer on demand. */
export function MyNotesViewer({ files, name }: { files: ViewerFile[]; name: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-2 text-sm font-semibold text-[#2757b8]">
        <Eye className="size-4" aria-hidden /> {open ? 'Hide' : 'View'} my {files.length} {files.length === 1 ? 'file' : 'files'}
      </button>
      {open && (
        <div className="mt-3">
          <NotesViewer files={files} name={name} onReachedEnd={() => {}} />
        </div>
      )}
    </div>
  )
}
