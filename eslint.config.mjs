import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores(['out/', 'dist/', 'release/', 'coverage/', 'test-results/', 'playwright-report/']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser }
  },
  {
    files: [
      'src/main/**',
      'src/preload/**',
      'src/cli/**',
      'e2e/**',
      'test/**',
      'scripts/**',
      '*.config.*'
    ],
    languageOptions: { globals: globals.node }
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
    rules: { '@typescript-eslint/no-require-imports': 'off' }
  },
  {
    // Only the platform module spawns processes (CLAUDE.md, docs/wiki/architecture.md).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/main/platform/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: ['child_process', 'node:child_process', 'node-pty'].map((name) => ({
            name,
            message: 'Only src/main/platform/ may spawn processes.'
          }))
        }
      ]
    }
  }
)
