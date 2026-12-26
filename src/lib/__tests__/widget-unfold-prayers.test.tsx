/** "Prayer lights", size by size, run as the widget extension runs it. */
import * as fs from 'fs';
import * as path from 'path';
import type { PrayedToday, PrayerLight, PrayersProps } from '@/lib/widget-prayers';
import { findAll, label, runLayout, texts, type Node } from './fixtures/widget-layout';
import source from '@/widgets/ios/UnfoldPrayers';

jest.mock('expo-widgets', () => ({ createWidget: (_name: string, layout: unknown) => layout }));
jest.mock('@expo/ui/swift-ui', () => ({}));
jest.mock('@expo/ui/swift-ui/modifiers', () => ({}));

const VIEWS = ['HStack', 'VStack', 'ZStack', 'Text', 'Image', 'Link', 'Button', 'AccessoryWidgetBackground'];
const MODIFIERS = [
  'accessibilityElement', 'accessibilityHidden', 'accessibilityHint', 'accessibilityLabel', 'aspectRatio', 'buttonStyle', 'clipped', 'containerBackground',
  'contentShape', 'dynamicTypeSize', 'font', 'foregroundStyle', 'frame', 'lineLimit', 'minimumScaleFactor', 'multilineTextAlignment', 'padding',
  'privacySensitive', 'resizable', 'widgetURL',
];
// The layout has globals of its own, so it gets this file's clock, which a test can set.
const Clock = new Proxy(Date, { construct: (_date, moment) => Reflect.construct(globalThis.Date, moment) });
const layout = runLayout(source, VIEWS, MODIFIERS, { shapes: { rectangle: () => 'rectangle' }, Date: Clock });

const WALL = 'unfold://(tabs)/(journal)/prayers';
const NOW = new Date(2026, 11, 25, 9);
const lamp = (id: string, more: Partial<PrayerLight> = {}): PrayerLight => ({ id, words: `Prayer ${id}`, day: '2026-12-20', ...more });
const lamps = (count: number) => Array.from({ length: count }, (_, i) => lamp(`o${i}`));
const opened = (id: string, day = '2026-12-21') => lamp(id, { day, isAnswered: true, morning: Number(id.slice(1)) % 3 || 0 });
const SIZES: Record<string, [number, number, number]> = {
  systemSmall: [1, 158, 158],
  systemMedium: [3, 338, 158],
  systemLarge: [6, 338, 354],
  systemExtraLargePortrait: [9, 338, 550],
};
const HOME = Object.keys(SIZES);
const LOCK = ['accessoryInline', 'accessoryRectangular', 'accessoryCircular'];

const render = (widgetFamily: string, props: Partial<PrayersProps> = {}, environment: object = {}) => {
  const [, width, height] = SIZES[widgetFamily] ?? [];
  return layout({ canOpen: true, lights: [], ...props }, { date: NOW, widgetFamily, colorScheme: 'dark', pictures: 'file:///Prayers', taps: true, width, height, ...environment });
};
const args = (node: Node, name: string) => node.props.modifiers?.find(({ modifier }) => modifier === name)?.args[0];
/** What stands in the niches, one after another. */
const niches = (tree: Node) =>
  findAll(tree, 'Image').flatMap(({ props }) => props.uiImage ?? []).map((file) => file.replace(/.*-(\w+)\.webp$/, '$1')).filter((state) => state !== 'wall');
const shown = (tree: Node) => texts(tree).filter((text) => text.startsWith('Prayer ')).map((text) => text.slice(7));
type Tap = { props: { target?: string; onPress: () => PrayedToday } };
const buttons = (tree: Node) => findAll(tree, 'Button') as unknown as Tap[];

describe('a lamp', () => {
  it('burns low until it is touched, and then bright until midnight', () => {
    const before = render('systemMedium', { lights: lamps(3) });
    expect(niches(before)).toEqual(['low', 'low', 'low']);
    jest.useFakeTimers({ now: NOW });
    const after = buttons(before)[1].props.onPress();
    jest.useRealTimers();
    expect(after).toEqual({ prayedOn: '2026-12-25', prayed: ['o1'] });
    expect(niches(render('systemMedium', { lights: lamps(3), ...after }))).toEqual(['low', 'bright', 'low']);
    expect(niches(render('systemMedium', { lights: lamps(3), ...after }, { date: new Date(2026, 11, 26) }))).toEqual(['low', 'low', 'low']);
  });

  it('adds to the others of the day, and leaves those of yesterday behind', () => {
    jest.useFakeTimers({ now: NOW });
    const tap = (prayedOn: string) => buttons(render('systemMedium', { lights: lamps(3), prayedOn, prayed: ['o0'] })).slice(-1)[0].props.onPress();
    expect(tap('2026-12-25').prayed).toEqual(['o0', 'o2']);
    expect(tap('2026-12-24').prayed).toEqual(['o2']);
    // Drawn before midnight, touched after it.
    jest.setSystemTime(new Date(2026, 11, 26, 0, 1));
    expect(tap('2026-12-25')).toEqual({ prayedOn: '2026-12-26', prayed: ['o2'] });
    jest.useRealTimers();
  });

  it('is found again by its prayer, and opens the wall once it is bright', () => {
    const tree = render('systemMedium', { lights: lamps(3), prayedOn: '2026-12-25', prayed: ['o0'] });
    expect(buttons(tree).map(({ props }) => props.target)).toEqual(['o1', 'o2']);
    expect(findAll(tree, 'Link').map((link) => (link.props as { destination?: string }).destination)).toEqual([WALL]);
  });

  it('can never be marked as answered here', () => {
    const tree = render('systemMedium', { lights: [lamp('o0'), opened('w0')] });
    expect(buttons(tree)).toHaveLength(1);
    expect(Object.keys(buttons(tree)[0].props.onPress()).sort()).toEqual(['prayed', 'prayedOn']);
  });

  it('only opens the app where iOS has no buttons', () => {
    for (const family of HOME) expect(buttons(render(family, { lights: lamps(3) }, { taps: undefined }))).toEqual([]);
    expect(findAll(render('systemMedium', { lights: lamps(3) }, { taps: undefined }), 'Link')).toHaveLength(3);
  });
});

describe('the wall', () => {
  it.each(HOME)('on %s shows open prayers first, then windows, then empty places', (family) => {
    const [places] = SIZES[family];
    const states = niches(render(family, { lights: [...lamps(2), opened('w0')] }));
    expect(states).toHaveLength(places);
    expect(states.slice(0, 2)).toEqual(['low', 'low'].slice(0, places));
    if (places > 3) expect(states.slice(3)).toEqual(Array(places - 3).fill('empty'));
  });

  it('gives each of many prayers its turn', () => {
    const lights = lamps(8);
    for (const family of HOME) {
      const seen = new Set<string>();
      for (let day = 0; day < 8; day++) {
        const today = shown(render(family, { lights }, { date: new Date(2026, 11, 25 + day) }));
        expect(new Set(today).size).toBe(Math.min(8, SIZES[family][0]));
        today.forEach((id) => seen.add(id));
      }
      expect(seen.size).toBe(8);
    }
  });

  it('puts what was written or answered today first, for that day', () => {
    const lights = [lamp('new', { day: '2026-12-25' }), ...lamps(5), opened('now', '2026-12-25'), opened('w1')];
    expect(shown(render('systemMedium', { lights })).slice(0, 2)).toEqual(['new', 'now']);
    expect(shown(render('systemSmall', { lights: lights.slice(1) }))).toEqual(['now']);
    expect(shown(render('systemSmall', { lights: lights.slice(1) }, { date: new Date(2026, 11, 26) }))[0]).toMatch(/^o/);
  });

  it('asks for a first lamp when there is no prayer yet', () => {
    for (const family of HOME) {
      const tree = render(family);
      expect(texts(tree)).toEqual(['Light your first lamp']);
      expect(niches(tree).filter((state) => state !== 'empty')).toEqual(['low']);
      expect(args(tree, 'widgetURL')).toBe(WALL);
    }
  });

  it('has a picture for each of its states', () => {
    const folder = path.join(__dirname, '../../../ios/ExpoWidgetsTarget/Prayers');
    for (const environment of [{}, { colorScheme: 'light' }, { widgetRenderingMode: 'accented' }]) {
      for (const family of HOME) {
        const props = { lights: [...lamps(2), opened('w0'), opened('w1'), opened('w2')], prayedOn: '2026-12-25', prayed: ['o0'] };
        for (const image of findAll(render(family, props, environment), 'Image')) {
          expect(fs.existsSync(path.join(folder, path.basename(image.props.uiImage!)))).toBe(true);
        }
      }
    }
  });

  it.each([[141, 1.12], [158, 1], [170, 1.35]])('keeps words and lamps inside a medium widget %d high', (height, textScale) => {
    const tree = render('systemMedium', { lights: lamps(3) }, { height, width: 292, textScale });
    const [niche] = findAll(tree, 'Image').filter((image) => (args(image, 'frame') as { width?: number }).width);
    const scale = Math.min(textScale, 19 / 17);
    const top = args(findAll(tree, 'VStack').find((stack) => (args(stack, 'padding') as { horizontal?: number })?.horizontal === 4)!, 'padding') as { top: number };
    expect(top.top + 13 * 1.2 * 2 * scale).toBeLessThanOrEqual(height - 5);
    expect((args(niche, 'frame') as { width: number }).width).toBeLessThanOrEqual(292 / 3 + 12);
  });
});

describe('privacy', () => {
  it('has no word of a prayer on the Lock Screen', () => {
    for (const family of LOCK) {
      const tree = render(family, { lights: lamps(3), prayedOn: '2026-12-25', prayed: ['o0'] });
      expect(JSON.stringify(tree)).not.toContain('Prayer o');
      expect(args(tree, 'widgetURL')).toBe(WALL);
    }
  });

  it.each([
    ['an iPad’s Lock Screen', { widgetRenderingMode: 'vibrant' }],
    ['a locked phone', { redacted: true }],
    ['StandBy and a car', { widgetRenderingMode: 'fullColor', showsContainerBackground: false }],
  ])('has no word of a prayer on %s, seen or spoken', (_place, environment) => {
    for (const family of HOME) {
      const tree = render(family, { lights: [...lamps(2), opened('w0')], prayedOn: '2026-12-25', prayed: ['o0'] }, environment);
      expect(JSON.stringify(tree)).not.toContain('Prayer ');
      expect(texts(tree)).toContain('Prayed for today');
    }
  });

  it('keeps the words on a tinted Home Screen', () => {
    const tree = render('systemMedium', { lights: lamps(3) }, { widgetRenderingMode: 'accented', showsContainerBackground: false });
    expect(shown(tree)).toEqual(['o0', 'o1', 'o2']);
  });

  it('marks the words as private, so that iOS hides them on a locked phone', () => {
    const words = findAll(render('systemLarge', { lights: lamps(3) }), 'Text');
    expect(words).toHaveLength(3);
    for (const text of words) expect(text.props.modifiers?.some(({ modifier }) => modifier === 'privacySensitive')).toBe(true);
  });

  it('shows lamps without words while the journal has a lock', () => {
    const lights = [lamp('o0', { words: '' }), lamp('o1', { words: '' }), { ...opened('w0'), words: '' }];
    const tree = render('systemMedium', { lights, prayedOn: '2026-12-25', prayed: ['o1'] });
    expect(texts(tree)).toEqual(['Prayed for today', 'Answered']);
    expect([...findAll(tree, 'Button'), ...findAll(tree, 'Link')].map(label)).toEqual(['A lamp. Burning low', 'A lamp. Prayed for today', 'A window. Answered']);
  });

  it('shows made-up prayers in the gallery', () => {
    const tree = render('systemLarge', { lights: lamps(3) }, { preview: true });
    expect(JSON.stringify(tree)).not.toContain('Prayer o');
    expect(texts(tree)).toContain('Peace at home');
  });
});

describe('the Lock Screen', () => {
  it('says how many lamps burn, and how many were prayed for', () => {
    const line = (count: number, prayed: string[]) => texts(render('accessoryInline', { lights: lamps(count), prayedOn: '2026-12-25', prayed }))[0];
    expect([line(0, []), line(1, []), line(5, []), line(5, ['o1', 'o2']), line(12, ['o1'])]).toEqual([
      'Light a lamp', '1 lamp burning', '5 lamps burning', '2 of 5 prayed for', '1 prayed for today',
    ]);
  });
});

it('leads to the welcome until the reader is through it, also with nothing stored', () => {
  for (const family of [...HOME, ...LOCK]) {
    expect(args(render(family, { canOpen: false, lights: lamps(1) }), 'widgetURL')).toBe('unfold://');
    expect(() => layout({}, { widgetFamily: family, date: NOW })).not.toThrow();
  }
});
