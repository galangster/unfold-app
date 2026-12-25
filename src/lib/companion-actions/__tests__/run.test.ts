jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('expo-application', () => ({}));
jest.mock('@/lib/notifications', () => ({ commitDailyReminderSetting: jest.fn(async () => true), requestNotificationPermissions: jest.fn(async () => true) }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('expo-crypto', () => ({ CryptoDigestAlgorithm: { SHA256: 'SHA256' }, digest: jest.fn(), randomUUID: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Directory: jest.fn(), Paths: { document: { uri: '' } } }));
jest.mock('expo-file-system/legacy', () => ({ documentDirectory: '', cacheDirectory: '' }));

import { requestNotificationPermissions } from '@/lib/notifications';
import { isDevotionalArchived } from '@/lib/devotional-lifecycle';
import { useUnfoldStore, type Devotional } from '@/lib/store';
import { COMPANION_ACTIONS, companionAction } from '../registry';
import type { ActionArgs, ActionContext, ActionOutcome } from '../types';

const NOW = new Date('2026-12-24T09:00:00');
const context = (over: Partial<ActionContext> = {}): ActionContext => ({
  now: NOW, isPremium: true, gate: () => true, startNewSeries: jest.fn(), stopReply: jest.fn(), newChat: jest.fn(), openChatHistory: jest.fn(), isCurrent: () => true, ...over,
});
const day = (dayNumber: number) => ({
  id: `day-a-${dayNumber}`, dayNumber, title: `Day ${dayNumber}`, scriptureReference: 'Psalm 46:1', scriptureText: 'God is our refuge.', bodyText: 'You came in tired. '.repeat(60),
  quotableLine: 'Mercy.', isRead: dayNumber < 3, readAt: dayNumber < 3 ? '2026-12-2' + dayNumber + 'T09:00:00Z' : undefined, isRevealed: true, generatedAt: '2026-12-20T09:00:00Z',
});
const series = {
  id: 'a', title: 'New every morning', totalDays: 14, currentDay: 3, days: [1, 2, 3].map(day), createdAt: '2026-12-20T09:00:00Z',
  seriesStartDate: '2026-12-22T09:00:00', userContext: { name: 'Sam' }, generationMode: 'progressive', updatedAt: '2026-12-23T09:00:00Z',
} as unknown as Devotional;

const run = async (id: string, args: ActionArgs = {}, over: Partial<ActionContext> = {}): Promise<ActionOutcome> => companionAction(id)!.run(args, context(over));
const undo = async ({ undo: call }: ActionOutcome) => run(call!.id, call!.args);
const now = () => useUnfoldStore.getState();

beforeEach(() => {
  useUnfoldStore.setState({
    user: {
      name: 'Sam', companionName: 'Theo', fontSize: 'medium', themeMode: 'dark', accentTheme: 'gold', currentSituation: 'I start a new job.', readingDuration: 15,
      writingStyle: { tone: 'warm', depth: 'balanced', faithBackground: 'growing' }, bibleTranslation: 'BSB', hasCompletedOnboarding: true,
    } as never,
    devotionals: [series], currentDevotionalId: 'a', journalEntries: [], notes: [],
  });
});

describe('what an action does', () => {
  it.each(COMPANION_ACTIONS.map(({ id }) => ({ id })))('$id answers in words, with a card that can be followed', async ({ id }) => {
    const outcome = await run(id);
    if (outcome.text) expect(outcome.title).toBeTruthy();
    expect(`${outcome.text} ${outcome.title} ${outcome.detail ?? ''}`).not.toMatch(/undefined|null|NaN|—|\[object/);
    for (const call of [outcome.undo, ...(outcome.options ?? []).map((option) => option.call)]) if (call) expect(companionAction(call.id)).toBeDefined();
    if (outcome.state === 'asking') expect(outcome.ask).toBeTruthy();
    if (outcome.state === 'offered') expect(outcome.options?.length).toBeGreaterThan(0);
  });

  it('asks before it stops a series, stops it at once, and says how to bring it back', async () => {
    const asked = await run('series.pause');
    expect(asked.state).toBe('offered');
    expect(now().currentDevotionalId).toBe('a');
    const isStopped = () => isDevotionalArchived(now().devotionals[0]);
    expect(isStopped()).toBe(false);
    const stopped = await run('series.pause', asked.options![0].call.args);
    expect(isStopped()).toBe(true);
    expect(now().currentDevotionalId).toBeNull();
    expect(stopped.undo).toEqual({ id: 'series.resume', args: { series: 'a' } });
  });

  it('asks which day, and reads the answer', async () => {
    expect((await run('reading.day')).ask).toBe('day');
    expect((await run('reading.day', { day: 'day 2 please' })).open?.href.params?.dayNumber).toBe('2');
  });

  it('asks before it deletes a series', async () => {
    const asked = await run('series.delete', { series: 'a' });
    expect(asked.state).toBe('offered');
    expect(asked.text).not.toMatch(/journal/i);
    now().addJournalEntry({ devotionalId: 'a', dayNumber: 1, content: 'Words from day one.' });
    expect((await run('series.delete', { series: 'a' })).text).toContain('What you wrote in its journal stays in your Notebook, under Recently deleted, for 30 days.');
    expect(now().devotionals).toHaveLength(1);
  });

  it('turns the days ahead, keeps what was already known, and can turn back', async () => {
    const turned = await run('series.redirect', { way: 'steer', topic: 'Courage while we wait' });
    expect(now().user?.currentSituation).toBe('I start a new job.\n\nCourage while we wait');
    await undo(turned);
    expect(now().user?.currentSituation).toBe('I start a new job.');
  });

  it('writes in today’s journal under what is there, and takes only its own words back', async () => {
    const day3 = now().addJournalEntry({ devotionalId: 'a', dayNumber: 3, content: 'Morning.' });
    const added = await run('journal.add', { text: 'i felt at peace' });
    const content = () => now().journalEntries.find(({ id }) => id === day3)?.content;
    expect(content()).toContain('Morning.');
    expect(content()).toContain('I felt at peace');
    await undo(added);
    expect(content()).toBe('Morning.');
    const again = await run('journal.add', { text: 'peace' });
    now().updateJournalEntry(day3, 'Something new entirely');
    expect((await undo(again)).state).toBe('failed');
    expect(content()).toBe('Something new entirely');
  });

  it('writes a prayer request on today', async () => {
    await run('prayer.add', { text: 'my dad’s surgery' });
    expect(now().journalEntries[0].prayerRequests?.map(({ text }) => text)).toEqual(['My dad’s surgery']);
  });

  it('writes nothing for a reader without Premium, and asks them for no words first', async () => {
    for (const id of ['journal.add', 'prayer.add', 'note.add']) {
      expect((await run(id, {}, { gate: () => false })).state).toBe('dismissed');
      await run(id, { text: 'Hello' }, { gate: () => false });
    }
    expect(now().journalEntries).toEqual([]);
    expect(now().notes).toEqual([]);
  });

  it('stops only the series it asked about', async () => {
    const asked = await run('series.pause');
    useUnfoldStore.setState({ devotionals: [series, { ...series, id: 'b', title: 'Rest' }], currentDevotionalId: 'b' });
    expect((await run('series.pause', asked.options![0].call.args)).state).toBe('dismissed');
    expect(now().devotionals.some(isDevotionalArchived)).toBe(false);
  });

  it('takes only its own words back when more was written above them', async () => {
    const entry = now().addJournalEntry({ devotionalId: 'a', dayNumber: 3, content: 'Morning.' });
    const added = await run('journal.add', { text: 'peace' });
    now().updateJournalEntry(entry, now().journalEntries[0].content.replace('Morning.', 'Early morning.'));
    await undo(added);
    expect(now().journalEntries[0].content).toBe('Early morning.');
  });

  it('puts a check-in on only when the phone allows it, and moves the days that kept the usual time', async () => {
    const before = now().middayCheckInTime;
    now().setMiddayCheckInByDay({ mon: before, tue: '15:15' } as never);
    jest.mocked(requestNotificationPermissions).mockResolvedValueOnce(false);
    expect((await run('reminder.midday', { on: true, time: '1:00 PM' })).state).toBe('failed');
    expect(now().middayCheckInTime).toBe(before);
    const set = await run('reminder.midday', { on: true, time: '1:00 PM' });
    expect(now().middayCheckInByDay).toEqual({ mon: now().middayCheckInTime, tue: '15:15' });
    expect(now().middayCheckInTime).not.toBe(before);
    await undo(set);
    expect(now().middayCheckInByDay).toEqual({ mon: before, tue: '15:15' });
  });

  it('lets a reader without Premium choose when the daily reminder comes', async () => {
    const asked = await run('reminder.daily', {}, { isPremium: false });
    expect(asked.options!.map(({ label }) => label)).toEqual(['6:00 AM', '8:00 AM', '12:00 PM', '9:00 PM']);
    const set = await run('reminder.daily', { time: '6:40 AM' }, { isPremium: false });
    expect(set).toMatchObject({ state: 'done', detail: 'Every day at 6:40 AM' });
    expect((await run('reminder.midday', { on: true }, { isPremium: false })).state).not.toBe('done');
  });

  it('refuses a name that is God’s', async () => {
    expect((await run('companion.rename', { name: 'Jesus' })).state).toBe('asking');
    expect(now().user?.companionName).toBe('Theo');
  });

  it('leaves deleting everything to Settings', async () => {
    const outcome = await run('account.reset');
    expect(outcome).toMatchObject({ state: 'opened', open: { href: { pathname: '/(tabs)/(you)/settings', params: { section: 'data' } } } });
    expect(now().devotionals).toHaveLength(1);
  });
});
