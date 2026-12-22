import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import { defineConfig, globalIgnores } from 'eslint/config';

function noImports(files, folders) {
  return {
    files,
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: `^(\\.\\./)+(${folders.join('|')})(/|$)` }] }],
    },
  };
}

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  // Dependencies point inward: the engine knows nothing of the front end, readers nothing of tax rules, and shared
  // state nothing of the screens. A later entry replaces the rule, so each one lists everything it forbids.
  noImports(['src/{tax,pipeline,rates,reference}/**'], ['app', 'features', 'contexts', 'components']),
  noImports(['src/{core,brokers}/**'], ['app', 'features', 'contexts', 'components', 'tax', 'pipeline']),
  noImports(['src/{contexts,components,lib}/**'], ['app', 'features']),
  prettier,
]);
