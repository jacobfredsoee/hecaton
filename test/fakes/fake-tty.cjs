'use strict'
// A fake interactive program for terminal tests. Run it with a label:
//
//   node test/fakes/fake-tty.cjs A
//
// It prints `A:size=<cols>x<rows>` at start and whenever its terminal is
// resized, and `A:got=<line>` for every line it reads.

const readline = require('node:readline')

const label = process.argv[2] ?? 'fake'
const printSize = () =>
  console.log(`${label}:size=${process.stdout.columns}x${process.stdout.rows}`)

printSize()
process.stdout.on('resize', printSize)
readline
  .createInterface({ input: process.stdin })
  .on('line', (line) => console.log(`${label}:got=${line}`))
  .on('close', () => process.exit(0))
