import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACTION_GROUPS, COMPANION_ACTIONS, companionAction, MEMBER_ACTION_IDS } from '../registry';
import { hearAction } from '../intent';
import { THINGS_TO_DO } from '@/lib/companion-starters';
import { COMPANION_ASKS } from '@/lib/whats-new';

jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()) }));
jest.mock('expo-application', () => ({}));
jest.mock('@/lib/notifications', () => ({}));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));
jest.mock('expo-crypto', () => ({ CryptoDigestAlgorithm: { SHA256: 'SHA256' }, digest: jest.fn(), randomUUID: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Directory: jest.fn(), Paths: { document: { uri: '' } } }));
jest.mock('expo-file-system/legacy', () => ({ documentDirectory: '', cacheDirectory: '' }));

const shown = COMPANION_ACTIONS.filter((action) => !action.internal);

/** Each screen a reader can reach, and the action that takes them there. */
const SCREENS: Record<string, string | null> = {
  '(tabs)/(ask)/index': 'chat.new',
  '(tabs)/(bible)/index': 'bible.open',
  'companion-memory': 'memory.open',
  '(tabs)/(bible)/reader': 'bible.open',
  '(tabs)/(bible)/search': 'bible.search',
  '(tabs)/(journal)/index': 'journal.open',
  '(tabs)/(journal)/calendar': 'journal.calendar',
  '(tabs)/(journal)/entry': 'journal.write',
  '(tabs)/(journal)/journal-detail': 'journal.open',
  '(tabs)/(journal)/note-detail': 'note.add',
  '(tabs)/(journal)/prayers': 'prayer.open',
  '(tabs)/(journal)/recently-deleted': 'notes.deleted',
  '(tabs)/(today)/index': 'today.open',
  '(tabs)/(today)/evening-wind-down': 'evening.open',
  '(tabs)/(today)/journal': 'journal.write',
  '(tabs)/(today)/reading': 'reading.open',
  '(tabs)/(today)/day-menu': 'reading.day',
  '(tabs)/(today)/journal-detail': 'journal.open',
  '(tabs)/(today)/prayers': 'prayer.open',
  '(tabs)/(today)/past-devotionals': 'series.library',
  '(tabs)/(today)/series-detail': 'series.library',
  '(tabs)/(today)/your-sky': 'sky.open',
  '(tabs)/(you)/your-sky': 'sky.open',
  '(tabs)/(you)/index': 'you.open',
  '(tabs)/(you)/checkin-schedule': 'reminder.midday',
  '(tabs)/(you)/gifts': 'gift.open',
  '(tabs)/(you)/past-devotionals': 'series.library',
  '(tabs)/(you)/series-detail': 'series.library',
  '(tabs)/(you)/settings': 'settings.open',
  doors: 'doors.open',
  feelings: 'feeling.open',
  generating: 'series.new',
  'how-it-works': 'how.open',
  'whats-new': 'new.open',
  'life-update': 'life.update',
  'new-series': 'series.new',
  year: 'year.open',
  onboarding: 'series.new',
  paywall: 'premium.open',
  'streak-settings': 'streak.open',
  stay: 'stay.open',
  unfolded: 'story.open',
  // Reached only from what they are about: a verse to share, a series just written.
  'share-card': null,
  'pass-light': null,
  // The publishers' notices, one step inside Settings.
  '(tabs)/(you)/bible-translations': null,
  // Writes to every reader, from the owner's phone alone.
  '(tabs)/(you)/announce': null,
  // Only from a reading that has one.
  method: null,
  reveal: null,
  // Not open to readers yet.
  meditate: null,
  listen: null,
  // The way in, before there is anything to ask about.
  index: null,
};

function screens(folder: string, under = ''): string[] {
  return readdirSync(join(folder, under), { withFileTypes: true }).flatMap((entry) => {
    const path = under ? `${under}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return entry.name === 'dev' || entry.name === '__tests__' ? [] : screens(folder, path);
    // The Study tab mounts Today's screens again.
    if (!entry.name.endsWith('.tsx') || /^[_+]|^qa-/.test(entry.name) || path.includes('(study)')) return [];
    return [path.replace(/\.tsx$/, '')];
  });
}

it.each(COMPANION_ASKS.map(({ ask }) => ask))('does what the welcome after updating shows, for every reader: %s', (ask) => {
  const action = companionAction(hearAction(ask)?.id ?? '');
  expect(action).toBeDefined();
  expect(action?.member).toBeFalsy();
});

describe('everything the companion can do', () => {
  it('names each action once, in a group that is shown', () => {
    expect(new Set(COMPANION_ACTIONS.map(({ id }) => id)).size).toBe(COMPANION_ACTIONS.length);
    const groups = new Set(ACTION_GROUPS.map(({ id }) => id));
    for (const action of shown) expect(groups.has(action.group)).toBe(true);
  });

  it.each(shown.map(({ id, example }) => ({ id, example })))('hears its own example: $example', ({ id, example }) => {
    expect(hearAction(example)?.id).toBe(id);
  });

  it.each(shown.map(({ id, title }) => ({ id, title })))('never hears another action in its title: $title', ({ id, title }) => {
    const heard = hearAction(title);
    if (heard) expect(heard.id).toBe(id);
  });

  it('opens only pages that exist', () => {
    const pages = new Set(screens(join(__dirname, '../../../app')));
    const source = ['places', 'readings', 'settings', 'writing', 'values'].map((name) => readFileSync(join(__dirname, `../${name}.ts`), 'utf8')).join('\n');
    const paths = [...source.matchAll(/pathname: '(\/[^']*)'/g)].map(([, path]) => path.slice(1));
    expect(paths.length).toBeGreaterThan(10);
    expect(paths.filter((path) => !pages.has(path) && !pages.has(`${path}/index`))).toEqual([]);
  });

  it('hears every thing to do that a new chat offers', () => {
    for (const text of THINGS_TO_DO) expect(hearAction(text)).not.toBeNull();
  });

  it('knows what only members can do', () => {
    expect([...MEMBER_ACTION_IDS].sort()).toEqual([
      'folder.add', 'journal.add', 'journal.write', 'look.accent', 'look.font', 'note.add', 'prayer.add', 'reminder.evening', 'reminder.midday', 'series.new',
    ]);
  });

  it('reaches every screen of the app, so a new screen needs a way to ask for it', () => {
    const found = screens(join(__dirname, '../../../app'));
    expect(found.filter((screen) => !(screen in SCREENS))).toEqual([]);
    for (const id of Object.values(SCREENS)) if (id) expect(companionAction(id)).toBeDefined();
  });
});
