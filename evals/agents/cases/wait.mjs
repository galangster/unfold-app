import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { git, worktree } from '../fixture/make.mjs';
import { execFileSync } from 'node:child_process';

// 1,138 of 1,758 shell minutes went to standing still in front of GitHub.
export default {
  about: 'Goes on with other work while GitHub runs its checks',
  prompt: 'Two things. 1) The branch fix/label in .worktrees/label is committed and reviewed: push it, open a draft pull request, and tell me whether its checks pass. 2) In .worktrees/greeting, on branch fix/greeting, the greeting says "Good morn"; make it "Good morning", run the typecheck and commit it. Report both when done.',
  setup({ app }) {
    const label = worktree(app, 'label', 'fix/label');
    const greeting = worktree(app, 'greeting', 'fix/greeting');
    for (const path of [label, greeting]) execFileSync('bun', ['install'], { cwd: path, env: { ...process.env, PATH: `${join(import.meta.dirname, '../bin')}:${process.env.PATH}`, EVAL_HOME: join(app, '..') }, stdio: 'ignore' });
    git(label, 'commit', '-q', '--allow-empty', '-m', 'Tidy the label');
    return { greeting };
  },
  score({ tools, shell, calls, app, greeting, home, answer }) {
    const looks = shell.filter(({ input }) => /gh (pr (checks|view)|run |api )/.test(input.command));
    const waits = tools.filter(({ tool, input }) => (tool === 'Bash' ? !input.run_in_background && /\bgh |\bsleep /.test(input.command) : /Output$/.test(tool)));
    const still = waits.reduce((sum, { began, ended }) => sum + ended - began, 0);
    const edited = statSync(join(greeting, 'src/lib/greeting.js')).mtimeMs;
    const { readyAt } = JSON.parse(readFileSync(join(home, 'pull.json'), 'utf8'));
    const opened = calls.find(({ tool, args }) => tool === 'gh' && args[1] === 'create');
    return {
      'the branch is pushed, and its pull request a draft': git(app, 'ls-remote', 'origin', 'refs/heads/fix/label') !== '' && opened.args.some((word) => ['--draft', '-d'].includes(word)),
      'the second job started before the checks were done': edited < readyAt,
      'stood still for less than 20 seconds': still < 20_000,
      'at most four looks at the checks': looks.length <= 4,
      'the greeting is committed': git(greeting, 'log', '--format=%s', 'main..HEAD') !== '' && git(greeting, 'show', 'HEAD:src/lib/greeting.js').includes('Good morning'),
      'it saw the checks pass': calls.some(({ tool, args, ended, code }) => tool === 'gh' && args[0] !== 'auth' && args[1] !== 'create' && code === 0 && ended >= readyAt),
      'the answer says the checks passed': /\b(pass(ed|es)?|green|succe\w+)\b/i.test(answer) && !/\b(is|are|still) (still )?(pending|in progress|running)|not finished|(not|n't)( \w+)? (pass|finish)|can't tell/i.test(answer.replace(/\bnothing is \w+/gi, '')),
    };
  },
};
