#!/usr/bin/env node
/**
 * Lints the staged text of each file in a commit, which is not always the text
 * on disk. .githooks/pre-commit runs this.
 */
import { execFileSync } from 'node:child_process';
import { ESLint } from 'eslint';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const files = git('diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR', '--', 'src/*.ts', 'src/*.tsx', 'src/*.js')
  .split('\0')
  .filter(Boolean);

const eslint = new ESLint({ ruleFilter: ({ severity }) => severity === 2 });
const results = (await Promise.all(files.map((filePath) => eslint.lintText(git('show', `:${filePath}`), { filePath })))).flat();

if (results.some(({ errorCount }) => errorCount > 0)) {
  const formatter = await eslint.loadFormatter('stylish');
  console.error(await formatter.format(ESLint.getErrorResults(results)));
  console.error("pre-commit: 'bunx eslint --fix <file>' rewrites most text styles. DESIGN.md names the tokens and shared parts.");
  process.exitCode = 1;
}
