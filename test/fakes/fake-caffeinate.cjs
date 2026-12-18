'use strict'
// The fake `caffeinate` (#114), run by `test/fakes/bin/caffeinate` through
// `fake-program.cjs` when no rule matches. It keeps nothing awake. Like
// `caffeinate -i -w <pid>`, it runs until the process <pid> ends or it is
// stopped. While it runs it is listed in <dir>/caffeinate/<its own pid>.json
// with its arguments.

const fs = require('node:fs')
const path = require('node:path')
const { writeAtomic } = require('./fake-state.cjs')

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

module.exports = { fakeCaffeinate }
