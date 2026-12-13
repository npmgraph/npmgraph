import css from '@eslint/css';
import xo, { jsFilesGlob, tsFilesGlob } from 'eslint-config-xo';
import xoReact from 'eslint-config-xo-react';
import byo from 'eslint-plugin-byo';
import reactDoctor from 'eslint-plugin-react-doctor';
import reactYouMightNotNeedAnEffect from 'eslint-plugin-react-you-might-not-need-an-effect';
import { defineConfig } from 'eslint/config';
import selectDom from 'select-dom/eslint-plugin';
import byoRules from './eslint-rules/byo-rules.js';
import noMagicColors from './eslint-rules/no-magic-colors.js';
import noUnnecessaryScss from './eslint-rules/no-unnecessary-scss.js';

const local = {
  rules: {
    'no-magic-colors': noMagicColors,
    'no-unnecessary-scss': noUnnecessaryScss,
  },
};

// To change rule settings or disable rules, add a plain rule entry to an existing object in this config (disabledRules or the tsFilesGlob block).
// Never add new config objects, never import from xo and never reach into xo's config objects.
const disabledRules = [
  // TODO: Gradually review and enable
  '@typescript-eslint/consistent-type-assertions',
  '@typescript-eslint/no-unsafe-argument',
  '@typescript-eslint/no-unsafe-assignment',
  '@typescript-eslint/no-unsafe-member-access',
  '@typescript-eslint/use-unknown-in-catch-callback-variable',
  'unicorn/prefer-iterator-to-array', // TODO: 2027

  // Unwanted
  '@typescript-eslint/naming-convention', // I don't see this happening
  '@typescript-eslint/no-empty-function', // No reason to enforce this
  'import-x/order', // Handled by prettier-plugin-sort-imports
  '@typescript-eslint/no-restricted-types', // TODO: drop exception after https://github.com/xojs/eslint-config-xo/issues/138
  '@typescript-eslint/strict-boolean-expressions', // Too strict
  'capitalized-comments',
  'no-warning-comments',
  'react-doctor/jsx-no-target-blank',
  'react-doctor/no-hydration-branch-on-browser-global', // No server render
  'react-doctor/no-unguarded-browser-global-at-module-scope', // No server render
  'react-doctor/no-unguarded-browser-global-in-render-or-hook-init', // No server render
  'react-doctor/rendering-hydration-mismatch-time', // No server render
  'react/jsx-no-target-blank',
  'require-unicode-regexp',
  'unicorn/no-null', // null ok
];

export default defineConfig([
  // Don't add new objects to this list unless strictly necessary. Extend the existing ones instead
  ...xo({
    browser: true,
    space: true,
    prettier: 'compat',
    gitignore: import.meta.url,
  }),
  ...xoReact({
    space: true,
    prettier: 'compat',
  }),
  {
    files: [tsFilesGlob, jsFilesGlob],
    plugins: { byo },
    rules: {
      'unicorn/no-manually-wrapped-comments': 'error',
      'unicorn/switch-case-braces': ['error', 'avoid'],
      'unicorn/prefer-query-selector': ['error', { allowWithVariables: true }],
      'unicorn/name-replacements': [
        'error',
        {
          replacements: {
            props: false,
            ref: false,
            refs: false,
            pkg: false,
            fn: { callback: true },
            func: { callback: true, function: false },
            els: { elements: true },
            args: false,
            arg: false,
            util: false,
            dist: false,
          },
        },
      ],

      ...byoRules,
    },
  },
  {
    ...reactDoctor.configs.recommended,
    // Warnings are ignored, so make them fail
    rules: Object.fromEntries(
      Object.keys(reactDoctor.configs.recommended.rules).map(rule => [
        rule,
        'error',
      ]),
    ),
  },
  reactYouMightNotNeedAnEffect.configs.strict,
  {
    plugins: { 'select-dom': selectDom },
    rules: { 'select-dom/prefer': 'error' },
  },
  {
    files: ['**/*.css', '**/*.scss'],
    plugins: { byo, css, local },
    language: 'css/css',
    languageOptions: { tolerant: true },
    rules: {
      'local/no-unnecessary-scss': 'error',
      'local/no-magic-colors': 'error',
      'byo/no-custom-radius': [
        'error',
        {
          selector:
            'Declaration[property=/^border(-(top|bottom)-(left|right)|-(start|end)-(start|end))?-radius$/] :matches(Dimension, Percentage)',
          message:
            'Use var(--radius) or var(--radius-full) from source/index.scss instead of a custom border radius',
        },
      ],
    },
  },
  {
    files: [tsFilesGlob, jsFilesGlob, '**/*.css'],
    rules: {
      // https://github.com/sindresorhus/eslint-plugin-unicorn/issues/4027#issuecomment-7003173556
      'unicorn/single-line-block-comment-style': ['error', 'single-line'],

      'unicorn/filename-case': [
        'error',
        { cases: { kebabCase: true, camelCase: true, pascalCase: true } },
      ],
    },
  },
  {
    files: ['README.md'],
    rules: { 'unicorn/filename-case': 'off' },
  },
  // Keep this last so that it overrides every rule enabled above
  {
    rules: Object.fromEntries(disabledRules.map(rule => [rule, 'off'])),
  },
]);
