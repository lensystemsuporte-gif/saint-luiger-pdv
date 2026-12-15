import { contextBridge, ipcRenderer } from 'electron'
import { CANAIS, type ApiExposta, type Canal } from '../shared/ipc'

/** A tela só enxerga esta função, e só para os canais da lista. */
const api: ApiExposta = {
  invoke: (canal: Canal, ...args: unknown[]) => {
    if (!CANAIS.includes(canal)) return Promise.reject(new Error('Canal não permitido'))
    return ipcRenderer.invoke(canal, ...args) as never
  },
}
contextBridge.exposeInMainWorld('api', api)
