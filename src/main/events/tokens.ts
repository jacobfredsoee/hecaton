import { randomBytes } from 'node:crypto'

/** A new random token for an agent: 32 hex characters. */
export function newToken(): string {
  return randomBytes(16).toString('hex')
}
