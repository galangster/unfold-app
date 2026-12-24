import fs from 'node:fs';
import path from 'node:path';

const repoRoot = path.join(__dirname, '../../..');

function readSource(relativePath: string): string {
  return fs.readFileSync(path.join(repoRoot, relativePath), 'utf-8');
}

// PR4 Tier-2/3 — Reader chrome lane
//   #11 (refresh banner)      — flagged: no blue refresh banner exists; reader
//                               indicators are already accent-toned (asserted below).
//   #24 (reader portion)      — serif-toned reader loading skeleton, RM-aware.
//   #13 (Companion portion)   — horizontal edge fade on the suggestion-chip row.
//   #25 (book-nav portion)    — kill rainbow getBookColor in BookChapterNavigator;
//                               delete now-unused getBookColor / CATEGORY_COLORS.

describe('Reader loading skeleton (#24)', () => {
  const source = readSource('src/app/(tabs)/(today)/reading.tsx');

  it('shows the shape of the reading while the series hydrates', () => {
    // Wired into the hydrating branch, replacing the bare "Loading series…" spinner.
    // How its light moves, and rests, is tested with the other light parts.
    expect(source).toContain('<ReadingToCome />');
    expect(source).toContain('<LinesToCome lines={READING_TO_COME} />');
    expect(source).not.toContain("'Loading series…'");
  });

  it('exposes the skeleton to assistive tech as a progress indicator', () => {
    expect(source).toContain('accessibilityRole="progressbar"');
    expect(source).toContain('accessibilityLabel="Loading reading"');
  });

  it('keeps reader loading indicators accent-toned, never the iOS-blue default (#11)', () => {
    // Spinner is accent-toned; any color set beside it is a brand color too.
    const indicatorColors = source.match(/<Spinner[^>]*?color=\{([^}]+)\}/g) ?? [];
    expect(source).toContain('<Spinner');
    expect(source).not.toContain('<ActivityIndicator');
    for (const tag of indicatorColors) {
      // `background` included for a spinner riding on a solid accent-colored
      // button (contrast color, same convention the button's own icon uses)
      // — still theme-derived, never a hardcoded blue.
      expect(tag).toMatch(/colors\.(accent|text|textSubtle|textMuted|background)/);
    }
    // No stock blue refresh/pull-to-refresh banner remains to re-theme.
    expect(source).not.toContain('RefreshControl');
    expect(source).not.toMatch(/#007AFF|#0A84FF/i);
  });
});

describe('Companion suggestion-chip edge fade (#13)', () => {
  const source = readSource('src/components/companion/SuggestionChips.tsx');

  it('wraps the chip row in a horizontal MaskedView fade', () => {
    expect(source).toContain("import MaskedView from '@react-native-masked-view/masked-view'");
    expect(source).toContain('<MaskedView');
    // Horizontal gradient — left→right, fading both bezel edges.
    expect(source).toContain("start={{ x: 0, y: 0.5 }}");
    expect(source).toContain("end={{ x: 1, y: 0.5 }}");
    expect(source).toContain("colors={['transparent', Fixed.black, Fixed.black, 'transparent']}");
  });

  it('keeps the leading band tight to preserve the companion-text alignment', () => {
    // Shared with the replies above, so chips start where the text does.
    expect(source).toContain('paddingLeft: COMPANION_TEXT_INDENT');
    expect(source).toContain('const CHIP_LEADING_FADE = 0.02;');
    expect(source).toContain('const CHIP_TRAILING_FADE = 0.09;');
    expect(source).toContain('locations={[0, CHIP_LEADING_FADE, 1 - CHIP_TRAILING_FADE, 1]}');
  });
});

describe('Book navigator — single accent, no rainbow (#25)', () => {
  const navSource = readSource('src/components/bible/BookChapterNavigator.tsx');
  const constantsSource = readSource('src/lib/bible-constants.ts');

  it('removes the per-book rainbow color coding from the navigator', () => {
    expect(navSource).not.toContain('getBookColor');
    expect(navSource).not.toContain('bookColor');
    expect(navSource).not.toContain('CATEGORY_COLORS');
  });

  it('codes book chips neutral with a single accent selected-state', () => {
    expect(navSource).toContain('color: isCurrentBook ? colors.accent : colors.text');
    expect(navSource).toContain('borderColor: colors.accent');
    expect(navSource).toContain('selectedAccentSurface(colors.accent)');
    expect(navSource).toContain('accessibilityState={{ selected: isCurrentBook }}');
  });

  it('deletes the now-unused getBookColor + CATEGORY_COLORS from bible-constants', () => {
    expect(constantsSource).not.toContain('export function getBookColor');
    expect(constantsSource).not.toContain('CATEGORY_COLORS_DARK');
    expect(constantsSource).not.toContain('CATEGORY_COLORS_LIGHT');
    // getBookCategory + CATEGORY_LABELS must survive — they carry no per-category color.
    expect(constantsSource).toContain('export function getBookCategory');
    expect(constantsSource).toContain('export const CATEGORY_LABELS');
  });
});
