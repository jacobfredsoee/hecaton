import { describe, expect, it } from 'vitest'
import { stillNotTrusted, trustView, type OpenTrust, type TrustWaiting } from './trust'

const talk: TrustWaiting = {
  what: 'talk',
  view: { talk: 'o/app#12', role: null },
  askAgain: 'Choose Talk about it on the issue',
  retry: () => Promise.resolve({ sessionId: null, trustTerminalId: null })
}
const reviewer: TrustWaiting = {
  what: 'Reviewer agent',
  view: { talk: null, role: { name: 'reviewer', title: 'Reviewer' } },
  askAgain: 'Choose Reviewer in the agent bar',
  retry: () => Promise.resolve({ sessionId: null, trustTerminalId: null })
}
const open = (waiting: TrustWaiting): OpenTrust => ({
  projectId: 'app',
  folder: '/work/app',
  terminalId: 't1',
  waiting
})

describe('trustView', () => {
  it('says what waits, from the data the start passed', () => {
    expect(trustView(open(talk), 'app')).toEqual({
      folder: '/work/app',
      terminalId: 't1',
      talk: 'o/app#12',
      role: null
    })
    expect(trustView(open(reviewer), 'app')?.role).toEqual({ name: 'reviewer', title: 'Reviewer' })
  })

  it('is null for another project or when nothing asks', () => {
    expect(trustView(open(talk), 'other')).toBeNull()
    expect(trustView(null, 'app')).toBeNull()
  })
})

describe('stillNotTrusted', () => {
  it('names the button of what waits in the open prompt, not of this start', () => {
    expect(stillNotTrusted('/work/app', open(reviewer), talk)).toBe(
      'Claude Code does not trust /work/app yet. Choose Yes in the terminal, then press Start Reviewer.'
    )
  })

  it('says where to start the start again when no prompt is open', () => {
    expect(stillNotTrusted('/work/app', null, talk)).toBe(
      'Claude Code still does not trust /work/app. Choose Talk about it on the issue, to be asked again.'
    )
  })
})
