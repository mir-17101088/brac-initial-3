// ESLint 9 flat config. Encodes the ARCHITECTURE §1 browser floor (compat) and the
// §2 folder ownership and import rules (boundaries + restricted syntax).
import js from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import compat from 'eslint-plugin-compat';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

// ---- §2 import rules -------------------------------------------------------
const ELEMENTS = [
  { type: 'app', pattern: 'src/app' },
  { type: 'feature', pattern: 'src/features/*', capture: ['feature'] },
  { type: 'ui', pattern: 'src/ui' },
  { type: 'api', pattern: 'src/api' },
  { type: 'auth', pattern: 'src/auth' },
  { type: 'permissions', pattern: 'src/permissions' },
  { type: 'i18n', pattern: 'src/i18n' },
  { type: 'lib', pattern: 'src/lib' },
  { type: 'styles', pattern: 'src/styles' },
  { type: 'sw', pattern: 'src/sw' },
  { type: 'mocks', pattern: 'mocks' },
];

/** from element type -> element types it may import (imports inside one element are free). */
const ALLOWED = {
  // §2: features import ui, api, auth, permissions, i18n, lib; never another feature.
  feature: ['ui', 'api', 'auth', 'permissions', 'i18n', 'lib'],
  // §2: ui imports only lib, i18n and styles.
  ui: ['lib', 'i18n', 'styles'],
  // Not fixed by §2; kept to the obvious layering. Widen with the orchestrator's OK.
  app: ['ui', 'api', 'auth', 'permissions', 'i18n', 'lib', 'styles'],
  api: ['lib', 'i18n'],
  auth: ['api', 'lib', 'i18n'],
  permissions: ['auth', 'api', 'lib'],
  i18n: ['lib'],
  lib: [],
  styles: [],
  sw: ['lib'],
  mocks: ['api', 'lib'],
};

const boundaryPolicies = [
  // npm packages and Node built-ins are not policed here (§11: no new dependency
  // beyond §1 without the orchestrator's OK is a review rule).
  { allow: { to: { module: { origin: ['external', 'core'] } } } },
  ...Object.entries(ALLOWED)
    .filter(([, to]) => to.length > 0)
    .map(([from, to]) => ({
      from: { element: { type: from } },
      allow: { to: { element: { type: to } } },
    })),
  // The app shell reaches a feature only through its routes.ts or index.ts.
  {
    from: { element: { type: 'app' } },
    allow: { to: { element: { type: 'feature', fileInternalPath: ['routes.ts', 'index.ts'] } } },
  },
  // ...and the mock API only through the browser worker's entry point, imported lazily behind
  // VITE_API_MODE=mock (src/app/mock-api.ts), so production builds drop it.
  {
    from: { element: { type: 'app' } },
    allow: { to: { element: { type: 'mocks', fileInternalPath: ['browser.ts'] } } },
  },
];

// ---- §2 single-owner rules ----------------------------------------------------
const NO_CAPABILITIES = {
  selector: "MemberExpression[property.name='capabilities']",
  message: 'Only src/permissions/ reads me.capabilities. Use can(), <Can> or useCan().',
};
const NO_DANGEROUS_HTML = [
  {
    selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
    message: 'Only ui/RichText may use dangerouslySetInnerHTML.',
  },
  {
    selector: "Property[key.name='dangerouslySetInnerHTML']",
    message: 'Only ui/RichText may use dangerouslySetInnerHTML.',
  },
];
const NO_FETCH_GLOBALS = [
  { name: 'fetch', message: 'Only src/api/client.ts calls fetch. Use the ApiClient.' },
];
const NO_FETCH_PROPS = ['window', 'globalThis', 'self'].map((object) => ({
  object,
  property: 'fetch',
  message: 'Only src/api/client.ts calls fetch. Use the ApiClient.',
}));
// Floor gaps that neither eslint-plugin-compat nor the ES2020 lib catches.
const NO_NEW_ABORT_HELPERS = ['timeout', 'any'].map((property) => ({
  object: 'AbortSignal',
  property,
  message: 'Not in Chrome 84. Use an AbortController with setTimeout.',
}));

// Minimal globals for Node scripts (no extra dependency for the `globals` package).
const NODE_GLOBALS = Object.fromEntries(
  [
    'process',
    'console',
    'URL',
    'Buffer',
    'setTimeout',
    'clearTimeout',
    'AbortController',
    'fetch',
    'URLSearchParams',
  ].map((g) => [g, 'readonly']),
);

export default defineConfig(
  {
    ignores: [
      'dist/',
      'coverage/',
      'playwright-report/',
      'test-results/',
      '.cache/',
      '.lighthouseci/',
      'api/dist/',
      'src/api/generated/',
      'mocks/fixtures/',
      'public/mockServiceWorker.js',
    ],
  },

  js.configs.recommended,

  // TypeScript (type-aware) for all .ts/.tsx.
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },

  // Browser code: React hooks, a11y, Chrome 84 floor, folder boundaries.
  {
    files: ['src/**/*.{ts,tsx}', 'mocks/**/*.ts'],
    extends: [reactHooks.configs.flat['recommended-latest'], jsxA11y.flatConfigs.recommended],
    plugins: { boundaries, compat },
    settings: {
      'boundaries/elements': ELEMENTS,
      'boundaries/include': ['src/**/*', 'mocks/**/*'],
      'import/resolver': { node: { extensions: ['.ts', '.tsx', '.js', '.json'] } },
      // APIs the usage-based core-js chunk (plugin-legacy modernPolyfills) covers.
      polyfills: [],
    },
    rules: {
      'compat/compat': 'error',
      'boundaries/dependencies': ['error', { default: 'disallow', policies: boundaryPolicies }],
      'boundaries/no-unknown-dependencies': 'error',
      'no-restricted-syntax': ['error', NO_CAPABILITIES, ...NO_DANGEROUS_HTML],
      'no-restricted-globals': ['error', ...NO_FETCH_GLOBALS],
      'no-restricted-properties': ['error', ...NO_FETCH_PROPS, ...NO_NEW_ABORT_HELPERS],
    },
  },
  {
    // permissions/ owns reading capabilities; mocks/ is the server side that grants them.
    files: ['src/permissions/**', 'src/api/**', 'mocks/**'],
    rules: { 'no-restricted-syntax': ['error', ...NO_DANGEROUS_HTML] },
  },
  {
    files: ['src/ui/RichText/**'],
    rules: { 'no-restricted-syntax': ['error', NO_CAPABILITIES] },
  },
  {
    // The ApiClient is the one fetch caller; the service worker and mocks are outside the app.
    files: ['src/api/client.ts', 'src/sw/**', 'mocks/**'],
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-properties': ['error', ...NO_NEW_ABORT_HELPERS],
    },
  },

  // Plain JS (configs, Node scripts): no type-aware rules.
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: NODE_GLOBALS },
  },
);
