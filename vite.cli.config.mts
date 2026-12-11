import { defineConfig } from 'vite'

// The report command agents run (src/cli/report.ts), built to one CommonJS
// file with no dependencies: out/cli/report.cjs. It runs under plain node in
// development and under the Electron binary in Node mode in a packaged app.
export default defineConfig({
  build: {
    ssr: 'src/cli/report.ts',
    outDir: 'out/cli',
    emptyOutDir: true,
    target: 'node22',
    minify: false,
    rollupOptions: { output: { format: 'cjs', entryFileNames: 'report.cjs' } }
  },
  ssr: { noExternal: true }
})
