import type { LexioApi } from '../shared/types'

declare global {
  interface Window {
    lexio: LexioApi
  }
}
