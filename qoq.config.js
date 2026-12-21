import { getNoRestrictedImportsPaths } from '@ladamczyk/qoq-oxlint-js';

import { websiteEslint } from './qoq.website.js';

const rules = {
  'eslint/no-restricted-imports': ['warn', { paths: getNoRestrictedImportsPaths() }],
};

export default {
  stats: true,
  format: { sources: ['.'] },
  knip: {
    workspaces: {
      '.': {
        entry: ['./src/index.{js,ts}', './src/cli.{js,ts}'],
        project: './src/**/*.{js,ts}',
      },
      // Knip's Docusaurus plugin rewrites the Theme's scoped name to a package that does not exist
      website: { ignoreDependencies: ['@internal/docusaurus-theme-docusaurus-theme'] },
    },
    ignore: [
      '**/rolldown.config.js',
      '**/vitest.config.js',
      'oxfmt.config.ts',
      'oxlint.config.ts',
      'qoq.config.js',
      'qoq.website.js',
    ],
    ignoreDependencies: ['rolldown', 'dotenv', '@commitlint/cli'],
  },
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-js',
        files: ['src/**/*.ts', 'website/src/**/*.{ts,tsx}', 'website/docusaurus.config.ts'],
        rules,
      },
      {
        template: 'qoq-oxlint-ts',
        files: ['src/**/*.ts', 'website/src/**/*.{ts,tsx}', 'website/docusaurus.config.ts'],
        rules,
      },
      ...websiteEslint,
    ],
  },
  future: {
    unstable_skill_docs: true,
    unstable_skill_diagrams: true,
    unstable_skill_sheriff: true,
    unstable_skill_review: true,
  },
};
