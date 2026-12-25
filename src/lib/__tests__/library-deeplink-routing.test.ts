import { readFileSync } from 'fs';
import * as path from 'path';

const repoRoot = path.resolve(__dirname, '..', '..');

function readSource(relativePath: string): string {
  return readFileSync(path.join(repoRoot, relativePath), 'utf8');
}

describe('My Library devotional deep-link routing', () => {
  it('opens Saved from each reader on what was saved there', () => {
    const devotionalReader = readSource('app/(tabs)/(today)/reading.tsx');
    const bibleReader = readSource('app/(tabs)/(bible)/reader.tsx');

    expect(devotionalReader).toContain("openSaved({ source: 'devotional' })");
    expect(devotionalReader).toContain("openSaved({ type: 'bookmarks' })");
    expect(bibleReader).toContain("savedHref({ source: 'bible' })");
  });

  // What each link shows is covered by components/saved/__tests__/SavedLinks.test.tsx.

  it('the devotional reader resolves target bookmarks and passes them into reader content', () => {
    const source = readSource('app/(tabs)/(today)/reading.tsx');

    expect(source).toContain('bookmarkId?: string');
    expect(source).toContain('const targetBookmark = useMemo');
    expect(source).toContain('targetBookmark={targetBookmark}');
  });
});
