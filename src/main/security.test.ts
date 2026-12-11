import { describe, expect, it } from 'vitest'
import { contentSecurityPolicy, isOpenableExternally } from './security'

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

describe('contentSecurityPolicy', () => {
  it('is strict for the built app', () => {
    const policy = contentSecurityPolicy('production')
    expect(policy).toContain("default-src 'none'")
    expect(policy).toContain("script-src 'self'")
    expect(policy).toContain("object-src 'none'")
    expect(policy).not.toContain('unsafe-inline')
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
