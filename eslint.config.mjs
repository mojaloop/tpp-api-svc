import js from '@eslint/js'
import ts from '@typescript-eslint/eslint-plugin'
import globals from 'globals'

export default [
  { ignores: ['coverage/', 'dist/', 'templates/'] },
  js.configs.recommended,
  ...ts.configs['flat/recommended'],
  {
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.node }
    },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      // Same convention as noUnusedParameters in tsconfig.json.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      // TODO: enable once the CommonJS require() calls are converted to imports.
      '@typescript-eslint/no-require-imports': 'off',
      'no-console': 'error',
      'quote-props': ['error', 'as-needed'],
      quotes: ['error', 'single', { avoidEscape: true, allowTemplateLiterals: false }],
      indent: ['error', 2, { SwitchCase: 1 }],
      semi: ['error', 'never']
    }
  },
  {
    files: ['**/*.{js,cjs}'],
    languageOptions: { sourceType: 'commonjs' }
  },
  {
    files: ['test/**/*.ts'],
    languageOptions: { globals: { ...globals.jest } }
  }
]
