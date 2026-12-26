/** "The lamp", size by size, run as the widget extension runs it. */
import * as fs from 'fs';
import * as path from 'path';
import vm from 'vm';
import type { LampProps } from '@/lib/widget-lamp';
import { findAll, label, runLayout, texts, type Node } from './fixtures/widget-layout';
import source from '@/widgets/ios/UnfoldStreak';

jest.mock('expo-widgets', () => ({ createWidget: (_name: string, layout: unknown) => layout }));
jest.mock('@expo/ui/swift-ui', () => ({}));
jest.mock('@expo/ui/swift-ui/modifiers', () => ({}));

const VIEWS = ['HStack', 'VStack', 'ZStack', 'Text', 'Image', 'Link', 'Capsule', 'AccessoryWidgetBackground'];
const MODIFIERS = [
  'accessibilityElement', 'accessibilityHidden', 'accessibilityLabel', 'aspectRatio', 'clipped', 'containerBackground', 'contentShape', 'dynamicTypeSize',
  'font', 'foregroundStyle', 'frame', 'lineLimit', 'minimumScaleFactor', 'padding', 'resizable', 'widgetURL',
];
const layout = runLayout(source, VIEWS, MODIFIERS, { shapes: { rectangle: () => 'rectangle' } });

const PLACE = { chapter: 'Psalm 23', verse: 'Psalm 23:4', url: 'unfold://(tabs)/(bible)/reader?bookId=19&chapter=23&verse=4' };
const OPEN: LampProps = { title: 'Mercy keeps its hours', note: 'Today’s reading', isReadingOpen: true, canOpen: true, leftOff: PLACE };
const READ = { isReadingOpen: false, note: 'Read today' };
const ROOMS = ['systemMedium', 'systemLarge', 'systemExtraLargePortrait'];
const HOME = ['systemSmall', ...ROOMS];
const LOCK = ['accessoryInline', 'accessoryRectangular', 'accessoryCircular'];
const SIZES: Record<string, [string, number, number]> = {
  systemSmall: ['s', 170, 170],
  systemMedium: ['m', 364, 170],
  systemLarge: ['l', 364, 382],
  systemExtraLargePortrait: ['x', 364, 594],
};

const render = (widgetFamily: string, props: Partial<LampProps> = {}, environment: object = {}) => {
  const [, width, height] = SIZES[widgetFamily] ?? [];
  return layout({ ...OPEN, ...props }, { date: new Date(2026, 11, 25, 9), widgetFamily, colorScheme: 'dark', pictures: 'file:///Lamp', width, height, ...environment });
};
const args = (node: Node, name: string) => node.props.modifiers?.find(({ modifier }) => modifier === name)?.args[0];
const links = (tree: Node) => findAll(tree, 'Link').map((link) => (link.props as { destination?: string }).destination);
const picture = (tree: Node) => findAll(tree, 'Image').find((image) => image.props.uiImage)?.props.uiImage;

describe('the places', () => {
  it.each(ROOMS)('on %s each open their own part of the app', (family) => {
    expect(links(render(family)).slice(0, 5)).toEqual([
      'unfold://(tabs)/(today)',
      'unfold://(tabs)/(study)',
      PLACE.url,
      'unfold://(tabs)/(ask)',
      'unfold://(tabs)/(journal)',
    ]);
    expect(links(render(family, { leftOff: undefined }))[2]).toBe('unfold://(tabs)/(bible)');
  });

  it('all lead to the welcome until the reader is through it, also with nothing stored', () => {
    for (const props of [{ canOpen: false }, { canOpen: undefined }]) {
      for (const family of HOME) expect(new Set([...links(render(family, props)), args(render(family, props), 'widgetURL')])).toEqual(new Set(['unfold://']));
      for (const family of LOCK) expect(args(render(family, props), 'widgetURL')).toBe('unfold://');
    }
    for (const family of [...HOME, ...LOCK]) expect(() => layout({}, { widgetFamily: family })).not.toThrow();
  });

  it('are named for VoiceOver, and none is hidden from it', () => {
    const tree = render('systemMedium');
    expect(findAll(tree, 'Link').map(label)).toEqual(['Today’s reading. Mercy keeps its hours', 'Devotional', 'Bible. Continue Psalm 23', 'Companion', 'Journal']);
    expect(label(findAll(render('systemMedium', READ), 'Link')[0])).toBe('Read today. Mercy keeps its hours');
    expect(label(findAll(layout({}, { widgetFamily: 'systemMedium' }), 'Link')[0])).toBe('Today.');
    expect(args(tree, 'accessibilityElement')).toBeUndefined();
    for (const link of findAll(tree, 'Link')) expect(args(link, 'accessibilityElement')).toBeUndefined();
  });

  // lamp.html draws the signs, and the layout sets the names over them.
  it.each(ROOMS)('on %s stand over the signs of the picture', (family) => {
    const [size, width, height] = SIZES[family];
    const html = fs.readFileSync(path.join(__dirname, '../../../scripts/widget-art/lamp.html'), 'utf-8');
    const drawn = html.slice(html.indexOf('const OFF'), html.indexOf('let paint;'));
    const { foot, to } = vm.runInNewContext(`${drawn}; PLACES.${size}(${width}, ${height})`) as { foot: number[]; to: number[][] };
    findAll(render(family), 'Link').slice(0, 5).forEach((link, i) => {
      const { leading, top } = args(link, 'padding') as { leading: number; top: number };
      const { width: wide, height: tall } = args(findAll(link, 'VStack')[0], 'frame') as { width: number; height: number };
      expect(leading + wide / 2).toBeCloseTo(foot[0] + to[i][0]);
      const sign = foot[1] - to[i][1];
      expect(top + tall).toBeCloseTo(sign + (size === 'm' ? 16 : 22));
      expect(top).toBeGreaterThan(0);
      expect(leading).toBeGreaterThan(0);
      expect(leading + wide).toBeLessThan(width);
    });
  });

  it('keep a long chapter clear of the names beside it on medium', () => {
    const [, , bible] = findAll(render('systemMedium', { leftOff: { ...PLACE, chapter: 'Song of Solomon 8' } }), 'Link');
    // The names beside it stand 73.7 away and are about 60 wide.
    expect((args(findAll(bible, 'Text')[0], 'frame') as { width: number }).width / 2).toBeLessThanOrEqual(73.7 - 30);
  });

  it('never lie over each other', () => {
    for (const family of ROOMS) {
      for (const scale of [0.8, 0.93, 1]) {
        const [, width, height] = SIZES[family];
        const boxes = findAll(render(family, {}, { width: width * scale, height: height * scale }), 'Link').slice(0, 5).map((link) => {
          const { leading, top } = args(link, 'padding') as { leading: number; top: number };
          const frame = args(findAll(link, 'VStack')[0], 'frame') as { width: number; height: number };
          return { left: leading, right: leading + frame.width, top, bottom: top + frame.height };
        });
        boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
          expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top).toBe(true);
        }));
      }
    }
  });
});

describe('the light', () => {
  it('stands at Today before the reading, and at the Bible after', () => {
    for (const family of ROOMS) {
      expect(picture(render(family))).toContain('-dark-today');
      expect(picture(render(family, READ))).toContain('-dark-bible');
    }
  });

  it('has a picture for every size and look', () => {
    const asked = new Set<string>();
    for (const family of HOME) {
      for (const look of [{}, { colorScheme: 'light' }, { widgetRenderingMode: 'accented' }]) {
        for (const props of [{}, READ]) asked.add(picture(render(family, props, look))!.replace('file:///Lamp/', ''));
      }
    }
    expect([...asked].sort()).toEqual(fs.readdirSync(path.join(__dirname, '../../../ios/ExpoWidgetsTarget/Lamp')).sort());
  });
});

describe('the words', () => {
  it('say where the reader left off, in every size', () => {
    expect(texts(render('systemSmall'))).toEqual(['Where you left off', 'Psalm 23']);
    expect(args(render('systemSmall'), 'widgetURL')).toBe(PLACE.url);
    expect(texts(render('systemMedium'))).toEqual(['Today', 'Devotional', 'Psalm 23', 'Companion', 'Journal']);
    expect(texts(render('systemLarge'))).toEqual(['Today', 'Devotional', 'Bible', 'Psalm 23', 'Companion', 'Journal']);
    expect(texts(render('systemExtraLargePortrait')).slice(5)).toEqual([
      'Today’s reading', 'Mercy keeps its hours', 'Where you left off', 'Psalm 23:4', 'Journal', 'Write about your day',
    ]);
  });

  it('invite to the Bible until it has been opened', () => {
    const none = { leftOff: undefined };
    expect(texts(render('systemSmall', none))).toEqual(['Open the Bible']);
    expect(texts(render('systemLarge', none))).toEqual(['Today', 'Devotional', 'Bible', 'Companion', 'Journal']);
    expect(texts(render('systemExtraLargePortrait', none))).toContain('Open the Bible');
    expect(texts(render('accessoryInline', none))).toEqual(['Open the Bible']);
    expect(texts(render('accessoryRectangular', none))).toEqual(['Open the Bible']);
  });

  it('go on from the Lock Screen, which never names the reading', () => {
    expect(texts(render('accessoryInline'))).toEqual(['Continue Psalm 23']);
    expect(texts(render('accessoryRectangular'))).toEqual(['Where you left off', 'Psalm 23:4']);
    for (const family of LOCK) {
      const tree = render(family);
      expect(label(tree)).toBe('Continue Psalm 23');
      expect(args(tree, 'widgetURL')).toBe(PLACE.url);
      expect(JSON.stringify(tree)).not.toContain('Mercy');
    }
  });
});
