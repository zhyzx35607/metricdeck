import vue from 'eslint-plugin-vue'
import tsPlugin from '@typescript-eslint/eslint-plugin'
import tsParser from '@typescript-eslint/parser'

export default [
  { ignores: ['dist/**', 'node_modules/**'] },
  ...vue.configs['flat/recommended'],
  { plugins: { '@typescript-eslint': tsPlugin } },
  {
    files: ['**/*.ts'],
    languageOptions: { parser: tsParser },
    rules: { 'no-unused-vars': 'off' }
  },
  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tsParser, extraFileExtensions: ['.vue'] } },
    rules: { 'no-unused-vars': 'off' }
  }
]
