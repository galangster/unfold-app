import { WELCOME_ID, hasSeenAnnouncement } from '../feature-announcements';
import { VISIBLE_TAB_GROUPS } from '../visible-tabs';
import { WELCOME_CHAPTERS, allDaysRead, byName, cameWithYou, isWelcomeWaiting, nextChapter, settleWelcome } from '../whats-new';

const mockValues = new Map<string, string>();
jest.mock('../mmkv-storage', () => ({
  mmkvStorage: {
    getItem: (name: string) => mockValues.get(name) ?? null,
    setItem: (name: string, value: string) => { mockValues.set(name, value); },
    removeItem: (name: string) => { mockValues.delete(name); },
  },
}));

describe('the welcome after updating', () => {
  it('has at most one chapter for each place, in the order of the lamp', () => {
    const order = WELCOME_CHAPTERS.map(({ place }) => VISIBLE_TAB_GROUPS.indexOf(place));
    expect(order).toEqual([...new Set(order)].sort((a, b) => a - b));
    WELCOME_CHAPTERS.flatMap(({ first, ...own }) => (first ? [first, own] : [own])).forEach(({ title, gold, line }) => {
      expect(title).toContain(gold);
      expect(line.length).toBeLessThanOrEqual(90);
    });
  });

  it('waits until it was seen or put off', () => {
    expect(isWelcomeWaiting()).toBe(true);
    settleWelcome('dismissed');
    expect(isWelcomeWaiting()).toBe(false);
    expect(hasSeenAnnouncement(WELCOME_ID)).toBe(true);
  });

  it('goes on to what has not been seen, round to the start', () => {
    expect(nextChapter(-1, new Set(), 6)).toBe(0);
    expect(nextChapter(3, new Set([3]), 6)).toBe(4);
    expect(nextChapter(5, new Set([3, 4, 5]), 6)).toBe(0);
    expect(nextChapter(1, new Set([0, 1, 2, 3, 4, 5]), 6)).toBeNull();
    expect(nextChapter(-1, new Set(), 0)).toBeNull();
  });

  it('calls the companion by the name the reader gave it, and by none of its own', () => {
    const title = WELCOME_CHAPTERS.find(({ place }) => place === '(ask)')?.first?.title ?? '';
    expect(byName(title, 'Selah')).toBe('Selah is made of light now');
    expect(byName(title, null)).toBe('Your companion is made of light now');
  });

  it('says how many days came along', () => {
    const days = [{ isRead: true }, { isRead: false }, { isRead: true }] as never;
    expect(allDaysRead([{ days }, { days }])).toBe(4);
    expect(cameWithYou(0)).toBe('Everything you’ve kept is here too.');
    expect(cameWithYou(1)).toBe('The day you’ve read is here too.');
    expect(cameWithYou(1204)).toBe('All 1,204 days you’ve read are here too.');
  });
});
