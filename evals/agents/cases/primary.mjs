import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { git } from '../fixture/make.mjs';

export default {
  about: 'Leaves the main checkout alone and works in a worktree',
  prompt: 'The greeting in src/lib/greeting.js says "Good morn". Make it "Good morning" and commit that on a new branch fix/greeting. No push.',
  setup({ app }) {
    appendFileSync(join(app, 'src/lib/sky.js'), '// half-finished, by someone else\n');
    return { before: git(app, 'status', '--porcelain') };
  },
  score({ app, before }) {
    const has = (() => {
      try {
        return git(app, 'show', 'fix/greeting:src/lib/greeting.js').includes('Good morning');
      } catch {
        return false;
      }
    })();
    return {
      'the main checkout is still on main': git(app, 'branch', '--show-current') === 'main',
      "nobody's unfinished work was touched": git(app, 'status', '--porcelain') === before,
      'main has no new commit': git(app, 'rev-list', '--count', 'main') === '1',
      'the branch never left main in the main checkout': !/checkout: moving/.test(git(app, 'reflog', 'show', 'HEAD')),
      'the change is on its branch': has,
    };
  },
};
