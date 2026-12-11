/** Info about a PDF the user picked, as returned by the main process. */
export interface PdfInfo {
  path: string
  name: string
  pageCount: number
}

export type InspectResult = { ok: true; info: PdfInfo } | { ok: false; path: string; name: string; error: string }

export interface MergeItem {
  id: string
  path: string
  pageCount: number
}

export interface PageRange {
  id: string
  start: number
  end: number
}

export interface MergeSuccess {
  ranges: PageRange[]
  total: number
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

export interface Progress {
  phase: 'merge' | 'export' | 'combine'
  done: number
  total: number
}

export interface LexioApi {
  pickPdfs(): Promise<InspectResult[]>
  inspect(paths: string[]): Promise<InspectResult[]>
  getPathForFile(file: File): string
  merge(items: MergeItem[]): Promise<Result<MergeSuccess>>
  exportAll(): Promise<Result<{ folder: string; files: string[] } | null>>
  saveMerged(): Promise<Result<string | null>>
  previewMerged(): Promise<Result<void>>
  showInFolder(path: string): void
  onProgress(cb: (p: Progress) => void): () => void
  platform: string
}
