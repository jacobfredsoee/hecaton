// Pure security rules for the window. No Electron imports here, so they can be
// unit tested and used by the build config. See docs/design.md, section 18.

export type CspMode = 'production' | 'development'

const PRODUCTION_POLICY: Record<string, string[]> = {
  'default-src': ["'none'"],
  'script-src': ["'self'"],
  'style-src': ["'self'"],
  'img-src': ["'self'", 'data:'],
  'font-src': ["'self'"],
  'connect-src': ["'self'"],
  'object-src': ["'none'"],
  'base-uri': ["'none'"],
  'form-action': ["'none'"]
}

// Hot reload in the dev server injects inline scripts and styles and talks to
// the dev server over a WebSocket. Only `npm run dev` gets this policy.
const DEVELOPMENT_ADDITIONS: Record<string, string[]> = {
  'script-src': ["'unsafe-inline'"],
  'style-src': ["'unsafe-inline'"],
  'connect-src': ['ws://localhost:*', 'http://localhost:*']
}

/** The Content Security Policy for the window, as a header or meta value. */
export function contentSecurityPolicy(mode: CspMode): string {
  const policy = Object.entries(PRODUCTION_POLICY).map(([directive, sources]) => {
    const extra = mode === 'development' ? (DEVELOPMENT_ADDITIONS[directive] ?? []) : []
    return [directive, ...sources, ...extra].join(' ')
  })
  return policy.join('; ')
}

const EXTERNAL_PROTOCOLS = new Set(['http:', 'https:'])

/** Whether a link may be handed to the system browser. Only http and https. */
export function isOpenableExternally(url: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  return EXTERNAL_PROTOCOLS.has(parsed.protocol)
}
