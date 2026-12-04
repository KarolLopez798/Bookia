// Configuración compartida de ESLint (flat config) para todo el monorepo
import js from '@eslint/js';
import globals from 'globals';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/coverage/**',
      '**/dist/**',
      'specs/**',
      '.specify/**',
      '.claude/**',
    ],
  },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      'max-lines': ['error', { max: 300 }],
      'no-console': ['warn', { allow: ['warn', 'error', 'info'] }],
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  // El controlador nativo se salta las reglas de propiedad (V3, research V3-R11)
  {
    files: ['backend/src/**/*.js'],
    ignores: ['backend/src/scripts/**', 'backend/src/services/coverStorage.js'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          property: 'collection',
          message: 'Usa el modelo: Model.collection no pasa por ownerPolicy.',
        },
      ],
    },
  },
  // SPA de React: JSX, globales del navegador y reglas de los hooks
  {
    files: ['frontend/src/**/*.{js,jsx}', 'frontend/tests/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'max-lines': ['error', { max: 300 }],
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  // Service worker de los avisos push: se sirve tal cual, sin pasar por Vite
  {
    files: ['frontend/public/sw.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.serviceworker } },
  },
  prettier,
];
