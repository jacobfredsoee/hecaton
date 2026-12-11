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
    store.next += 1
    store.sessions.push({
      pid: 50000 + store.next,
      id,
      cwd: process.cwd(),
      kind: 'background',
      startedAt: Date.now(),
      sessionId: `${id}-0000-4000-8000-000000000000`,
      name,
      status: 'busy',
      state: 'working'
    })
    save()
    fs.writeSync(
      1,
      `backgrounded · ${id} · ${name}\n  claude agents             list sessions\n  claude attach ${id}    open in this terminal\n`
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
