import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import react from 'eslint-plugin-react'
import { defineConfig, globalIgnores } from 'eslint/config'
import { eduvlePlugin } from './eslint/eduvle-guardrails-plugin.js'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    plugins: {
      react,
      eduvle: eduvlePlugin,
    },
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-script-url': 'error',
      // Core no-unused-vars does not treat JSX identifiers (e.g. motion in
      // <motion.div>) as used; this companion rule does.
      'react/jsx-uses-vars': 'error',
      // Prevents the class of bug that caused the original
      // "User is not defined" runtime crash (forensic report V1).
      // JSX identifiers must resolve to an in-scope binding.
      'react/jsx-no-undef': 'error',
      'eduvle/no-adr0005-leaks': 'error',
      'eduvle/no-student-em-dash': 'error',
      'eduvle/no-user-metadata-authz': 'error',
      'eduvle/no-unsafe-dom-sink': 'error',
      'eduvle/no-client-secrets': 'error',
      'eduvle/no-hardcoded-backend-url': 'error',
      'eduvle/no-bloated-or-shallow-file': 'error',
    },
    settings: {
      react: {
        version: 'detect',
      },
    },
  },
  {
    // Student-mode sanitizer intentionally matches forbidden ADR-0005/em-dash patterns.
    files: ['src/lib/studentModeText.js'],
    rules: {
      'eduvle/no-adr0005-leaks': 'off',
      'eduvle/no-student-em-dash': 'off',
    },
  },
  {
    // Canonical API base URL fallback lives exclusively in apiClient.js.
    files: ['src/lib/apiClient.js'],
    rules: {
      'eduvle/no-hardcoded-backend-url': 'off',
    },
  },
  {
    // Node-based ESLint config & plugin files.
    files: ['eslint.config.js', 'eslint/**/*.js'],
    languageOptions: {
      globals: { ...globals.node },
    },
    rules: {
      'eduvle/no-adr0005-leaks': 'off',
      'eduvle/no-student-em-dash': 'off',
      'eduvle/no-user-metadata-authz': 'off',
      'eduvle/no-unsafe-dom-sink': 'off',
      'eduvle/no-client-secrets': 'off',
      'eduvle/no-hardcoded-backend-url': 'off',
    },
  },
  {
    // Unit & Playwright tests assert against forbidden strings, user_metadata spoofing, etc.
    files: ['src/**/*.test.{js,jsx}', 'eslint/**/*.test.js', 'tests/**/*.js'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      'eduvle/no-adr0005-leaks': 'off',
      'eduvle/no-student-em-dash': 'off',
      'eduvle/no-user-metadata-authz': 'off',
      'eduvle/no-unsafe-dom-sink': 'off',
      'eduvle/no-hardcoded-backend-url': 'off',
      'no-script-url': 'off',
    },
  },
  {
    files: ['playwright.config.js'],
    languageOptions: {
      globals: { ...globals.node },
    },
    rules: {
      'eduvle/no-hardcoded-backend-url': 'off',
    },
  },
])
