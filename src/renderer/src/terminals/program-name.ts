// The name a terminal's tab shows for the program typed into the Command field.

/**
 * The program's own name, without its folder and, on Windows, its `.exe`:
 * `node` for `/usr/local/bin/node` and for `C:\tools\node.exe` (#582).
 */
export function programName(command: string): string {
  const name = command.split(/[\\/]/).at(-1)
  return name ? name.replace(/\.exe$/i, '') : command
}
