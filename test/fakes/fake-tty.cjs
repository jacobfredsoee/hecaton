'use strict'
// A fake interactive program for terminal tests. Run it with a label:
//
//   node test/fakes/fake-tty.cjs A
//
// It prints `A:size=<cols>x<rows>` at start and whenever its terminal is
// resized, and `A:got=<line>` for every line it reads. A line can have it print
// control characters with `\e` for ESC and `\a` for BEL: typed as they are,
// Windows' console takes some of them for itself (#582).

const { readLines } = require('./fake-terminal.cjs')

const label = process.argv[2] ?? 'fake'
const printSize = () =>
  console.log(`${label}:size=${process.stdout.columns}x${process.stdout.rows}`)

printSize()
process.stdout.on('resize', printSize)
readLines((line) =>
  console.log(`${label}:got=${line.replaceAll('\\e', '\x1b').replaceAll('\\a', '\x07')}`)
)
