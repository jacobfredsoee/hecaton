import { defineConfig } from 'vite'

// The commands agents and sessions run, each built to one CommonJS file with
// no dependencies: the report command (src/cli/report.ts, out/cli/report.cjs)
// and the status line command (src/cli/statusline.ts, out/cli/statusline.cjs).
// They run under plain node in development and under the Electron binary in
// Node mode in a packaged app.
export default defineConfig({
  build: {
    ssr: true,
    outDir: 'out/cli',
    emptyOutDir: true,
    target: 'node22',
    minify: false,
    rollupOptions: {
      input: { report: 'src/cli/report.ts', statusline: 'src/cli/statusline.ts' },
      output: { format: 'cjs', entryFileNames: '[name].cjs' }
    }
  },
  ssr: { noExternal: true }
})
