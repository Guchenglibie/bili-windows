import { contextBridge, ipcRenderer } from 'electron'
contextBridge.exposeInMainWorld('bili', {
  fetch: (url) => ipcRenderer.invoke('bili-fetch', url),
  fetchBinary: (url) => ipcRenderer.invoke('bili-fetch-binary', url)
})
