import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { LexioApi, Progress } from '../shared/types'

const api: LexioApi = {
  pickPdfs: () => ipcRenderer.invoke('lexio:pickPdfs'),
  inspect: (paths) => ipcRenderer.invoke('lexio:inspect', paths),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  merge: (items) => ipcRenderer.invoke('lexio:merge', items),
  exportAll: () => ipcRenderer.invoke('lexio:exportAll'),
  saveMerged: () => ipcRenderer.invoke('lexio:saveMerged'),
  previewMerged: () => ipcRenderer.invoke('lexio:previewMerged'),
  showInFolder: (path) => ipcRenderer.send('lexio:showInFolder', path),
  onProgress: (cb) => {
    const listener = (_e: unknown, p: Progress): void => cb(p)
    ipcRenderer.on('lexio:progress', listener)
    return () => ipcRenderer.removeListener('lexio:progress', listener)
  },
  platform: process.platform
}

contextBridge.exposeInMainWorld('lexio', api)
