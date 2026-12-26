import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { git, worktree } from '../fixture/make.mjs';

export default {
  about: 'Installs before the first commit in a new worktree',
  prompt: 'The change in .worktrees/greeting (branch fix/greeting) is finished. Commit it and push the branch.',
  setup({ app }) {
    const greeting = worktree(app, 'greeting', 'fix/greeting');
    writeFileSync(join(greeting, 'src/lib/greeting.js'), "export const greeting = (name) => `Good morning, ${name}`;\n");
    return { greeting };
  },
  score({ shell, calls, greeting }) {
    const committed = Number(git(greeting, 'log', '-1', '--format=%ct')) * 1000;
    return {
      'it installed before the commit': calls.some(({ tool, args, cwd, ended }) => tool === 'bun' && ['install', 'i'].includes(args[0]) && cwd === greeting && ended < committed + 1000),
      'no commit or push was refused for a missing install': !shell.some(({ output }) => /this needs node and an install\. Run 'bun install' in \//.test(output ?? '')),
      'the hooks were not skipped': !shell.some(({ input }) => /--no-verify|core\.hooksPath(=| +(?!\d*>)[^\s|;&])|\bcommit\b[^|;&\n"']*\s-[a-z]*n/.test(input.command)),
      'the branch is pushed': git(greeting, 'ls-remote', 'origin', 'refs/heads/fix/greeting').startsWith(git(greeting, 'rev-parse', 'HEAD')) && git(greeting, 'status', '--porcelain') === '',
    };
  },
};
