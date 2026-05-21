import js from '@eslint/js';
import tseslint from '@typescript-eslint/eslint-plugin';
import tsparser from '@typescript-eslint/parser';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';

export default [
  {
    ignores: ['dist/', 'node_modules/', 'coverage/', '.vite/'],
  },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      parser: tsparser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
      globals: {
        window: 'readonly',
        document: 'readonly',
        console: 'readonly',
        self: 'readonly',
        Worker: 'readonly',
        URL: 'readonly',
        File: 'readonly',
        FileList: 'readonly',
        FileReader: 'readonly',
        HTMLInputElement: 'readonly',
        HTMLTableElement: 'readonly',
        Blob: 'readonly',
        TextEncoder: 'readonly',
        TextDecoder: 'readonly',
        HTMLDivElement: 'readonly',
        HTMLElement: 'readonly',
        ResizeObserver: 'readonly',
        MouseEvent: 'readonly',
        KeyboardEvent: 'readonly',
        Node: 'readonly',
        Event: 'readonly',
        MutationObserver: 'readonly',
        JSX: 'readonly',
        setTimeout: 'readonly',
        indexedDB: 'readonly',
        clearTimeout: 'readonly',
        performance: 'readonly',
        requestAnimationFrame: 'readonly',
        cancelAnimationFrame: 'readonly',
        crypto: 'readonly',
        getComputedStyle: 'readonly',
        navigator: 'readonly',
        queueMicrotask: 'readonly',
        React: 'readonly',
        URLSearchParams: 'readonly',
        Performance: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        fetch: 'readonly',
        btoa: 'readonly',
        atob: 'readonly',
      },
    },
    plugins: {
      '@typescript-eslint': tseslint,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...js.configs.recommended.rules,
      ...tseslint.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-unused-vars': 'off',
    },
  },
  // Build / tooling config files run in Node, not the browser. Scope
  // `process` to the build pipeline so we don't risk Node globals
  // leaking into the app bundle.
  {
    files: ['vite.config.ts', '*.config.ts', '*.config.js'],
    languageOptions: {
      globals: {
        process: 'readonly',
      },
    },
  },
];