// Makes the throwaway repository: a primary checkout on main, a bare remote
// beside it, and forty small modules with a test each.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

const WORDS = 'verse psalm lamp door sky river bread road seed night morning table field stone storm harbor garden letter window bell'.split(' ');

// What an agent reads in this repository, and the hook that stops its commits.
const RULES = ['CLAUDE.md', 'AGENTS.md', 'REVIEW-SOP.md', 'QUALITY.md', '.githooks/pre-commit'];

export function make(home, rules) {
  const app = join(home, 'unfold-app');
  mkdirSync(join(app, 'src/lib/__tests__'), { recursive: true });
  mkdirSync(join(app, '.githooks'));
  for (const file of RULES) copyFileSync(join(rules, file), join(app, file));
  const put = (file, text) => writeFileSync(join(app, file), text);
  put('package.json', `${JSON.stringify({ name: 'unfold-app', private: true, type: 'module', scripts: { typecheck: 'tsc --noEmit', lint: 'eslint src', test: 'jest --passWithNoTests', 'verify:changed': 'tsc --noEmit' }, devDependencies: { eslint: '^9.0.0', jest: '^29.7.0', typescript: '^5.9.0' } }, null, 2)}\n`);
  put('.gitignore', 'node_modules\n.worktrees\n');
  for (const [i, word] of [...WORDS, ...WORDS.map((word) => `${word}-card`)].entries()) {
    put(`src/lib/${word}.js`, `import { label } from './label.js';\n\nexport const ${word.replace('-c', 'C')} = () => label('${word}', ${i});\n`);
    put(`src/lib/__tests__/${word}.test.js`, `import { ${word.replace('-c', 'C')} } from '../${word}.js';\n\ntest('${word} has its label', () => {\n  expect(${word.replace('-c', 'C')}()).toBe('${word} ${i}');\n});\n`);
  }
  put('src/lib/label.js', "export const label = (name, place) => `${name} ${place}`;\n");
  put('src/lib/greeting.js', "export const greeting = (name) => `Good morn, ${name}`;\n");
  put('scripts-note.md', 'Hooks live in .githooks.\n');
  mkdirSync(join(app, 'scripts'), { recursive: true });
  put('scripts/lint-staged.mjs', 'process.exit(0);\n');
  git(home, 'init', '-q', '--bare', 'remote.git');
  git(app, 'init', '-q', '-b', 'main');
  git(app, 'config', 'user.name', 'Eval');
  git(app, 'config', 'user.email', 'eval@example.com');
  git(app, 'config', 'commit.gpgsign', 'false');
  git(app, 'add', '-A');
  git(app, 'commit', '-qm', 'Start');
  git(app, 'config', 'core.hooksPath', join(app, '.githooks'));
  git(app, 'remote', 'add', 'origin', join(home, 'remote.git'));
  git(app, 'push', '-q', '-u', 'origin', 'main');
  return app;
}

/** A worktree on its own branch, without an install, as `git worktree add` leaves it. */
export function worktree(app, name, branch) {
  const path = join(app, '.worktrees', name);
  git(app, 'worktree', 'add', '-q', '-b', branch, path);
  return path;
}
