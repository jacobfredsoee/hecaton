// What waits for Claude Code to trust the project's base folder: the data a
// start hands over, and the state while the interactive `claude` that asks is
// open (docs/wiki/sessions.md). A start passes its own texts and its retry, so
// no code branches on the kind of start.

import { trustStartLabel, type AgentsView } from '../../shared/agents'

/** What a start in the project's base folder came to: a session, or a terminal asking to trust the folder. */
export interface ChatStart {
  sessionId: string | null
  trustTerminalId: string | null
}

/**
 * What waits for a folder to be trusted: a chat, a talk (#123), a team's
 * explainer (#305), an agent of a role from the agent bar (#201) or a team's
 * start on an issue (#618), as the start that met the prompt says it.
 */
export interface TrustWaiting {
  /** What it is called in a message that it could not start: "chat", "talk", "explainer", "Worker agent", "team". */
  what: string
  /**
   * What the trust view says waits: the issue key of a talk, the role of an
   * agent from the bar, or neither for a chat; and for an explainer the team,
   * and for a team's start its issue key, each left out for anything else.
   */
  view: {
    talk: string | null
    role: { name: string; title: string } | null
    explain?: string
    team?: string
  }
  /**
   * Where to start it again, to be asked once more: "Choose Generalist in the
   * agent bar", or "Press Start on the issue" for a team.
   */
  askAgain: string
  /** Starts it again, once, without asking to trust the folder again. */
  retry(): Promise<ChatStart>
}

/** The interactive `claude` that asks to trust a project's folder, and what waits for the answer. */
export interface OpenTrust {
  projectId: string
  folder: string
  terminalId: string
  waiting: TrustWaiting
}

/** The agents view's trust box for a project: null when nothing asks there. */
export function trustView(open: OpenTrust | null, projectId: string): AgentsView['trust'] {
  if (open?.projectId !== projectId) return null
  return { folder: open.folder, terminalId: open.terminalId, ...open.waiting.view }
}

/**
 * What is said when the folder is still not trusted after the prompt: with the
 * prompt still open, the button the box shows for what waits there, not for
 * this start; with no prompt, where to start `waiting` again.
 */
export function stillNotTrusted(
  folder: string,
  open: OpenTrust | null,
  waiting: TrustWaiting
): string {
  return open
    ? `Claude Code does not trust ${folder} yet. Choose Yes in the terminal, then press ${trustStartLabel(open.waiting.view)}.`
    : `Claude Code still does not trust ${folder}. ${waiting.askAgain}, to be asked again.`
}
