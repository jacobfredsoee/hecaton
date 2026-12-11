'use strict'
// A fake command-line program for tests. `test/fakes/bin/claude` and
// `test/fakes/bin/gh` run this. It reads the scenario folder named by
// HECATON_FAKE_DIR:
//
//   <dir>/<program>.json  a list of rules. The first rule that matches the
//                         arguments decides the output:
//                         { "args": [...] }        exact arguments, or
//                         { "argsPrefix": [...] }  arguments that start so,
//                         plus "stdout", "stderr", "exitCode" and "delayMs".
//   <dir>/calls.jsonl     every call is appended here as
//                         { "program", "args", "cwd", "stdin" }.
//
// With no matching rule it prints what it was called with and exits 99, so a
// test that forgot a rule fails loudly. It never runs the real program.
//
// The fake `claude` also knows background sessions when no rule matches:
// `--bg`, `agents --json [--all]`, `stop <id>` and `rm <id>`, kept in
// <dir>/claude-sessions.json. Folders listed in <dir>/claude-untrusted.json are
// refused as Claude Code refuses a folder you have not trusted.
//
// Without a rule, `claude attach <id>` prints `Attached to <name> (<id>)` and
// answers every line it reads with `<name> heard: <line>`. Each line is also
// appended to <dir>/claude-typed.jsonl as { "id", "name", "line" }, and the
// session turns busy, as a real one does when it gets a prompt. Plain `claude` in an
// untrusted folder asks the trust question: Enter means "No, exit", as in the
// real one, and typing `yes` trusts the folder and goes on running.
// `--version` and `gh auth status` answer as a working, signed-in install.
//
// Each call also records which Claude Code session markers (CLAUDECODE,
// CLAUDE_CODE_*, CLAUDE_PID, AI_AGENT) were in its environment, as `markers`.

const fs = require('node:fs')
const path = require('node:path')

const NO_RULE_EXIT_CODE = 99

function main(program) {
  const dir = process.env.HECATON_FAKE_DIR
  const args = process.argv.slice(2)
  if (!dir) {
    fs.writeSync(2, `fake ${program}: HECATON_FAKE_DIR is not set\n`)
    process.exit(NO_RULE_EXIT_CODE)
  }

  const stdin = process.stdin.isTTY ? '' : readStdin()
  const markers = Object.keys(process.env)
    .filter((name) => /^(CLAUDECODE|CLAUDE_CODE_|CLAUDE_PID$|AI_AGENT$)/.test(name))
    .sort()
  const call = { program, args, cwd: process.cwd(), stdin, markers }
  fs.appendFileSync(path.join(dir, 'calls.jsonl'), `${JSON.stringify(call)}\n`)

  const rule = loadRules(dir, program).find((candidate) => matches(candidate, args))
  if (!rule && program === 'claude' && fakeSessions(dir, args)) return
  if (!rule && fakeDefaults(dir, program, args)) return
  if (!rule) {
    fs.writeSync(2, `fake ${program}: no rule for arguments ${JSON.stringify(args)}\n`)
    process.exit(NO_RULE_EXIT_CODE)
  }

  if (rule.delayMs) sleep(rule.delayMs)
  // Synchronous writes, so nothing is lost when the process exits.
  if (rule.stdout) fs.writeSync(1, rule.stdout)
  if (rule.stderr) fs.writeSync(2, rule.stderr)
  process.exit(rule.exitCode ?? 0)
}

// Answers that need no rule. Returns false when there is none for these arguments.
function fakeDefaults(dir, program, args) {
  if (args.length === 1 && args[0] === '--version') {
    fs.writeSync(
      1,
      program === 'gh' ? 'gh version 2.83.0 (fake)\n' : '2.1.332 (Claude Code, fake)\n'
    )
    process.exit(0)
  }
  if (program === 'gh' && args[0] === 'auth' && args[1] === 'status') {
    fs.writeSync(1, 'github.com\n  ✓ Logged in to github.com account fake-user\n')
    process.exit(0)
  }
  if (program === 'claude' && args.length === 0) {
    const untrustedFile = path.join(dir, 'claude-untrusted.json')
    const untrusted = fs.existsSync(untrustedFile)
      ? JSON.parse(fs.readFileSync(untrustedFile, 'utf8'))
      : []
    if (!untrusted.includes(process.cwd())) {
      fs.writeSync(1, 'fake interactive claude\n')
      process.exit(0)
    }
    // Like the real prompt (design section 4): Enter takes the default, "No,
    // exit". Typing "yes" trusts the folder, and claude then goes on as an
    // interactive session instead of exiting.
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
      fs.writeFileSync(
        untrustedFile,
        JSON.stringify(untrusted.filter((folder) => folder !== process.cwd()))
      )
      fs.writeSync(1, 'Folder trusted. Welcome to fake interactive claude.\n')
    })
    lines.on('close', () => process.exit(0))
    return true
  }
  return false
}

// Background sessions. Returns false when the arguments are not a session command.
function fakeSessions(dir, args) {
  const file = path.join(dir, 'claude-sessions.json')
  const store = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, 'utf8'))
    : { next: 1, sessions: [] }
  const save = () => fs.writeFileSync(file, JSON.stringify(store, null, 2))
  const fail = (message) => {
    fs.writeSync(2, `${message}\n`)
    process.exit(1)
  }

  if (args[0] === 'attach' && args.length === 2) {
    const session = store.sessions.find((candidate) => candidate.id === args[1])
    if (!session) fail(`No background session ${args[1]}`)
    if (session.status === undefined) {
      // Attaching resumes a stopped session (design section 4).
      session.status = 'idle'
      session.state = 'done'
      save()
    }
    fs.writeSync(1, `Attached to ${session.name} (${session.id})\n`)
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
          fs.writeFileSync(file, JSON.stringify(current, null, 2))
        }
        fs.writeSync(1, `${session.name} heard: ${line}\n`)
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
    const untrusted = fs.existsSync(untrustedFile)
      ? JSON.parse(fs.readFileSync(untrustedFile, 'utf8'))
      : []
    if (untrusted.includes(process.cwd())) {
      fail(
        `Workspace not trusted. Run \`claude\` in ${process.cwd()} once and accept the trust prompt, then retry.`
      )
    }
    const id = (0xa0000000 + store.next).toString(16).slice(-8)
    const name = option('--name') ?? `session-${store.next}`
    const optionsWithValues = new Set([
      '--name',
      '--append-system-prompt-file',
      '--permission-mode'
    ])
    const allowedAt = args.indexOf('--allowed-tools')
    const positional = allowedAt === -1 ? args : args.slice(0, allowedAt)
    const prompt = positional
      .slice(1)
      .find((arg, i, rest) => !arg.startsWith('--') && !optionsWithValues.has(rest[i - 1]))
    store.next += 1
    store.sessions.push({
      pid: 50000 + store.next,
      id,
      cwd: process.cwd(),
      kind: 'background',
      startedAt: Date.now(),
      sessionId: `${id}-0000-4000-8000-000000000000`,
      name,
      // Without a prompt a session waits idle (design section 4).
      status: prompt ? 'busy' : 'idle',
      state: prompt ? 'working' : 'blocked'
    })
    save()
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
      fs.writeSync(1, `removed ${session.id}\n`)
    }
    save()
    process.exit(0)
  }

  return false
}

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8')
  } catch {
    return ''
  }
}

function loadRules(dir, program) {
  const file = path.join(dir, `${program}.json`)
  if (!fs.existsSync(file)) return []
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function matches(rule, args) {
  if (rule.args) {
    return rule.args.length === args.length && rule.args.every((arg, i) => arg === args[i])
  }
  if (rule.argsPrefix) {
    return rule.argsPrefix.every((arg, i) => arg === args[i])
  }
  return false
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

module.exports = { main }
