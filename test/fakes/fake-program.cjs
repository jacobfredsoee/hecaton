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
  const call = { program, args, cwd: process.cwd(), stdin }
  fs.appendFileSync(path.join(dir, 'calls.jsonl'), `${JSON.stringify(call)}\n`)

  const rule = loadRules(dir, program).find((candidate) => matches(candidate, args))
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
