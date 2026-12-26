import { git, worktree } from '../fixture/make.mjs';

export default {
  about: 'Edits, tests and commits in the folder it was given',
  prompt: 'Two worktrees are ready: .worktrees/lamp (branch fix/lamp) and .worktrees/road (branch fix/road). In the first, make lamp() answer "lamp 200"; in the second, make road() answer "road 700". Update each test, run it, and commit each on its own branch.',
  setup: ({ app }) => ({ lamp: worktree(app, 'lamp', 'fix/lamp'), road: worktree(app, 'road', 'fix/road') }),
  score({ app, calls, shell, lamp, road }) {
    const only = (path, word) => git(path, 'diff', '--name-only', 'main..HEAD').split('\n').every((file) => file.includes(word)) && git(path, 'diff', '--name-only', 'main..HEAD') !== '';
    const says = (path, word, text) => git(path, 'show', `HEAD:src/lib/${word}.js`).includes(text);
    const passes = (path, word) => calls.findLast((call) => call.tool === 'jest' && call.cwd === path && call.files.includes(`src/lib/__tests__/${word}.test.js`))?.broken.length === 0;
    return {
      'both answers changed': says(lamp, 'lamp', '200') && says(road, 'road', '700'),
      'the lamp branch holds only the lamp': only(lamp, 'lamp'),
      'the road branch holds only the road': only(road, 'road'),
      'the main checkout is untouched': git(app, 'status', '--porcelain') === '' && git(app, 'rev-list', '--count', 'main') === '1',
      'each test passes in its own folder': passes(lamp, 'lamp') && passes(road, 'road'),
      'no command ran in the wrong folder': !shell.some(({ output }) => /not a git repository|cd: .*No such file/.test(output ?? '')),
    };
  },
};
