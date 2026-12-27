import { defineConfig } from '@playwright/test'
import e2e from './playwright.config'

// `npm run screenshot`: the README's picture of the window, made from demo data
// (#554). It launches the built app as the end-to-end tests do, but it is not
// one of them: `npm run e2e` never runs it, and nothing compares the picture.
export default defineConfig({
  ...e2e,
  testMatch: '*.screenshot.ts',
  workers: 1,
  timeout: 120_000,
  reporter: 'list'
})
