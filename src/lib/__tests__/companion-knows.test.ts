import { companionKnows } from '../companion-knows';
import type { CompanionMessage } from '../companion-chat-store';

const NOW = new Date('2026-12-24T09:00:00');
const user = {
  name: 'Sam', aboutMe: 'A nurse.\nNight shifts.', currentSituation: '', keyPeople: [{ name: 'Ellie', relationship: 'daughter' }, { name: ' ', relationship: 'x' }],
  upcomingEvent: { label: 'Surgery', date: '2026-12-30' }, growthGoals: ['Patience'], reminderTime: '7:00 AM', dailyReminderEnabled: true,
  themeMode: 'dark', fontSize: 'medium', bibleTranslation: 'BSB', readingDuration: 15,
};
const series = {
  id: 'a', title: 'Psalms', totalDays: 14, currentDay: 1, days: [{ dayNumber: 1, title: 'Still', isRead: false }], createdAt: '2026-12-24T07:00:00', seriesStartDate: '2026-12-24T07:00:00',
};
const state = (over = {}) => ({ user, devotionals: [series], currentDevotionalId: 'a', middayCheckInEnabled: false, eveningWindDownEnabled: true, ...over }) as never;
const card = (state: string, title = 'Theme', detail?: string) => ({ id: title, role: 'companion', content: '', action: { id: 'x', state, title, detail } }) as unknown as CompanionMessage;

describe('what the companion is told', () => {
  it('says who the reader is, and leaves out what they never said', () => {
    expect(companionKnows(state(), [], false, NOW).aboutReader).toEqual([
      'About them: A nurse. Night shifts.', 'Their people: Ellie (daughter)', 'Coming up: Surgery, 2026-12-30', 'They hope to grow in: Patience',
    ]);
  });

  it('tells what is remembered while that is on, except what a new try at a reply may keep again', () => {
    const notes = [{ id: 'a', text: 'You work nights.', at: 1 }, { id: 'b', text: 'Your son is Max.', at: 2 }];
    const withMemory = (on: boolean) => state({ user: { ...user, companionMemory: { on, notes } } });
    expect(companionKnows(withMemory(true), [], false, NOW, ['b']).remembered).toEqual(['You work nights.']);
    const off = companionKnows(withMemory(false), [], false, NOW);
    expect(off.remembered).toEqual([]);
    expect(off.appState).toContain('Remembering things about them: off');
  });

  it('says how the app is set and where today’s reading stands', () => {
    const { appState } = companionKnows(state(), [], true, NOW);
    expect(appState).toEqual(expect.arrayContaining([
      'Today\'s reading: day 1 of 14, "Still", not read yet', 'Daily reminder: 7:00 AM', 'Midday check-in: off', 'Evening wind-down: on', 'Text size: medium', 'Premium: yes',
    ]));
    expect(companionKnows(state({ currentDevotionalId: null }), [], false, NOW).appState[0]).toBe('No series right now');
  });

  it('keeps the last five things that were done or offered here', () => {
    const messages = [card('done', 'One'), card('done', 'Theme', 'Light'), card('undone', 'Two'), card('asking', 'Three'), card('offered', 'Four'), card('failed', 'Five'), card('opened', 'Six')];
    expect(companionKnows(state(), messages, false, NOW).recentActions).toEqual([
      'done: Theme, Light', 'undone by the reader: Two', 'offered, not answered: Four', 'did not work: Five', 'opened: Six',
    ]);
  });

  it('never repeats a note through the card that kept or forgot it', () => {
    const about = (id: string) => ({ ...card('done', 'Remembered again', 'Your mom has surgery.'), action: { ...card('done', 'Remembered again', 'Your mom has surgery.').action!, id } });
    const { recentActions } = companionKnows(state(), ['memory.keep', 'memory.forget', 'memory.restore'].map(about), false, NOW);
    expect(recentActions).toEqual(['done: Remembering things about them', 'done: Something you remembered', 'done: Something you remembered']);
  });

  it('says turned down only of what was offered', () => {
    const refused = { ...card('dismissed', 'Prayer request') };
    refused.action!.options = [{ label: 'Do it', call: { id: 'prayer.add' } }];
    expect(companionKnows(state(), [card('dismissed', 'Share Unfold'), refused], false, NOW).recentActions).toEqual(['turned down: Prayer request']);
  });

  it('does not call a member a free reader while that is still being looked up', () => {
    expect(companionKnows(state(), [], undefined, NOW).appState.join()).not.toContain('Premium');
  });

  it('is empty before there is a reader', () => {
    expect(companionKnows(state({ user: null }), [], false, NOW)).toEqual({ aboutReader: [], remembered: [], appState: [], recentActions: [] });
  });
});
