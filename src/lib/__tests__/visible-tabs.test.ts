import { readFileSync } from 'fs';
import * as path from 'path';

import {
  TAB_BAR_HORIZONTAL_PADDING,
  VISIBLE_TAB_COUNT,
  VISIBLE_TAB_GROUPS,
  VISIBLE_TAB_TITLES,
  tabLabelMaxScale,
  titleForVisibleTab,
} from '../visible-tabs';

const sourceRoot = path.resolve(__dirname, '..', '..');

function readSource(relativePath: string): string {
  return readFileSync(path.join(sourceRoot, relativePath), 'utf8');
}

describe('tabLabelMaxScale', () => {
  // "Companion" is 65.8 pt wide at the label's normal size.
  it.each([375, 390, 393, 402, 440])('keeps the longest title whole on a %i pt phone', (width) => {
    const tabWidth = (width - TAB_BAR_HORIZONTAL_PADDING * 2) / VISIBLE_TAB_COUNT;
    const scale = tabLabelMaxScale(width);
    expect(scale).toBeGreaterThanOrEqual(1);
    expect(65.8 * scale).toBeLessThanOrEqual(tabWidth);
  });

  it('stops at 1.2 on a wide bar', () => {
    expect(tabLabelMaxScale(600)).toBe(1.2);
  });
});

describe('visible tab registry', () => {
  it('exposes five user-facing tabs with Devotional as the Study label', () => {
    expect(VISIBLE_TAB_GROUPS).toEqual([
      '(today)',
      '(study)',
      '(bible)',
      '(ask)',
      '(journal)',
    ]);
    expect(VISIBLE_TAB_COUNT).toBe(5);
    expect(VISIBLE_TAB_TITLES['(study)']).toBe('Devotional');
    expect(titleForVisibleTab('(study)')).toBe('Devotional');
    expect(titleForVisibleTab('(ask)')).toBe('Companion');
    expect(`bottom-tab-${titleForVisibleTab('(ask)')?.toLowerCase()}`).toBe('bottom-tab-companion');
    expect(titleForVisibleTab('(you)')).toBeUndefined();
  });

  it('keeps tab-bar padding and onboarding spotlight on the same inset', () => {
    const tabBar = readSource('app/(tabs)/_layout.tsx');
    const tooltips = readSource('components/HomeOnboardingTooltips.tsx');
    expect(TAB_BAR_HORIZONTAL_PADDING).toBeLessThan(24);
    expect(tabBar).toContain('paddingHorizontal: TAB_BAR_HORIZONTAL_PADDING');
    expect(tooltips).toContain('TAB_BAR_HORIZONTAL_PADDING * 2');
  });
});
