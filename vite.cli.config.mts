import { defineConfig } from 'vite'

// The commands agents and sessions run, each built to one CommonJS file that
// needs no node_modules: code the commands share is built into chunks in
// out/cli/assets/, which the files load. The report command (src/cli/report.ts,
// out/cli/report.cjs), the request command (src/cli/request.ts, out/cli/request.cjs, #208), the
// status command (src/cli/team-status.ts, out/cli/status.cjs, #210), the
// status line command (src/cli/statusline.ts, out/cli/statusline.cjs) and
// the command a chat names itself with (src/cli/chat-name.ts,
// out/cli/chat-name.cjs, #144) and the guard that keeps a team's agents in
// their checkout (src/cli/guard.ts, out/cli/guard.cjs, #300).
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
      input: {
        report: 'src/cli/report.ts',
        request: 'src/cli/request.ts',
        status: 'src/cli/team-status.ts',
        statusline: 'src/cli/statusline.ts',
        'chat-name': 'src/cli/chat-name.ts',
        guard: 'src/cli/guard.ts'
      },
      output: { format: 'cjs', entryFileNames: '[name].cjs' }
    }
  },
  ssr: { noExternal: true }
})
