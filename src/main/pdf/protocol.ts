export interface StampJob {
  path: string
  name: string
  start: number
  expectedPages: number
  outPath: string
}

export type WorkerRequest =
  | { type: 'inspect'; paths: string[] }
  | { type: 'stamp'; jobs: StampJob[] }
  | { type: 'combine'; inputs: string[]; outPath: string }

export type WorkerMessage =
  | { reqId: number; kind: 'progress'; done: number; total: number }
  | { reqId: number; kind: 'result'; ok: true; value: unknown }
  | { reqId: number; kind: 'result'; ok: false; error: string }
