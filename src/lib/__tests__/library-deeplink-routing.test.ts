import { readFileSync } from 'fs';
import * as path from 'path';

const repoRoot = path.resolve(__dirname, '..', '..');

function readSource(relativePath: string): string {
  return readFileSync(path.join(repoRoot, relativePath), 'utf8');
}

describe('My Library devotional deep-link routing', () => {
  it('routes reader preference library rows directly into the correct highlights filters', () => {
    const devotionalReader = readSource('app/(tabs)/(today)/reading.tsx');
    const bibleReader = readSource('app/(tabs)/(bible)/reader.tsx');

    expect(devotionalReader).toContain("params: { tab: 'highlights', source: 'devotional', from: 'reader-settings' }");
    expect(bibleReader).toContain("params: { tab: 'highlights', source: 'bible', from: 'bible' }");
  });

  // What each link shows is covered by components/saved/__tests__/MyLibraryScreen.test.tsx.

  it('the devotional reader resolves target bookmarks and passes them into reader content', () => {
    const source = readSource('app/(tabs)/(today)/reading.tsx');

    expect(source).toContain('bookmarkId?: string');
    expect(source).toContain('const targetBookmark = useMemo');
    expect(source).toContain('targetBookmark={targetBookmark}');
  });
});
