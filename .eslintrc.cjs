module.exports = {
  root: true,
  env: { browser: true, node: true, es2022: true },
  parser: '@typescript-eslint/parser',
  parserOptions: { ecmaVersion: 2022, sourceType: 'module', ecmaFeatures: { jsx: true } },
  settings: { react: { version: 'detect' } },
  extends: ['eslint:recommended'],
  plugins: ['react-hooks'],
  ignorePatterns: ['dist', 'node_modules', '.astro', '.vercel', 'src/env.d.ts', '*.cjs'],
  rules: {
    'no-unused-vars': 'off',
    'no-undef': 'off',
    'react-hooks/exhaustive-deps': 'warn',
    'react-hooks/rules-of-hooks': 'error',
  },
};
