// Reading owner and name from a git remote URL. Only github.com is supported.

export type ParsedRemote = { ok: true; owner: string; name: string } | { ok: false; reason: string }

const NAME = /^[A-Za-z0-9_.-]+$/

/**
 * Parses the URL forms git uses for GitHub:
 * `https://github.com/owner/name(.git)`, `git@github.com:owner/name(.git)` and
 * `ssh://git@github.com/owner/name(.git)`.
 */
export function parseGitHubRemote(url: string): ParsedRemote {
  const trimmed = url.trim()
  const shown = withoutCredentials(trimmed)
  const scp = /^[^@/\s]+@([^:/\s]+):(.+)$/.exec(trimmed)
  let host: string
  let path: string
  if (scp && !trimmed.includes('://')) {
    host = scp[1] ?? ''
    path = scp[2] ?? ''
  } else {
    let parsed: URL
    try {
      parsed = new URL(trimmed)
    } catch {
      return { ok: false, reason: `Not a git remote URL: ${shown}` }
    }
    if (!['https:', 'http:', 'ssh:', 'git:'].includes(parsed.protocol)) {
      return { ok: false, reason: `Unsupported remote URL: ${shown}` }
    }
    host = parsed.hostname
    try {
      path = decodeURIComponent(parsed.pathname)
    } catch {
      return { ok: false, reason: `Not a GitHub repository URL: ${shown}` }
    }
  }

  if (host.toLowerCase() !== 'github.com') {
    return { ok: false, reason: `The origin is on ${host}, not github.com` }
  }
  const [owner, rawName, ...rest] = path.replace(/^\/+|\/+$/g, '').split('/')
  const name = rawName?.replace(/\.git$/, '')
  if (!owner || !name || rest.length > 0 || !NAME.test(owner) || !NAME.test(name)) {
    return { ok: false, reason: `Not a GitHub repository URL: ${shown}` }
  }
  return { ok: true, owner, name }
}

/**
 * The URL with any user name and password removed, for showing and storing.
 * Remote URLs can hold tokens (`https://x-access-token:ghp_...@github.com/...`),
 * and no token may reach the app's data or logs.
 */
export function withoutCredentials(url: string): string {
  try {
    const parsed = new URL(url)
    if (parsed.username || parsed.password) {
      parsed.username = ''
      parsed.password = ''
      return parsed.href
    }
    if (url.includes('://')) return url
  } catch {
    // Not a URL git would parse as one. Strip anything that looks like user info.
  }
  return url.replace(/\/\/[^/\s]*@/g, '//').replace(/^[^@/\s:]+@(?=[^:/\s]+:)/, '')
}
