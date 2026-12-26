import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { Typography } from '@/constants/typography';
import { RichMessageText, splitQuoteReference, VERSE_PILL_PAD } from '../RichMessageText';

jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('@/components/ui', () => ({ alpha: (color: string) => color }));
// Only these words are in the Bible here.
jest.mock('@/hooks/useQuotedTranslation', () => ({
  useQuotedTranslation: (words: string | null) => (words?.includes('I shall not want') ? 'BSB' : null),
}));
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => ({ body: 'ReaderSerif' }) }));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ isDark: true, colors: { accent: '#D4AF37', text: '#EEE', textMuted: '#999' } }),
}));

/** Every string leaf in render order — the text a reader would actually see. */
function visibleText(json: any): string {
  if (json == null || typeof json === 'boolean') return '';
  if (typeof json === 'string') return json;
  if (Array.isArray(json)) return json.map(visibleText).join('');
  return visibleText(json.children);
}

/** The words inside one rendered part, with those its own children render. */
function shownIn(node: any): string {
  return typeof node === 'string' ? node : node.children.map(shownIn).join('');
}

function render(text: string) {
  let tree: any;
  act(() => {
    tree = renderer.create(<RichMessageText text={text} onVersePress={jest.fn()} />);
  });
  return tree;
}

describe('RichMessageText verse pills', () => {
  it('names the translation beside quoted words, and nowhere else', () => {
    const pill = (reference: string) => `${VERSE_PILL_PAD}${reference}${VERSE_PILL_PAD}`;
    expect(visibleText(render('“The LORD is my shepherd; I shall not want.” [Psalm 23:1]').toJSON())).toContain(pill('Psalm 23:1 BSB'));
    expect(visibleText(render('> The LORD is my shepherd; I shall not want. — [Psalm 23:1]').toJSON())).toContain('Psalm 23:1 BSB');
    expect(visibleText(render('Try [Psalm 23:1] tonight.').toJSON())).toContain(pill('Psalm 23:1'));
  });

  it('adds no second label when the reply names the Bible itself', () => {
    const shown = (text: string) => visibleText(render(text).toJSON());
    expect(shown('“The LORD is my shepherd; I shall not want” (Psalm 23:1, KJV)')).not.toContain('BSB');
    expect(shown('> The LORD is my shepherd; I shall not want. (KJV)\n> — [Psalm 23:1]')).not.toContain('BSB');
  });

  it('reads the translation out with the reference', () => {
    const tree = render('“The LORD is my shepherd; I shall not want.” [Psalm 23:1]');
    expect(tree.root.findAll((node: any) => node.props.accessibilityLabel === 'Open Psalm 23:1 BSB').length).toBeGreaterThan(0);
  });

  it('pads the reference with narrow no-break spaces so punctuation stays attached', () => {
    const source = 'Elijah heard it in 1 Kings 19:11-12? Then read Psalm 46:10, and rest.';
    const tree = render(source);

    const pills = tree.root
      .findAllByType(Text)
      .filter((node: any) => node.props.accessibilityRole === 'button');
    expect(pills.map((node: any) => shownIn(node))).toEqual([
      `${VERSE_PILL_PAD}1 Kings 19:11–12${VERSE_PILL_PAD}`,
      `${VERSE_PILL_PAD}Psalm 46:10${VERSE_PILL_PAD}`,
    ]);

    // The glue is the only thing added: with it stripped, the rendered text
    // is exactly the source text, but for the dash of a range — no ordinary spaces sneak in around pills.
    expect(visibleText(tree.toJSON()).split(VERSE_PILL_PAD).join('')).toBe(source.replace('11-12', '11–12'));
  });

  it('uses a non-breaking glue character, never a word space', () => {
    expect(VERSE_PILL_PAD).toBe('\u202F');
    expect(/\s/.test(VERSE_PILL_PAD)).toBe(true); // still whitespace for layout
    expect(VERSE_PILL_PAD).not.toBe(' ');
  });

  it('gives the pill at least 6px of horizontal padding and room to breathe vertically', () => {
    const tree = render('See 1 Kings 19:11-12 for the full account.');
    const pill = tree.root
      .findAllByType(Text)
      .find((node: any) => node.props.accessibilityRole === 'button');

    expect(pill.props.style.paddingHorizontal).toBeGreaterThanOrEqual(6);
    expect(pill.props.style.paddingVertical).toBeGreaterThan(0);
    // Line height comfortably taller than the pill's own font size, not a
    // cramped 1x \u2014 the earlier padding-only fix did nothing for tap comfort
    // since nested Text ignores padding on iOS/Android.
    expect(pill.props.style.lineHeight).toBeGreaterThan(pill.props.style.fontSize * 1.4);
    // The same as the text around it, so lines with a reference are not taller.
    expect(pill.props.style.lineHeight).toBe(Typography.bodyRelaxed.lineHeight);
  });

  it('renders Acts 5-7 as a single chapter-range pill', () => {
    const tree = render('Acts 5-7 is not theoretical.');
    const pills = tree.root
      .findAllByType(Text)
      .filter((node: any) => node.props.accessibilityRole === 'button');
    expect(pills.map((node: any) => shownIn(node))).toEqual([
      `${VERSE_PILL_PAD}Acts 5–7${VERSE_PILL_PAD}`,
    ]);
    expect(visibleText(tree.toJSON()).split(VERSE_PILL_PAD).join('')).toBe(
      'Acts 5–7 is not theoretical.',
    );
  });
});

function instanceVisibleText(node: any): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  const children = node.props?.children ?? node.children;
  if (children == null) return '';
  if (Array.isArray(children)) return children.map(instanceVisibleText).join('');
  return instanceVisibleText(children);
}

function outermostTextContaining(root: any, needle: string) {
  return root.findAllByType(Text).find((node: any) => {
    const text = instanceVisibleText(node);
    if (!text.includes(needle)) return false;
    let parent = node.parent;
    while (parent) {
      if (parent.type === Text && instanceVisibleText(parent).includes(needle)) {
        return false;
      }
      parent = parent.parent;
    }
    return true;
  });
}

describe('RichMessageText list items', () => {
  const ITEM_4 =
    '4. **The hard one: Acts 7:54-60.** Stephen is murdered. Ask directly: Does that change anything about whether following Jesus is worth it? If your faithfulness leads to suffering, does that mean you chose wrong?';
  const ITEM_5 =
    '5. **Close with Acts 7:59-60.** Stephen\'s last words echo Jesus on the cross.';

  it('keeps Jordan item 4\'s missing sentence in the tree', () => {
    const tree = render(`${ITEM_4}\n${ITEM_5}`);
    expect(visibleText(tree.toJSON())).toContain('does that mean you chose wrong?');
  });

  it('renders each numbered item as its own Text so a pill cannot clip the last line', () => {
    const tree = render(`${ITEM_4}\n${ITEM_5}`);
    const item4 = outermostTextContaining(tree.root, 'does that mean you chose wrong?');
    const item5 = outermostTextContaining(tree.root, 'Close with');
    expect(item4).toBeTruthy();
    expect(item5).toBeTruthy();
    expect(item4).not.toBe(item5);
    expect(instanceVisibleText(item4)).not.toContain('5.');
    expect(instanceVisibleText(item5)).not.toContain('does that mean you chose wrong?');
  });

  it('gives the marker its own column so wrapped lines align with the words', () => {
    const tree = render('- First thing\n- Second thing');
    const bullets = tree.root.findAllByType(Text).filter((node: any) => node.props.children === '\u2022');
    expect(bullets).toHaveLength(2);
    // The bullet is decoration. A number is read out.
    expect(bullets[0].props.accessibilityElementsHidden).toBe(true);
    const numbered = render('1. First thing');
    const number = numbered.root.findAllByType(Text).find((node: any) => node.props.children === '1.');
    expect(number.props.accessibilityElementsHidden).toBe(false);
  });

  it('does not reintroduce ** on the stable Jordan list', () => {
    const tree = render(
      [
        '1. **Read Acts 5:27-32 aloud together.** Peter\'s answer to the council.',
        '3. **Read Stephen\'s speech (Acts 7:1-53) or at least the ending (Acts 7:51-53).**',
        ITEM_4,
      ].join('\n'),
    );
    expect(visibleText(tree.toJSON())).not.toContain('*');
  });
});

describe('RichMessageText headings and quotes', () => {
  it('opens a passage named in a heading, with no brackets around it', () => {
    const tree = render('## Read [Psalm 13] first');
    const pill = tree.root.findAllByType(Text).find((node: any) => node.props.accessibilityRole === 'button');
    expect(pill.props.accessibilityLabel).toBe('Open Psalm 13');
    expect(visibleText(tree.toJSON()).split(VERSE_PILL_PAD).join('')).toBe('Read Psalm 13 first');
  });

  it('shows a quoted verse without its marks', () => {
    const tree = render('> You are the God who sees me.\n> — [Genesis 16:13]');
    expect(visibleText(tree.toJSON())).not.toMatch(/[>[\]]/);
  });

  it('sets a quoted verse in the reading font, with its reference to tap underneath', () => {
    const onVersePress = jest.fn();
    let tree: any;
    act(() => {
      tree = renderer.create(
        <RichMessageText text={'> You are the God who sees me.\n> — [Genesis 16:13]'} onVersePress={onVersePress} />,
      );
    });
    const words = tree.root
      .findAllByType(Text)
      .find((node: any) => node.props.style?.fontFamily === 'ReaderSerif');
    expect(instanceVisibleText(words)).toBe('You are the God who sees me.');
    act(() => {
      tree.root.findAll((node: any) => node.props.accessibilityLabel === 'Open Genesis 16:13' && node.props.onPress)[0].props.onPress();
    });
    expect(onVersePress).toHaveBeenCalledWith('Genesis 16:13');
  });

  it.each([
    ['Be still. — [Psalm 46:10]', 'Be still.', 'Psalm 46:10'],
    ['Be still. (Psalm 46:10)', 'Be still.', 'Psalm 46:10'],
    ['Be still.\nPsalm 46:10', 'Be still.', 'Psalm 46:10'],
    ['I keep going back to [Psalm 46:10]', 'I keep going back to [Psalm 46:10]', undefined],
    ['[Psalm 46:10] says to be still.', '[Psalm 46:10] says to be still.', undefined],
    ['— [Psalm 46:10]', '— [Psalm 46:10]', undefined],
    ['Lord, make me an instrument.', 'Lord, make me an instrument.', undefined],
  ])('takes only a closing reference out of a quote: %s', (text, words, reference) => {
    expect(splitQuoteReference(text)).toEqual(reference ? { words, reference } : { words });
  });
});
