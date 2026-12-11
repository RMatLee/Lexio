import type { ToastMessage } from '../types'
import { CheckIcon, XIcon } from './Icons'

const styles = {
  success: 'border-emerald-200 bg-white text-slate-700 [&_.dot]:bg-emerald-500',
  error: 'border-rose-200 bg-white text-slate-700 [&_.dot]:bg-rose-500',
  info: 'border-slate-200 bg-white text-slate-700 [&_.dot]:bg-indigo-500'
}

export default function Toasts({ toasts, dismiss }: { toasts: ToastMessage[]; dismiss: (id: number) => void }) {
  return (
    <div className="pointer-events-none fixed bottom-24 right-5 z-50 flex w-96 max-w-[calc(100vw-2.5rem)] flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === 'error' ? 'alert' : 'status'}
          className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg ${styles[t.kind]}`}
        >
          {t.kind === 'success' ? (
            <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          ) : (
            <span className="dot mt-1.5 h-2 w-2 shrink-0 rounded-full" />
          )}
          <p className="flex-1 select-text">{t.text}</p>
          {t.action && (
            <button
              onClick={() => {
                t.action!.run()
                dismiss(t.id)
              }}
              className="shrink-0 font-medium text-indigo-600 hover:text-indigo-800"
            >
              {t.action.label}
            </button>
          )}
          <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="shrink-0 text-slate-300 hover:text-slate-500">
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  )
}
