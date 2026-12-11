import { useState, type DragEvent } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Slot } from '../types'
import { pad3 } from '../types'
import { FileIcon, GripIcon, UploadIcon, XIcon } from './Icons'

interface Props {
  slot: Slot
  index: number
  range?: { start: number; end: number }
  rangeStale: boolean
  disabled: boolean
  onPick: (slotId: string) => void
  onDropFiles: (files: File[], slotId: string) => void
  onRemove: (slotId: string) => void
}

const hasFiles = (e: DragEvent): boolean => Array.from(e.dataTransfer.types).includes('Files')

export default function ArticleSlot({ slot, index, range, rangeStale, disabled, onPick, onDropFiles, onRemove }: Props) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: slot.id,
    disabled
  })
  const [dropping, setDropping] = useState(false)

  const dropProps = {
    onDragOver: (e: DragEvent) => {
      if (!hasFiles(e) || disabled) return
      e.preventDefault()
      e.stopPropagation()
      setDropping(true)
    },
    onDragLeave: () => setDropping(false),
    onDrop: (e: DragEvent) => {
      setDropping(false)
      if (!hasFiles(e) || disabled) return
      e.preventDefault()
      e.stopPropagation()
      onDropFiles(Array.from(e.dataTransfer.files), slot.id)
    }
  }

  const file = slot.file

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`group relative flex items-center gap-3 rounded-xl border bg-white px-3 py-3 shadow-sm transition-shadow ${
        isDragging ? 'z-10 shadow-lg ring-2 ring-indigo-200' : ''
      } ${dropping ? 'border-indigo-400 ring-2 ring-indigo-200' : 'border-slate-200'}`}
      {...dropProps}
    >
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Reorder article ${index + 1}`}
        className="cursor-grab rounded-md p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-500 active:cursor-grabbing disabled:cursor-default"
        disabled={disabled}
      >
        <GripIcon className="h-5 w-5" />
      </button>

      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-500">
        {index + 1}
      </span>

      {file ? (
        <>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-500">
            <FileIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-800" title={file.path}>
              {file.name}
            </p>
            <p className="text-xs text-slate-500">
              {file.pageCount} {file.pageCount === 1 ? 'page' : 'pages'}
            </p>
          </div>
          {range && (
            <span
              title={rangeStale ? 'The list changed. Merge again to update the page numbers.' : 'Page numbers for this article'}
              className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-xs font-semibold tabular-nums ${
                rangeStale ? 'bg-slate-100 text-slate-400 line-through' : 'bg-indigo-50 text-indigo-700'
              }`}
            >
              {pad3(range.start)}–{pad3(range.end)}
            </span>
          )}
          <button
            onClick={() => onPick(slot.id)}
            disabled={disabled}
            className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-slate-500 opacity-0 hover:bg-slate-100 hover:text-slate-700 focus:opacity-100 group-hover:opacity-100 disabled:opacity-0"
          >
            Replace
          </button>
        </>
      ) : (
        <button
          onClick={() => onPick(slot.id)}
          disabled={disabled}
          className={`flex flex-1 items-center gap-3 rounded-lg border-2 border-dashed px-4 py-2.5 text-left text-sm transition-colors ${
            dropping
              ? 'border-indigo-400 bg-indigo-50 text-indigo-700'
              : 'border-slate-200 text-slate-400 hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-600'
          }`}
        >
          <UploadIcon className="h-5 w-5" />
          <span>
            <span className="font-medium">Choose a PDF</span> or drop one here
          </span>
        </button>
      )}

      <button
        onClick={() => onRemove(slot.id)}
        disabled={disabled}
        aria-label={`Remove article ${index + 1}`}
        title="Remove"
        className="shrink-0 rounded-md p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-500 disabled:opacity-40"
      >
        <XIcon className="h-4 w-4" />
      </button>
    </li>
  )
}
