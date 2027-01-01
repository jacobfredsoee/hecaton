import { describe, expect, it } from 'vitest'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { contentSecurityPolicy, isAppPage, isOpenableExternally } from './security'

describe('isOpenableExternally', () => {
  it.each(['https://github.com/fredsoe-io/hecaton', 'http://example.com/a?b=c'])(
    'allows %s',
    (url) => {
      expect(isOpenableExternally(url)).toBe(true)
    }
  )

  it.each([
    'file:///etc/passwd',
    'javascript:alert(1)',
    'data:text/html,<p>hi</p>',
    'ftp://example.com',
    'x-apple.systempreferences:com.apple.preference.security',
    'smb://server/share',
    'not a url',
    ''
  ])('refuses %s', (url) => {
    expect(isOpenableExternally(url)).toBe(false)
  })
})

function directive(policy: string, name: string): string | undefined {
  return policy.split('; ').find((part) => part.startsWith(`${name} `))
}

describe('contentSecurityPolicy', () => {
  it('is strict for the built app', () => {
    const policy = contentSecurityPolicy('production')
    expect(policy).toContain("default-src 'none'")
    expect(policy).toContain("object-src 'none'")
    expect(directive(policy, 'script-src')).toBe("script-src 'self'")
    // Inline styles only, for the <style> elements xterm.js writes.
    expect(directive(policy, 'style-src')).toBe("style-src 'self' 'unsafe-inline'")
    expect(policy).not.toContain('unsafe-eval')
    expect(policy).not.toContain('localhost')
  })

  it('loosens only what hot reload needs in development', () => {
    const policy = contentSecurityPolicy('development')
    expect(policy).toContain("script-src 'self' 'unsafe-inline'")
    expect(policy).toContain('ws://localhost:*')
    expect(policy).not.toContain('unsafe-eval')
  })
})

describe('isAppPage', () => {
  // A full path of the system, as the app gives: on Windows one with a drive.
  const indexFile = resolve('/Applications/Hecaton App/out/renderer/index.html')
  const fileUrl = pathToFileURL(indexFile).href

  it('accepts the built index.html, with or without a hash or query', () => {
    expect(isAppPage(fileUrl, { indexFile })).toBe(true)
    expect(isAppPage(`${fileUrl}#/settings`, { indexFile })).toBe(true)
    expect(isAppPage(`${fileUrl}?a=1`, { indexFile })).toBe(true)
  })

  it.each([
    'file:///Applications/Hecaton%20App/out/renderer/other.html',
    'file:///tmp/index.html',
    'file://evil-host/Applications/Hecaton%20App/out/renderer/index.html',
    'https://evil.example/',
    'http://localhost:5173/',
    'about:blank',
    'not a url'
  ])('refuses %s when there is no dev server', (url) => {
    expect(isAppPage(url, { indexFile })).toBe(false)
  })

  it('accepts the dev server origin only when one is given', () => {
    const page = { indexFile, devServerUrl: 'http://localhost:5173/' }
    expect(isAppPage('http://localhost:5173/', page)).toBe(true)
    expect(isAppPage('http://localhost:5173/src/main.tsx', page)).toBe(true)
    expect(isAppPage('http://localhost:5174/', page)).toBe(false)
    expect(isAppPage('http://127.0.0.1:5173/', page)).toBe(false)
  })

  it('refuses everything but the file when the dev server URL is malformed', () => {
    expect(isAppPage('http://localhost:5173/', { indexFile, devServerUrl: '' })).toBe(false)
  })
})
