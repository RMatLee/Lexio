import type { Progress } from '../../../shared/types'
import { pad3 } from '../types'
import { CheckIcon, ExportIcon, MergeIcon } from './Icons'

interface Props {
  fileCount: number
  totalPages: number
  merged: { total: number } | null
  mergedFresh: boolean
  busy: boolean
  progress: Progress | null
  onMerge: () => void
  onExport: () => void
  onSaveMerged: () => void
  onPreview: () => void
}

const phaseLabel: Record<Progress['phase'], string> = {
  merge: 'Numbering pages',
  export: 'Exporting',
  combine: 'Building merged PDF'
}

export default function Footer(p: Props) {
  let status: React.ReactNode
  if (p.progress) {
    status = (
      <div className="w-64">
        <p className="mb-1.5 text-xs font-medium text-slate-600">
          {phaseLabel[p.progress.phase]}… {p.progress.phase !== 'combine' && `${p.progress.done} of ${p.progress.total}`}
        </p>
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-indigo-500 transition-all"
            style={{ width: `${Math.max(6, (p.progress.done / Math.max(1, p.progress.total)) * 100)}%` }}
          />
        </div>
      </div>
    )
  } else if (p.merged && p.mergedFresh) {
    status = (
      <div className="flex items-center gap-2 text-sm text-slate-600">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckIcon className="h-3.5 w-3.5" />
        </span>
        <span>
          Numbered <span className="font-mono font-semibold">001–{pad3(p.merged.total)}</span>
        </span>
        <span className="text-slate-300">·</span>
        <button onClick={p.onPreview} className="font-medium text-indigo-600 hover:text-indigo-800">
          Preview
        </button>
        <button onClick={p.onSaveMerged} className="font-medium text-indigo-600 hover:text-indigo-800">
          Save merged PDF…
        </button>
      </div>
    )
  } else if (p.merged && !p.mergedFresh) {
    status = <p className="text-sm text-amber-600">The list changed. Merge again to update the page numbers.</p>
  } else {
    status = (
      <p className="text-sm text-slate-500">
        {p.fileCount === 0
          ? 'Add PDFs to get started.'
          : `${p.fileCount} ${p.fileCount === 1 ? 'article' : 'articles'} · ${p.totalPages} pages`}
      </p>
    )
  }

  const canMerge = p.fileCount > 0 && !p.busy
  const canExport = !!p.merged && p.mergedFresh && !p.busy

  return (
    <footer className="flex items-center justify-between gap-4 border-t border-slate-200 bg-white/80 px-6 py-4 backdrop-blur">
      <div className="min-w-0">{status}</div>
      <div className="flex shrink-0 gap-2">
        <button
          onClick={p.onMerge}
          disabled={!canMerge}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
            canExport
              ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              : 'bg-indigo-600 text-white hover:bg-indigo-700'
          }`}
        >
          <MergeIcon className="h-4 w-4" />
          Merge
        </button>
        <button
          onClick={p.onExport}
          disabled={!canExport}
          title={canExport ? 'Save each article as its own numbered PDF' : 'Merge first to apply page numbers'}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          <ExportIcon className="h-4 w-4" />
          Export…
        </button>
      </div>
    </footer>
  )
}
