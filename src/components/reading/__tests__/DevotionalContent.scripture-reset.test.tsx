/**
 * Greptile A8 regression: when the day's scripture reference changes, the
 * previous passage must not keep rendering under the new reference while
 * (or after, if it fails) the new fetch runs.
 */
import { StyleSheet, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { DevotionalContent } from '../DevotionalContent';
import { Layer, Reach } from '@/constants/spacing';
import type { Bookmark } from '@/lib/store';
import { storedReferenceFor } from '@/lib/bookmark-identity';

const mockFetchVerseLocal = jest.fn();
const mockFetchVerse = jest.fn();
const mockDevotionalWebView = jest.fn((_props: unknown) => null);
const mockInlineReflectionJournal = jest.fn((_props: unknown) => null);

jest.mock('@/lib/bible-api', () => ({
  fetchVerse: (...args: unknown[]) => mockFetchVerse(...args),
  fetchVerseLocal: (...args: unknown[]) => mockFetchVerseLocal(...args),
}));

jest.mock('@/lib/store', () => ({
  FONT_SIZE_VALUES: { medium: { scripture: 18, body: 17, title: 28 } },
  useUnfoldStore: (selector: (state: unknown) => unknown) =>
    selector({ bibleReaderSettings: { translation: 'BSB' }, user: {} }),
}));

jest.mock('@/lib/useReadingFont', () => ({
  useReadingFont: () => ({ body: 'Body', bodyItalic: 'BodyItalic', display: 'Display', displayItalic: 'DisplayItalic' }),
}));
jest.mock('@/lib/reflection-typography', () => ({
  getReflectionTypography: () => ({ fontSize: 17, lineHeight: 26 }),
}));
jest.mock('@/lib/theme', () => ({
  useTheme: () => ({ isDark: true, colors: new Proxy({}, { get: () => '#888888' }) }),
}));
jest.mock('@/components/icons', () => new Proxy({}, {
  get: (_target, name) => (name === '__esModule' ? true : () => null),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
}));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: () => (value: number) => value, out: () => 'out', in: () => 'in', inOut: () => 'inOut', cubic: 'cubic' },
    useAnimatedStyle: (factory: () => unknown) => factory(),
    useReducedMotion: () => false,
    useSharedValue: (value: unknown) => ({ value }),
    withTiming: (v: unknown) => v,
    withDelay: (_d: number, a: unknown) => a,
    withSpring: (v: unknown) => v,
  };
});
jest.mock('../ScriptureVerseBlock', () => {
  const { Text } = require('react-native');
  return {
    ScriptureVerseBlock: ({ passage }: { passage: Array<{ text: string }> }) => (
      <Text testID="versed-scripture">{passage.map((v) => v.text).join(' ')}</Text>
    ),
  };
});
jest.mock('../DevotionalWebView', () => ({
  DevotionalWebView: (props: unknown) => mockDevotionalWebView(props),
}));
jest.mock('../InlineReflectionJournal', () => ({
  InlineReflectionJournal: (props: unknown) => mockInlineReflectionJournal(props),
}));

function collectText(node: any): string[] {
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(collectText);
  if (!node || typeof node !== 'object') return [];
  return collectText(node.children ?? []);
}

function day(overrides: Record<string, unknown>) {
  return {
    id: 'day-1',
    dayNumber: 1,
    title: 'Day',
    scriptureReference: 'John 3:16',
    scriptureText: 'AIFALLBACK',
    reflection: '',
    prayer: '',
    isRead: false,
    ...overrides,
  } as never;
}

describe('DevotionalContent versed scripture (Greptile A8)', () => {
  beforeEach(() => {
    mockFetchVerseLocal.mockReset();
    mockFetchVerse.mockReset();
    mockDevotionalWebView.mockClear();
    mockInlineReflectionJournal.mockClear();
  });

  it('drops the previous passage when the reference changes and the new fetch fails', async () => {
    mockFetchVerseLocal.mockImplementation(async (reference: string) => {
      if (reference === 'John 3:16') {
        return { reference, translation: 'BSB', text: 'OLDPASSAGE', passage: [{ verse: 16, text: 'OLDPASSAGE' }] };
      }
      throw new Error('db closed');
    });

    let tree: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<DevotionalContent day={day({})} fontSize="medium" />);
      await Promise.resolve();
    });
    expect(collectText(tree!.toJSON()).join(' ')).toContain('OLDPASSAGE');

    await act(async () => {
      tree!.update(<DevotionalContent day={day({ scriptureReference: 'Psalm 23:1', scriptureText: 'NEWAITEXT' })} fontSize="medium" />);
      await Promise.resolve();
      await Promise.resolve();
    });

    const text = collectText(tree!.toJSON()).join(' ');
    expect(text).not.toContain('OLDPASSAGE');
    expect(text).toContain('NEWAITEXT');
  });

  it('shows related passages in the Bible’s own words, and the generated words only when no Bible has them', async () => {
    mockFetchVerseLocal.mockImplementation(async (reference: string) => (
      reference === 'Romans 8:28' ? { reference, translation: 'BSB', text: '²⁸ And we know the real words.', passage: { verses: [{ verse: 28, text: 'And we know the real words.' }] } } : null
    ));
    mockFetchVerse.mockImplementation(async (reference: string) => (
      reference === 'Psalm 46:1' ? { reference, translation: 'web', text: '¹ God is our refuge.' } : null
    ));
    let tree: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<DevotionalContent
        day={day({
          crossReferences: [
            { reference: 'Romans 8:28', text: 'MISQUOTED ROMANS' },
            { reference: 'Psalm 46:1', text: 'MISQUOTED PSALM' },
            { reference: 'Tobit 1:1', text: 'Only the reading has this.' },
          ],
        })}
        fontSize="medium"
      />);
    });
    const text = collectText(tree!.toJSON()).join(' ');
    expect(text).toContain('“And we know the real words.”');
    expect(text).toContain('“God is our refuge.”');
    expect(text).toContain('“Only the reading has this.”');
    expect(text).not.toContain('MISQUOTED');
    act(() => tree!.unmount());
  });

  it('passes the displayed passage text and translation to the Scripture bookmark control', async () => {
    mockFetchVerseLocal.mockResolvedValue({
      reference: 'John 3:16',
      translation: 'BSB',
      text: 'For God so loved the displayed world.',
      passage: [{ verse: 16, text: 'For God so loved the displayed world.' }],
    });
    const onToggleBookmark = jest.fn();

    let tree: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <DevotionalContent
          day={day({ scriptureText: 'Generated fallback text' })}
          fontSize="medium"
          onToggleBookmark={onToggleBookmark}
        />,
      );
      await Promise.resolve();
    });

    const bookmarkControl = tree!.root.findByProps({ accessibilityLabel: 'Save John 3:16' });
    expect(bookmarkControl.props.accessibilityState).toEqual({ selected: false });
    // The row stands over the light behind the verse, so it must not take a
    // touch on the verse's first line.
    const row = tree!.root.findAll((node) => StyleSheet.flatten(node.props.style)?.zIndex === Layer.above);
    expect(row.some((node) => node.findAllByProps({ accessibilityLabel: 'Save John 3:16' }).length > 0)).toBe(true);
    const link = tree!.root.findAll((node) => typeof node.props.onPress === 'function' && /in scripture view$/.test(String(node.props.accessibilityLabel)))[0];
    expect(bookmarkControl.props.hitSlop).toEqual({ top: Reach.far, left: Reach.far, right: Reach.far });
    expect(link.props.hitSlop).toEqual({ left: Reach.close, right: Reach.close });
    expect(link.props.style).toMatchObject({ alignSelf: 'stretch', justifyContent: 'center' });
    act(() => bookmarkControl.props.onPress());
    expect(onToggleBookmark).toHaveBeenCalledWith({
      reference: 'John 3:16',
      text: 'For God so loved the displayed world.',
      translation: 'BSB',
    });
  });

  it('saves no translation label when the card shows the day text because both fetches failed', async () => {
    mockFetchVerseLocal.mockResolvedValue(null);
    mockFetchVerse.mockResolvedValue(null);
    const onToggleBookmark = jest.fn();

    let tree: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <DevotionalContent
          day={day({ scriptureText: 'Generated fallback text' })}
          fontSize="medium"
          onToggleBookmark={onToggleBookmark}
        />,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    const bookmarkControl = tree!.root.findByProps({ accessibilityLabel: 'Save John 3:16' });
    act(() => bookmarkControl.props.onPress());
    expect(onToggleBookmark).toHaveBeenCalledWith({
      reference: 'John 3:16',
      text: 'Generated fallback text',
      translation: undefined,
    });
  });

  it('keeps a Saved Scripture target on the main block when its reference matches canonically', async () => {
    mockFetchVerseLocal.mockResolvedValue(null);
    mockFetchVerse.mockResolvedValue(null);
    const onScriptureTap = jest.fn();
    const onTargetBookmarkLocated = jest.fn();

    let tree: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <DevotionalContent
          day={day({ scriptureReference: 'John 3:16' })}
          fontSize="medium"
          targetBookmark={{
            id: 'main-bookmark',
            devotionalId: 'devotional-1',
            devotionalTitle: 'The Gift',
            dayNumber: 1,
            dayTitle: 'Loved First',
            scriptureReference: ' john  3:16 ',
            scriptureText: 'Saved main passage.',
            savedAt: '2026-09-28T00:00:00.000Z',
          }}
          onScriptureTap={onScriptureTap}
          onTargetBookmarkLocated={onTargetBookmarkLocated}
        />,
      );
      await Promise.resolve();
    });

    act(() => tree!.root.findByProps({ testID: 'reading-scripture-section' }).props.onLayout({
      nativeEvent: { layout: { y: 320 } },
    }));
    expect(onTargetBookmarkLocated).toHaveBeenCalledWith(320);
    expect(onScriptureTap).not.toHaveBeenCalled();
  });

  it('navigates to a saved main passage in the reader current translation', async () => {
    mockFetchVerseLocal.mockResolvedValue({
      reference: 'John 3:16',
      translation: 'BSB',
      text: 'Current BSB passage.',
      passage: [{ verse: 16, text: 'Current BSB passage.' }],
    });
    const onTargetBookmarkLocated = jest.fn();

    let tree: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <DevotionalContent
          day={day({ scriptureReference: 'John 3:16', scriptureText: 'Generated passage.' })}
          fontSize="medium"
          targetBookmark={{
            id: 'main-kjv-bookmark',
            devotionalId: 'devotional-1',
            devotionalTitle: 'The Gift',
            dayNumber: 1,
            dayTitle: 'Loved First',
            kind: 'scripture',
            key: 'John 3:16',
            scriptureReference: 'John 3:16',
            scriptureText: 'Saved KJV passage.',
            translation: 'KJV',
            savedAt: '2026-09-28T00:00:00.000Z',
          }}
          onTargetBookmarkLocated={onTargetBookmarkLocated}
        />,
      );
      await Promise.resolve();
    });

    act(() => tree!.root.findByProps({ testID: 'reading-scripture-section' }).props.onLayout({
      nativeEvent: { layout: { y: 320 } },
    }));

    const text = collectText(tree!.toJSON()).join(' ');
    expect(mockFetchVerseLocal).toHaveBeenCalledWith('John 3:16', 'BSB');
    expect(text).toContain('Current BSB passage.');
    expect(text).not.toContain('Saved KJV passage.');
    expect(onTargetBookmarkLocated).toHaveBeenCalledWith(320);
  });

  it('opens a Saved Related Scripture target with its saved text and translation', async () => {
    mockFetchVerseLocal.mockResolvedValue(null);
    mockFetchVerse.mockResolvedValue(null);
    const onScriptureTap = jest.fn();

    await act(async () => {
      renderer.create(
        <DevotionalContent
          day={day({
            scriptureReference: 'John 3:16',
            crossReferences: [{ reference: 'Romans 8:28', text: 'Current generated related text.' }],
          })}
          fontSize="medium"
          targetBookmark={{
            id: 'related-bookmark',
            devotionalId: 'devotional-1',
            devotionalTitle: 'The Gift',
            dayNumber: 1,
            dayTitle: 'Loved First',
            scriptureReference: 'Romans 8:28',
            scriptureText: 'Saved related passage in KJV.',
            translation: 'KJV',
            savedAt: '2026-09-28T00:00:00.000Z',
          }}
          onScriptureTap={onScriptureTap}
        />,
      );
      await Promise.resolve();
    });

    expect(onScriptureTap).toHaveBeenCalledWith('Romans 8:28', {
      text: 'Saved related passage in KJV.',
      translation: 'KJV',
    });
  });

  it('lands a bookmark saved from a text selection on the selected words in the devotional text', async () => {
    const bodyText = 'Jesus said, “Come to me” (Matthew 11:28). For God *so loved* the world. Grace meets you here.';
    mockFetchVerseLocal.mockResolvedValue(null);
    mockFetchVerse.mockResolvedValue(null);
    const onScriptureTap = jest.fn();
    const onTargetBookmarkLocated = jest.fn();
    const saved = {
      devotionalId: 'devotional-1',
      devotionalTitle: 'The Gift',
      dayNumber: 1,
      dayTitle: 'Loved First',
      savedAt: '2026-09-30T00:00:00.000Z',
    };
    const targets = [
      // Scripture quoted in the text, for another passage and for the day's
      // own, as saved and as a sync pull rebuilds it (reference and text only).
      { ...saved, id: 'selected-related', kind: 'scripture' as const, key: 'Matthew 11:28', scriptureReference: 'Matthew 11:28', scriptureText: '…Come to me…', quotedText: 'Come to me' },
      { ...saved, id: 'pulled-related', scriptureReference: 'Matthew 11:28', scriptureText: '…Come to me…' },
      { ...saved, id: 'selected-main', kind: 'scripture' as const, key: 'John 3:16', scriptureReference: 'John 3:16', scriptureText: '…so loved…', quotedText: 'so loved' },
      { ...saved, id: 'pulled-main', scriptureReference: 'John 3:16', scriptureText: '…so loved…' },
      // Prose, as saved and as a sync pull rebuilds it.
      { ...saved, id: 'selected-prose', kind: 'excerpt' as const, key: 'Grace meets you', scriptureReference: storedReferenceFor('excerpt'), scriptureText: 'Grace meets you', quotedText: 'Grace meets you' },
      { ...saved, id: 'pulled-prose', scriptureReference: storedReferenceFor('excerpt'), scriptureText: 'Grace meets you' },
    ];

    for (const targetBookmark of targets) {
      mockDevotionalWebView.mockClear();
      let tree: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(
          <DevotionalContent
            day={day({ scriptureReference: 'John 3:16', bodyText })}
            fontSize="medium"
            targetBookmark={targetBookmark}
            onScriptureTap={onScriptureTap}
            onTargetBookmarkLocated={onTargetBookmarkLocated}
          />,
        );
        await Promise.resolve();
      });
      act(() => tree!.root.findByProps({ testID: 'reading-scripture-section' }).props.onLayout({
        nativeEvent: { layout: { y: 320 } },
      }));

      const webViewProps = mockDevotionalWebView.mock.calls.at(-1)?.[0] as { targetBookmark?: { id: string } | null };
      expect(webViewProps.targetBookmark?.id).toBe(targetBookmark.id);
      act(() => tree!.unmount());
    }
    // The text locator reports the position; neither the passage block nor
    // the passage sheet takes over.
    expect(onScriptureTap).not.toHaveBeenCalled();
    expect(onTargetBookmarkLocated).not.toHaveBeenCalled();
  });

  it('opens the passage sheet, without the saved words, when the page cannot find a selected phrase', async () => {
    mockFetchVerseLocal.mockResolvedValue(null);
    mockFetchVerse.mockResolvedValue(null);
    const onScriptureTap = jest.fn();
    const onTargetBookmarkLocated = jest.fn();
    const phrase = {
      devotionalId: 'devotional-1',
      devotionalTitle: 'The Gift',
      dayNumber: 1,
      dayTitle: 'Loved First',
      savedAt: '2026-09-30T00:00:00.000Z',
    };
    const render = async (targetBookmark: Bookmark) => {
      mockDevotionalWebView.mockClear();
      let tree: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(
          <DevotionalContent
            // The day was written again: the quotations the reader selected are gone.
            day={day({ scriptureReference: 'John 3:16', bodyText: 'Rest in that love today.' })}
            fontSize="medium"
            targetBookmark={targetBookmark}
            onScriptureTap={onScriptureTap}
            onTargetBookmarkLocated={onTargetBookmarkLocated}
          />,
        );
        await Promise.resolve();
      });
      act(() => tree!.root.findByProps({ testID: 'reading-scripture-section' }).props.onLayout({
        nativeEvent: { layout: { y: 320 } },
      }));
      const webViewProps = () => mockDevotionalWebView.mock.calls.at(-1)?.[0] as {
        targetBookmark?: { id: string } | null;
        onTargetBookmarkMissing?: () => void;
      };
      // The page looks for the words first.
      expect(webViewProps().targetBookmark?.id).toBe(targetBookmark.id);
      expect(onScriptureTap).not.toHaveBeenCalled();
      act(() => webViewProps().onTargetBookmarkMissing?.());
      // The page keeps its target, so the document does not reload.
      expect(webViewProps().targetBookmark?.id).toBe(targetBookmark.id);
      act(() => tree!.unmount());
    };

    // Another passage and the day's own, as saved and as a sync pull
    // rebuilds them: the sheet loads the passage itself, since a phrase is
    // not the passage.
    const targets: [string, Bookmark][] = [
      ['Romans 8:28', { ...phrase, id: 'saved-related', kind: 'scripture', key: 'Romans 8:28', scriptureReference: 'Romans 8:28', scriptureText: '…all things work together…', quotedText: 'all things work together' }],
      ['Matthew 11:28', { ...phrase, id: 'pulled-related', scriptureReference: 'Matthew 11:28', scriptureText: '…Come to me…' }],
      ['John 3:16', { ...phrase, id: 'pulled-main', scriptureReference: 'John 3:16', scriptureText: '…so loved…' }],
    ];
    for (const [reference, target] of targets) {
      onScriptureTap.mockClear();
      await render(target);
      expect(onScriptureTap).toHaveBeenCalledTimes(1);
      expect(onScriptureTap).toHaveBeenCalledWith(reference, undefined);
    }
    expect(onTargetBookmarkLocated).not.toHaveBeenCalled();
  });

  it('opens a passage saved from the passage sheet with its saved text, even when the teaching quotes it word for word', async () => {
    mockFetchVerseLocal.mockResolvedValue(null);
    mockFetchVerse.mockResolvedValue(null);
    const onScriptureTap = jest.fn();
    const saved = {
      devotionalId: 'devotional-1',
      devotionalTitle: 'The Gift',
      dayNumber: 1,
      dayTitle: 'Loved First',
      savedAt: '2026-09-30T00:00:00.000Z',
    };
    const render = async (targetBookmark: Bookmark) => {
      mockDevotionalWebView.mockClear();
      let tree: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(
          <DevotionalContent
            day={day({ scriptureReference: 'John 3:16', bodyText: 'Jesus said, “Come to me” (Matthew 11:28). For God so loved the world.' })}
            fontSize="medium"
            targetBookmark={targetBookmark}
            onScriptureTap={onScriptureTap}
          />,
        );
        await Promise.resolve();
      });
      const webViewProps = mockDevotionalWebView.mock.calls.at(-1)?.[0] as { targetBookmark?: { id: string } | null };
      expect(webViewProps.targetBookmark ?? null).toBeNull();
      act(() => tree!.unmount());
    };

    // The passage sheet saved the whole of Matthew 11:28, and the teaching
    // quotes it word for word.
    await render({
      ...saved,
      id: 'sheet-passage',
      kind: 'scripture',
      key: 'Matthew 11:28',
      scriptureReference: 'Matthew 11:28',
      scriptureText: 'Come to me',
      translation: 'WEB',
    });
    expect(onScriptureTap).toHaveBeenCalledWith('Matthew 11:28', { text: 'Come to me', translation: 'WEB' });

    // Older builds saved the whole passage with quotedText and no kind: the
    // sheet still shows the saved passage.
    onScriptureTap.mockClear();
    const passage = 'And we know that all things work together for good to them that love God.';
    await render({ ...saved, id: 'older-passage', scriptureReference: 'Romans 8:28', scriptureText: passage, quotedText: passage });
    expect(onScriptureTap).toHaveBeenCalledWith('Romans 8:28', { text: passage });
  });

  it('lands the day’s passage bookmark on the passage block when the teaching quotes it word for word', async () => {
    mockFetchVerseLocal.mockResolvedValue(null);
    mockFetchVerse.mockResolvedValue(null);
    const onScriptureTap = jest.fn();
    const onTargetBookmarkLocated = jest.fn();
    const passage = 'Be still, and know that I am God.';
    let tree: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <DevotionalContent
          day={day({ scriptureReference: 'Psalm 46:10', scriptureText: passage, bodyText: `The Lord says, “${passage}” Stillness is trust.` })}
          fontSize="medium"
          targetBookmark={{
            id: 'passage-bookmark',
            devotionalId: 'devotional-1',
            devotionalTitle: 'The Gift',
            dayNumber: 1,
            dayTitle: 'Loved First',
            // As a sync pull rebuilds the passage block's bookmark.
            scriptureReference: 'Psalm 46:10',
            scriptureText: passage,
            savedAt: '2026-09-30T00:00:00.000Z',
          }}
          onScriptureTap={onScriptureTap}
          onTargetBookmarkLocated={onTargetBookmarkLocated}
        />,
      );
      await Promise.resolve();
    });
    act(() => tree!.root.findByProps({ testID: 'reading-scripture-section' }).props.onLayout({
      nativeEvent: { layout: { y: 320 } },
    }));

    const webViewProps = mockDevotionalWebView.mock.calls.at(-1)?.[0] as { targetBookmark?: { id: string } | null };
    expect(webViewProps.targetBookmark ?? null).toBeNull();
    expect(onTargetBookmarkLocated).toHaveBeenCalledWith(320);
    expect(onScriptureTap).not.toHaveBeenCalled();
    act(() => tree!.unmount());
  });

  it('closes the selection bar on a tap on the reader’s own views, not on the page, a drag, or a long press', async () => {
    mockFetchVerseLocal.mockResolvedValue(null);
    mockFetchVerse.mockResolvedValue(null);
    const closeSelectionBar = jest.fn();
    const commands = { applyInverse: jest.fn(), scrollToHighlight: jest.fn(), refreshSelectionBar: jest.fn(), closeSelectionBar };
    const at = (pageX: number, pageY: number, timestamp: number) => ({ nativeEvent: { pageX, pageY, timestamp } });
    const render = async (extra: Record<string, unknown>) => {
      mockDevotionalWebView.mockClear();
      let tree: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(<DevotionalContent day={day({ act: 'Take a quiet moment.' })} fontSize="medium" {...extra} />);
        await Promise.resolve();
      });
      return {
        tree: tree!,
        reader: tree!.root.findAll((node) => typeof node.props.onTouchEnd === 'function')[0].props,
        page: tree!.root.findByProps({ testID: 'reading-devotional-section' }).props,
      };
    };

    const { tree, reader, page } = await render({ highlightCommandRef: { current: commands } });
    // A tap on the act section.
    act(() => {
      reader.onTouchStart(at(20, 900, 1000));
      reader.onTouchEnd(at(22, 903, 1120));
    });
    expect(closeSelectionBar).toHaveBeenCalledTimes(1);

    act(() => {
      // A tap on the page: RN hands it to the page's wrapper first, and the
      // page closes its own bar by its own rule.
      page.onTouchStart(at(20, 400, 2000));
      reader.onTouchStart(at(20, 400, 2000));
      reader.onTouchEnd(at(20, 400, 2100));
      // A drag that scrolls the reader, a long press, and a touch the
      // ScrollView takes over.
      reader.onTouchStart(at(20, 900, 3000));
      reader.onTouchMove(at(20, 860, 3050));
      reader.onTouchEnd(at(20, 700, 3200));
      reader.onTouchStart(at(20, 900, 4000));
      reader.onTouchEnd(at(20, 900, 4800));
      reader.onTouchStart(at(20, 900, 5000));
      reader.onTouchCancel();
      reader.onTouchEnd(at(20, 900, 5100));
    });
    expect(closeSelectionBar).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());

    // A reading without the reader's ref (onboarding) gives the page its own.
    const own = await render({});
    const webViewProps = mockDevotionalWebView.mock.calls.at(-1)?.[0] as { commandRef: { current: unknown } };
    webViewProps.commandRef.current = commands;
    act(() => {
      own.reader.onTouchStart(at(20, 900, 6000));
      own.reader.onTouchEnd(at(20, 900, 6100));
    });
    expect(closeSelectionBar).toHaveBeenCalledTimes(2);
    act(() => own.tree.unmount());
  });

  it('signals reflection remeasurement after the WebView height commit', async () => {
    mockFetchVerseLocal.mockResolvedValue(null);
    mockFetchVerse.mockResolvedValue(null);
    let committedFrame: FrameRequestCallback | null = null;
    const requestAnimationFrameSpy = jest
      .spyOn(global, 'requestAnimationFrame')
      .mockImplementation((callback) => {
        committedFrame = callback;
        return 1;
      });

    let tree: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <DevotionalContent
          day={day({ reflectionQuestions: ['First', 'Later'] })}
          fontSize="medium"
          devotionalId="devotional"
          dayNumber={1}
          onOpenJournal={jest.fn()}
          layoutGeneration={4}
        />
      );
      await Promise.resolve();
    });

    const initialReflectionProps = mockInlineReflectionJournal.mock.calls.at(-1)?.[0] as {
      layoutCommitSignal: number;
    };
    const webViewProps = mockDevotionalWebView.mock.calls.at(-1)?.[0] as {
      onLayoutGenerationCommitted: (generation: number) => void;
    };

    act(() => webViewProps.onLayoutGenerationCommitted(4));
    expect(mockInlineReflectionJournal.mock.calls.at(-1)?.[0]).toBe(initialReflectionProps);
    act(() => committedFrame?.(0));

    const committedReflectionProps = mockInlineReflectionJournal.mock.calls.at(-1)?.[0] as {
      layoutCommitSignal: number;
    };
    expect(committedReflectionProps.layoutCommitSignal).toBe(
      initialReflectionProps.layoutCommitSignal + 1,
    );

    act(() => tree!.unmount());
    requestAnimationFrameSpy.mockRestore();
  });

  it('reports ending section positions directly before and after a reading reflow', async () => {
    mockFetchVerseLocal.mockResolvedValue(null);
    mockFetchVerse.mockResolvedValue(null);
    const onSectionLayout = jest.fn();
    const readingDay = day({
      reflectionQuestions: ['What stayed with you?'],
      act: 'Take a quiet moment.',
      closingPrayer: 'Help me stay present.',
    });
    let tree: renderer.ReactTestRenderer;
    const renderReading = (generation: number) => (
      <DevotionalContent
        day={readingDay}
        fontSize="medium"
        layoutGeneration={generation}
        onSectionLayout={onSectionLayout}
      />
    );
    await act(async () => {
      tree = renderer.create(renderReading(1));
    });

    for (const generation of [1, 2]) {
      act(() => tree!.update(renderReading(generation)));
      for (const [index, section] of ['reflection', 'act', 'prayer'].entries()) {
        const y = (index + 1) * 400 * generation;
        act(() => {
          tree!.root.findByProps({ testID: `reading-${section}-section` }).props.onLayout({
            nativeEvent: { layout: { x: 0, y, width: 354, height: 200 } },
          });
        });
        expect(onSectionLayout).toHaveBeenCalledWith(section, y, generation);
      }
    }
    act(() => tree!.unmount());
  });

  it('opens the passage into its chapter from where it stands, and into the sheet without the Bible on the phone', async () => {
    const onUnfold = jest.fn();
    const onScriptureTap = jest.fn();
    jest.spyOn(View.prototype, 'measureInWindow').mockImplementation((tell) => tell(24, 300, 345, 90));
    const show = async (found: boolean) => {
      const passage = [{ verse: 16, text: 'The passage.' }];
      mockFetchVerse.mockResolvedValue(null);
      mockFetchVerseLocal.mockResolvedValue(found ? { reference: 'John 3:16', translation: 'BSB', text: 'The passage.', bookId: 43, bookName: 'John', chapter: 3, passage } : null);
      let tree: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(<DevotionalContent day={day({})} fontSize="medium" onUnfold={onUnfold} onScriptureTap={onScriptureTap} />);
        await Promise.resolve();
      });
      const link = tree!.root.findAll((node) => typeof node.props.onPress === 'function' && /in scripture view$/.test(String(node.props.accessibilityLabel)))[0];
      act(() => link.props.onPress());
    };
    await show(true);
    expect(onUnfold).toHaveBeenCalledWith(expect.objectContaining({ left: 24, top: 300, width: 345, height: 90 }));
    expect(onScriptureTap).not.toHaveBeenCalled();
    await show(false);
    expect(onUnfold).toHaveBeenCalledTimes(1);
    expect(onScriptureTap).toHaveBeenCalledWith('John 3:16');
  });
});
