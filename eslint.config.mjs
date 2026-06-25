import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['playwright.config.ts', 'tests/e2e/**/*.ts', 'public/**', 'public/workbox-*.js']
  },
  ...nextCoreWebVitals,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname
      }
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    //   '@typescript-eslint/no-unsafe-argument': 'error',
    //   '@typescript-eslint/no-unsafe-assignment': 'error',
    //   '@typescript-eslint/no-unsafe-call': 'error',
    //   '@typescript-eslint/no-unsafe-member-access': 'error',
    //   '@typescript-eslint/restrict-plus-operands': 'error'
    }
  }
);
