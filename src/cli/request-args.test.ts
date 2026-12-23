import { describe, expect, it } from 'vitest'
import { parsed, parseError } from '../../test/helpers/cli'
import { parseRequestArgs } from './request-args'
import { answerTextProblem, MAX_ANSWER_TEXT } from '../shared/events'

const ID = [
  '--log',
  '/data/events/app/pair-1.jsonl',
  '--agent',
  'taskmaster-1',
  '--role',
  'taskmaster',
  '--token',
  'a1b2c3d4e5f6a7b8'
]

const ok = (argv: string[]) => parsed(parseRequestArgs(argv))
const error = (argv: string[]) => parseError(parseRequestArgs(argv))

describe('parseRequestArgs (#208)', () => {
  it.each([
    ['start-step', 'before'],
    ['start-step', 'build'],
    ['start-step', 'review'],
    ['start-step', 'after'],
    ['skip-step', 'before'],
    // Only before can be skipped, but that is the app's to say, with its reason.
    ['skip-step', 'review']
  ])(
    'accepts %s --step %s, as a request line with the four flags of the report command',
    (request, step) => {
      expect(ok([request, '--step', step, ...ID])).toEqual({
        log: '/data/events/app/pair-1.jsonl',
        line: {
          agent: 'taskmaster-1',
          role: 'taskmaster',
          type: 'request',
          request,
          step,
          token: 'a1b2c3d4e5f6a7b8'
        }
      })
    }
  )

  it('takes the flags in any order, and --step=value', () => {
    expect(ok([...ID, '--step=before', 'skip-step']).line).toMatchObject({
      request: 'skip-step',
      step: 'before'
    })
  })

  it('says a merge is never a request', () => {
    expect(error(['merge', ...ID])).toBe('The app merges. A merge is never a request.')
    expect(error(['merge', '--step', 'after', ...ID])).toBe(
      'The app merges. A merge is never a request.'
    )
  })

  it('names the requests there are for an unknown one, or none', () => {
    expect(error(['start', '--step', 'before', ...ID])).toBe(
      'Unknown request "start". Requests: start-step, skip-step, answer, ask-librarian, choose, pick.'
    )
    expect(error(['--step', 'before', ...ID])).toBe(
      'Give a request first. Requests: start-step, skip-step, answer, ask-librarian, choose, pick.'
    )
    expect(error(['start-step', 'skip-step', '--step', 'before', ...ID])).toBe(
      'Give exactly one request, not "start-step" "skip-step".'
    )
  })

  it('needs --step, and one of the four steps', () => {
    expect(error(['start-step', ...ID])).toBe('--step is required: before, build, review or after.')
    expect(error(['start-step', '--step', 'lead', ...ID])).toBe(
      '--step must be before, build, review or after, not "lead".'
    )
    expect(error(['skip-step', '--step', 'merge', ...ID])).toBe(
      '--step must be before, build, review or after, not "merge".'
    )
    expect(error(['start-step', '--step', 'before', '--step', 'build', ...ID])).toBe(
      '--step is given twice.'
    )
  })

  it('checks the four flags as the report command does', () => {
    const without = (flag: string) => {
      const at = ID.indexOf(flag)
      return [...ID.slice(0, at), ...ID.slice(at + 2)]
    }
    for (const flag of ['--log', '--agent', '--role', '--token']) {
      expect(error(['start-step', '--step', 'before', ...without(flag)])).toBe(
        `${flag} is required.`
      )
    }
    const bad = ID.map((value) => (value === 'a1b2c3d4e5f6a7b8' ? 'bad token!' : value))
    expect(error(['start-step', '--step', 'before', ...bad])).toBe(
      '--token is not a valid token. Copy it exactly from your brief.'
    )
    const relative = ID.map((value) => (value.startsWith('/data') ? 'pair-1.jsonl' : value))
    expect(error(['start-step', '--step', 'before', ...relative])).toBe(
      '--log must be an absolute path, not "pair-1.jsonl".'
    )
  })

  it('has no flag for an issue or a checkout, and only a choice takes a model or an effort', () => {
    for (const flag of ['--issue', '--checkout', '--pr']) {
      expect(error(['start-step', '--step', 'build', flag, 'x', ...ID])).toBe(
        `Unknown flag ${flag}.`
      )
    }
    expect(error(['start-step', '--step', 'build', '--model', 'sonnet', ...ID])).toBe(
      'start-step does not take --model.'
    )
    expect(error(['skip-step', '--step', 'before', '--effort', 'low', ...ID])).toBe(
      'skip-step does not take --effort.'
    )
    expect(
      parseError(parseRequestArgs(['answer', '--to', 'worker-1', '--model', 'sonnet', ...ID]))
    ).toBe('answer does not take --model.')
    expect(error(['ask-librarian', '--effort', 'low', ...ID])).toBe(
      'ask-librarian does not take --effort.'
    )
  })
})

describe('parseRequestArgs: choose (#432)', () => {
  it('takes --step and a model, an effort or both, as a request line', () => {
    expect(
      ok(['choose', '--step', 'build', '--model', 'sonnet', '--effort', 'high', ...ID])
    ).toEqual({
      log: '/data/events/app/pair-1.jsonl',
      line: {
        agent: 'taskmaster-1',
        role: 'taskmaster',
        type: 'request',
        request: 'choose',
        step: 'build',
        model: 'sonnet',
        effort: 'high',
        token: 'a1b2c3d4e5f6a7b8'
      }
    })
    // A part not given is left out of the line.
    expect(ok(['choose', '--step', 'review', '--effort=max', ...ID]).line).not.toHaveProperty(
      'model'
    )
    expect(
      ok(['choose', '--step', 'before', '--model', 'claude-haiku-5-5', ...ID]).line
    ).not.toHaveProperty('effort')
  })

  it('needs a step, and a model, an effort or both', () => {
    expect(error(['choose', '--model', 'sonnet', ...ID])).toBe(
      '--step is required: before, build, review or after.'
    )
    expect(error(['choose', '--step', 'lead', '--model', 'sonnet', ...ID])).toBe(
      '--step must be before, build, review or after, not "lead".'
    )
    expect(error(['choose', '--step', 'build', ...ID])).toBe(
      'choose needs --model, --effort or both.'
    )
    expect(error(['choose', '--step', 'build', '--to', 'worker-1', '--model', 'x', ...ID])).toBe(
      'choose does not take --to.'
    )
  })

  it('takes a model name and one of the levels, and says what else to give', () => {
    expect(error(['choose', '--step', 'build', '--model', 'Big Model', ...ID])).toBe(
      '--model must be an alias such as sonnet, or a full model name such as claude-sonnet-5-5, not "Big Model".'
    )
    expect(error(['choose', '--step', 'build', '--effort', 'huge', ...ID])).toBe(
      '--effort must be low, medium, high, xhigh or max, not "huge".'
    )
  })
})

describe('parseRequestArgs: pick (#222)', () => {
  it('takes --step and the name of a role, as a request line', () => {
    expect(ok(['pick', '--step', 'build', '--name', 'game-dev', ...ID])).toEqual({
      log: '/data/events/app/pair-1.jsonl',
      line: {
        agent: 'taskmaster-1',
        role: 'taskmaster',
        type: 'request',
        request: 'pick',
        step: 'build',
        name: 'game-dev',
        token: 'a1b2c3d4e5f6a7b8'
      }
    })
    // The built-in role at the step is a role too: it is the app's to say which may run there.
    expect(ok(['pick', '--step=review', '--name=reviewer', ...ID]).line).toMatchObject({
      step: 'review',
      name: 'reviewer'
    })
  })

  it('needs a step of the path and a role name, and nothing else', () => {
    expect(error(['pick', '--name', 'game-dev', ...ID])).toBe(
      '--step is required: before, build, review or after.'
    )
    expect(error(['pick', '--step', 'lead', '--name', 'game-dev', ...ID])).toBe(
      '--step must be before, build, review or after, not "lead".'
    )
    expect(error(['pick', '--step', 'build', ...ID])).toBe(
      '--name is required: the role to pick, such as worker or game-dev.'
    )
    expect(error(['pick', '--step', 'build', '--name', 'Game Dev', ...ID])).toBe(
      '--name must be a role\'s name, such as worker or game-dev, not "Game Dev".'
    )
    expect(error(['pick', '--step', 'build', '--name', 'game-dev', '--to', 'x', ...ID])).toBe(
      'pick does not take --to.'
    )
    expect(error(['pick', '--step', 'build', '--name', 'game-dev', '--model', 'x', ...ID])).toBe(
      'pick does not take --model.'
    )
  })

  it('is the only request that takes --name', () => {
    expect(error(['start-step', '--step', 'build', '--name', 'game-dev', ...ID])).toBe(
      'start-step does not take --name.'
    )
    expect(
      error(['choose', '--step', 'build', '--model', 'sonnet', '--name', 'game-dev', ...ID])
    ).toBe('choose does not take --name.')
    expect(error(['answer', '--to', 'worker-1', '--name', 'game-dev', ...ID])).toBe(
      'answer does not take --name.'
    )
  })
})

describe('parseRequestArgs: answer (#209)', () => {
  const TEXT = 'The helper is `formatDate` in "src/shared/dates.ts".\nIt takes a `Date`.\n'
  /** Parses with this text on standard input, and counts how often it was read. */
  function parse(argv: string[], text = TEXT) {
    let reads = 0
    const result = parseRequestArgs(argv, () => {
      reads++
      return text
    })
    return { result, reads }
  }

  it('takes --to and the text on standard input, unchanged, as a request line', () => {
    const { result, reads } = parse(['answer', '--to', 'worker-1', ...ID])
    expect(result).toEqual({
      log: '/data/events/app/pair-1.jsonl',
      line: {
        agent: 'taskmaster-1',
        role: 'taskmaster',
        type: 'request',
        request: 'answer',
        to: 'worker-1',
        text: TEXT,
        token: 'a1b2c3d4e5f6a7b8'
      }
    })
    expect(reads).toBe(1)
    // The fields in the order the line is written.
    expect(Object.keys(parsed(result).line)).toEqual([
      'agent',
      'role',
      'type',
      'request',
      'to',
      'text',
      'token'
    ])
  })

  it('needs --to, an agent id, and takes no --step', () => {
    expect(parse(['answer', ...ID]).result).toEqual({
      error: '--to is required: the agent whose question you answer, such as worker-1.'
    })
    expect(parse(['answer', '--to', 'Worker 1', ...ID]).result).toEqual({
      error: '--to must be an agent id, such as worker-1, not "Worker 1".'
    })
    expect(parse(['answer', '--to', 'worker-1', '--step', 'build', ...ID]).result).toEqual({
      error: 'answer does not take --step.'
    })
    expect(parse(['start-step', '--step', 'build', '--to', 'worker-1', ...ID]).result).toEqual({
      error: 'start-step does not take --to.'
    })
  })

  it('says the text goes on standard input when it is given as a word', () => {
    expect(parse(['answer', '--to', 'worker-1', 'the text', ...ID]).result).toEqual({
      error:
        'Give exactly one request, not "answer" "the text". Pass the answer on standard input: <command> answer --to <agent id> <<\'EOF\', the text, then EOF.'
    })
  })

  it('reads standard input only for an answer whose arguments are right', () => {
    expect(parse(['start-step', '--step', 'before', ...ID]).reads).toBe(0)
    expect(parse(['answer', '--to', 'worker-1']).reads).toBe(0)
    expect(parse(['answer', ...ID]).reads).toBe(0)
  })

  it('refuses an empty answer, and one that is too long, saying what to fix', () => {
    for (const empty of ['', '\n', '  \n\t\n']) {
      expect(parse(['answer', '--to', 'worker-1', ...ID], empty).result).toEqual({
        error:
          "The answer is empty. Pass it on standard input: <command> answer --to <agent id> <<'EOF', the text, then EOF."
      })
    }
    const long = 'é'.repeat(MAX_ANSWER_TEXT + 1)
    expect(parse(['answer', '--to', 'worker-1', ...ID], long).result).toEqual({
      error: 'The answer must be at most 8,000 characters, not 8,001.'
    })
    // Exactly at the limit is an answer. Characters are counted, not bytes.
    expect(
      parse(['answer', '--to', 'worker-1', ...ID], 'é'.repeat(MAX_ANSWER_TEXT)).result
    ).not.toHaveProperty('error')
  })
})

describe('parseRequestArgs: ask-librarian (#220)', () => {
  const QUESTION = 'Where is `formatDate` used, and since which commit?\nSee "src/shared".\n'
  /** Parses with this text on standard input, and counts how often it was read. */
  function parse(argv: string[], text = QUESTION) {
    let reads = 0
    const result = parseRequestArgs(argv, () => {
      reads++
      return text
    })
    return { result, reads }
  }

  it('takes the question on standard input, kept as written, as a request line', () => {
    const { result, reads } = parse(['ask-librarian', ...ID])
    expect(result).toEqual({
      log: '/data/events/app/pair-1.jsonl',
      line: {
        agent: 'taskmaster-1',
        role: 'taskmaster',
        type: 'request',
        request: 'ask-librarian',
        text: QUESTION,
        token: 'a1b2c3d4e5f6a7b8'
      }
    })
    expect(reads).toBe(1)
    // The fields in the order the line is written.
    expect(Object.keys(parsed(result).line)).toEqual([
      'agent',
      'role',
      'type',
      'request',
      'text',
      'token'
    ])
  })

  it('takes no --step and no --to, and reads nothing then', () => {
    expect(parse(['ask-librarian', '--step', 'after', ...ID])).toEqual({
      result: { error: 'ask-librarian does not take --step.' },
      reads: 0
    })
    expect(parse(['ask-librarian', '--to', 'librarian-1', ...ID])).toEqual({
      result: { error: 'ask-librarian does not take --to: the app starts the librarian.' },
      reads: 0
    })
    expect(parse(['ask-librarian']).reads).toBe(0)
  })

  it('says the question goes on standard input when it is given as a word', () => {
    expect(parse(['ask-librarian', 'Where is it?', ...ID]).result).toEqual({
      error:
        'Give exactly one request, not "ask-librarian" "Where is it?". Pass the question on standard input: <command> ask-librarian <<\'EOF\', the text, then EOF.'
    })
  })

  it('refuses an empty question, one that is too long and one with control characters', () => {
    for (const empty of ['', '\n', '  \n\t\n']) {
      expect(parse(['ask-librarian', ...ID], empty).result).toEqual({
        error:
          "The question is empty. Pass it on standard input: <command> ask-librarian <<'EOF', the text, then EOF."
      })
    }
    expect(parse(['ask-librarian', ...ID], 'é'.repeat(MAX_ANSWER_TEXT + 1)).result).toEqual({
      error: 'The question must be at most 8,000 characters, not 8,001.'
    })
    expect(parse(['ask-librarian', ...ID], 'é'.repeat(MAX_ANSWER_TEXT)).result).not.toHaveProperty(
      'error'
    )
    expect(parse(['ask-librarian', ...ID], 'a\u001b[31mred').result).toEqual({
      error: 'The question must be plain text: no control characters but tabs and line breaks.'
    })
  })
})

describe('answerTextProblem (#209)', () => {
  it('takes plain text with tabs and line breaks, quotes and backticks', () => {
    expect(answerTextProblem('a\tb\r\nc `d` "e" \'f\' $HOME 🙂')).toBeNull()
  })

  it('refuses other control characters, such as an escape sequence', () => {
    for (const text of ['a\u001b[31mred', 'a\u0000b', 'a\u007fb', 'a\u009bb']) {
      expect(answerTextProblem(text)).toBe(
        'The answer must be plain text: no control characters but tabs and line breaks.'
      )
    }
  })
})
