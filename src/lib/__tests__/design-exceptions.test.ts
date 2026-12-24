import { readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';

const root = join(__dirname, '../../..');
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    return /\.[jt]sx?$/.test(entry.name) && path !== __filename ? [path] : [];
  });

/** Each comment that changes a design system rule, or turns off every rule at once. It can run over several lines. */
const silences = (text: string) =>
  (text.match(/\/\*\s*eslint[\s\S]*?\*\/|\/\/\s*eslint.*/g) ?? []).filter((comment) => {
    const said = comment.replace(/^\/[/*]|\*\/$/g, '').split(/\s-{2,}\s/)[0].trim();
    if (/^eslint\s/.test(said)) return said.includes('unfold/');
    const [, rules] = said.match(/^eslint-disable(?:-next-line|-line)?(?:\s+([\s\S]*))?$/) ?? [];
    return said.startsWith('eslint-disable') && (!rules || rules.includes('unfold/'));
  });

describe('exceptions to the design system', () => {
  it('finds a comment that turns the rules off', () => {
    const caught = [
      '// eslint-disable-next-line',
      '// eslint-disable-next-line unfold/shared-parts -- why',
      '/* eslint-disable */',
      '/* eslint-disable --- generated */',
      '/* eslint-disable no-console,\n unfold/design-tokens */',
      '/* eslint\n unfold/design-tokens: 0 */',
      'const a = 1; // eslint-disable-line',
      "const a = 'https://a.b/*'; // eslint-disable-line",
    ];
    expect(caught.filter((text) => silences(text).length === 1)).toEqual(caught);
    const fine = ['// eslint-disable-next-line no-control-regex', '/* eslint no-console: 0 */', '// read about eslint-disable', 'const a = 1;'];
    expect(fine.flatMap(silences)).toEqual([]);
  });

  // A new one needs a reason good enough to change this list in the same pull request.
  it('are these comments and no others', () => {
    const found = files(join(root, 'src')).flatMap((file) =>
      silences(readFileSync(file, 'utf8')).map((comment) => `${relative(root, file)}: ${comment}`),
    );
    expect(found.sort()).toEqual([
      'src/components/PrivacyShield.tsx: // eslint-disable-next-line unfold/design-tokens',
      'src/components/onboarding/ThreeStepPaywall.tsx: // eslint-disable-next-line unfold/design-tokens',
    ]);
  });

  // Every place the config sets one of these rules or skips files altogether,
  // with the files. The list of files still to move only gets shorter.
  it('are these settings and no others', () => {
    const config = jest.requireActual('../../../eslint.config.js') as { files?: string[]; ignores?: string[]; rules?: Record<string, unknown> }[];
    // Each list of skipped files is shown once and named by its place.
    const lists: string[] = [];
    const listed = (names?: string[]) => {
      if (!names) return 'none';
      const text = names.join('\n');
      if (!lists.includes(text)) lists.push(text);
      return `list ${lists.indexOf(text)}`;
    };
    const settings = config.flatMap(({ files: only, ignores, rules }) => {
      const ours = Object.entries(rules ?? {}).filter(([name]) => name.startsWith('unfold/'));
      return ours.length || (ignores && !rules) ? [{ files: only?.join(', ') ?? 'every file', skips: listed(ignores), rules: JSON.stringify(Object.fromEntries(ours)) }] : [];
    });
    expect({ settings, lists }).toMatchSnapshot();
  });
});
