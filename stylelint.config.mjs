export default {
  extends: ['stylelint-config-standard'],
  rules: {
    // Existing styles intentionally layer selectors across component sections.
    'no-descending-specificity': null,
    // The site already uses stable BEM-style and double-underscore class names.
    'selector-class-pattern': null,
    // Some deliberate cascade overrides repeat the same selector later in the file.
    'no-duplicate-selectors': null,
  },
  overrides: [
    {
      files: ['**/*.vue'],
      customSyntax: 'postcss-html',
      rules: {
        'selector-pseudo-class-no-unknown': [true, { ignorePseudoClasses: ['global'] }],
      },
    },
  ],
  ignoreFiles: ['**/.nuxt/**', '**/node_modules/**', '**/.output/**'],
};
