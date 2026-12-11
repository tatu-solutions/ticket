module.exports = {
  root: true,
  env: {
    node: true,
    es2022: true,
    mocha: true
  },
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module'
  },
  extends: ['eslint:recommended'],
  rules: {
    // Avisos em vez de erros para padrões legados existentes; erros reservados a bugs reais
    'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    'no-case-declarations': 'warn',
    'no-useless-escape': 'warn',
    'no-empty': ['warn', { allowEmptyCatch: true }],
    'no-prototype-builtins': 'warn',
    'no-control-regex': 'warn',
    'no-constant-condition': 'warn',
    'no-undef': 'error',
    'no-dupe-keys': 'error',
    'no-dupe-args': 'error',
    'no-duplicate-case': 'error',
    'no-const-assign': 'error',
    'no-unreachable': 'error',
    'no-redeclare': 'error'
  },
  overrides: [
    {
      files: ['**/*.cjs'],
      parserOptions: {
        sourceType: 'script'
      }
    }
  ]
};
