'use strict'
// The fake `claude`, run by `test/fakes/bin/claude` through `fake-program.cjs`
// when no rule matches: Claude Code's background sessions, the trust prompt and
// the status line. The scripted agents it plays are in `fake-agents.cjs`.
//
// Background sessions: `--bg`, `agents --json [--all]`, `stop <id>`,
// `rm <id>` and `logs <id>`, kept in <dir>/claude-sessions.json. `logs <id>`
// prints `<name> recent output`, with the name in bold, an escape code as the
// real one prints them. Folders listed in
// <dir>/claude-untrusted.json are refused as Claude Code refuses a folder you
// have not trusted.
//
// Without a rule, `claude attach <id>` prints `Attached to <name> (<id>)` and
// answers every line it reads with `<name> heard: <line>`. Each line is also
// appended to <dir>/claude-typed.jsonl as { "id", "name", "line" }, and the
// session turns busy, as a real one does when it gets a prompt. With
// <dir>/claude-attach.json as { "print": "<text>" }, it prints the text after
// its first line, such as a query the terminal answers. The answer reaches it
// with the next line typed, as the start of that line. With { "size": true }
// there, it prints `<name>:size=<cols>x<rows>` at start and whenever its
// terminal is resized, as `fake-tty.cjs` does. Plain `claude` in an
// untrusted folder asks the trust question: Enter means "No, exit", as in the
// real one, and typing `yes` trusts the folder and goes on running.
//
// A session started with --append-system-prompt-file has the brief's text
// kept in <dir>/claude-briefs.json, by session name.
//
// Transcripts and job states are kept in <dir>/claude-home as Claude Code
// keeps them in ~/.claude (docs/wiki/claude-code-models-and-effort.md), and
// the app reads them there through HECATON_E2E_CLAUDE_DIR (#573). A session
// writes its transcript with its first message: a prompt at its start, or a
// line typed into it. A copy started with --resume names the session it came
// from in its job state until then, and one started from a conversation with
// no transcript fails, with no status, and with the reason in its job state.
// `rm <id>` removes its job state and keeps its transcript.
//
// A session listed with `state: "failed"` is one Claude Code could not
// start: `claude attach` refuses it with the reason in its job state, as the
// real one does (#574).
//
// With --settings naming a status line command and canned JSON in
// <dir>/claude-statusline.json, a new background session runs that command
// through /bin/sh, or Git Bash's sh on Windows, with the JSON on stdin, as
// Claude Code does.

const fs = require('node:fs')
const path = require('node:path')
const { runScript } = require('./fake-agents.cjs')
const { readJson, writeAtomic } = require('./fake-state.cjs')

// What the fake `claude` does without a rule. Returns false when it has no
// answer for these arguments.
function fakeClaude(dir, args) {
  return fakeSessions(dir, args) || fakeTrustPrompt(dir, args)
}

// Plain `claude`: an interactive session, or the trust prompt in an untrusted folder.
function fakeTrustPrompt(dir, args) {
  if (args.length !== 0) return false
  const untrustedFile = path.join(dir, 'claude-untrusted.json')
  const untrusted = readJson(untrustedFile, [])
  if (!untrusted.includes(process.cwd())) {
    fs.writeSync(1, 'fake interactive claude\n')
    process.exit(0)
  }
  // Like the real prompt (see docs/wiki/claude-code-sessions.md): Enter
  // takes the default, "No, exit". Typing "yes" trusts the folder, and claude
  // then goes on as an interactive session instead of exiting.
  fs.writeSync(
    1,
    `Do you trust the files in ${process.cwd()}? Type yes to trust it. Enter means No, exit.\n`
  )
  const lines = require('node:readline').createInterface({ input: process.stdin })
  let trusted = false
  lines.on('line', (line) => {
    if (trusted) {
      fs.writeSync(1, `fake interactive claude heard: ${line}\n`)
      return
    }
    if (line.trim().toLowerCase() !== 'yes') {
      fs.writeSync(1, "Claude Code didn't start because this folder isn't trusted.\n")
      process.exit(1)
    }
    trusted = true
    writeAtomic(
      untrustedFile,
      JSON.stringify(untrusted.filter((folder) => folder !== process.cwd()))
    )
    fs.writeSync(1, 'Folder trusted. Welcome to fake interactive claude.\n')
  })
  lines.on('close', () => process.exit(0))
  return true
}

// Background sessions. Returns false when the arguments are not a session command.
function fakeSessions(dir, args) {
  const file = path.join(dir, 'claude-sessions.json')
  const store = readJson(file, { next: 1, sessions: [] })
  const save = () => writeAtomic(file, JSON.stringify(store, null, 2))
  const fail = (message) => {
    fs.writeSync(2, `${message}\n`)
    process.exit(1)
  }

  if (args[0] === 'attach' && args.length === 2) {
    const session = store.sessions.find((candidate) => candidate.id === args[1])
    if (!session) fail(`No background session ${args[1]}`)
    if (session.state === 'failed') {
      // As Claude Code 2.1.352 refused one in the hand check of #574.
      const detail = readJson(jobStateFile(dir, session.id), {}).detail ?? 'it failed'
      fs.writeSync(1, `Session ${session.id} can't start — ${detail}\n`)
      process.exit(1)
    }
    if (session.status === undefined) {
      // Attaching resumes a stopped session (see docs/wiki/claude-code-sessions.md).
      session.status = 'idle'
      session.state = 'done'
      save()
    }
    fs.writeSync(1, `Attached to ${session.name} (${session.id})\n`)
    const attachFile = path.join(dir, 'claude-attach.json')
    if (fs.existsSync(attachFile)) {
      const { print, size } = JSON.parse(fs.readFileSync(attachFile, 'utf8'))
      if (print) fs.writeSync(1, print)
      if (size) {
        const printSize = () =>
          fs.writeSync(1, `${session.name}:size=${process.stdout.columns}x${process.stdout.rows}\n`)
        printSize()
        process.stdout.on('resize', printSize)
      }
    }
    require('node:readline')
      .createInterface({ input: process.stdin })
      .on('line', (line) => {
        fs.appendFileSync(
          path.join(dir, 'claude-typed.jsonl'),
          `${JSON.stringify({ id: session.id, name: session.name, line })}\n`
        )
        // Read the store again: it may have changed since this attach began.
        const current = JSON.parse(fs.readFileSync(file, 'utf8'))
        const now = current.sessions.find((candidate) => candidate.id === session.id)
        if (now && now.status !== undefined) {
          now.status = 'busy'
          now.state = 'working'
          delete now.waitingFor
          writeAtomic(file, JSON.stringify(current, null, 2))
        }
        fs.writeSync(1, `${session.name} heard: ${line}\n`)
        converse(dir, session, line)
        runScript(dir, session.id, line)
      })
      .on('close', () => process.exit(0))
    return true
  }

  if (args[0] === '--bg') {
    const option = (name) => {
      const index = args.indexOf(name)
      return index === -1 ? undefined : args[index + 1]
    }
    const untrustedFile = path.join(dir, 'claude-untrusted.json')
    const untrusted = readJson(untrustedFile, [])
    if (untrusted.includes(process.cwd())) {
      fail(
        `Workspace not trusted. Run \`claude\` in ${process.cwd()} once and accept the trust prompt, then retry.`
      )
    }
    const id = (0xa0000000 + store.next).toString(16).slice(-8)
    const name = option('--name') ?? `session-${store.next}`
    const brief = option('--append-system-prompt-file')
    const optionsWithValues = new Set([
      '--name',
      '--append-system-prompt-file',
      '--plugin-dir',
      '--permission-mode',
      '--settings',
      '--model',
      '--effort',
      '--resume'
    ])
    const allowedAt = args.indexOf('--allowed-tools')
    const positional = allowedAt === -1 ? args : args.slice(0, allowedAt)
    const prompt = positional
      .slice(1)
      .find((arg, i, rest) => !arg.startsWith('--') && !optionsWithValues.has(rest[i - 1]))
    store.next += 1
    const resumed = option('--resume') ?? null
    // Claude Code fails a copy of a conversation it has no transcript of (#573).
    const failed = resumed !== null && !fs.existsSync(transcriptFile(dir, process.cwd(), resumed))
    const session = {
      pid: 50000 + store.next,
      id,
      cwd: process.cwd(),
      kind: 'background',
      startedAt: Date.now(),
      sessionId: `${id}-0000-4000-8000-000000000000`,
      name,
      brief,
      // The model and effort it was asked to run, and the conversation it continues.
      model: option('--model') ?? null,
      effort: option('--effort') ?? null,
      resumed,
      // Without a prompt a session waits idle (see docs/wiki/claude-code-sessions.md).
      // A failed one is listed with no status, as a stopped one is.
      ...(failed
        ? { state: 'failed' }
        : { status: prompt ? 'busy' : 'idle', state: prompt ? 'working' : 'blocked' })
    }
    store.sessions.push(session)
    save()
    writeJobState(dir, session, resumed)
    if (prompt && !failed) converse(dir, session, prompt)
    if (brief) {
      // The brief each session started with, by name, for tests to read.
      const briefsFile = path.join(dir, 'claude-briefs.json')
      const briefs = readJson(briefsFile, {})
      briefs[name] = fs.existsSync(brief) ? fs.readFileSync(brief, 'utf8') : null
      writeAtomic(briefsFile, JSON.stringify(briefs, null, 2))
    }
    runStatusLine(
      dir,
      option('--settings'),
      `${id}-0000-4000-8000-000000000000`,
      option('--model'),
      option('--effort')
    )
    if (prompt && !failed) runScript(dir, id, 'start')
    const note = prompt ? '' : ' (idle — send a prompt to start)'
    fs.writeSync(
      1,
      `backgrounded · ${id} · ${name}${note}\n  claude agents             list sessions\n  claude attach ${id}    open in this terminal\n`
    )
    process.exit(0)
  }

  if (args[0] === 'agents' && args.includes('--json')) {
    const all = args.includes('--all')
    const shown = store.sessions.filter((session) => all || session.status !== undefined)
    fs.writeSync(1, JSON.stringify(shown))
    process.exit(0)
  }

  if (args[0] === 'logs' && args.length === 2) {
    const session = store.sessions.find((candidate) => candidate.id === args[1])
    if (!session) fail(`No background session ${args[1]}`)
    fs.writeSync(1, `\x1b[1m${session.name}\x1b[0m recent output\r\n`)
    process.exit(0)
  }

  if ((args[0] === 'stop' || args[0] === 'rm') && args.length === 2) {
    const session = store.sessions.find((candidate) => candidate.id === args[1])
    if (!session) fail(`No background session ${args[1]}`)
    if (args[0] === 'stop') {
      delete session.status
      delete session.waitingFor
      session.state = 'done'
      fs.writeSync(1, `stopped ${session.id}\n`)
    } else {
      store.sessions = store.sessions.filter((candidate) => candidate !== session)
      fs.rmSync(path.dirname(jobStateFile(dir, session.id)), { recursive: true, force: true })
      fs.writeSync(1, `removed ${session.id}\n`)
    }
    save()
    process.exit(0)
  }

  return false
}

// Where Claude Code keeps a session's transcript: <folder> is the session's
// folder with every character that is not a letter or a digit as a dash, as
// `transcriptFile` in src/main/sessions/claude.ts reads it.
function transcriptFile(dir, cwd, sessionId) {
  const folder = cwd.replace(/[^a-zA-Z0-9]/g, '-')
  return path.join(dir, 'claude-home', 'projects', folder, `${sessionId}.jsonl`)
}

// Where Claude Code keeps a session's job state, as `jobStateFile` in
// src/main/sessions/claude.ts reads it.
function jobStateFile(dir, id) {
  return path.join(dir, 'claude-home', 'jobs', id, 'state.json')
}

// A session's job state, with the conversation it was copied from while it
// has none of its own, and for a copy that failed, why, as Claude Code writes
// it (#574).
function writeJobState(dir, session, copiedFrom) {
  const file = jobStateFile(dir, session.id)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  writeAtomic(
    file,
    JSON.stringify({
      sessionId: session.sessionId,
      cwd: session.cwd,
      ...(copiedFrom ? { copiedFromSessionId: copiedFrom } : {}),
      ...(session.state === 'failed'
        ? { state: 'failed', detail: `source session ${copiedFrom} not found` }
        : {})
    })
  )
}

// A message to a session: its transcript gets it, and a copy no longer names its source.
function converse(dir, session, line) {
  const file = transcriptFile(dir, session.cwd, session.sessionId)
  const first = !fs.existsSync(file)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.appendFileSync(file, `${JSON.stringify({ type: 'user', message: line })}\n`)
  if (first) writeJobState(dir, session, null)
}

// Runs the session's status line command, as Claude Code does after an
// answer, with the canned JSON in <dir>/claude-statusline.json, if there is one.
function runStatusLine(dir, settings, sessionId, model, effort) {
  const cannedFile = path.join(dir, 'claude-statusline.json')
  if (!settings || !fs.existsSync(cannedFile)) return
  const command = JSON.parse(settings).statusLine?.command
  if (!command) return
  const canned = JSON.parse(fs.readFileSync(cannedFile, 'utf8'))
  // The model it runs: the one asked for with --model, named the way Claude
  // Code reports it, or the canned one.
  const running = model
    ? {
        id: model.startsWith('claude-') ? model : `claude-${model}-5-5`,
        display_name: `${model.charAt(0).toUpperCase()}${model.slice(1)} 5.5`
      }
    : canned.model
  // The effort it runs at, as `effort.level`: the one asked for with --effort,
  // or the canned one, as your own setting would be (#103).
  const level = effort ? { level: effort } : canned.effort
  // Claude Code on Windows runs it with Git Bash, whose sh is on the PATH
  // where the checks run (#463).
  const shell = process.platform === 'win32' ? 'sh' : '/bin/sh'
  require('node:child_process').execFileSync(shell, ['-c', command], {
    input: JSON.stringify({ ...canned, model: running, effort: level, session_id: sessionId }),
    stdio: ['pipe', 'ignore', 'ignore']
  })
}

module.exports = { fakeClaude }
