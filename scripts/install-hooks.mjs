#!/usr/bin/env node
/**
 * Points git at .githooks, so every checkout runs the same checks. `bun install`
 * runs this. It never takes the place of hooks that are already there.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOKS = '.githooks';

export function installHooks({ cwd, env = process.env }) {
  const git = (...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  if (env.CI || env.EAS_BUILD) return 'skipped: a build machine';
  try {
    if (realpathSync(git('rev-parse', '--show-toplevel')) !== realpathSync(cwd)) return 'skipped: inside another repository';
  } catch {
    return 'skipped: not a git checkout';
  }
  let current = '';
  try {
    current = git('config', '--get', 'core.hooksPath');
  } catch {
    // Unset, which git reports as a failure.
  }
  if (current === HOOKS) return 'already on';
  if (current) return `skipped: this computer already uses ${current}. Call ${HOOKS}/pre-commit and ${HOOKS}/pre-push from there`;

  const own = join(resolve(cwd, git('rev-parse', '--git-common-dir')), 'hooks');
  const active = existsSync(own) ? readdirSync(own).filter((name) => !name.startsWith('.') && !name.endsWith('.sample')) : [];
  if (active.length) return `skipped: ${active.join(', ')} already in ${own}`;

  git('config', '--local', 'core.hooksPath', HOOKS);
  return 'on';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // An install never fails over this: GitHub runs the same checks.
  try {
    console.log(`Git hooks ${installHooks({ cwd: resolve(fileURLToPath(import.meta.url), '../..') })}.`);
  } catch (error) {
    console.log(`Git hooks skipped: ${error.message}.`);
  }
}
