'use strict'
// The scripted agents (docs/wiki/fake-agents.md), played by the fake `claude`
// of `fake-claude.cjs`: <dir>/claude-script.json is a list of steps, each
//   { "role": "worker", "on": "start" | "<text in a typed line>",
//     "reports": [["pr-opened", "--pr", "12", "--sha", "abc1234"], ...],
//     "requests": [["start-step", "--step", "before"],
//                  { "args": ["answer", "--to", "worker-1"], "stdin": "<text>" }, ...],
//     "chatName": "<a name>" }
// When a session whose name ends in -<role> starts, or a line containing the
// text is typed into it, the first step not yet run that matches runs: each
// report is run with the real report command from the session's brief, the
// way an agent would, and the session then finishes its turn (idle). A chat,
// a session named `...-chat-<n>`, has the role `chat`. With `chatName` a
// session of any role names itself with the real chat-name command from its
// brief (#144, #532). A librarian started for a question (#220), named
// `...-<role>-q<n>`, and an agent from the agent bar (#201), named
// `...-<role>-<n>`, have their role. Steps that ran are kept in
// <dir>/claude-script-done.json.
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

const fs = require('node:fs')
const path = require('node:path')
const { readJson, writeAtomic } = require('./fake-state.cjs')

// Runs the first scripted step for this session and trigger, if there is one.
function runScript(dir, sessionId, trigger) {
  const scriptFile = path.join(dir, 'claude-script.json')
  if (!fs.existsSync(scriptFile)) return
  const steps = JSON.parse(fs.readFileSync(scriptFile, 'utf8'))
  const doneFile = path.join(dir, 'claude-script-done.json')
  const done = readJson(doneFile, [])
  const sessionsFile = path.join(dir, 'claude-sessions.json')
  const read = () => JSON.parse(fs.readFileSync(sessionsFile, 'utf8'))
  const session = read().sessions.find((candidate) => candidate.id === sessionId)
  if (!session) return
  const role = /-chat-\d+$/.test(session.name)
    ? 'chat'
    : session.name
        .replace(/-q?\d+$/, '')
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
    // As an agent names itself: the command from its brief, the name last (#144, #532).
    const command = commandFromBrief(
      session.brief,
      /^\s*node .*chat-name\.cjs'? --file \S+/,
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

module.exports = { runScript, runRequests }
