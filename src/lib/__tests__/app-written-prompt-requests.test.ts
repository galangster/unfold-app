/**
 * @jest-environment ./src/lib/__tests__/fixtures/pacific-time-environment.js
 */
/* eslint-disable import/first */
/**
 * The requests behind the prompts the app writes itself: the evening examen,
 * the morning bridge, and Go deeper. Each request carries what the reader
 * already got, recorded when it was cached, so the model does not write it
 * again, and the day's shape from the bag. The bridge and examen caches key on
 * the local day of the date the caller passes.
 *
 * The file runs on a reader's clock in Los Angeles (the environment above),
 * on every machine and in CI. There, 00:30 and 23:30 on one local day fall on
 * two UTC dates, so a cache key built from the UTC date fails the key tests.
 */

jest.mock('@/lib/api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://backend.test',
  getBackendCandidates: () => ['https://backend.test'],
  getAuthHeaders: jest.fn(async () => ({ 'Content-Type': 'application/json' })),
  sanitizeForPrompt: (value: string | undefined, max: number) => String(value ?? '').slice(0, max),
}));

jest.mock('@/lib/device-credential');

jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn(async () => ({ allowed: true, remaining: 5, resetTime: 0 })),
  incrementRateLimit: jest.fn(async () => undefined),
}));

jest.mock('@/lib/logger', () => ({
  logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

// copySeed() reads the install id from here, so every draw below is on "install-a".
jest.mock('@/lib/mmkv-storage', () => ({
  getSharedEncryptionKey: jest.fn(() => null),
  getDeviceId: jest.fn(() => 'install-a'),
}));

// One store per MMKV id, shared by every instance, so a test can read and
// seed the history a service keeps (react-native-mmkv's own mock gives each
// instance its own store).
jest.mock('react-native-mmkv', () => {
  const stores = new Map<string, Map<string, string>>();
  class MMKV {
    private readonly store: Map<string, string>;
    constructor({ id }: { id: string }) {
      this.store = stores.get(id) ?? new Map<string, string>();
      stores.set(id, this.store);
    }
    getString(key: string) { return this.store.get(key); }
    set(key: string, value: string) { this.store.set(key, value); }
    delete(key: string) { this.store.delete(key); }
    getAllKeys() { return [...this.store.keys()]; }
    contains(key: string) { return this.store.has(key); }
    clearAll() { this.store.clear(); }
  }
  return { MMKV };
});

import { MMKV } from 'react-native-mmkv';
import { PERSONA_BRIEF } from '@/constants/persona';
import { authenticatedFetch } from '@/lib/device-credential';
import { clearBridgeCache, generateBridge } from '../bridge-service';
import { clearExamenCache, generateExamen, savedExamen } from '../examen-service';
import { buildGoDeeperRequest } from '../go-deeper-prompt';
import { withoutName } from '../prompt-history';
import { bridgeShapeFor, examenShapeFor, goDeeperAnglesFor } from '../prompt-variety';
import type { JournalEntry } from '../store';
import { dayIndexFor } from '../variation-bag';

const SEED = 'install-a';

const EXAMEN_INPUT = {
  todayTheme: 'rest',
  todayScripture: '1 Kings 19:5',
  currentSituation: 'tired',
};
const EXAMEN_CONTEXT = { devotionalId: 'dev-1', dayNumber: 3 };

const BRIDGE_INPUT = {
  userName: 'Alex',
  todayTheme: 'rest',
  todayScripture: '1 Kings 19:5',
  currentSituation: 'tired',
};
const BRIDGE_A = 'Rest gets a whole chapter today. Elijah sleeps under a tree and wakes to bread. What would you do with that kind of morning?';
const BRIDGE_B = 'Who taught you to keep score? Today is about a debt cancelled before it is paid. It starts with a servant on his knees.';
const BRIDGE_C = 'One jar of oil and a widow with nothing left. Today is about what God does with a little. The jar keeps pouring.';

function okJson(body: unknown) {
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) };
}

function respondWith(body: unknown) {
  (global.fetch as jest.Mock).mockResolvedValueOnce(okJson(body));
}

function examenReply(tag: string) {
  const movements = [0, 1, 2, 3, 4].map((i) => ({
    title: `${tag} title ${i}`,
    prayer: `${tag} opens movement ${i} tonight. The rest of the prayer follows here.`,
  }));
  return { content: [{ text: JSON.stringify({ movements }) }] };
}

function bridgeReply(text: string) {
  return { content: [{ text }] };
}

/** The first local morning in October 2026, from `fromDay` on, whose bridge does or does not use the name. */
function bridgeMorning(useName: boolean, fromDay = 1): Date {
  for (let day = fromDay; day <= 31; day += 1) {
    const morning = new Date(2026, 9, day, 7, 0);
    if (bridgeShapeFor({ seed: SEED, dayIndex: dayIndexFor(morning) }).useName === useName) return morning;
  }
  throw new Error('no such morning in October 2026');
}

/** The first local night in October 2026 whose examen prints `line` under the prayer. */
function examenNight(line: string | null): Date {
  for (let day = 1; day <= 31; day += 1) {
    const night = new Date(2026, 9, day, 21, 0);
    if (examenShapeFor({ seed: SEED, dayIndex: dayIndexFor(night) }).closingLine === line) return night;
  }
  throw new Error('no such night in October 2026');
}

/** The bridge history as the bridge service stores it. */
const bridgeStore = () => new MMKV({ id: 'unfold-bridge-cache' });
const HISTORY_KEY = 'recent_bridge_first_sentences';

function lastRequest(): { system: string; userMessage: string } {
  const calls = (authenticatedFetch as jest.Mock).mock.calls;
  const body = JSON.parse((calls[calls.length - 1][1] as RequestInit).body as string);
  return { system: body.system, userMessage: body.messages[0].content };
}

beforeEach(() => {
  (authenticatedFetch as jest.Mock).mockClear();
  global.fetch = jest.fn(async () => okJson({})) as unknown as typeof fetch;
  clearBridgeCache();
  clearExamenCache();
});

describe('examen request', () => {
  it('sends the openings and titles of earlier examens, newest first', async () => {
    respondWith(examenReply('alpha'));
    await generateExamen(EXAMEN_INPUT, { devotionalId: 'dev-1', dayNumber: 3 }, new Date(2026, 9, 10, 20, 30));
    expect(lastRequest().userMessage).not.toContain('RECENT OPENINGS');

    respondWith(examenReply('bravo'));
    await generateExamen(EXAMEN_INPUT, { devotionalId: 'dev-1', dayNumber: 4 }, new Date(2026, 9, 11, 20, 30));

    respondWith(examenReply('charlie'));
    await generateExamen(EXAMEN_INPUT, { devotionalId: 'dev-1', dayNumber: 5 }, new Date(2026, 9, 12, 20, 30));

    const message = lastRequest().userMessage;
    expect(message).toContain('RECENT OPENINGS (do not begin a movement with these words):\n- bravo opens movement 0');
    expect(message).toContain('- alpha opens movement 4');
    expect(message.indexOf('bravo opens movement 4')).toBeLessThan(message.indexOf('alpha opens movement 0'));
    expect(message).toContain('RECENT TITLES (do not reuse):\n- bravo title 0');
    expect(message).toContain('- alpha title 4');
  });

  it('lists two examens written on one day in the order they were written', async () => {
    const evening = new Date(2026, 9, 10, 20, 30);
    respondWith(examenReply('first'));
    await generateExamen(EXAMEN_INPUT, { devotionalId: 'dev-1', dayNumber: 3 }, evening);
    respondWith(examenReply('second'));
    await generateExamen(EXAMEN_INPUT, { devotionalId: 'dev-1', dayNumber: 4 }, evening);

    respondWith(examenReply('third'));
    await generateExamen(EXAMEN_INPUT, { devotionalId: 'dev-1', dayNumber: 5 }, new Date(2026, 9, 11, 20, 30));

    const message = lastRequest().userMessage;
    expect(message.indexOf('second opens movement 4')).toBeLessThan(message.indexOf('first opens movement 0'));
  });

  it("names tonight's close, sends no name, and carries the night's closing line", async () => {
    const now = new Date(2026, 9, 14, 21, 0);
    respondWith(examenReply('delta'));

    const prayer = await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, now);

    const shape = examenShapeFor({ seed: SEED, dayIndex: dayIndexFor(now) });
    const { system, userMessage } = lastRequest();
    expect(userMessage).toContain(`TONIGHT'S CLOSE: ${shape.closing.instruction}`);
    expect(userMessage).not.toMatch(/\bName:/);
    expect(prayer?.closingLine).toBe(shape.closingLine);
    // The quoted openers and fixed titles the model used to copy are gone.
    for (const opener of ['Lord, I thank you for', 'I felt you near when', 'I confess that', 'I release', 'Tomorrow, I trust that']) {
      expect(system).not.toContain(opener);
    }
    expect(system).not.toContain('"title": "Gratitude"');
  });

  it("keeps the model's own titles and drops an Amen it wrote anyway", async () => {
    respondWith({
      content: [{
        text: JSON.stringify({
          movements: [
            { title: '1. Small mercies.', prayer: 'The bread was warm. Thank you.' },
            { title: 'A title that runs on far too long to be any kind of title', prayer: 'Keep me (and them.) Amen.' },
            { title: 'What weighed on me', prayer: 'I call it "home" Amen' },
            { title: 'Setting it down!!!', prayer: `I put the worry in your hands,${' ;'.repeat(4_000)} amen.` },
            { title: 'Morning light', prayer: 'I trust you with tomorrow. Amen.' },
          ],
        }),
      }],
    });

    const prayer = await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, new Date(2026, 9, 14, 21, 0));

    expect(prayer?.movements.map((movement) => movement.title)).toEqual([
      'Small mercies',
      'Presence',
      'What weighed on me',
      'Setting it down',
      'Morning light',
    ]);
    expect(prayer?.movements.map((movement) => movement.prayer)).toEqual([
      'The bread was warm. Thank you.',
      'Keep me (and them.)',
      'I call it "home".',
      'I put the worry in your hands.',
      'I trust you with tomorrow.',
    ]);
  });

  it("keys the cache by the local day of the date it is given, not the UTC date", async () => {
    // In this file's zone, 23:30 on 16 October is already 17 October in UTC.
    // This fails first if the zone pin at the top of the file is lost.
    expect(new Date(2026, 9, 16, 23, 30).toISOString().slice(0, 10)).toBe('2026-10-17');

    respondWith(examenReply('echo'));
    await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, new Date(2026, 9, 16, 0, 30));

    const sameEvening = await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, new Date(2026, 9, 16, 23, 30));
    expect(authenticatedFetch).toHaveBeenCalledTimes(1);
    expect(sameEvening?.movements[0].title).toBe('echo title 0');

    respondWith(examenReply('foxtrot'));
    const nextDay = await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, new Date(2026, 9, 17, 0, 30));
    expect(authenticatedFetch).toHaveBeenCalledTimes(2);
    expect(nextDay?.movements[0].title).toBe('foxtrot title 0');
  });

  it('never brings back a prayer of the reader’s that is answered, deleted or under lock', async () => {
    const evening = new Date(2026, 9, 16, 21, 0);
    const mine = { ...EXAMEN_INPUT, openPrayer: 'Dad, before the call' };
    respondWith(examenReply('kilo'));
    expect((await generateExamen(mine, EXAMEN_CONTEXT, evening))?.carries).toBe('Dad, before the call');
    expect(savedExamen(mine, EXAMEN_CONTEXT, evening)?.movements[0].title).toBe('kilo title 0');

    global.fetch = jest.fn(async () => { throw new Error('no signal'); }) as unknown as typeof fetch;
    for (const now of [{ ...EXAMEN_INPUT, openPrayer: undefined }, { ...EXAMEN_INPUT, openPrayer: 'Another one' }]) {
      expect(savedExamen(now, EXAMEN_CONTEXT, evening)).toBeNull();
      expect(await generateExamen(now, EXAMEN_CONTEXT, evening)).toBeNull();
    }
  });

  it('sends nothing of the reader’s own prayer with a later evening', async () => {
    respondWith(examenReply('Sam’s biopsy'));
    await generateExamen({ ...EXAMEN_INPUT, openPrayer: 'Sam’s biopsy results' }, EXAMEN_CONTEXT, new Date(2026, 9, 16, 21, 0));
    respondWith(examenReply('mike'));
    await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, new Date(2026, 9, 17, 21, 0));
    expect(JSON.stringify(lastRequest())).not.toContain('biopsy');
    // Nor does it stay on the phone.
    const cache = new MMKV({ id: 'unfold-examen-cache' });
    expect(cache.getAllKeys().map((key) => cache.getString(key)).join()).not.toContain('biopsy');
  });

  it('keeps the newest evening when an older one comes in late', async () => {
    const evening = new Date(2026, 9, 16, 21, 0);
    const waiting: ((body: unknown) => void)[] = [];
    global.fetch = jest.fn(() => new Promise((resolve) => { waiting.push((body) => resolve(okJson(body))); })) as unknown as typeof fetch;
    const turn = () => new Promise((resolve) => setImmediate(resolve));
    const before = generateExamen({ ...EXAMEN_INPUT, openPrayer: 'answered since' }, EXAMEN_CONTEXT, evening);
    await turn();
    const after = generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, evening);
    await turn();
    waiting[1](examenReply('new'));
    await after;
    waiting[0](examenReply('old'));
    await before;
    expect(savedExamen({ openPrayer: undefined }, EXAMEN_CONTEXT, evening)?.movements[0].title).toBe('new title 0');
  });

  it('keeps the saved evening when a prayer is added and taken away while another is written', async () => {
    const evening = new Date(2026, 9, 16, 21, 0);
    respondWith(examenReply('mine'));
    await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, evening);
    let answer!: (body: unknown) => void;
    global.fetch = jest.fn(() => new Promise((resolve) => { answer = (body) => resolve(okJson(body)); })) as unknown as typeof fetch;
    const late = generateExamen({ ...EXAMEN_INPUT, openPrayer: 'taken away' }, EXAMEN_CONTEXT, evening);
    await new Promise((resolve) => setImmediate(resolve));
    await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, evening);
    answer(examenReply('late'));
    await late;
    expect(savedExamen({ openPrayer: undefined }, EXAMEN_CONTEXT, evening)?.movements[0].title).toBe('mine title 0');
  });

  it('gives one from earlier in the day that hands over nothing when no other can be written', async () => {
    const evening = new Date(2026, 9, 16, 21, 0);
    respondWith(examenReply('lima'));
    await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, evening);
    global.fetch = jest.fn(async () => { throw new Error('no signal'); }) as unknown as typeof fetch;
    const later = await generateExamen({ ...EXAMEN_INPUT, openPrayer: 'Dad, before the call' }, EXAMEN_CONTEXT, evening);
    expect(later?.movements[0].title).toBe('lima title 0');
  });

  it('keeps a night with no closing line when it reads the prayer back from the cache', async () => {
    const night = examenNight(null);
    respondWith(examenReply('hotel'));
    expect((await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, night))?.closingLine).toBeNull();

    const cached = await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, night);
    expect(authenticatedFetch).toHaveBeenCalledTimes(1);
    expect(cached?.movements[0].title).toBe('hotel title 0');
    expect(cached?.closingLine).toBeNull();
  });

  it("strips an Amen with its Jesus' name clause, every repeated Amen, and an Amen inside closing quotation marks", async () => {
    respondWith({
      content: [{
        text: JSON.stringify({
          movements: [
            { title: 'Kept close', prayer: 'Keep me, Lord, in Jesus’ name, amen.' },
            { title: 'Rest', prayer: 'Rest me tonight. Amen. Amen.' },
            { title: 'Held', prayer: 'I rest in you. Amen.”' },
            { title: 'Quoted', prayer: '“I rest in you. Amen.”' },
            { title: 'Close', prayer: 'Hold us close. In Jesus’ name we pray. Amen.' },
          ],
        }),
      }],
    });

    const prayer = await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, new Date(2026, 9, 14, 21, 0));

    expect(prayer?.movements.map((movement) => movement.prayer)).toEqual([
      'Keep me, Lord.',
      'Rest me tonight.',
      'I rest in you.',
      '“I rest in you.”',
      'Hold us close.',
    ]);
  });

  it('leaves a quoted Amen whole', async () => {
    const quoted = [
      'Let all the people say, “Amen!”',
      'And my whole heart answers, “Amen.”',
      'Tonight I say "amen."',
      'Into your hands, Lord. “Amen.”',
      'Keep me near you tonight.',
    ];
    respondWith({
      content: [{ text: JSON.stringify({ movements: quoted.map((prayer, i) => ({ title: `Quoted ${i}`, prayer })) }) }],
    });

    const prayer = await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, new Date(2026, 9, 14, 21, 0));

    expect(prayer?.movements.map((movement) => movement.prayer)).toEqual(quoted);
  });

  it.each(['Amen.', '“Amen.”', '"Amen."', '… Amen.'])('asks again when a movement is only an Amen or marks: %s', async (only) => {
    const onlyAmen = examenReply('india');
    const movements = JSON.parse(onlyAmen.content[0].text).movements as { title: string; prayer: string }[];
    movements[2].prayer = only;
    respondWith({ content: [{ text: JSON.stringify({ movements }) }] });
    respondWith(examenReply('juliet'));

    const prayer = await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, new Date(2026, 9, 14, 21, 0));

    expect(authenticatedFetch).toHaveBeenCalledTimes(2);
    expect(prayer?.movements[2].prayer).toBe('juliet opens movement 2 tonight. The rest of the prayer follows here.');
  });
});

describe('an evening written ahead of time', () => {
  const morning = new Date(2026, 9, 10, 8, 0);
  const evening = new Date(2026, 9, 10, 21, 0);

  it('is there at night, and is written again after an afternoon check-in', async () => {
    respondWith(examenReply('morning'));
    await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, morning);
    expect((await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, evening))?.movements[0].title).toBe('morning title 0');
    expect(authenticatedFetch).toHaveBeenCalledTimes(1);

    const heavy = { ...EXAMEN_INPUT, middayCheckIn: { mood: 2, moodLabel: 'Heavy', chipAnswer: 'Work' } };
    respondWith(examenReply('afternoon'));
    expect((await generateExamen(heavy, EXAMEN_CONTEXT, evening))?.movements[0].title).toBe('afternoon title 0');
  });

  it('keeps the earlier one when a new one can’t be written', async () => {
    respondWith(examenReply('morning'));
    await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, morning);
    global.fetch = jest.fn(async () => ({ ok: false, status: 400, json: async () => ({}), text: async () => '' })) as unknown as typeof fetch;
    const later = await generateExamen({ ...EXAMEN_INPUT, currentSituation: 'better' }, EXAMEN_CONTEXT, evening);
    expect(later?.movements[0].title).toBe('morning title 0');
  });

  it('is asked for once when the page opens while it is being written', async () => {
    respondWith(examenReply('once'));
    const [ahead, opened] = await Promise.all([generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, evening), generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, evening)]);
    expect(opened).toBe(ahead);
    expect(authenticatedFetch).toHaveBeenCalledTimes(1);
  });

  it('hands over the reader’s own open prayer, and says so', async () => {
    respondWith(examenReply('mine'));
    const prayer = await generateExamen({ ...EXAMEN_INPUT, openPrayer: 'Dad, before the call' }, EXAMEN_CONTEXT, evening);
    expect(lastRequest().userMessage).toContain('OPEN PRAYER, in their own words: "Dad, before the call"');
    expect(prayer?.carries).toBe('Dad, before the call');
  });
});

describe('bridge request', () => {
  it('sends the first sentence of earlier bridges, newest first', async () => {
    respondWith(bridgeReply(BRIDGE_A));
    await generateBridge(BRIDGE_INPUT, 'dev-1', 3, new Date(2026, 9, 10, 7, 0));
    expect(lastRequest().userMessage).not.toContain('RECENT FIRST SENTENCES');

    respondWith(bridgeReply(BRIDGE_B));
    await generateBridge(BRIDGE_INPUT, 'dev-1', 4, new Date(2026, 9, 11, 7, 0));

    respondWith(bridgeReply(BRIDGE_C));
    await generateBridge(BRIDGE_INPUT, 'dev-1', 5, new Date(2026, 9, 12, 7, 0));

    expect(lastRequest().userMessage).toContain(
      'RECENT FIRST SENTENCES (do not reuse their wording or their first words):\n' +
        '- Who taught you to keep score?\n' +
        '- Rest gets a whole chapter today.',
    );
  });

  it("names the day's opening and closing, and sends the name only on mornings the bag picks", async () => {
    let named = 0;
    for (let day = 1; day <= 9; day += 1) {
      const now = new Date(2026, 9, day, 7, 0);
      respondWith(bridgeReply(BRIDGE_A));
      await generateBridge(BRIDGE_INPUT, 'dev-1', day, now);

      const shape = bridgeShapeFor({ seed: SEED, dayIndex: dayIndexFor(now) });
      const { system, userMessage } = lastRequest();
      expect(userMessage).toContain(`- Opening: ${shape.opening.instruction}`);
      expect(userMessage).toContain(`- Closing: ${shape.closing.instruction}`);
      if (shape.useName) {
        named += 1;
        expect(userMessage).toContain("Reader's name: Alex");
        expect(userMessage).toContain('- Name: Use their name once, after the first sentence.');
      } else {
        expect(userMessage).not.toContain('Alex');
        expect(userMessage).toContain('- Name: Do not use their name today.');
      }
      expect(system).not.toContain('Hey Alex');
      expect(system).not.toContain('Use their name once, casually');
    }
    // Nine mornings hold two full laps of the three-morning name pool.
    expect(named).toBeGreaterThanOrEqual(2);
    expect(named).toBeLessThanOrEqual(4);
  });

  it("keys the cache by the local day of the date it is given, not the UTC date", async () => {
    // In this file's zone, 23:30 on 16 October is already 17 October in UTC.
    // This fails first if the zone pin at the top of the file is lost.
    expect(new Date(2026, 9, 16, 23, 30).toISOString().slice(0, 10)).toBe('2026-10-17');

    respondWith(bridgeReply(BRIDGE_A));
    expect(await generateBridge(BRIDGE_INPUT, 'dev-1', 6, new Date(2026, 9, 16, 0, 30))).toBe(BRIDGE_A);

    expect(await generateBridge(BRIDGE_INPUT, 'dev-1', 6, new Date(2026, 9, 16, 23, 30))).toBe(BRIDGE_A);
    expect(authenticatedFetch).toHaveBeenCalledTimes(1);

    respondWith(bridgeReply(BRIDGE_B));
    expect(await generateBridge(BRIDGE_INPUT, 'dev-1', 6, new Date(2026, 9, 17, 0, 30))).toBe(BRIDGE_B);
    expect(authenticatedFetch).toHaveBeenCalledTimes(2);
  });

  it('records a first sentence that held the name with "[name]" in its place', async () => {
    const namedMorning = bridgeMorning(true);
    const plainMorning = bridgeMorning(false, namedMorning.getDate() + 1);
    respondWith(bridgeReply('Rest gets a whole chapter today, Alex. Elijah sleeps under a tree and wakes to bread. What would you do with that kind of morning?'));
    await generateBridge(BRIDGE_INPUT, 'dev-1', 10, namedMorning);

    expect(JSON.parse(bridgeStore().getString(HISTORY_KEY) ?? '[]')).toEqual(['Rest gets a whole chapter today, [name].']);

    respondWith(bridgeReply(BRIDGE_B));
    await generateBridge(BRIDGE_INPUT, 'dev-1', 11, plainMorning);
    const { userMessage } = lastRequest();
    expect(userMessage).toContain('- Name: Do not use their name today.');
    expect(userMessage).not.toContain('Alex');
  });

  it('sends "[name]" for the name in a history line that still holds it', async () => {
    bridgeStore().set(HISTORY_KEY, JSON.stringify(['Rest gets a whole chapter today, Alex.']));
    respondWith(bridgeReply(BRIDGE_B));
    await generateBridge(BRIDGE_INPUT, 'dev-1', 11, bridgeMorning(false));

    const { system, userMessage } = lastRequest();
    expect(userMessage).toContain('RECENT FIRST SENTENCES (do not reuse their wording or their first words):\n- Rest gets a whole chapter today, [name].');
    expect(userMessage).not.toContain('Alex');
    expect(system).toContain("- [name] stands for the reader's name. Never write it.");
  });

  it('shows no bridge, and caches and records none, when the reply copies "[name]"', async () => {
    const morning = new Date(2026, 9, 16, 7, 0);
    respondWith(bridgeReply('Rest comes first today, [name]. Elijah sleeps under a broom tree. The angel brings bread twice and lets him sleep.'));
    expect(await generateBridge(BRIDGE_INPUT, 'dev-1', 12, morning)).toBeNull();
    expect(bridgeStore().getString(HISTORY_KEY)).toBeUndefined();
  });

  it('caches and shows a bridge that ends in a curly closing quote', async () => {
    const quoted = 'Elijah is done, and he says so. Today the reading lets him sleep. The angel said, “Get up and eat.”';
    const morning = new Date(2026, 9, 16, 7, 0);
    respondWith(bridgeReply(quoted));
    expect(await generateBridge(BRIDGE_INPUT, 'dev-1', 8, morning)).toBe(quoted);
    expect(await generateBridge(BRIDGE_INPUT, 'dev-1', 8, morning)).toBe(quoted);
    expect(authenticatedFetch).toHaveBeenCalledTimes(1);
  });

  it('shows no bridge, and caches and records none, when a banned phrase sits outside quotation marks', async () => {
    const morning = new Date(2026, 9, 16, 7, 0);
    respondWith(bridgeReply("It's about a season of rest. Elijah slept for a long time."));
    expect(await generateBridge(BRIDGE_INPUT, 'dev-1', 7, morning)).toBeNull();

    respondWith(bridgeReply(BRIDGE_A));
    expect(await generateBridge(BRIDGE_INPUT, 'dev-1', 7, morning)).toBe(BRIDGE_A);
    expect(authenticatedFetch).toHaveBeenCalledTimes(2);
    expect(lastRequest().userMessage).not.toContain('RECENT FIRST SENTENCES');
  });
});

describe('Go deeper request', () => {
  function entry(id: string, updatedAt: string, deeperQuestions?: string[]): JournalEntry {
    return { id, devotionalId: 'dev-1', dayNumber: 1, content: 'x', createdAt: updatedAt, updatedAt, deeperQuestions };
  }

  function request(journalEntries: readonly JournalEntry[]) {
    return buildGoDeeperRequest({
      devotionalTitle: 'Rest',
      dayTitle: 'Bread Under the Broom Tree',
      scriptureReference: '1 Kings 19:5',
      entryText: 'I slept badly and woke up angry at nothing.',
      journalEntries,
      seed: SEED,
    });
  }

  const ENTRIES = [
    entry('e1', '2026-10-10T10:00:00.000Z', ['P1a', 'P1b', 'P1c']),
    entry('e2', '2026-10-12T10:00:00.000Z', ['P2a', 'P2b', 'P2c']),
    entry('e3', '2026-10-11T10:00:00.000Z'),
    entry('e4', '2026-10-13T10:00:00.000Z', ['P4a', 'P4b', 'P4c']),
    entry('e5', '2026-10-14T10:00:00.000Z', ['P5a', 'P5b', 'P5c']),
  ];

  it("sends the reader's last nine prompts, newest first, with the request's three angles", () => {
    const { system, userMessage } = request(ENTRIES);

    expect(userMessage).toContain(
      'RECENT PROMPTS (do not reuse their wording or their first words):\n' +
        '- P5a\n- P5b\n- P5c\n- P4a\n- P4b\n- P4c\n- P2a\n- P2b\n- P2c',
    );
    expect(userMessage).not.toContain('P1a');
    // Four entries already hold prompts, so this is request number four.
    goDeeperAnglesFor({ seed: SEED, dayIndex: 4 }).forEach((angle, index) => {
      expect(userMessage).toContain(`${index + 1}. ${angle.instruction}`);
    });
    expect(system.startsWith(`${PERSONA_BRIEF}\n\nWHAT YOU'RE DOING:`)).toBe(true);
    // The quoted openers the model used to copy are gone.
    for (const opener of [
      'What does it feel like when',
      'Where do you feel that in your body',
      'If Jesus were sitting with you',
      'What would change if you believed this',
    ]) {
      expect(system).not.toContain(opener);
    }
  });

  it('moves the angles on with each saved request, and keeps them for a retry', () => {
    const anglesOf = (entries: readonly JournalEntry[]) =>
      request(entries).userMessage.split('ANGLES FOR THESE THREE PROMPTS:\n')[1].split('\n\n')[0];

    const before = anglesOf(ENTRIES);
    expect(anglesOf(ENTRIES)).toBe(before);

    const after = anglesOf([...ENTRIES, entry('e6', '2026-10-15T10:00:00.000Z', ['P6a', 'P6b', 'P6c'])]);
    for (const line of before.split('\n')) {
      expect(after).not.toContain(line.slice(3));
    }
  });

  it('sends no recent block before the reader has any prompts', () => {
    expect(request([entry('e1', '2026-10-10T10:00:00.000Z')]).userMessage).not.toContain('RECENT PROMPTS');
  });

  it('leaves a saved prompt that is not a string out of the request, and still counts its entry', () => {
    const broken = entry('e6', '2026-10-15T10:00:00.000Z', [{ prompt: 'P6x' }, null, 7, 'P6a'] as unknown as string[]);

    const { userMessage } = request([...ENTRIES, broken]);

    expect(userMessage).toContain('RECENT PROMPTS (do not reuse their wording or their first words):\n- P6a\n- P5a');
    expect(userMessage).not.toContain('P6x');
    // Five entries hold prompts, the broken one included, so this is request number five.
    goDeeperAnglesFor({ seed: SEED, dayIndex: 5 }).forEach((angle, index) => {
      expect(userMessage).toContain(`${index + 1}. ${angle.instruction}`);
    });
  });
});

describe('withoutName', () => {
  it('replaces the name and each of its words in any case, but not a lowercase word or a longer name', () => {
    expect(withoutName('Rest gets a whole chapter today, Alex.', 'Alex')).toBe('Rest gets a whole chapter today, [name].');
    expect(withoutName('ALEX, rest. Alex’s week was long.', 'alex')).toBe('[name], rest. [name]’s week was long.');
    expect(withoutName('Mary Ann, rest. Mary, eat.', 'Mary Ann')).toBe('[name], rest. [name], eat.');
    expect(withoutName('God’s grace meets Grace today.', 'Grace')).toBe('God’s grace meets [name] today.');
    expect(withoutName('O’Brien rests.', "O'Brien")).toBe('[name] rests.');
    expect(withoutName('Alexander rests.', 'Alex')).toBe('Alexander rests.');
    expect(withoutName('Nothing to hide.', '')).toBe('Nothing to hide.');
  });

  it('replaces a name stored in lowercase in any case', () => {
    expect(withoutName('Rest gets a whole chapter today, alex.', 'alex')).toBe('Rest gets a whole chapter today, [name].');
  });

  it('matches a name stored decomposed against the composed form, and the other way round', () => {
    expect(withoutName('Rest well tonight, José.', 'Jose\u0301')).toBe('Rest well tonight, [name].');
    expect(withoutName('Rest well tonight, Jose\u0301.', 'José')).toBe('Rest well tonight, [name].');
  });

  it('replaces each part of a hyphenated name, and a one-letter name', () => {
    expect(withoutName('Rest gets a chapter today, Mary.', 'Mary-Jane')).toBe('Rest gets a chapter today, [name].');
    expect(withoutName('Mary-Jane, rest. Jane, eat.', 'Mary-Jane')).toBe('[name], rest. [name], eat.');
    expect(withoutName('J, rest is the whole chapter today.', 'J')).toBe('[name], rest is the whole chapter today.');
  });
});

describe('the shared persona in the bridge and examen requests', () => {
  it('quotes no opener or example line the model could copy', async () => {
    respondWith(examenReply('kilo'));
    await generateExamen(EXAMEN_INPUT, EXAMEN_CONTEXT, new Date(2026, 9, 14, 21, 0));
    const examenSystem = lastRequest().system;
    respondWith(bridgeReply(BRIDGE_A));
    await generateBridge(BRIDGE_INPUT, 'dev-1', 3, new Date(2026, 9, 14, 7, 0));
    const bridgeSystem = lastRequest().system;

    for (const line of [
      'You may have noticed',
      'You know that feeling when',
      'God, help us see',
      'A woman once',
      'There was a farmer who',
      "You've been stressed about money",
      'stress about money',
      'That takes courage',
      'first person plural',
    ]) {
      expect(examenSystem).not.toContain(line);
      expect(bridgeSystem).not.toContain(line);
    }
  });
});
