import type { PdfInfo } from '../../shared/types'

export interface Slot {
  id: string
  file?: PdfInfo
}

export interface ToastMessage {
  id: number
  kind: 'success' | 'error' | 'info'
  text: string
  action?: { label: string; run: () => void }
}

export const newSlot = (): Slot => ({ id: crypto.randomUUID() })

export const pad3 = (n: number): string => String(n).padStart(3, '0')
