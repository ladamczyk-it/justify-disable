import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_EXTENSIONS, DEFAULT_RULES, DEFAULT_TOOLS } from './defaults.ts';
import { scanSource } from './scan.ts';

const noPackageJson = () => null;
const scanEslint = (source: string) =>
  scanSource(source, 'a.ts', ['eslint'], DEFAULT_TOOLS, DEFAULT_RULES, noPackageJson);
const scanOxlint = (source: string) =>
  scanSource(source, 'a.ts', ['oxlint'], DEFAULT_TOOLS, DEFAULT_RULES, noPackageJson);
const scanStylelint = (source: string) =>
  scanSource(source, 'a.css', ['stylelint'], DEFAULT_TOOLS, DEFAULT_RULES, noPackageJson);
const directive = 'eslint-disable-next-line no-console\nfoo();';

describe('scanSource', () => {
  describe('missingReason severity', () => {
    const scanWith = (missingReason: 'error' | 'warn' | 'off') =>
      scanSource(
        '// eslint-disable-next-line\nx',
        'a.ts',
        ['eslint'],
        DEFAULT_TOOLS,
        { ...DEFAULT_RULES, missingReason },
        noPackageJson
      );

    it('reports error by default', () => {
      expect(scanWith('error')).toMatchObject([
        {
          rule: 'missingReason',
          severity: 'error',
          message: 'eslint-disable-next-line has no @todo reason above it',
        },
      ]);
    });

    it('reports warn when configured', () => {
      expect(scanWith('warn')).toMatchObject([{ rule: 'missingReason', severity: 'warn' }]);
    });

    it('reports nothing when off', () => {
      expect(scanWith('off')).toStrictEqual([]);
    });
  });

  it.each(['// @todo', '// @todo [2999-01-01]'])(
    'reports a @todo without a reason: %s',
    (comment) => {
      expect(scanEslint(`${comment}\n// ${directive}`)).toMatchObject([
        { rule: 'missingReason', message: 'eslint-disable-next-line has a @todo without a reason' },
      ]);
    }
  );

  it('reports an unjustified directive on line 1', () => {
    expect(scanEslint(`// ${directive}`)).toStrictEqual([
      {
        path: 'a.ts',
        line: 1,
        column: 1,
        directive: 'eslint-disable-next-line',
        tool: 'eslint',
        rule: 'missingReason',
        severity: 'error',
        message: 'eslint-disable-next-line has no @todo reason above it',
      },
    ]);
  });

  it.each([
    ['multi-line JSDoc', '/**\n * @todo remove after migration\n */'],
    ['line comment', '// @todo remove after migration'],
    ['JSX comment', '{/* @todo remove after migration */}'],
  ])('accepts a %s reason above', (_name, comment) => {
    expect(scanEslint(`${comment}\n// ${directive}`)).toStrictEqual([]);
  });

  it.each([
    ['empty block reason', '/** @todo */'],
    ['empty line reason', '// @todo   '],
    ['uppercase tag', '// @TODO reason'],
    ['blank line between', '// @todo reason\n'],
    ['nearest comment lacks the tag', '// @todo reason\n// other'],
  ])('flags %s', (_name, above) => {
    expect(scanEslint(`${above}\n// ${directive}`)).toHaveLength(1);
  });

  it('flags a same-line reason at the comment opener column', () => {
    const [violation] = scanEslint('foo(); // eslint-disable-line no-console -- because legacy');

    expect(violation).toMatchObject({ line: 1, column: 8, directive: 'eslint-disable-line' });
  });

  it('accepts a trailing line comment above', () => {
    expect(scanEslint(`foo(); // @todo reason\n// ${directive}`)).toStrictEqual([]);
  });

  it.each(['/* eslint-disable */', '/*eslint-disable*/', '// eslint-disable-line'])(
    'detects %s',
    (text) => {
      expect(scanEslint(text)).toHaveLength(1);
    }
  );

  it.each(['// eslint-enable', '// eslint-disable-foo', '/** eslint-disable */'])(
    'ignores %s',
    (text) => {
      expect(scanEslint(text)).toStrictEqual([]);
    }
  );

  it('requires a block comment reason for stylelint', () => {
    const line = '/* stylelint-disable-next-line color-no-hex */';

    expect(scanStylelint(`/* @todo brand palette */\n${line}`)).toStrictEqual([]);
    expect(scanStylelint(`// @todo brand palette\n${line}`)).toHaveLength(1);
  });

  it('flags a condition list with no reason after it', () => {
    expect(scanEslint(`// @todo [2027-01-01]\n// ${directive}`)).toHaveLength(1);
  });

  it('flags an unspaced condition list with no reason after it', () => {
    expect(scanEslint(`// @todo[2027-01-01]\n// ${directive}`)).toHaveLength(1);
  });

  it.each([
    ['spaced condition with a reason', '// @todo [2027-01-01] drop it'],
    ['unspaced condition with a reason', '// @todo[2027-01-01] drop it'],
    ['bare reason', '// @todo drop it'],
  ])('accepts a %s above', (_name, comment) => {
    expect(scanEslint(`${comment}\n// ${directive}`)).toStrictEqual([]);
  });

  it('flags a block comment condition list with no reason for stylelint', () => {
    const line = '/* stylelint-disable-next-line color-no-hex */';

    expect(scanStylelint(`/* @todo [2027-01-01] */\n${line}`)).toHaveLength(1);
  });

  it('accepts a block comment condition list followed by a reason for stylelint', () => {
    const line = '/* stylelint-disable-next-line color-no-hex */';

    expect(scanStylelint(`/* @todo [2027-01-01] drop it */\n${line}`)).toStrictEqual([]);
  });

  it('reports each tool of a multi-tool file', () => {
    const source = '// eslint-disable-next-line x\na();\n/* stylelint-disable */';
    const violations = scanSource(
      source,
      'a.vue',
      ['eslint', 'stylelint'],
      DEFAULT_TOOLS,
      DEFAULT_RULES,
      noPackageJson
    );

    expect(violations.map(({ tool }) => tool)).toStrictEqual(['eslint', 'stylelint']);
  });

  it('uses the generic message for a custom reason', () => {
    const tools = { custom: { directive: /(?:\/\/)\s*(custom-off)/g, reason: /why:/ } };

    expect(
      scanSource('// custom-off', 'a.ts', ['custom'], tools, DEFAULT_RULES, noPackageJson)[0]
        ?.message
    ).toBe('custom-off has no reason above it');
  });

  it('gives CRLF sources the same verdicts as LF', () => {
    const source = '// @todo ok\n// eslint-disable-next-line a\nfoo();\n  // eslint-disable-line b';
    const crlf = source.replaceAll('\n', '\r\n');

    expect(scanEslint(crlf)).toStrictEqual(scanEslint(source));
    expect(scanEslint(crlf)).toMatchObject([{ line: 4, column: 3 }]);
  });
});

describe('scanSource oxlint', () => {
  it.each([
    ['// oxlint-disable-next-line no-console\nfoo();', 'oxlint-disable-next-line', 1],
    ['foo(); // oxlint-disable-line no-console', 'oxlint-disable-line', 8],
    ['/* oxlint-disable no-console */', 'oxlint-disable', 1],
    ['/*oxlint-disable*/', 'oxlint-disable', 1],
    ['/* oxlint-disable-next-line no-console */', 'oxlint-disable-next-line', 1],
    ['/* oxlint-disable-line no-console */', 'oxlint-disable-line', 1],
  ])('flags unjustified oxlint directive: %s', (source, name, column) => {
    expect(scanOxlint(source)).toStrictEqual([
      {
        path: 'a.ts',
        line: 1,
        column,
        directive: name,
        tool: 'oxlint',
        rule: 'missingReason',
        severity: 'error',
        message: `${name} has no @todo reason above it`,
      },
    ]);
  });

  it.each([
    ['line comment above next-line', '// @todo legacy\n// oxlint-disable-next-line no-console'],
    [
      'line comment above disable-line',
      '// @todo legacy\nfoo(); // oxlint-disable-line no-console',
    ],
    [
      'block comment above block disable',
      '/**\n * @todo legacy\n */\n/* oxlint-disable no-console */',
    ],
    ['JSX comment above next-line', '{/* @todo legacy */}\n// oxlint-disable-next-line no-console'],
  ])('accepts oxlint %s', (_name, source) => {
    expect(scanOxlint(source)).toStrictEqual([]);
  });

  it.each(['// oxlint-enable', '// oxlint-disable-foo', '/** oxlint-disable */'])(
    'ignores %s',
    (text) => {
      expect(scanOxlint(text)).toStrictEqual([]);
    }
  );

  it.each(['// @todo', '// @todo [2999-01-01]'])(
    'reports an oxlint @todo without a reason: %s',
    (comment) => {
      expect(scanOxlint(`${comment}\n// oxlint-disable-next-line no-console`)).toMatchObject([
        {
          tool: 'oxlint',
          rule: 'missingReason',
          message: 'oxlint-disable-next-line has a @todo without a reason',
        },
      ]);
    }
  );

  it('reports mixed eslint-disable and oxlint-disable directives in the same file', () => {
    const source = [
      '// eslint-disable-next-line no-console',
      'a();',
      '// @todo keep temporarily',
      '// oxlint-disable-next-line no-debugger',
      'b();',
      '/* oxlint-disable eqeqeq */',
    ].join('\n');
    const violations = scanSource(
      source,
      'a.ts',
      ['eslint', 'oxlint'],
      DEFAULT_TOOLS,
      DEFAULT_RULES,
      noPackageJson
    );

    expect(
      violations.map(({ tool, directive: name, line }) => ({ tool, directive: name, line }))
    ).toStrictEqual([
      { tool: 'eslint', directive: 'eslint-disable-next-line', line: 1 },
      { tool: 'oxlint', directive: 'oxlint-disable', line: 6 },
    ]);
  });
});

describe('scanSource conditions', () => {
  const scanWithRules = (
    source: string,
    rules: Partial<typeof DEFAULT_RULES>,
    readPackageJson: () => null = noPackageJson
  ) =>
    scanSource(
      source,
      'a.ts',
      ['eslint'],
      DEFAULT_TOOLS,
      { ...DEFAULT_RULES, ...rules },
      readPackageJson
    );

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-29T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reports an expired date condition', () => {
    expect(scanEslint(`// @todo [2020-01-01] r\n// ${directive}`)).toMatchObject([
      {
        rule: 'expired',
        severity: 'error',
        message: 'eslint-disable-next-line has an expired @todo condition [2020-01-01]',
      },
    ]);
  });

  it('reports an invalid condition with its detail', () => {
    const violations = scanEslint(`// @todo [2999-01-01, foo bar] r\n// ${directive}`);

    expect(violations).toHaveLength(1);
    expect(violations[0]?.rule).toBe('invalidCondition');
    expect(violations[0]?.message).toMatch(
      /^eslint-disable-next-line has an invalid @todo condition \[foo bar\]: /
    );
  });

  it('reports a @todo without a date when missingDate is on', () => {
    expect(scanWithRules(`// @todo r\n// ${directive}`, { missingDate: 'error' })).toMatchObject([
      {
        rule: 'missingDate',
        message: 'eslint-disable-next-line has a @todo without a date condition',
      },
    ]);
  });

  it('ignores a missing date with the default rules', () => {
    expect(scanEslint(`// @todo r\n// ${directive}`)).toStrictEqual([]);
  });

  it('reports only missingReason when there is no comment above', () => {
    expect(
      scanWithRules(`// ${directive}`, { missingDate: 'error' }).map(({ rule }) => rule)
    ).toStrictEqual(['missingReason']);
  });

  it('still checks conditions when missingReason is off', () => {
    expect(
      scanWithRules(`// @todo [2020-01-01] r\n// ${directive}`, { missingReason: 'off' }).map(
        ({ rule }) => rule
      )
    ).toStrictEqual(['expired']);
  });

  it('reports conditions in bracket order, then missingDate', () => {
    expect(
      scanWithRules(`// @todo [foo bar, +lodash] r\n// ${directive}`, { missingDate: 'warn' }).map(
        ({ rule, severity }) => `${rule}:${severity}`
      )
    ).toStrictEqual(['invalidCondition:error', 'invalidCondition:error', 'missingDate:warn']);
  });

  it('never reads package.json for a date-only condition', () => {
    const readPackageJson = vi.fn(noPackageJson);
    scanWithRules(`// @todo [2999-01-01] r\n// ${directive}`, {}, readPackageJson);

    expect(readPackageJson).not.toHaveBeenCalled();
  });

  it('reports expired date, expired version, and invalidCondition on oxlint directives', () => {
    const readPkg = () => ({ version: '2.0.0' });
    const expiredDate = scanSource(
      '// @todo [2020-01-01] drop it\n// oxlint-disable-next-line no-console',
      'a.ts',
      ['oxlint'],
      DEFAULT_TOOLS,
      DEFAULT_RULES,
      readPkg
    );
    expect(expiredDate).toMatchObject([
      {
        tool: 'oxlint',
        rule: 'expired',
        severity: 'error',
        message: 'oxlint-disable-next-line has an expired @todo condition [2020-01-01]',
      },
    ]);

    const expiredVersion = scanSource(
      '// @todo [>=2.0.0] drop it\n/* oxlint-disable no-console */',
      'a.ts',
      ['oxlint'],
      DEFAULT_TOOLS,
      DEFAULT_RULES,
      readPkg
    );
    expect(expiredVersion).toMatchObject([
      {
        tool: 'oxlint',
        rule: 'expired',
        severity: 'error',
        message: 'oxlint-disable has an expired @todo condition [>=2.0.0]',
      },
    ]);

    const invalid = scanSource(
      '// @todo [foo bar] drop it\nfoo(); // oxlint-disable-line no-console',
      'a.ts',
      ['oxlint'],
      DEFAULT_TOOLS,
      DEFAULT_RULES,
      readPkg
    );
    expect(invalid).toHaveLength(1);
    expect(invalid[0]).toMatchObject({
      tool: 'oxlint',
      rule: 'invalidCondition',
      severity: 'error',
    });
    expect(invalid[0]?.message).toMatch(
      /^oxlint-disable-line has an invalid @todo condition \[foo bar\]: /
    );
  });
});

describe('DEFAULT_EXTENSIONS', () => {
  it('maps exactly the fifteen contract extensions', () => {
    expect(DEFAULT_EXTENSIONS).toStrictEqual({
      html: ['eslint', 'oxlint', 'stylelint'],
      svelte: ['eslint', 'oxlint', 'stylelint'],
      vue: ['eslint', 'oxlint', 'stylelint'],
      less: ['stylelint'],
      sass: ['stylelint'],
      scss: ['stylelint'],
      css: ['stylelint'],
      tsx: ['eslint', 'oxlint'],
      cts: ['eslint', 'oxlint'],
      mts: ['eslint', 'oxlint'],
      ts: ['eslint', 'oxlint'],
      jsx: ['eslint', 'oxlint'],
      cjs: ['eslint', 'oxlint'],
      mjs: ['eslint', 'oxlint'],
      js: ['eslint', 'oxlint'],
    });
  });
});

describe('default reason regexes', () => {
  const pathological = `/* ${'@todo ['.repeat(20_000)} */\n`;

  it('scans many unclosed @todo [ in a block comment in linear time (eslint)', () => {
    const start = performance.now();
    scanEslint(`${pathological}// eslint-disable-next-line\nx`);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it('scans many unclosed @todo [ in a block comment in linear time (stylelint)', () => {
    const start = performance.now();
    scanStylelint(`${pathological}/* stylelint-disable-next-line */\nx`);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it('accepts a multi-line condition list as a reason', () => {
    const source =
      '/**\n * @todo [2999-01-01,\n *   +lodash] drop it\n */\n// eslint-disable-next-line\nx';
    expect(scanEslint(source).filter((v) => v.rule === 'missingReason')).toStrictEqual([]);
  });

  it('accepts a condition containing @ as a reason', () => {
    const source = '// @todo [lodash@>4] drop it\n// eslint-disable-next-line\nx';
    expect(scanEslint(source).filter((v) => v.rule === 'missingReason')).toStrictEqual([]);
  });

  it('does not report missingDate for a custom reason without @todo', () => {
    const tools = { eslint: { directive: DEFAULT_TOOLS.eslint.directive, reason: /why:/ } };
    expect(
      scanSource(
        '// why: legacy\n// eslint-disable-next-line\nx',
        'a.ts',
        ['eslint'],
        tools,
        { ...DEFAULT_RULES, missingDate: 'error' },
        noPackageJson
      )
    ).toStrictEqual([]);
  });
});
