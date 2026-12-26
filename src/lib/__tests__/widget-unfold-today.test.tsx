/** "Your sky", size by size, run as the widget extension runs it. */
import * as fs from 'fs';
import * as path from 'path';
import type { WidgetSky } from '@/lib/widget-sky';
import { findAll, label, runLayout, texts, type Node } from './fixtures/widget-layout';
import source from '@/widgets/ios/UnfoldToday';

jest.mock('expo-widgets', () => ({ createWidget: (_name: string, layout: unknown) => layout }));
jest.mock('@expo/ui/swift-ui', () => ({}));
jest.mock('@expo/ui/swift-ui/modifiers', () => ({}));

const VIEWS = ['HStack', 'VStack', 'ZStack', 'Text', 'Spacer', 'Image', 'Gauge', 'Circle', 'Capsule', 'AccessoryWidgetBackground'];
const MODIFIERS = [
  'accessibilityElement', 'accessibilityLabel', 'aspectRatio', 'background', 'clipShape', 'clipped', 'containerBackground', 'dynamicTypeSize', 'font',
  'foregroundStyle', 'frame', 'gaugeStyle', 'kerning', 'lineLimit', 'minimumScaleFactor', 'multilineTextAlignment', 'offset', 'padding',
  'resizable', 'rotationEffect', 'strokeBorder', 'widgetURL',
];
const layout = runLayout(source, VIEWS, MODIFIERS);

const PAST = { stars: [0, 0, 100, 70], lines: [0, 1], name: 'a dove' };
/** Four stars in a row, joined one after the other. */
const SKY: WidgetSky = {
  stars: [0, 0, 30, 0, 60, 0, 60, 40],
  lines: [0, 1, 1, 2, 2, 3],
  kept: [true, true, false, false],
  name: '',
  reference: '',
  past: [],
};
const READING = {
  devotionalTitle: 'A private name',
  dayTitle: 'Mercy keeps its hours',
  dayNumber: 3,
  totalDays: 4,
  scriptureReference: 'Lamentations 3:22-23',
  scriptureText: 'His mercies never fail.',
  readingMinutes: 6,
  nextDayTitle: 'What the river carried',
  isSeriesDone: false,
  seriesReadToday: false,
  sky: SKY,
};
const READ = { seriesReadToday: true, sky: { ...SKY, kept: [true, true, true, false] } };
const WHOLE = { dayNumber: 4, seriesReadToday: true, sky: { ...SKY, kept: [true, true, true, true], name: 'a lamp', reference: 'Psalm 119:105' } };
/** Every day but the second was read, on an earlier date. */
const SKIPPED = { dayNumber: 4, isSeriesDone: true, dayTitle: 'Ready for what’s next', sky: { ...SKY, kept: [true, false, true, true] } };
const NONE = { dayTitle: 'Start your series', dayNumber: 0, totalDays: 0, scriptureReference: '', scriptureText: '', nextDayTitle: '', sky: undefined };

const HOME = ['systemSmall', 'systemMedium', 'systemLarge', 'systemExtraLargePortrait'];
const LOCK = ['accessoryInline', 'accessoryRectangular', 'accessoryCircular'];

const render = (family: string, props: object = {}, environment: object = {}) =>
  layout(
    { ...READING, ...props },
    { widgetFamily: family, colorScheme: 'dark', widgetRenderingMode: 'fullColor', pictures: 'file:///Sky/', width: 200, height: 200, ...environment },
  );
const picture = (tree: Node) => findAll(tree, 'Image').find((image) => image.props.uiImage)?.props.uiImage;
const args = (node: Node, name: string) => node.props.modifiers?.find(({ modifier }) => modifier === name)?.args[0];
const isRing = (circle: Node) => args(circle, 'strokeBorder') !== undefined;
const isGlow = (circle: Node) => (args(circle, 'foregroundStyle') as { type?: string }).type === 'radialGradient';
const circles = (tree: Node) => findAll(tree, 'Circle');
const stars = (tree: Node) => circles(tree).filter((circle) => !isRing(circle) && !isGlow(circle));

describe('the stars', () => {
  it.each([...HOME, 'accessoryRectangular'])('on %s are the days read, joined to each other, with a ring for today', (family) => {
    const open = render(family);
    expect(stars(open)).toHaveLength(2);
    expect(circles(open).filter(isRing)).toHaveLength(1);
    expect(findAll(open, 'Capsule')).toHaveLength(1);

    const read = render(family, READ);
    expect(stars(read)).toHaveLength(3);
    expect(circles(read).filter(isRing)).toHaveLength(0);
    expect(findAll(read, 'Capsule')).toHaveLength(2);
  });

  it('stand where the picture has them', () => {
    // A picture 0.62 wide on a widget of 200 points: 30 is at 37.2, less half a star.
    const [, second] = stars(render('systemLarge'));
    const { width } = args(second, 'frame') as { width: number };
    expect(args(second, 'offset')).toEqual({ x: expect.closeTo(37.2 - width / 2), y: expect.closeTo(-width / 2) });
    // The line from the third star down to the fourth stands upright, halfway between them.
    const line = findAll(render('systemLarge', WHOLE), 'Capsule')[2];
    const { width: long, height: thick } = args(line, 'frame') as { width: number; height: number };
    expect(long).toBeCloseTo(49.6);
    expect(args(line, 'rotationEffect')).toBe(90);
    expect(args(line, 'offset')).toEqual({ x: expect.closeTo(74.4 - long / 2), y: expect.closeTo(24.8 - thick / 2) });
  });

  it('are turned before they are moved, and today’s ring keeps its middle open', () => {
    const tree = render('systemLarge');
    const order = (node: Node) => node.props.modifiers!.map(({ modifier }) => modifier);
    expect(order(findAll(tree, 'Capsule')[0])).toEqual(['foregroundStyle', 'frame', 'rotationEffect', 'offset']);
    const ring = circles(tree).find(isRing)!;
    expect(order(ring)).toEqual(['foregroundStyle', 'frame', 'strokeBorder', 'foregroundStyle', 'offset']);
    expect(args(ring, 'foregroundStyle')).toBe('transparent');
  });

  it('have no ring once the series is done, though a day was skipped', () => {
    for (const family of HOME) expect(circles(render(family, SKIPPED)).filter(isRing)).toHaveLength(0);
  });
});

describe('the ground', () => {
  it('exists for every size and look, dim before the reading and lit after', () => {
    const asked = new Set<string>();
    for (const family of HOME) {
      for (const look of [{}, { colorScheme: 'light' }, { widgetRenderingMode: 'accented' }]) {
        for (const props of [{}, READ, WHOLE]) asked.add(picture(render(family, props, look))!.replace('file:///Sky/', ''));
      }
    }
    expect([...asked].sort()).toEqual(fs.readdirSync(path.join(__dirname, '../../../ios/ExpoWidgetsTarget/Sky')).sort());
    expect(picture(render('systemSmall'))).toContain('s-dark-open');
    expect(picture(render('systemSmall', READ))).toContain('s-dark-read');
    expect(picture(render('systemSmall', {}, { showsContainerBackground: false, colorScheme: 'light' }))).toContain('s-glass-open');
  });

  it('is left out when the extension names no folder, and the stars stay', () => {
    const tree = render('systemLarge', {}, { pictures: undefined, width: undefined, height: undefined });
    expect(picture(tree)).toBeUndefined();
    expect(stars(tree)).toHaveLength(2);
  });
});

describe('the words', () => {
  it('lead to the reading before it is read', () => {
    expect(texts(render('systemSmall'))).toEqual(['Day 3 of 4']);
    expect(texts(render('systemMedium'))).toEqual(['Day 3 of 4', 'Mercy keeps its hours', 'Read · 6 min']);
    expect(texts(render('systemLarge'))).toEqual(['Mercy keeps its hours', 'Day 3 of 4 · Lamentations 3:22-23', 'Read day 3 · 6 min']);
  });

  it('rest once it is read', () => {
    expect(texts(render('systemSmall', READ))).toEqual(['Day 3 is finished']);
    expect(texts(render('systemMedium', READ))).toEqual(['Read today', 'Day 3 is finished', 'Next, What the river carried']);
    expect(texts(render('systemLarge', { ...READ, nextDayTitle: '' }))).toEqual(['Day 3 is finished', 'Day 3 of 4']);
  });

  it('name no next reading that is read already, and ask for no day twice', () => {
    const wentBack = { dayNumber: 2, seriesReadToday: true, sky: { ...SKY, kept: [true, true, true, false] } };
    expect(texts(render('systemLarge', wentBack))).toEqual(['Day 2 is finished', 'Day 2 of 4']);
    const twice = render('systemLarge', { dayNumber: 2 });
    expect(texts(twice)).toEqual(['Mercy keeps its hours', 'Day 2 of 4']);
    expect(circles(twice).filter(isRing)).toHaveLength(0);
  });

  it('name the picture when it is whole, and not before', () => {
    expect(texts(render('systemSmall', WHOLE))).toEqual(['A lamp']);
    expect(texts(render('systemLarge', WHOLE))).toEqual(['Your days drew a lamp', 'Psalm 119:105']);
    expect(texts(render('systemLarge', { ...WHOLE, dayNumber: 1, totalDays: 1 }))[0]).toBe('Your day drew a lamp');
  });

  it('ask for no reading that is not there', () => {
    const missing = { dayTitle: 'Time for Day 3', scriptureReference: '', scriptureText: '' };
    for (const props of [SKIPPED, missing, NONE]) {
      for (const family of [...HOME, ...LOCK]) expect(texts(render(family, props)).join()).not.toMatch(/min|Read (day|today)/);
      expect(texts(render('systemLarge', props))[0]).toBe(props.dayTitle);
    }
  });

  it('end the full page with the pictures before this one, or with the verse of the day', () => {
    expect(texts(render('systemExtraLargePortrait')).slice(-1)).toEqual(['His mercies never fail.']);
    const page = render('systemExtraLargePortrait', { sky: { ...SKY, past: [PAST, PAST] } });
    expect(texts(page).slice(-2)).toEqual(['A dove', 'A dove']);
    expect(stars(page)).toHaveLength(2 + 4);
    const between = render('systemExtraLargePortrait', { ...NONE, sky: { stars: [], lines: [], kept: [], name: '', reference: '', past: [PAST] } });
    expect(texts(between)).toEqual(['Start your series', 'A dove']);
  });
});

describe('the Lock Screen', () => {
  it('names neither the series nor the reading', () => {
    for (const family of LOCK) {
      for (const props of [{}, READ, SKIPPED]) {
        const words = JSON.stringify(render(family, props));
        for (const secret of [READING.devotionalTitle, READING.dayTitle, READING.scriptureReference, READING.nextDayTitle]) expect(words).not.toContain(secret);
      }
    }
  });

  it('tells the day and its minutes, and rests once it is read', () => {
    expect(texts(render('accessoryInline'))).toEqual(['Day 3 · 6 min']);
    expect(texts(render('accessoryInline', READ))).toEqual(['Read today']);
    expect(texts(render('accessoryRectangular'))).toEqual(['Day 3 of 4', '6 min']);
    expect(texts(render('accessoryRectangular', WHOLE))).toEqual(['A lamp', 'Psalm 119:105']);
    expect(texts(render('accessoryRectangular', NONE))).toEqual(['Open Unfold']);
  });

  it('fills the ring with the days read', () => {
    const ring = (props: object) => findAll(render('accessoryCircular', props), 'Gauge')[0].props.value;
    expect([{}, READ, WHOLE, NONE].map(ring)).toEqual([0.5, 0.75, 1, 0]);
  });
});

it('speaks what it shows', () => {
  expect(label(render('systemSmall'))).toBe('Day 3 of 4.');
  expect(label(render('systemSmall', READ))).toBe('Day 3 is finished.');
  expect(label(render('systemMedium'))).toBe('Mercy keeps its hours. Day 3 of 4 · Lamentations 3:22-23. 6 min.');
  expect(label(render('systemLarge', WHOLE))).toBe('Your days drew a lamp. Psalm 119:105.');
  expect(label(render('accessoryCircular'))).toBe('Day 3 of 4. 6 min.');
});

it('opens Today from every size, also with nothing stored', () => {
  for (const family of [...HOME, ...LOCK]) {
    expect(render(family).props.modifiers).toContainEqual({ modifier: 'widgetURL', args: ['unfold://(tabs)/(today)'] });
    expect(() => layout({}, { widgetFamily: family })).not.toThrow();
  }
});
