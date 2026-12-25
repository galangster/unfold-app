import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'expo-router';
import { StoryLine } from '@/components/bible/StoryLine';
import { VerseStorySheet } from '@/components/bible/VerseStorySheet';
import { beginQuestionAbout } from '@/lib/ask-companion';
import type { BibleVerse } from '@/lib/bible-db';
import { quoteVerses } from '@/lib/bible-constants';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { Touch } from '@/lib/haptics';
import { useLeadsFrom, useReadingBehind, type Leads } from '@/lib/lamp-leads';
import { meditationOn } from '@/lib/meditation/on-passage';
import { isQaToolsEnabled } from '@/lib/qa-tools';
import { useUnfoldStore } from '@/lib/store';
import { resolveCompanionDisplayName } from '@/lib/support-clarity';
import { resolveStackRoute, type TabGroup } from '@/lib/tab-stack-routes';
import { storyLine, storyOfChapter, storyOfVerses, todaysReading, type ReadingPart, type StoryPart } from '@/lib/verse-story';

interface Asked { reference: string; verses: ReadonlySet<number> }

/** The open chapter as a part of the reader's story: what they have here already, and the ways on and back. */
export function useReaderStory({ bookId, chapter, bookName, verses, translation, chosen, locked, inFront, onLeaveVerses }: {
  bookId: number;
  chapter: number;
  bookName: string;
  verses: readonly BibleVerse[] | undefined;
  translation: string;
  chosen: ReadonlySet<number>;
  /** The journal is locked, so the reader's own words stay out of sight. */
  locked: boolean;
  inFront: boolean;
  /** The sheet takes the place of the verse tray. */
  onLeaveVerses: () => void;
}): {
  /** What the page marks in its margin. */
  parts: readonly StoryPart[];
  /** For the verse tray. */
  line: ReactNode;
  sheet: ReactNode;
  /** The way back to the reading that opened this chapter. */
  back: { go: () => void; stay: () => void } | null;
} {
  const router = useRouter();
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const currentDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const journalEntries = useUnfoldStore((s) => s.journalEntries);
  const notes = useUnfoldStore((s) => s.notes);
  const companion = useUnfoldStore((s) => resolveCompanionDisplayName(s.user?.companionName, s.companionName));
  // Today's reading is another one after midnight.
  const now = useCalendarNow();
  const parts = useMemo(
    () => storyOfChapter({ devotionals, currentDevotionalId, journalEntries, notes }, bookId, chapter, { locked, now }),
    [bookId, chapter, currentDevotionalId, devotionals, journalEntries, locked, notes, now],
  );
  const today = todaysReading(parts);

  const openDay = useCallback((part: { devotionalId: string; dayNumber: number }, screen: 'reading' | 'journal', tab: TabGroup = '(today)') => {
    // The reading may be open on another day, so this asks for its day anew.
    router.navigate({ pathname: resolveStackRoute(tab, screen), params: { devotionalId: part.devotionalId, dayNumber: String(part.dayNumber), dayRequest: String(Date.now()) } } as never);
  }, [router]);
  const ask = useCallback((of: Iterable<number>) => {
    const quoted = quoteVerses(bookName, chapter, of, (verse) => verses?.find((one) => one.verse === verse)?.text ?? '');
    beginQuestionAbout({ reference: quoted.reference, text: quoted.text, translation }, '(bible)');
    router.navigate('/(tabs)/(ask)');
  }, [bookName, chapter, router, translation, verses]);

  // ─── The lamp leads on from the reading of today ──────────────────────────
  const leads = useMemo((): Leads => {
    if (!today) return {};
    return {
      '(today)': { line: 'Your reading', go: () => openDay(today, 'reading') },
      '(ask)': { line: 'Ask about this', go: () => ask((verses ?? []).map(({ verse }) => verse).filter((verse) => verse >= today.from && verse <= today.to)) },
      '(journal)': { line: 'Write about this', go: () => openDay(today, 'journal') },
    };
  }, [ask, openDay, today, verses]);
  useLeadsFrom(leads, inFront);

  // ─── The way back to the reading that opened this chapter ─────────────────
  const behind = useReadingBehind((s) => s.reading);
  const back = useMemo(() => (behind?.bookId === bookId && behind.chapter === chapter && devotionals.some(({ id }) => id === behind.devotionalId) ? {
    go: () => { Touch.tap(); openDay(behind, 'reading', behind.tab); },
    stay: () => { Touch.tap(); useReadingBehind.setState({ reading: null }); },
  } : null), [behind, bookId, chapter, devotionals, openDay]);

  // ─── The line in the tray, and what it opens ──────────────────────────────
  const [asked, setAsked] = useState<Asked | null>(null);
  const [open, setOpen] = useState(false);
  // From the parts as they are now, so that a lock takes the words out of an open sheet too.
  const askedParts = useMemo(() => (asked ? storyOfVerses(parts, asked.verses) : []), [asked, parts]);
  const said = storyLine(storyOfVerses(parts, chosen));
  const openSheet = () => {
    Touch.tap();
    setAsked({ reference: quoteVerses(bookName, chapter, chosen, () => '').reference, verses: chosen });
    setOpen(true);
    onLeaveVerses();
  };
  const close = () => setOpen(false);
  const askedToday = todaysReading(askedParts);
  const meditation = asked && isQaToolsEnabled() ? meditationOn(bookId, chapter, asked.verses) : undefined;

  const openPart = (part: StoryPart) => {
    close();
    if (part.kind === 'note') router.push({ pathname: '/(tabs)/(journal)/note-detail', params: { noteId: part.noteId } });
    else openDay(part, part.words ? 'journal' : 'reading');
  };
  const write = () => {
    close();
    if (askedToday) openDay(askedToday, 'journal');
    else if (asked) {
      router.push({ pathname: '/(tabs)/(journal)/note-detail', params: { startEditing: 'true', bookId: String(bookId), chapter: String(chapter), reference: asked.reference } });
    }
  };
  const sit = meditation ? () => {
    close();
    router.push({ pathname: '/meditate', params: { one: meditation.id, ...dayOf(askedToday) } });
  } : undefined;

  return {
    parts,
    line: said ? <StoryLine line={said} onOpen={openSheet} /> : null,
    sheet: (
      <VerseStorySheet
        visible={open}
        reference={asked?.reference ?? ''}
        parts={askedParts}
        companion={companion}
        onClose={close}
        onOpen={openPart}
        onWrite={write}
        onAsk={() => { close(); if (asked) ask(asked.verses); }}
        onSit={sit}
      />
    ),
    back,
  };
}

const dayOf = (part?: ReadingPart) => (part ? { devotionalId: part.devotionalId, dayNumber: String(part.dayNumber) } : {});
