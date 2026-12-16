'use strict'
// A fake command-line program for tests. `test/fakes/bin/claude`,
// `test/fakes/bin/gh` and `test/fakes/bin/caffeinate` run this. It reads the
// scenario folder named by HECATON_FAKE_DIR:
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
// session turns busy, as a real one does when it gets a prompt. With
// <dir>/claude-attach.json as { "print": "<text>" }, it prints the text after
// its first line, such as a query the terminal answers. The answer reaches it
// with the next line typed, as the start of that line. Plain `claude` in an
// untrusted folder asks the trust question: Enter means "No, exit", as in the
// real one, and typing `yes` trusts the folder and goes on running.
// `--version` and `gh auth status` answer as a working, signed-in install.
//
// Each call also records which Claude Code session markers (CLAUDECODE,
// CLAUDE_CODE_*, CLAUDE_PID, AI_AGENT, CLAUDE_JOB_DIR) were in its environment,
// as `markers`.
//
// A session started with --append-system-prompt-file has the brief's text
// kept in <dir>/claude-briefs.json, by session name.
//
// With --settings naming a status line command and canned JSON in
// <dir>/claude-statusline.json, a new background session runs that command
// through /bin/sh with the JSON on stdin, as Claude Code does.
//
// Scripted agents: <dir>/claude-script.json is a list of steps, each
//   { "role": "worker", "on": "start" | "<text in a typed line>",
//     "reports": [["pr-opened", "--pr", "12", "--sha", "abc1234"], ...],
//     "requests": [["start-step", "--step", "before"],
//                  { "args": ["answer", "--to", "worker-1"], "stdin": "<text>" }, ...],
//     "chatName": "<a name>" }
// When a session whose name ends in -<role> starts, or a line containing the
// text is typed into it, the first step not yet run that matches runs: each
// report is run with the real report command from the session's brief, the
// way an agent would, and the session then finishes its turn (idle). A chat,
// a session named `...-chat-<n>`, has the role `chat`; with `chatName` it
// names itself with the real chat-name command from its brief (#144). A
// librarian started for a question (#220), named `...-<role>-q<n>`, has its
// role. Steps that ran are kept in <dir>/claude-script-done.json.
//
// Each of a step's `requests` (#208) runs after its reports, with the real
// request command: the one next to the report command in the brief, with the
// same four flags. A request is its arguments, or `{ args, stdin }` to pass
// text on standard input, as an answer is passed (#209). A request waits for
// the app's answer, which the app gives
// in a run of its own, so they run in the background, as in a real
// background session, and the turn ends when they are done. What each
// printed, and its exit code, is appended to <dir>/claude-requests.jsonl as
// { "id", "args", "status", "stdout", "stderr" }.
//
// The fake `caffeinate` (#114) keeps nothing awake. Like `caffeinate -i -w
// <pid>`, it runs until the process <pid> ends or it is stopped. While it runs
// it is listed in <dir>/caffeinate/<its own pid>.json with its arguments.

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
    .filter((name) => /^(CLAUDECODE|CLAUDE_CODE_|CLAUDE_PID$|AI_AGENT$|CLAUDE_JOB_DIR$)/.test(name))
    .sort()
  const call = { program, args, cwd: process.cwd(), stdin, markers }
  fs.appendFileSync(path.join(dir, 'calls.jsonl'), `${JSON.stringify(call)}\n`)

  const rule = loadRules(dir, program).find((candidate) => matches(candidate, args))
  if (!rule && program === 'claude' && fakeSessions(dir, args)) return
  if (!rule && program === 'caffeinate' && fakeCaffeinate(dir, args)) return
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
  return false
}

// Writes a state file in one step: to a temporary file, then renamed over the
// old one. Fake processes and the test read and write these files at the same
// time; a plain write empties the file first, so a reader in between saw no
// sessions at all, and writing that back lost every session.
function writeAtomic(file, text) {
  const temporary = `${file}.${process.pid}.tmp`
  fs.writeFileSync(temporary, text)
  fs.renameSync(temporary, file)
}

// Background sessions. Returns false when the arguments are not a session command.
function fakeSessions(dir, args) {
  const file = path.join(dir, 'claude-sessions.json')
  const store = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, 'utf8'))
    : { next: 1, sessions: [] }
  const save = () => writeAtomic(file, JSON.stringify(store, null, 2))
  const fail = (message) => {
    fs.writeSync(2, `${message}\n`)
    process.exit(1)
  }

  if (args[0] === 'attach' && args.length === 2) {
    const session = store.sessions.find((candidate) => candidate.id === args[1])
    if (!session) fail(`No background session ${args[1]}`)
    if (session.status === undefined) {
      // Attaching resumes a stopped session (see docs/wiki/claude-code-sessions.md).
      session.status = 'idle'
      session.state = 'done'
      save()
    }
    fs.writeSync(1, `Attached to ${session.name} (${session.id})\n`)
    const attachFile = path.join(dir, 'claude-attach.json')
    if (fs.existsSync(attachFile)) {
      const { print } = JSON.parse(fs.readFileSync(attachFile, 'utf8'))
      if (print) fs.writeSync(1, print)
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
    store.sessions.push({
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
      resumed: option('--resume') ?? null,
      // Without a prompt a session waits idle (see docs/wiki/claude-code-sessions.md).
      status: prompt ? 'busy' : 'idle',
      state: prompt ? 'working' : 'blocked'
    })
    save()
    if (brief) {
      // The brief each session started with, by name, for tests to read.
      const briefsFile = path.join(dir, 'claude-briefs.json')
      const briefs = fs.existsSync(briefsFile)
        ? JSON.parse(fs.readFileSync(briefsFile, 'utf8'))
        : {}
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
    if (prompt) runScript(dir, id, 'start')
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
  require('node:child_process').execFileSync('/bin/sh', ['-c', command], {
    input: JSON.stringify({ ...canned, model: running, effort: level, session_id: sessionId }),
    stdio: ['pipe', 'ignore', 'ignore']
  })
}

// Runs the first scripted step for this session and trigger, if there is one.
function runScript(dir, sessionId, trigger) {
  const scriptFile = path.join(dir, 'claude-script.json')
  if (!fs.existsSync(scriptFile)) return
  const steps = JSON.parse(fs.readFileSync(scriptFile, 'utf8'))
  const doneFile = path.join(dir, 'claude-script-done.json')
  const done = fs.existsSync(doneFile) ? JSON.parse(fs.readFileSync(doneFile, 'utf8')) : []
  const sessionsFile = path.join(dir, 'claude-sessions.json')
  const read = () => JSON.parse(fs.readFileSync(sessionsFile, 'utf8'))
  const session = read().sessions.find((candidate) => candidate.id === sessionId)
  if (!session) return
  const role = /-chat-\d+$/.test(session.name)
    ? 'chat'
    : session.name
        .replace(/-q\d+$/, '')
        .split('-')
        .pop()
  const index = steps.findIndex(
    (step, i) =>
      !done.includes(i) &&
      step.role === role &&
      (trigger === 'start' ? step.on === 'start' : step.on !== 'start' && trigger.includes(step.on))
  )
  if (index === -1) return
  done.push(index)
  writeAtomic(doneFile, JSON.stringify(done))
  const step = steps[index]
  if (step.chatName !== undefined) {
    // As a chat names itself: the command from its brief, the name last (#144).
    const command = commandFromBrief(
      session.brief,
      /^\s*node .*chat-name\.cjs --file \S+/,
      '--file'
    )
    require('node:child_process').execFileSync(process.execPath, [...command, step.chatName], {
      stdio: 'ignore'
    })
  }
  if (step.reports?.length) {
    const command = commandFromBrief(session.brief, /^\s*node .*--token \S+/, '--token')
    for (const args of step.reports) {
      require('node:child_process').execFileSync(process.execPath, [...command, ...args], {
        stdio: 'ignore'
      })
    }
  }
  if (step.requests?.length) {
    const report = commandFromBrief(session.brief, /^\s*node .*--token \S+/, '--token')
    const command = [report[0].replace(/report\.cjs$/, 'request.cjs'), ...report.slice(1)]
    const job = JSON.stringify({ command, requests: step.requests })
    require('node:child_process')
      .spawn(
        process.execPath,
        [
          '-e',
          'require(process.argv[1]).runRequests(...process.argv.slice(2))',
          __filename,
          dir,
          sessionId,
          job
        ],
        { detached: true, stdio: 'ignore' }
      )
      .unref()
    return
  }
  endTurn(dir, sessionId)
}

// Runs a step's requests one after another, in the background, and keeps
// what each printed. Then the turn is over.
function runRequests(dir, sessionId, job) {
  const { command, requests } = JSON.parse(job)
  for (const request of requests) {
    const { args, stdin } = Array.isArray(request) ? { args: request, stdin: '' } : request
    const run = require('node:child_process').spawnSync(process.execPath, [...command, ...args], {
      encoding: 'utf8',
      input: stdin
    })
    const result = {
      id: sessionId,
      args,
      status: run.status,
      stdout: run.stdout,
      stderr: run.stderr
    }
    fs.appendFileSync(path.join(dir, 'claude-requests.jsonl'), `${JSON.stringify(result)}\n`)
  }
  endTurn(dir, sessionId)
}

// The session finishes its turn: idle, unless it was stopped meanwhile.
function endTurn(dir, sessionId) {
  const sessionsFile = path.join(dir, 'claude-sessions.json')
  const store = JSON.parse(fs.readFileSync(sessionsFile, 'utf8'))
  const now = store.sessions.find((candidate) => candidate.id === sessionId)
  if (now && now.status !== undefined) {
    now.status = 'idle'
    now.state = 'done'
    writeAtomic(sessionsFile, JSON.stringify(store, null, 2))
  }
}

// A command from a brief, as words up to the value of its last flag, without
// the program: the report command `node <script> --log … --token …`, or the
// chat-name command `node <script> --file …`. The brief gives it as a shell
// line with single quotes.
function commandFromBrief(briefFile, pattern, lastFlag) {
  const text = fs.readFileSync(briefFile, 'utf8')
  const line = text.split('\n').find((candidate) => pattern.test(candidate))
  if (!line) throw new Error(`No command like ${pattern} in ${briefFile}`)
  const words = []
  let word = ''
  let quoted = false
  let any = false
  for (const char of line.trim()) {
    if (char === "'") {
      quoted = !quoted
      any = true
    } else if (char === ' ' && !quoted) {
      if (any) words.push(word)
      word = ''
      any = false
    } else {
      word += char
      any = true
    }
  }
  if (any) words.push(word)
  const end = words.indexOf(lastFlag) + 2
  return words.slice(1, end)
}

// Runs like `caffeinate -w <pid>`: until the process <pid> ends, or until a
// signal stops it. It is listed in <dir>/caffeinate/ while it runs.
function fakeCaffeinate(dir, args) {
  const at = args.indexOf('-w')
  const watched = at === -1 ? null : Number(args[at + 1])
  const runningDir = path.join(dir, 'caffeinate')
  fs.mkdirSync(runningDir, { recursive: true })
  const file = path.join(runningDir, `${process.pid}.json`)
  writeAtomic(file, JSON.stringify({ pid: process.pid, args }))
  const unlist = () => fs.rmSync(file, { force: true })
  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
    process.once(signal, () => {
      unlist()
      // Ends by the signal, as the real one does.
      process.kill(process.pid, signal)
    })
  }
  setInterval(() => {
    if (watched !== null && !isRunning(watched)) {
      unlist()
      process.exit(0)
    }
  }, 100)
  return true
}

function isRunning(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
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

module.exports = { main, runRequests }
