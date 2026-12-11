import type { HecatonApi } from '../shared/api'

declare global {
  interface Window {
    hecaton: HecatonApi
  }
}
