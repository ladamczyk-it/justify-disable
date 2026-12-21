import config from '@ladamczyk/qoq-cli/bin/oxlint.config.mjs';

export default {
  ...config,
  ignorePatterns: [...config.ignorePatterns, 'examples/**'],
};
