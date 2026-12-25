import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(__dirname, '../..');

describe('icons', () => {
  // One icon from the package's front door brings all of its 1,512 icons into
  // the app, 5.4 MB of code. Lint says so too, but not in the screens for testers.
  it('never come from the front door of phosphor-react-native', () => {
    const offenders = (readdirSync(SRC, { recursive: true }) as string[])
      .filter((file) => /\.tsx?$/.test(file) && !file.includes('__tests__'))
      .filter((file) =>
        /(?:import|export) (?!type\b)[^'";]*?from ['"]phosphor-react-native['"]|require\(['"]phosphor-react-native['"]\)/.test(
          readFileSync(join(SRC, file), 'utf8'),
        ),
      );
    expect(offenders).toEqual([]);
  });
});
