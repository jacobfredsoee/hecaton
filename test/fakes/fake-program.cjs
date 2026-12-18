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
// Each call also records which Claude Code session markers (CLAUDECODE,
// CLAUDE_CODE_*, CLAUDE_PID, AI_AGENT, CLAUDE_JOB_DIR) were in its environment,
// as `markers`.
//
// Without a rule, `--version` and `gh auth status` answer as a working,
// signed-in install. The rest is faked by one file for each program:
//
//   fake-claude.cjs      `claude`: background sessions, attach, the trust prompt
//   fake-agents.cjs      the scripted agents the fake `claude` plays
//   fake-caffeinate.cjs  `caffeinate`
//   fake-state.cjs       the state files they share

const fs = require('node:fs')
const path = require('node:path')
const { fakeCaffeinate } = require('./fake-caffeinate.cjs')
const { fakeClaude } = require('./fake-claude.cjs')
const { readJson } = require('./fake-state.cjs')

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
  if (!rule && program === 'claude' && fakeClaude(dir, args)) return
  if (!rule && program === 'caffeinate' && fakeCaffeinate(dir, args)) return
  if (!rule && fakeDefaults(program, args)) return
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
function fakeDefaults(program, args) {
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
  return readJson(path.join(dir, `${program}.json`), [])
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
