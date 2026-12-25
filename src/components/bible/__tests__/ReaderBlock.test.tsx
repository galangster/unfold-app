import React from 'react';
import { StyleSheet, Text } from 'react-native';
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { BibleVerseText } from '@/components/bible/BibleVerseText';
import { ReaderBlock } from '@/components/bible/ReaderBlock';
import { MarkerInk } from '@/components/light/MarkerInk';
import type { BibleBlock } from '@/lib/bible-layout';

jest.mock('react-native-gesture-handler', () => {
  const gesture: Record<string, unknown> = {};
  for (const name of ['minDuration', 'maxDuration', 'maxDistance', 'onStart', 'onBegin', 'onEnd', 'onFinalize']) gesture[name] = () => gesture;
  return {
    Gesture: { Race: () => gesture, LongPress: () => gesture, Tap: () => gesture },
    GestureDetector: ({ children }: { children: unknown }) => children,
  };
});

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  runOnJS: (fn: unknown) => fn,
  useAnimatedStyle: (style: () => object) => style(),
  useSharedValue: (value: unknown) => ({ value }),
  useReducedMotion: () => true,
  withTiming: (value: unknown) => value,
  withDelay: (_wait: number, value: unknown) => value,
  cancelAnimation: () => {},
  Easing: new Proxy({}, { get: () => () => (value: number) => value }),
}));

jest.mock('@/components/ui', () => jest.requireActual('@/components/ui/utils/alpha'));

const PROSE: BibleBlock = {
  id: '16', kind: 'prose', inset: false, gap: false,
  pieces: [
    { verse: 16, text: 'For God so loved the world.', opens: true, part: 0 },
    { verse: 17, text: 'For God did not send His Son to condemn.', opens: true, part: 0 },
  ],
};
const SETTING = {
  inks: { isDark: true, text: '#ffffff', number: '#888888', accent: '#c8a55c', red: '#ee8e80', onInk: { text: '#fffcf7', red: '#ffbaae' } },
  verseByVerse: false, showNumbers: true, chosen: '', marked: '', noted: '',
  dim: { value: 0 } as never,
  contentKey: '43:3:BSB:paragraphs', layoutKey: 'phone', side: 32, rootRef: { current: null },
  onPress: jest.fn(), onHold: jest.fn(), onPlace: jest.fn(),
  fontSize: 20, lineHeight: 36, fontFamily: 'SourceSerif', fontScale: 1,
};
const LINES = [
  { x: 0, y: 0, width: 320, height: 36, text: '16\u00A0For God so loved the world. ' },
  { x: 0, y: 36, width: 300, height: 36, text: '17\u00A0For God did not send His Son to condemn.' },
];

describe('ReaderBlock', () => {
  let tree: ReactTestRenderer;
  const draw = (props: Partial<React.ComponentProps<typeof ReaderBlock>> = {}) => {
    const element = <ReaderBlock block={PROSE} {...SETTING} {...props} />;
    act(() => { if (tree) tree.update(element); else tree = renderer.create(element); });
  };
  const words = () => tree.root.findByType(BibleVerseText);
  const setLines = () => act(() => words().props.onTextLayout({ nativeEvent: { lines: LINES } }));
  /** The verse number before the words has been laid out, so the pen knows where to start. */
  const setNumbers = () => act(() => {
    tree.root.findAll((node) => (node.type as unknown) === 'Text' && Boolean(node.props.onLayout) && text(node).trim() === '17')
      .forEach((node) => node.props.onLayout({ nativeEvent: { layout: { width: 14 } } }));
  });
  const strokes = () => tree.root.findAllByType(MarkerInk);
  const text = (node: ReactTestInstance): string => node.children.map((child) => (typeof child === 'string' ? child : text(child))).join('');

  beforeEach(() => { tree = undefined as never; });
  afterEach(() => act(() => tree.unmount()));

  it('draws no highlight before one is made, and draws it from lines it already knows', () => {
    draw();
    setLines();
    expect(strokes()).toHaveLength(0);
    // No new onTextLayout comes when a color is chosen, since no word moved.
    draw({ marked: '17:yellow' });
    setNumbers();
    expect(strokes()).toHaveLength(1);
    expect(strokes()[0].props).toMatchObject({ drawn: true, snug: true, line: { x: 14, width: 286 } });
  });

  it('shows a highlight that was already there without drawing it again', () => {
    draw({ marked: '17:yellow' });
    setLines();
    setNumbers();
    expect(strokes()).toHaveLength(1);
    expect(strokes()[0].props.drawn).toBe(false);
  });

  it('turns the words on a highlight brighter, and only those', () => {
    const said = { ...PROSE, pieces: [{ ...PROSE.pieces[0], said: [[0, 27]] as const }, PROSE.pieces[1]] };
    const colorOf = (part: string) => StyleSheet.flatten(
      words().findAll((node) => text(node).startsWith(part) && node.props.style)[0].props.style,
    ).color;
    draw({ block: said, marked: '17:yellow' });
    expect([colorOf('For God so'), colorOf('For God did')]).toEqual(['#ee8e80', '#fffcf7']);
    draw({ block: said, marked: '16:yellow' });
    expect([colorOf('For God so'), colorOf('For God did')]).toEqual(['#ffbaae', '#ffffff']);
  });

  it('sets the words again after a new size, page, or note', () => {
    draw();
    const key = () => words().props.layoutKey;
    const before = key();
    draw({ layoutKey: 'larger text' });
    const larger = key();
    expect(larger).not.toBe(before);
    draw({ layoutKey: 'larger text', noted: '16' });
    expect(key()).not.toBe(larger);
  });

  it('can leave the verse numbers out', () => {
    draw();
    expect(text(words())).toContain('17\u00A0');
    draw({ showNumbers: false });
    expect(text(words())).toBe('For God so loved the world. For God did not send His Son to condemn.');
  });

  it('quiets the verses beside a chosen one', () => {
    draw({ chosen: '16' });
    const colorOf = (part: string) => StyleSheet.flatten(
      words().findAll((node) => text(node).startsWith(part) && node.props.style)[0].props.style,
    );
    expect(colorOf('For God so').color).toBe('#ffffff');
    expect(colorOf('For God did').color).not.toBe('#ffffff');
  });

  it('keeps a psalm\'s verse number on the page when the margins are narrow', () => {
    const line = (verse: number, inset = false): BibleBlock => ({ ...PROSE, kind: 'line', inset, pieces: [{ ...PROSE.pieces[0], verse }] });
    const placeOf = (verse: number) => {
      const own = tree.root.findAll((node) => node.type === Text && text(node) === `${verse}`)[0];
      return own ? StyleSheet.flatten(own.props.style) : null;
    };
    draw({ block: line(16) });
    expect(placeOf(16)).toMatchObject({ left: -28, width: 22 });
    draw({ block: line(16), side: 20 });
    expect(placeOf(16)).toMatchObject({ left: -20, width: 14 });
    // Three digits have no room there, so they stand before the words.
    draw({ block: line(119), side: 20 });
    expect(placeOf(119)).toBeNull();
    expect(text(words())).toContain('119\u00A0');
  });

  it('gives a screen reader one element for each verse', () => {
    draw({ verseByVerse: true, block: { ...PROSE, pieces: [PROSE.pieces[0]] } });
    const verse = tree.root.findAll((node) => node.props.accessibilityLabel === 'Verse 16: For God so loved the world.')[0];
    expect(verse.props.accessibilityState).toEqual({ selected: false });
  });

  it('lets the heading, the verse number and the words grow as far as the reader sets', () => {
    draw({ block: { ...PROSE, kind: 'line', name: 'The Way of Love', pieces: [PROSE.pieces[0]] }, verseByVerse: true });
    const outermost = tree.root.findAll((node) => node.type === Text)
      .filter((node) => { let up = node.parent; while (up) { if (up.type === Text) return false; up = up.parent; } return true; });
    expect(outermost.length).toBeGreaterThanOrEqual(3);
    for (const text of outermost) expect(text.props.maxFontSizeMultiplier).toBe(0);
  });
});
