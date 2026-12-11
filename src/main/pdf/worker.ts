import { parentPort } from 'worker_threads'
import { readFile, writeFile } from 'fs/promises'
import { basename } from 'path'
import { combineDocuments, countPages, stampDocument } from './numbering'
import type { WorkerMessage, WorkerRequest } from './protocol'
import type { InspectResult } from '../../shared/types'

const port = parentPort!

function send(msg: WorkerMessage): void {
  port.postMessage(msg)
}

async function inspect(paths: string[]): Promise<InspectResult[]> {
  const out: InspectResult[] = []
  for (const path of paths) {
    const name = basename(path)
    try {
      const pageCount = await countPages(await readFile(path))
      if (pageCount === 0) throw new Error('This PDF has no pages.')
      out.push({ ok: true, info: { path, name, pageCount } })
    } catch (e) {
      out.push({ ok: false, path, name, error: (e as Error).message })
    }
  }
  return out
}

async function handle(reqId: number, req: WorkerRequest): Promise<unknown> {
  switch (req.type) {
    case 'inspect':
      return inspect(req.paths)
    case 'stamp': {
      const total = req.jobs.length
      for (const [i, job] of req.jobs.entries()) {
        let bytes: Uint8Array
        try {
          bytes = await readFile(job.path)
        } catch {
          throw new Error(`“${job.name}” could not be opened. It may have been moved or deleted.`)
        }
        let stamped: Uint8Array
        try {
          if ((await countPages(bytes)) !== job.expectedPages) {
            throw new Error('The file changed since it was added. Remove it and add it again.')
          }
          stamped = await stampDocument(bytes, job.start)
        } catch (e) {
          throw new Error(`“${job.name}”: ${(e as Error).message}`)
        }
        await writeFile(job.outPath, stamped)
        send({ reqId, kind: 'progress', done: i + 1, total })
      }
      return null
    }
    case 'combine': {
      const parts = await Promise.all(req.inputs.map((p) => readFile(p)))
      await writeFile(req.outPath, await combineDocuments(parts))
      return null
    }
  }
}

port.on('message', async ({ reqId, req }: { reqId: number; req: WorkerRequest }) => {
  try {
    const value = await handle(reqId, req)
    send({ reqId, kind: 'result', ok: true, value })
  } catch (e) {
    send({ reqId, kind: 'result', ok: false, error: (e as Error).message })
  }
})
