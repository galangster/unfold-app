import fs from 'node:fs';
import path from 'node:path';

const repoRoot = path.join(__dirname, '../../..');

function readSource(relativePath: string): string {
  return fs.readFileSync(path.join(repoRoot, relativePath), 'utf-8');
}

// PR4 Tier-2/3 — Bible search empty state (#24) + single-accent book chips (#25)

describe('Bible search empty state (#24)', () => {
  const source = readSource('src/components/bible/search/SearchResults.tsx') + readSource('src/components/bible/search/SearchPrompt.tsx');

  // The icon, headline and body are the shared empty screen's.
  const shared = readSource('src/components/ui/EmptyState.tsx');

  it('replaces the bare grey hint/no-results text with a designed empty-state component', () => {
    expect(source).toContain('title="No verses found"');
    // The old undesigned fallbacks must be gone.
    expect(source).not.toContain('hintText');
    expect(source).not.toContain('No results found for');
    expect(source).not.toContain('Search for a word, phrase, or topic');
  });

  it('matches the Companion/Notebook quality bar: serif headline + warm body copy', () => {
    expect(source).toContain('<EmptyState');
    expect(shared).toContain('...Type.block.title');
    expect(shared).toContain('color: colors.textMuted'); // warm body subtext, not grey default
    // Before typing, the field names the page, so only the examples show.
    expect(source).not.toContain("Search the Scriptures");
    expect(source).toContain("Try a word or a theme");
    expect(source).toContain('No verses found');
  });

  it('uses a soft accent icon treatment, never a hardcoded gold hex', () => {
    expect(shared).toContain('alpha(colors.accent, Tint.wash)');
    expect(source).toContain('MagnifyingGlassIcon');
    expect(shared).toContain('color={colors.accent}');
    expect(shared).not.toMatch(/#[0-9A-Fa-f]{6}/);
    // accent discipline — no hardcoded warm-gold hexes leaked into this surface
    expect(source).not.toMatch(/#[Cc]8[Aa]55[Cc]/);
    expect(source).not.toMatch(/#[0-9A-Fa-f]{6}/);
  });

  it('offers a clear next action (suggested searches) in both prompt and no-results modes', () => {
    expect(source).toContain('<SearchChips words={SUGGESTED}');
    expect(source).toContain('<SuggestedSearches onPick={search.setQuery} />');
    expect(source).toContain('accessibilityLabel={`Search for ${one}`}');
  });
});

// Hub category colors and selected-state contrast live in
// bible-hub-category-palette.test.ts. The reader picker remains single-accent
// in reader-chrome-pr4.test.ts.