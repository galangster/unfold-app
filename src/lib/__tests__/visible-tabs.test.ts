import {
  VISIBLE_TAB_COUNT,
  VISIBLE_TAB_GROUPS,
  VISIBLE_TAB_TITLES,
  titleForVisibleTab,
} from '../visible-tabs';

describe('visible tab registry', () => {
  it('exposes six user-facing tabs with Devotional as the Study label', () => {
    expect(VISIBLE_TAB_GROUPS).toEqual([
      '(today)',
      '(study)',
      '(bible)',
      '(ask)',
      '(journal)',
      '(you)',
    ]);
    expect(VISIBLE_TAB_COUNT).toBe(6);
    expect(VISIBLE_TAB_TITLES['(study)']).toBe('Devotional');
    expect(titleForVisibleTab('(study)')).toBe('Devotional');
    expect(titleForVisibleTab('(ask)')).toBe('Companion');
    expect(`bottom-tab-${titleForVisibleTab('(ask)')?.toLowerCase()}`).toBe('bottom-tab-companion');
    expect(titleForVisibleTab('(you)')).toBe('You');
    expect(titleForVisibleTab('settings')).toBeUndefined();
  });
});
