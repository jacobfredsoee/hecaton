'use strict'
// How the fake programs read a terminal: whole lines, as a macOS or Linux
// terminal hands them over, and its size.
//
// Windows' console does not hand a line over as it was typed while it edits
// the line itself: it reads ESC as "clear the line", and tells a program of a
// new size only when that program reads key by key. So there the fakes read key
// by key, as Claude Code does, and echo and split the lines themselves (#582).

const keyByKey = process.platform === 'win32' && process.stdin.isTTY

// Calls `onLine` with each line read, without its end. The program exits when
// its input ends.
function readLines(onLine) {
  if (!keyByKey) {
    require('node:readline')
      .createInterface({ input: process.stdin })
      .on('line', onLine)
      .on('close', () => process.exit(0))
    return
  }
  let line = ''
  process.stdin.setRawMode(true)
  process.stdin.setEncoding('utf8')
  process.stdin.on('data', (data) => {
    // Ctrl+C ends the program, as it does where the terminal reads the lines.
    if (data.includes('\x03')) process.exit(130)
    for (const part of data.split(/(\r)/)) {
      if (part !== '\r') {
        // A terminal echoes ESC as ^[.
        process.stdout.write(part.replaceAll('\x1b', '^['))
        line += part
        continue
      }
      process.stdout.write('\r\n')
      const whole = line
      line = ''
      onLine(whole)
    }
  })
  process.stdin.on('end', () => process.exit(0))
}

module.exports = { readLines }
