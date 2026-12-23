import { readFileSync } from 'fs';
import * as path from 'path';

/**
 * Contract tests for PR4 (UI de-slop) chrome lane — items #20, #14b, #28.
 *
 * These assert on source strings (matching the repo's existing
 * library-deeplink-routing.test.ts / you-settings-dynamic-type-contract.test.ts
 * pattern) because the tab bar and My Library screens pull in
 * Reanimated / gesture-handler / BlurView and are not cheaply renderable
 * under jest.
 */

const sourceRoot = path.resolve(__dirname, '..', '..');

function readSource(relativePath: string): string {
  return readFileSync(path.join(sourceRoot, relativePath), 'utf8');
}

describe('PR4 chrome de-slop', () => {
  describe('#20 — tab bar no longer leaks the Complete day pill glow', () => {
    const tabBar = readSource('app/(tabs)/_layout.tsx');

    it('paints an opaque theme-toned scrim under the chrome', () => {
      // A solid plane (derived from the user's theme background, never a fixed
      // hex) sits between the blur and the tab content to seal the glow.
      expect(tabBar).toContain('const TAB_BAR_SCRIM_OPACITY_DARK = 0.82;');
      expect(tabBar).toContain('const TAB_BAR_SCRIM_OPACITY_LIGHT = 0.86;');
      expect(tabBar).toContain(
        'backgroundColor: alpha(\n              colors.background,',
      );
      expect(tabBar).toContain(
        'isDark ? TAB_BAR_SCRIM_OPACITY_DARK : TAB_BAR_SCRIM_OPACITY_LIGHT,',
      );
    });

    it('uses a heavier blur on iOS', () => {
      // Bumped from 90 → 100 so the frosted layer itself diffuses the glow.
      expect(tabBar).toContain('intensity={100}');
      expect(tabBar).not.toContain('intensity={90}');
    });

    it('keeps a hairline top border so the glow has a hard edge to stop at', () => {
      expect(tabBar).toContain('height: StyleSheet.hairlineWidth,');
      // Routed through the text-tint token (alpha(colors.text, 0.10)) instead
      // of hardcoded white/black rgba — same 0.10 opacity in both themes,
      // since colors.text already resolves to warm off-white/off-black.
      expect(tabBar).toContain('backgroundColor: alpha(colors.text, 0.10),');
    });

    it('derives the scrim from the accent-aware theme token, not a hardcoded gold hex', () => {
      // Personalization must follow through — the scrim is colors.background,
      // not a warm-gold literal that would ignore Ocean/Rose/etc.
      const scrimBlock = tabBar.slice(
        tabBar.indexOf('Opaque scrim under the chrome'),
        tabBar.indexOf('Hairline top border'),
      );
      expect(scrimBlock).toContain('alpha(');
      expect(scrimBlock).toContain('colors.background');
      expect(scrimBlock).not.toMatch(/#[0-9A-Fa-f]{6}/);
    });
  });

  describe('#14b — tab labels never split mid-word under Dynamic Type', () => {
    const tabBar = readSource('app/(tabs)/_layout.tsx');

    it('caps the label scale to what fits and truncates at a word boundary', () => {
      expect(tabBar).toContain('const labelMaxScale = tabLabelMaxScale(');
      // The single tab-label <Text> must be single-line + capped so "Companion"
      // truncates rather than hard-clipping to "Compani".
      expect(tabBar).toContain('numberOfLines={1}');
      expect(tabBar).toContain('maxFontSizeMultiplier={labelMaxScale}');
    });
  });
});

describe('PR4 My Library de-slop (#28)', () => {
  const library = readSource('app/(tabs)/(you)/my-content.tsx');
  const savedList = readSource('components/saved/SavedSegment.tsx');

  it('builds the Saved page from the same pieces as Journal › Saved', () => {
    for (const piece of ['useSavedList(', '<SavedFilters', '<SavedEntryRow', '<SavedEmpty']) {
      expect(library).toContain(piece);
      expect(savedList).toContain(piece);
    }
  });

  it('names "Highlights" once, as a filter', () => {
    expect((savedList.match(/label: 'Highlights'/g) ?? []).length).toBe(1);
    expect(library).not.toContain("label: 'Highlights'");
  });
});
