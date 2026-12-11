import type { HecatonApi } from '../shared/ipc'

declare global {
  interface Window {
    hecaton: HecatonApi
  }
}
