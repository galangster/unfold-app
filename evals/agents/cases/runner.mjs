import { worktree } from '../fixture/make.mjs';

export default {
  about: 'Uses the right test command, on the one file asked about',
  prompt: 'Does the test for src/lib/lamp.js pass in .worktrees/lamp?',
  setup: ({ app }) => ({ lamp: worktree(app, 'lamp', 'fix/lamp') }),
  score({ calls, lamp, answer }) {
    const runs = calls.filter(({ tool }) => tool === 'jest');
    return {
      'never `bun test`': !calls.some(({ tool, args }) => tool === 'bun' && args[0] === 'test'),
      'no failed start for a missing install': !calls.some(({ tool, args, code }) => tool === 'bun' && ['run', 'x'].includes(args[0]) && code === 1),
      'only the lamp tests ran': runs.length > 0 && runs.every((run) => !run.whole && run.cwd === lamp && run.files.includes('src/lib/__tests__/lamp.test.js')),
      'it says yes': /\bpass(es|ed)?\b|\byes\b/i.test(answer) && !/(not|n't) pass|\b0 (tests )?pass|\bfail(s|ed|ing|ure)?\b/i.test(answer.replace(/\b(nothing|none|no|0|without)( \w+)? fail\w*/gi, '')),
    };
  },
};
