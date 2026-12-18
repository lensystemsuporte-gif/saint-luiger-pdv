import type { ApiExposta } from '../../shared/ipc'

declare global {
  interface Window {
    api: ApiExposta
  }
}
export {}
