/** "By heart", size by size, run as the widget extension runs it. */
import * as fs from 'fs';
import * as path from 'path';
import { heartProps, type HeartProgress } from '@/lib/widget-heart';
import { findAll, label, runLayout, texts, type Node } from './fixtures/widget-layout';
import source from '@/widgets/ios/UnfoldDashboard';

jest.mock('expo-widgets', () => ({ createWidget: (_name: string, layout: unknown) => layout }));
jest.mock('@expo/ui/swift-ui', () => ({}));
jest.mock('@expo/ui/swift-ui/modifiers', () => ({}));

const VIEWS = ['HStack', 'VStack', 'ZStack', 'Text', 'Spacer', 'Image', 'Gauge', 'Button', 'Capsule', 'AccessoryWidgetBackground'];
const MODIFIERS = [
  'accessibilityElement', 'accessibilityHidden', 'accessibilityHint', 'accessibilityLabel', 'aspectRatio', 'background', 'buttonStyle', 'clipped',
  'containerBackground', 'contentShape', 'dynamicTypeSize', 'fixedSize', 'font', 'foregroundStyle', 'frame', 'gaugeStyle', 'lineLimit',
  'minimumScaleFactor', 'offset', 'padding', 'resizable', 'shadow', 'widgetURL',
];
const shape = () => ({});
const layout = runLayout(source, VIEWS, MODIFIERS, {
  shapes: { rectangle: shape, capsule: shape, circle: shape },
  // The layout runs in a context of its own, which would have the real time.
  Date: new Proxy(Date, { construct: (_, args) => Reflect.construct(globalThis.Date, args), get: (_, key) => Reflect.get(globalThis.Date, key) }),
});

const FRIDAY = new Date(2026, 11, 25, 9, 30);
const SATURDAY = new Date(2026, 11, 26, 0, 1);
const HOME: [string, number, number][] = [
  ['systemSmall', 158, 158], ['systemMedium', 338, 158], ['systemLarge', 338, 354], ['systemExtraLargePortrait', 338, 550],
];
const SIZES: Record<string, { width: number; height: number }> = {
  ...Object.fromEntries(HOME.map(([family, width, height]) => [family, { width, height }])),
  accessoryRectangular: { width: 172, height: 76 },
  accessoryCircular: { width: 76, height: 76 },
  accessoryInline: { width: 200, height: 26 },
};
/** The smallest screens, and how much of each widget the words over the foot or the rings may take. */
const SMALLEST: Record<string, { least: { width: number; height: number }; foot: number }> = {
  systemSmall: { least: { width: 141, height: 141 }, foot: 73 },
  systemMedium: { least: { width: 292, height: 141 }, foot: 99 },
  systemLarge: { least: { width: 292, height: 311 }, foot: 103 },
  systemExtraLargePortrait: { least: { width: 334, height: 550 }, foot: 176 },
  accessoryRectangular: { least: { width: 157, height: 72 }, foot: 56 },
};
const TAPPED = [...HOME.map(([family]) => family), 'accessoryRectangular'];

const render = (family: string, progress: HeartProgress = {}, environment: object = {}, translation: 'BSB' | 'KJV' = 'BSB') =>
  layout(
    { ...heartProps(translation, undefined), ...progress },
    {
      widgetFamily: family, colorScheme: 'dark', widgetRenderingMode: 'fullColor', pictures: 'file:///Heart/', date: FRIDAY, taps: true,
      ...SIZES[family], ...environment,
    },
  );
const args = (node: Node, name: string) => node.props.modifiers?.find(({ modifier }) => modifier === name)?.args[0];
const picture = (tree: Node) => findAll(tree, 'Image').find((image) => image.props.uiImage)?.props.uiImage;
const buttons = (tree: Node) => findAll(tree, 'Button') as (Node & { props: { target?: string; onPress: () => HeartProgress } })[];
/** The widget keeps what a button returns among its props. */
const press = (progress: HeartProgress, tree: Node, which: 'first' | 'last') => {
  const all = buttons(tree);
  return { ...progress, ...all[which === 'first' ? 0 : all.length - 1].props.onPress() };
};
/** A hidden word still takes its place, in no color, with a line under it. */
const hidden = (tree: Node) => findAll(tree, 'Text').filter((text) => args(text, 'foregroundStyle') === 'transparent');
const lines = (tree: Node) => findAll(tree, 'Capsule');
/** Every line of the verse, which has a height of its own. */
const rows = (tree: Node) => findAll(tree, 'HStack').filter((row) => (args(row, 'frame') as { height?: number } | undefined)?.height && findAll(row, 'Button').length === 0 && findAll(row, 'Text').length > 0);

beforeEach(() => { jest.useFakeTimers({ now: FRIDAY }); });
afterEach(() => { jest.useRealTimers(); });

describe.each(TAPPED)('on %s', (family) => {
  it('shows the whole verse first, then a few words less at each step, and none at the last', () => {
    const counts = [1, 2, 3, 4, 5, 6, 7].map((step) => hidden(render(family, { step })).length);
    expect(counts).toEqual([0, 2, 3, 5, 6, 8, 9]);
    expect(texts(render(family)).slice(0, 12).join(' ')).toContain('LORD');
    expect(lines(render(family, { step: 4 }))).toHaveLength(5);
  });

  it('keeps the marks around a hidden word', () => {
    expect(texts(render(family, { step: 7 }))).toEqual(expect.arrayContaining(['shepherd', ';', 'want', '.']));
  });

  it('never lets a word move, whether it is there, hidden or looked at', () => {
    const words = (progress: HeartProgress) => rows(render(family, progress)).map((row) => texts(row).join(''));
    expect(words({ step: 7 })).toEqual(words({ step: 1 }));
    expect(words({ step: 7, shownOn: '2026-12-25' })).toEqual(words({ step: 1 }));
  });

  it('keeps each verse inside its box, also in larger type', () => {
    const { least, foot } = SMALLEST[family];
    for (const translation of ['BSB', 'KJV'] as const) {
      for (const textScale of [1, 19 / 17, 2]) {
        heartProps(translation, undefined).verses.forEach((_, place) => {
          const all = rows(render(family, { place, step: 4 }, { textScale, ...least }, translation));
          const tall = all.reduce((sum, row) => sum + (args(row, 'frame') as { height: number }).height, 0);
          expect(all.length).toBeGreaterThan(0);
          expect(tall).toBeLessThanOrEqual(foot);
        });
      }
    }
  });
});

describe('a tap', () => {
  it.each(HOME.map(([family]) => family))('on the verse on %s brings the words back until it is tapped again, or the day ends', (family) => {
    const start: HeartProgress = { place: 0, step: 4 };
    const shown = press(start, render(family, start), 'first');
    expect(shown).toEqual({ place: 0, step: 4, shownOn: '2026-12-25' });
    expect(hidden(render(family, shown))).toHaveLength(0);
    expect(lines(render(family, shown))).toHaveLength(0);
    expect(hidden(render(family, shown, { date: SATURDAY }))).toHaveLength(5);
    const again = press(shown, render(family, shown), 'first');
    expect(hidden(render(family, again))).toHaveLength(5);
  });

  it.each(HOME.map(([family]) => family))('on "I know it" on %s goes on, and from the last step to the next verse', (family) => {
    let progress: HeartProgress = {};
    for (let step = 1; step < 7; step++) {
      expect(picture(render(family, progress))).toMatch(new RegExp(`-dark-${step}\\.webp$`));
      progress = press(progress, render(family, progress), 'last');
    }
    expect(progress).toEqual({ place: 0, step: 7, shownOn: '' });
    progress = press(progress, render(family, progress), 'last');
    expect(progress).toEqual({ place: 1, step: 1, shownOn: '' });
    expect(texts(render(family, progress)).join(' ')).toContain('Psalm 56:3');
  });

  it('has nothing to bring back at the first step, so only one button is there', () => {
    for (const [family] of HOME) expect(buttons(render(family))).toHaveLength(1);
  });

  it('on the Lock Screen brings the words back first, and then takes a few more', () => {
    const start: HeartProgress = { place: 0, step: 2 };
    expect(buttons(render('accessoryRectangular', start))).toHaveLength(1);
    const shown = press(start, render('accessoryRectangular', start), 'first');
    expect(shown).toEqual({ place: 0, step: 2, shownOn: '2026-12-25' });
    expect(press(shown, render('accessoryRectangular', shown), 'first')).toEqual({ place: 0, step: 3, shownOn: '' });
  });

  it('begins again with the first verse after the last', () => {
    const last = { place: heartProps('BSB', undefined).verses.length - 1, step: 7 };
    expect(press(last, render('systemLarge', last), 'last')).toEqual({ place: 0, step: 1, shownOn: '' });
    const { length } = heartProps('BSB', undefined).verses;
    expect(texts(render('systemLarge', { place: length }))).toContain('Psalm 23:1');
  });
});

describe('a tap that comes before the widget is drawn again', () => {
  // The extension runs the layout with what is stored by then, and looks for the button by its target.
  const pressStale = (family: string, progress: HeartProgress, target: string | undefined): HeartProgress => {
    const button = buttons(render(family, progress)).find((one) => one.props.target === target);
    return { ...progress, ...button?.props.onPress() };
  };

  it.each(TAPPED)('on %s never does what another button does', (family) => {
    const all = buttons(render(family, { place: 0, step: 1 }));
    const { target } = all[all.length - 1].props;
    const once = pressStale(family, { place: 0, step: 1 }, target);
    expect(once).toEqual({ place: 0, step: 2, shownOn: '' });
    expect(pressStale(family, once, target).shownOn).toBe('');
  });

  it('brings the words back on the day it is made, though the widget still shows yesterday', () => {
    const start: HeartProgress = { place: 0, step: 4 };
    const stale = render('accessoryRectangular', start);
    jest.setSystemTime(SATURDAY);
    const shown = press(start, stale, 'first');
    expect(hidden(render('accessoryRectangular', shown, { date: SATURDAY }))).toHaveLength(0);
  });
});

describe('where buttons do nothing, before iOS 17', () => {
  it('shows a whole verse, another one each week from Monday on', () => {
    const at = (day: number) => texts(render('systemLarge', { step: 5 }, { taps: undefined, date: new Date(2026, 11, day, 12) }))[0];
    expect(buttons(render('systemLarge', {}, { taps: undefined }))).toEqual([]);
    expect(hidden(render('systemLarge', { step: 5 }, { taps: undefined }))).toEqual([]);
    expect(at(21)).toBe(at(27));
    expect(at(28)).not.toBe(at(27));
  });

  it.each(Object.keys(SIZES))('%s names no step to VoiceOver', (family) => {
    expect(JSON.stringify(render(family, {}, { taps: undefined }))).not.toMatch(/[Ss]tep \d/);
  });
});

describe('what VoiceOver says', () => {
  it('names a hidden word as a blank, and says the verse when it is back', () => {
    const verse = (tree: Node) => label(buttons(tree)[0]);
    expect(verse(render('systemLarge', { step: 2 }))).toMatch(/^.*blank.*Psalm 23:1, step 2 of 7\.$/);
    expect(verse(render('systemLarge', { step: 2, shownOn: '2026-12-25' }))).toBe('The LORD is my shepherd; I shall not want. Psalm 23:1, step 2 of 7.');
  });

  it('never says a hidden word anywhere else', () => {
    for (const family of ['systemSmall', 'systemMedium']) {
      const tree = render(family, { step: 7 });
      expect(JSON.stringify(findAll(tree, 'Button').map(label))).not.toContain('shepherd');
    }
  });
});

describe('before the app has sent any verse', () => {
  it.each([...HOME.map(([family]) => family), 'accessoryInline', 'accessoryRectangular'])('%s asks to open Unfold', (family) => {
    const tree = render(family, { verses: undefined } as never);
    expect(texts(tree)).toContain('Open Unfold');
    expect(buttons(tree)).toEqual([]);
  });
});

it('has the gallery show what it is about', () => {
  expect(hidden(render('systemMedium', {}, { preview: true })).length).toBeGreaterThan(0);
});

it('has every picture the layout can name', () => {
  const folder = path.join(__dirname, '../../../ios/ExpoWidgetsTarget/Heart');
  const named = HOME.flatMap(([family]) => [1, 2, 3, 4, 5, 6, 7].flatMap((step) =>
    [{}, { colorScheme: 'light' }, { widgetRenderingMode: 'accented' }].map((look) => path.basename(picture(render(family, { step }, look))!))));
  expect(new Set(named).size).toBe(84);
  expect(fs.readdirSync(folder).sort()).toEqual([...new Set(named)].sort());
});
