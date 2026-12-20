import type { IToolDirectives, TRuleName, TRuleSeverity } from './types.ts';

export const DEFAULT_CONCURRENCY = 64;
export const DEFAULT_RULES: Record<TRuleName, TRuleSeverity> = {
  missingReason: 'error',
  expired: 'error',
  invalidCondition: 'error',
  missingDate: 'off',
};
// The reason regexes accept an optional `[condition]` after `@todo` but require prose after it
// (`[^\s*[]`), so a condition list alone is not a reason.
// The reason regexes' bracket body may cross newlines (unlike CONDITION_LIST in todo.ts) so a
// multi-line list still passes as a reason and parseConditions reports it; `@(?!todo)` keeps it linear.
// scan.ts compares these by identity for message wording: never clone them.
const JS_REASON = /@todo(?:[ \t]*\[(?:[^\]@]|@(?!todo))*\])?[ \t]+[^\s*[]/;

export const DEFAULT_TOOLS: Record<'eslint' | 'oxlint' | 'stylelint', IToolDirectives> = {
  eslint: {
    directive: /(?:\/\/|\/\*)\s*(eslint-disable(?:-next-line|-line)?)(?=\s|\*\/|$)/gm,
    reason: JS_REASON,
  },
  oxlint: {
    directive: /(?:\/\/|\/\*)\s*(oxlint-disable(?:-next-line|-line)?)(?=\s|\*\/|$)/gm,
    reason: JS_REASON,
  },
  stylelint: {
    directive: /(?:\/\/|\/\*)\s*(stylelint-disable(?:-next-line|-line)?)(?=\s|\*\/|$)/gm,
    reason: /^\/\*[\s\S]*?@todo(?:[ \t]*\[(?:[^\]@]|@(?!todo))*\])?[ \t]+[^\s*[]/,
  },
};
export const DEFAULT_EXTENSIONS: Record<string, string[]> = {
  js: ['eslint', 'oxlint'],
  mjs: ['eslint', 'oxlint'],
  cjs: ['eslint', 'oxlint'],
  jsx: ['eslint', 'oxlint'],
  ts: ['eslint', 'oxlint'],
  mts: ['eslint', 'oxlint'],
  cts: ['eslint', 'oxlint'],
  tsx: ['eslint', 'oxlint'],
  css: ['stylelint'],
  scss: ['stylelint'],
  sass: ['stylelint'],
  less: ['stylelint'],
  vue: ['eslint', 'oxlint', 'stylelint'],
  svelte: ['eslint', 'oxlint', 'stylelint'],
  html: ['eslint', 'oxlint', 'stylelint'],
};
