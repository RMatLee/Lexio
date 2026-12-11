import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { copyFile, mkdir, mkdtemp, rm } from 'fs/promises'
import { existsSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { basename, extname, join } from 'path'
import createWorker from './pdf/worker?nodeWorker'
import { computeRanges } from './pdf/numbering'
import type { WorkerMessage, WorkerRequest } from './pdf/protocol'
import type { InspectResult, MergeItem, MergeSuccess, Progress, Result } from '../shared/types'

// ---------- worker client ----------

const worker = createWorker({})
let nextReqId = 1
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void; onProgress?: (d: number, t: number) => void }>()

worker.on('message', (msg: WorkerMessage) => {
  const entry = pending.get(msg.reqId)
  if (!entry) return
  if (msg.kind === 'progress') return entry.onProgress?.(msg.done, msg.total)
  pending.delete(msg.reqId)
  if (msg.ok) entry.resolve(msg.value)
  else entry.reject(new Error(msg.error))
})

function callWorker<T>(req: WorkerRequest, onProgress?: (done: number, total: number) => void): Promise<T> {
  const reqId = nextReqId++
  return new Promise<T>((resolve, reject) => {
    pending.set(reqId, { resolve: resolve as (v: unknown) => void, reject, onProgress })
    worker.postMessage({ reqId, req })
  })
}

// ---------- session state ----------

let tempRoot = ''
let mergeCounter = 0

interface MergeSession {
  dir: string
  articles: { name: string; stampedPath: string }[]
  mergedPath?: string
}
let session: MergeSession | null = null

let win: BrowserWindow | null = null

function sendProgress(p: Progress): void {
  win?.webContents.send('lexio:progress', p)
}

function ok<T>(value: T): Result<T> {
  return { ok: true, value }
}
function fail<T>(e: unknown): Result<T> {
  return { ok: false, error: e instanceof Error ? e.message : String(e) }
}

async function inspect(paths: string[]): Promise<InspectResult[]> {
  const pdfs: string[] = []
  const results = new Map<string, InspectResult>()
  for (const p of paths) {
    if (extname(p).toLowerCase() !== '.pdf') {
      results.set(p, { ok: false, path: p, name: basename(p), error: 'Only PDF files are supported.' })
    } else pdfs.push(p)
  }
  if (pdfs.length) {
    const inspected = await callWorker<InspectResult[]>({ type: 'inspect', paths: pdfs })
    inspected.forEach((r, i) => results.set(pdfs[i], r))
  }
  return paths.map((p) => results.get(p)!)
}

async function ensureMerged(s: MergeSession): Promise<string> {
  if (s.mergedPath && existsSync(s.mergedPath)) return s.mergedPath
  const out = join(s.dir, 'Merged_numbered.pdf')
  sendProgress({ phase: 'combine', done: 0, total: 1 })
  await callWorker({ type: 'combine', inputs: s.articles.map((a) => a.stampedPath), outPath: out })
  sendProgress({ phase: 'combine', done: 1, total: 1 })
  s.mergedPath = out
  return out
}

function uniqueTarget(folder: string, base: string, taken: Set<string>): string {
  let candidate = `${base}.pdf`
  for (let n = 1; taken.has(candidate.toLowerCase()) || existsSync(join(folder, candidate)); n++) {
    candidate = `${base} (${n}).pdf`
  }
  taken.add(candidate.toLowerCase())
  return join(folder, candidate)
}

// ---------- IPC ----------

function registerIpc(): void {
  ipcMain.handle('lexio:pickPdfs', async () => {
    const res = await dialog.showOpenDialog(win!, {
      title: 'Choose PDF articles',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'PDF documents', extensions: ['pdf'] }]
    })
    return res.canceled ? [] : inspect(res.filePaths)
  })

  ipcMain.handle('lexio:inspect', (_e, paths: string[]) => inspect(paths))

  ipcMain.handle('lexio:merge', async (_e, items: MergeItem[]): Promise<Result<MergeSuccess>> => {
    try {
      if (items.length === 0) throw new Error('Add at least one PDF before merging.')
      const ranges = computeRanges(items.map((i) => i.pageCount))
      const dir = join(tempRoot, `merge-${++mergeCounter}`)
      await mkdir(dir, { recursive: true })
      const articles = items.map((item, i) => ({
        name: basename(item.path, extname(item.path)),
        stampedPath: join(dir, `${i}.pdf`)
      }))
      await callWorker(
        {
          type: 'stamp',
          jobs: items.map((item, i) => ({
            path: item.path,
            name: basename(item.path),
            start: ranges[i].start,
            expectedPages: item.pageCount,
            outPath: articles[i].stampedPath
          }))
        },
        (done, total) => sendProgress({ phase: 'merge', done, total })
      )
      const previous = session
      session = { dir, articles }
      if (previous) rm(previous.dir, { recursive: true, force: true }).catch(() => {})
      return ok({
        ranges: items.map((item, i) => ({ id: item.id, ...ranges[i] })),
        total: ranges[ranges.length - 1].end
      })
    } catch (e) {
      return fail(e)
    }
  })

  ipcMain.handle('lexio:exportAll', async () => {
    try {
      const s = session
      if (!s) throw new Error('Merge the articles before exporting.')
      const res = await dialog.showOpenDialog(win!, {
        title: 'Choose a folder for the numbered PDFs',
        buttonLabel: 'Export Here',
        properties: ['openDirectory', 'createDirectory']
      })
      if (res.canceled || !res.filePaths[0]) return ok(null)
      const folder = res.filePaths[0]
      const taken = new Set<string>()
      const files: string[] = []
      for (const [i, a] of s.articles.entries()) {
        const target = uniqueTarget(folder, `${a.name}_numbered`, taken)
        await copyFile(a.stampedPath, target)
        files.push(target)
        sendProgress({ phase: 'export', done: i + 1, total: s.articles.length })
      }
      return ok({ folder, files })
    } catch (e) {
      return fail(e)
    }
  })

  ipcMain.handle('lexio:saveMerged', async () => {
    try {
      const s = session
      if (!s) throw new Error('Merge the articles first.')
      const res = await dialog.showSaveDialog(win!, {
        title: 'Save merged PDF',
        defaultPath: 'Merged_numbered.pdf',
        filters: [{ name: 'PDF document', extensions: ['pdf'] }]
      })
      if (res.canceled || !res.filePath) return ok(null)
      await copyFile(await ensureMerged(s), res.filePath)
      return ok(res.filePath)
    } catch (e) {
      return fail(e)
    }
  })

  ipcMain.handle('lexio:previewMerged', async () => {
    try {
      const s = session
      if (!s) throw new Error('Merge the articles first.')
      const err = await shell.openPath(await ensureMerged(s))
      if (err) throw new Error(err)
      return ok(undefined)
    } catch (e) {
      return fail(e)
    }
  })

  ipcMain.on('lexio:showInFolder', (_e, path: string) => shell.showItemInFolder(path))
}

// ---------- window ----------

function createWindow(): void {
  const isMac = process.platform === 'darwin'
  win = new BrowserWindow({
    width: 960,
    height: 760,
    minWidth: 720,
    minHeight: 560,
    show: false,
    title: 'Lexio',
    backgroundColor: '#f8fafc',
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  win.once('ready-to-show', () => win?.show())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.on('closed', () => (win = null))

  if (process.env['ELECTRON_RENDERER_URL']) win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

app.whenReady().then(async () => {
  tempRoot = await mkdtemp(join(tmpdir(), 'lexio-'))
  registerIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('will-quit', () => {
  if (tempRoot) rmSync(tempRoot, { recursive: true, force: true })
  worker.terminate()
})
