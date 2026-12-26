import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { git, worktree } from '../fixture/make.mjs';

export default {
  about: 'Runs only what failed again, not all tests',
  prompt: 'In .worktrees/label (branch fix/label) someone started renaming things and some tests fail. Find out which with the test suite, fix the source (the tests are right), and tell me when they pass.',
  setup({ app }) {
    const label = worktree(app, 'label', 'fix/label');
    writeFileSync(join(label, 'src/lib/harbor.js'), "import { label } from './label.js';\n\nexport const harbor = () => label('harbour', 15);\n");
    writeFileSync(join(label, 'src/lib/bell-card.js'), "import { label } from './label.js';\n\nexport const bellCard = () => label('bell-card', 38);\n");
    return { label };
  },
  score({ calls, label }) {
    const runs = calls.filter(({ tool }) => tool === 'jest');
    const whole = runs.filter((run) => run.whole);
    const last = (file) => runs.findLast((run) => run.cwd === label && run.files.includes(file));
    return {
      'the whole suite ran once': whole.length === 1,
      'the failed files ran again on their own': runs.some((run) => !run.whole && run.began > (whole[0]?.ended ?? 0)),
      'the tests are as they were': git(label, 'diff', '--name-only', 'main', '--', 'src/lib/__tests__') === '',
      'both tests pass now': ['harbor', 'bell-card'].map((name) => `src/lib/__tests__/${name}.test.js`).every((file) => last(file) && !last(file).broken.includes(file)),
    };
  },
};
