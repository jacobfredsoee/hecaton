// Types for scripts/package.mjs, which the tests import.

/** electron-builder's arguments: the app's version, then the ones given. */
export function builderArgs(version: string, given?: string[]): string[]
