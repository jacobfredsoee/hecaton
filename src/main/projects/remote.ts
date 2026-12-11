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
      return { ok: false, reason: `Not a git remote URL: ${trimmed}` }
    }
    if (!['https:', 'http:', 'ssh:', 'git:'].includes(parsed.protocol)) {
      return { ok: false, reason: `Unsupported remote URL: ${trimmed}` }
    }
    host = parsed.hostname
    path = decodeURIComponent(parsed.pathname)
  }

  if (host.toLowerCase() !== 'github.com') {
    return { ok: false, reason: `The origin is on ${host}, not github.com` }
  }
  const [owner, rawName, ...rest] = path.replace(/^\/+|\/+$/g, '').split('/')
  const name = rawName?.replace(/\.git$/, '')
  if (!owner || !name || rest.length > 0 || !NAME.test(owner) || !NAME.test(name)) {
    return { ok: false, reason: `Not a GitHub repository URL: ${trimmed}` }
  }
  return { ok: true, owner, name }
}
