import { defineConfig } from 'eslint/config';
import js from '@eslint/js';

export default defineConfig([
    {
        ignores: ['app/**'],
    },
    {
        name: 'performance-tests',
        files: ['tests/performance/**/*.js'],
        plugins: {
            js,
        },
        extends: ['js/recommended'],
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: {
                __ENV: 'readonly',
                __ITER: 'readonly',
                __VU: 'readonly',
            },
        },
    },
]);
