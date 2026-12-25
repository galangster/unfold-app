/**
 * "The hours", size by size. The 'widget' directive compiles the layout to its
 * source string, and the widget extension evaluates that string with the
 * swift-ui views and modifiers as globals. This test does the same in a fresh
 * context, so a layout that reaches for module scope fails here as it would on
 * a phone.
 */
import * as fs from 'fs';
import * as path from 'path';
import vm from 'vm';
import { hourVerses } from '@/lib/widget-hours';
import source from '@/widgets/ios/UnfoldVerse';

jest.mock('expo-widgets', () => ({ createWidget: (_name: string, layout: unknown) => layout }));
jest.mock('@expo/ui/swift-ui', () => ({}));
jest.mock('@expo/ui/swift-ui/modifiers', () => ({}));

type Modifier = { modifier: string; args: unknown[] };
type Node = { type: string; props: { children?: unknown; value?: number; uiImage?: string; systemName?: string; modifiers?: Modifier[] } };

const VIEWS = ['HStack', 'VStack', 'ZStack', 'Text', 'Spacer', 'Image', 'Gauge', 'Divider', 'AccessoryWidgetBackground'];
const MODIFIERS = [
  'accessibilityElement', 'accessibilityLabel', 'aspectRatio', 'clipped', 'containerBackground', 'font', 'foregroundStyle', 'frame',
  'gaugeStyle', 'kerning', 'lineLimit', 'minimumScaleFactor', 'padding', 'resizable', 'widgetURL',
];
const runtime: Record<string, unknown> = {
  _jsx: (type: string, props: Node['props']): Node => ({ type, props }),
  _jsxs: (type: string, props: Node['props']): Node => ({ type, props }),
};
for (const view of VIEWS) runtime[view] = view;
for (const name of MODIFIERS) runtime[name] = (...args: unknown[]) => ({ modifier: name, args });
const layout = vm.runInNewContext(`(${String(source)})`, runtime) as (props: object, environment: object) => Node;

const HOURS = hourVerses('BSB');
const READING = {
  devotionalTitle: 'A private name',
  dayTitle: 'Mercy keeps its hours',
  dayNumber: 5,
  totalDays: 14,
  scriptureReference: 'Lamentations 3:22-23',
  readingMinutes: 6,
  seriesDaysRead: 4,
  seriesReadToday: false,
};
/** Friday, December 25, at this hour. */
const at = (hour: number, minute = 0) => new Date(2026, 11, 25, hour, minute);

const render = (family: string, { date = at(9), props = {}, ...environment }: { date?: Date; props?: object; [key: string]: unknown } = {}) =>
  layout(
    { ...READING, hours: HOURS, ...props },
    { widgetFamily: family, date, colorScheme: 'dark', widgetRenderingMode: 'fullColor', pictures: 'file:///Hours/', ...environment },
  );

/** Every element of `type` in the tree, depth first. */
function findAll(node: unknown, type: string): Node[] {
  if (Array.isArray(node)) return node.flatMap((child) => findAll(child, type));
  if (node === null || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as Node;
  return [...(element.type === type ? [element] : []), ...findAll(element.props.children, type)];
}
const texts = (tree: Node) => findAll(tree, 'Text').map((text) => [text.props.children].flat().join(''));
const label = (tree: Node) => tree.props.modifiers?.find(({ modifier }) => modifier === 'accessibilityLabel')?.args[0];
const picture = (tree: Node) => findAll(tree, 'Image').find((image) => image.props.uiImage)?.props.uiImage;
const verseOf = (part: number, day: number) => HOURS[part * 7 + day];

const HOME = ['systemSmall', 'systemMedium', 'systemLarge', 'systemExtraLargePortrait'];
const LOCK = ['accessoryInline', 'accessoryRectangular', 'accessoryCircular'];

describe('the verse of the hour', () => {
  it.each([
    [0, 0], [4, 0], [5, 1], [10, 1], [11, 2], [13, 2], [14, 3], [16, 3], [17, 4], [19, 4], [20, 5], [23, 5],
  ])('at %i:59 is that of part %i of Friday', (hour, part) => {
    const [reference, verse] = verseOf(part, 5);
    for (const family of [...HOME, 'accessoryRectangular']) {
      expect(texts(render(family, { date: at(hour, 59) }))).toEqual(expect.arrayContaining([verse, reference]));
    }
  });

  it('is another one the next day', () => {
    expect(texts(render('systemSmall', { date: new Date(2026, 11, 26, 9) }))).toEqual([...verseOf(1, 6)].reverse());
  });
});

describe('the drawing', () => {
  const folder = path.join(__dirname, '../../../ios/ExpoWidgetsTarget/Hours');

  it('exists for every size, look and half hour', () => {
    const asked = new Set<string>();
    for (const family of HOME) {
      for (const look of [{}, { colorScheme: 'light' }, { widgetRenderingMode: 'accented' }]) {
        for (let half = 0; half < 48; half += 1) {
          asked.add(picture(render(family, { date: at(Math.floor(half / 2), (half % 2) * 30), ...look }))!.replace('file:///Hours/', ''));
        }
      }
    }
    // Nothing is missing, and nothing is shipped that no widget asks for.
    expect([...asked].sort()).toEqual(fs.readdirSync(folder).sort());
  });

  it('is white strokes where the system takes the ground away', () => {
    expect(picture(render('systemSmall', { widgetRenderingMode: 'accented', colorScheme: 'light' }))).toContain('s-glass-0900');
    expect(picture(render('systemSmall', { showsContainerBackground: false }))).toContain('s-glass-0900');
  });

  it('is left out when the extension names no folder, and the words stay', () => {
    const tree = render('systemLarge', { pictures: undefined });
    expect(picture(tree)).toBeUndefined();
    expect(texts(tree)).toContain(verseOf(1, 5)[1]);
  });
});

describe("today's reading", () => {
  it('stands on every size but the small one', () => {
    expect(texts(render('systemMedium'))).toContain('Day 5 · 6 min');
    for (const family of ['systemLarge', 'systemExtraLargePortrait']) {
      expect(texts(render(family))).toEqual(expect.arrayContaining(['Mercy keeps its hours', 'Day 5 of 14', '6 min']));
      expect(texts(render(family, { props: { seriesReadToday: true } }))).toContain('Read');
    }
    expect(texts(render('systemMedium', { props: { seriesReadToday: true } }))).toContain('Read today');
    expect(texts(render('systemSmall'))).toHaveLength(2);
  });

  it('promises no minutes for a finished series, a day that is not on the phone, or no series', () => {
    const finished = { dayTitle: 'Ready for what’s next', dayNumber: 14, seriesDaysRead: 14 };
    const missing = { dayTitle: 'Time for Day 6', dayNumber: 6, scriptureReference: '' };
    const none = { dayTitle: 'Start your series', devotionalTitle: 'Unfold', dayNumber: 0, totalDays: 0, scriptureReference: '' };
    for (const props of [finished, missing, none]) {
      expect(texts(render('systemMedium', { props }))).toHaveLength(2);
      expect(texts(render('systemLarge', { props }))).toContain(props.dayTitle);
      expect(texts(render('systemLarge', { props })).join()).not.toContain('6 min');
    }
  });

  it('is followed on the full page by what the next two parts of the day bring', () => {
    const page = texts(render('systemExtraLargePortrait', { date: at(18) }));
    expect(page.slice(-4)).toEqual(['Evening', verseOf(5, 5)[0], 'Night', verseOf(0, 6)[0]]);
  });
});

describe('the Lock Screen', () => {
  it('shows nothing of the series', () => {
    for (const family of LOCK) {
      const words = JSON.stringify(render(family));
      for (const secret of [READING.devotionalTitle, READING.dayTitle, READING.scriptureReference, 'Day 5']) expect(words).not.toContain(secret);
    }
  });

  it('moves the dot from sunrise to sunset, and again from there to sunrise', () => {
    const dot = (date: Date) => findAll(render('accessoryCircular', { date }), 'Gauge')[0].props.value;
    expect([at(6), at(12, 30), at(19), at(0, 30)].map(dot)).toEqual([0, 0.5, 0, 0.5]);
    const symbols = [at(12), at(22)].map((date) => findAll(render('accessoryCircular', { date }), 'Image')[0].props.systemName);
    expect(symbols).toEqual(['sun.max.fill', 'moon.fill']);
  });

  it('names the reference on the line over the clock', () => {
    expect(texts(render('accessoryInline'))).toEqual([verseOf(1, 5)[0]]);
  });
});

it('speaks the part of the day, the whole verse and, on the Home Screen, the reading', () => {
  const [reference, verse] = verseOf(1, 5);
  expect(label(render('systemSmall'))).toBe(`Morning. ${verse} ${reference}.`);
  expect(label(render('accessoryRectangular'))).toBe(`Morning. ${verse} ${reference}.`);
  expect(label(render('systemLarge'))).toBe(`Morning. ${verse} ${reference}. Today's reading: Mercy keeps its hours. Day 5 of 14. 6 min.`);
});

it('opens Today from every size, and stands up without verses', () => {
  for (const family of [...HOME, ...LOCK]) {
    expect(render(family).props.modifiers).toContainEqual({ modifier: 'widgetURL', args: ['unfold://(tabs)/(today)'] });
    expect(texts(render(family, { props: { hours: undefined } })).join()).toMatch(/Unfold|25/);
  }
});
