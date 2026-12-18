'use strict'
// What the fake programs share: a state file in the scenario folder, read and
// written the way every fake does it.

const fs = require('node:fs')

// The JSON in a state file, or `fallback` when the file is not there.
function readJson(file, fallback) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback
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

module.exports = { readJson, writeAtomic }
