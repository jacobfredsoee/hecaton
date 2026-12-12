import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'test/**/*.test.ts'],
    environment: 'node',
    // The contrast test reads the window's stylesheet as text (#83). Vitest
    // gives every other CSS file to a test as empty.
    css: { include: [/src\/renderer\/src\/styles\.css/] }
  }
})
