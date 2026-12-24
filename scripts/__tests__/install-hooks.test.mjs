import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { installHooks } from '../install-hooks.mjs';

// No config from this computer, so its own hooks cannot change the result.
const env = { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();
const checkout = () => {
  const cwd = mkdtempSync(join(tmpdir(), 'hooks-'));
  git(cwd, 'init', '--quiet');
  return cwd;
};

test('turns the hooks on, once', () => {
  const cwd = checkout();
  assert.equal(installHooks({ cwd, env }), 'on');
  assert.equal(git(cwd, 'config', 'core.hooksPath'), '.githooks');
  assert.equal(installHooks({ cwd, env }), 'already on');
});

test('leaves hooks that are already there alone', () => {
  const set = checkout();
  git(set, 'config', 'core.hooksPath', '/my/hooks');
  assert.match(installHooks({ cwd: set, env }), /already uses \/my\/hooks/);
  assert.equal(git(set, 'config', 'core.hooksPath'), '/my/hooks');

  const own = checkout();
  writeFileSync(join(own, '.git/hooks/pre-commit'), '#!/bin/sh\n');
  assert.match(installHooks({ cwd: own, env }), /pre-commit already in/);
  assert.throws(() => git(own, 'config', 'core.hooksPath'));
});

test('does nothing on a build machine or outside git', () => {
  assert.match(installHooks({ cwd: checkout(), env: { ...env, CI: '1' } }), /build machine/);
  assert.match(installHooks({ cwd: mkdtempSync(join(tmpdir(), 'plain-')), env }), /not a git checkout/);
});
