import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import type { InspectResult, PageRange, Progress } from '../../shared/types'
import SlotList from './components/SlotList'
import Footer from './components/Footer'
import Toasts from './components/Toasts'
import { PlusIcon } from './components/Icons'
import { newSlot, type Slot, type ToastMessage } from './types'

const api = window.lexio
const isMac = api.platform === 'darwin'

interface MergeState {
  signature: string
  ranges: Map<string, PageRange>
  total: number
}

const signatureOf = (slots: Slot[]): string =>
  slots
    .filter((s) => s.file)
    .map((s) => `${s.id}:${s.file!.path}`)
    .join('|')

export default function App() {
  const [slots, setSlots] = useState<Slot[]>(() => [newSlot(), newSlot(), newSlot()])
  const [merge, setMerge] = useState<MergeState | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const toastId = useRef(0)

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const toast = useCallback(
    (kind: ToastMessage['kind'], text: string, action?: ToastMessage['action']) => {
      const id = ++toastId.current
      setToasts((t) => [...t.slice(-3), { id, kind, text, action }])
      setTimeout(() => dismiss(id), kind === 'error' ? 9000 : 6000)
    },
    [dismiss]
  )

  useEffect(() => api.onProgress(setProgress), [])

  const filled = slots.filter((s) => s.file)
  const totalPages = filled.reduce((n, s) => n + s.file!.pageCount, 0)
  const signature = useMemo(() => signatureOf(slots), [slots])
  const mergedFresh = !!merge && merge.signature === signature

  /** Puts picked files into the target slot first, then empty slots, then new slots. */
  const place = useCallback(
    (results: InspectResult[], targetId?: string) => {
      for (const r of results) if (!r.ok) toast('error', `${r.name}: ${r.error}`)
      const good = results.flatMap((r) => (r.ok ? [r.info] : []))
      if (!good.length) return
      setSlots((prev) => {
        const next = [...prev]
        const queue: number[] = []
        if (targetId) queue.push(next.findIndex((s) => s.id === targetId))
        next.forEach((s, i) => !s.file && s.id !== targetId && queue.push(i))
        for (const info of good) {
          const idx = queue.shift()
          if (idx !== undefined && idx >= 0) next[idx] = { ...next[idx], file: info }
          else next.push({ ...newSlot(), file: info })
        }
        return next
      })
    },
    [toast]
  )

  const withBusy = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const pick = (targetId?: string) => withBusy(async () => place(await api.pickPdfs(), targetId))

  const dropFiles = (files: File[], targetId?: string) =>
    withBusy(async () => {
      const paths = files.map((f) => api.getPathForFile(f)).filter(Boolean)
      if (paths.length) place(await api.inspect(paths), targetId)
    })

  const onListDrop = (e: DragEvent) => {
    if (busy || !e.dataTransfer.files.length) return
    e.preventDefault()
    dropFiles(Array.from(e.dataTransfer.files))
  }

  const remove = (id: string) => setSlots((prev) => prev.filter((s) => s.id !== id))

  const doMerge = () =>
    withBusy(async () => {
      const items = filled.map((s) => ({ id: s.id, path: s.file!.path, pageCount: s.file!.pageCount }))
      const sig = signature
      const res = await api.merge(items)
      if (!res.ok) return toast('error', res.error)
      setMerge({ signature: sig, ranges: new Map(res.value.ranges.map((r) => [r.id, r])), total: res.value.total })
      toast('success', `Merged ${items.length} ${items.length === 1 ? 'article' : 'articles'}: pages 001–${String(res.value.total).padStart(3, '0')}.`)
    })

  const doExport = () =>
    withBusy(async () => {
      const res = await api.exportAll()
      if (!res.ok) return toast('error', res.error)
      if (!res.value) return
      const { files } = res.value
      toast('success', `Exported ${files.length} numbered ${files.length === 1 ? 'PDF' : 'PDFs'}.`, {
        label: isMac ? 'Show in Finder' : 'Show in Explorer',
        run: () => api.showInFolder(files[0])
      })
    })

  const doSaveMerged = () =>
    withBusy(async () => {
      const res = await api.saveMerged()
      if (!res.ok) return toast('error', res.error)
      if (res.value) {
        const path = res.value
        toast('success', 'Saved the merged PDF.', { label: isMac ? 'Show in Finder' : 'Show in Explorer', run: () => api.showInFolder(path) })
      }
    })

  const doPreview = () =>
    withBusy(async () => {
      const res = await api.previewMerged()
      if (!res.ok) toast('error', res.error)
    })

  return (
    <div className="flex h-full flex-col">
      <header className={`drag-region flex items-end justify-between border-b border-slate-200 bg-white px-6 pb-4 ${isMac ? 'pt-9' : 'pt-5'}`}>
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-slate-900">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 font-serif text-sm font-bold text-white">
              L
            </span>
            Lexio
          </h1>
          <p className="mt-1 text-sm text-slate-500">Add articles in order, merge to number every page, then export each one.</p>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-5" onDragOver={(e) => e.preventDefault()} onDrop={onListDrop}>
        <div className="mx-auto max-w-3xl">
          <SlotList
            slots={slots}
            ranges={merge?.ranges ?? null}
            rangesStale={!mergedFresh}
            disabled={busy}
            onReorder={setSlots}
            onPick={pick}
            onDropFiles={dropFiles}
            onRemove={remove}
          />
          <button
            onClick={() => setSlots((s) => [...s, newSlot()])}
            disabled={busy}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 py-3 text-sm font-medium text-slate-500 transition-colors hover:border-indigo-300 hover:bg-white hover:text-indigo-600 disabled:opacity-50"
          >
            <PlusIcon className="h-4 w-4" />
            Add article
          </button>
        </div>
      </main>

      <Footer
        fileCount={filled.length}
        totalPages={totalPages}
        merged={merge}
        mergedFresh={mergedFresh}
        busy={busy}
        progress={progress}
        onMerge={doMerge}
        onExport={doExport}
        onSaveMerged={doSaveMerged}
        onPreview={doPreview}
      />

      <Toasts toasts={toasts} dismiss={dismiss} />
    </div>
  )
}
