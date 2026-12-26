/** @jsxImportSource react */
import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { Toast } from '@/components/ui/Toast';
import { View, StyleSheet, TextInput, Platform, Keyboard, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { adaptiveFrameStyle, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { DEFAULT_READING_MARGIN, READING_MARGINS } from '@/lib/reading-margins';
import { useIsFocused, useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useIdleKeepAwake } from '@/hooks/useIdleKeepAwake';
import { useLampRead } from '@/lib/lamp-read';
import { useCoversFoot } from '@/lib/floating-floor';
import { useReaderBars } from '@/hooks/useReaderBars';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import Animated, { FadeIn } from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import { MMKV } from 'react-native-mmkv';
import { CaretRightIcon, CaretLeftIcon, GearSixIcon, ListBulletsIcon, NotePencilIcon, NotepadIcon } from '@/components/icons';
import { Type } from '@/constants/typography';
import { Radius } from '@/constants/radius';
import { buildVerseColorMap } from '@/lib/bible-verse-highlight-map';
import { Spacing, IconSize, IconWeight, Size, Reach } from '@/constants/spacing';
import { Duration, Ease } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { isJournalLocked, useJournalLock } from '@/lib/journal-lock';
import { canPass } from '@/lib/light-link';
import { savedHref } from '@/lib/saved-link';
import { useUnfoldStore } from '@/lib/store';
import { planHighlightApplication, planHighlightRemoval } from '@/lib/bible-highlight-overlap';
import { useReadingFont } from '@/lib/useReadingFont';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { useBibleChapter } from '@/hooks/useBibleChapter';
import { buildBibleReaderLayoutKey, resolveBibleReaderLocation, resolveInitialVerseAnchor, resolveTargetVerse } from '@/lib/bible-reader-params';
import { useBibleDb } from '@/hooks/useBibleDb';
import { BIBLE_BOOKS, citationBookName, formatScriptureReference, quoteVerses } from '@/lib/bible-constants';
import { chapterAt, chapterNumber } from '@/lib/bible-chapter-order';
import { holdsFrom, versesBetween } from '@/lib/bible-chosen-verses';
import { followRoute, goToVerse, NOWHERE, turnsOver, turnsTo } from '@/lib/bible-place';
import type { BibleTranslation } from '@/lib/bible-db';
import { passageReference, verseId, type VersePlace } from '@/lib/bible-study';
import { endUnlessAt, followPassage, goBack, lastLeft, NO_TRAIL, turnPage } from '@/lib/bible-trail';
import { ChapterPage, type ChapterPageHandle } from '@/components/bible/ChapterPage';
import { ChapterPager, type ChapterPagerHandle } from '@/components/bible/ChapterPager';
import { Study, type StudiedPassage } from '@/components/bible/study/StudySheet';
import { useReaderStory } from '@/components/bible/useReaderStory';
import { WayBack } from '@/components/bible/WayBack';
import { ReaderHeader } from '@/components/bible/ReaderHeader';
import type { ReaderInks } from '@/components/bible/ReaderBlock';
import { VerseActions } from '@/components/bible/VerseActions';
import { ReadingSettingsSheet } from '@/components/bible/ReadingSettingsSheet';
import { PlacePicker } from '@/components/bible/PlacePicker';
import { DownloadBibleSheet } from '@/components/bible/DownloadBibleSheet';
import { BibleNoteSheet } from '@/components/bible/BibleNoteSheet';
import type { BibleHighlight, BibleHighlightColor } from '@/lib/store';
import { Sheet } from '@/components/ui';
import { noteHeading } from '@/lib/note-html';
import { PremiumFeatureSheet } from '@/components/PremiumFeatureSheet';
import { ScriptureExplainSheet } from '@/components/ScriptureExplainSheet';
import { beginQuestionAbout } from '@/lib/ask-companion';
import { buildSelectedPassageForExplanation } from '@/lib/bible-reader-explain';
import type { ScriptureExplainRequest } from '@/lib/scripture-explain-api';
import { WORDS_ON_INK } from '@/constants/bible-highlight-colors';
import { Fixed } from '@/constants/colors';
import { SideRailButton, SideRailGroup, SideRailTools } from '@/components/SideRail';
import { PressScale } from '@/components/ui/PressScale';
import { useSideRail, useTabBarContentHeight } from '@/hooks/useSideRail';
import { Touch } from '@/lib/haptics';

/** The bar's height until it has been measured. */
const HEADER_HEIGHT = 56;
/** Lines closer than this run together at any size. */
const CLOSEST_LINES = 1.5;
/** The screen sleeps this long after the last touch. */
const READING_AWAKE_MS = 10 * 60 * 1000;
const NO_VERSES: ReadonlySet<number> = new Set();

type NotedVerses = Pick<BibleHighlight, 'bookId' | 'bookName' | 'chapter' | 'verseStart' | 'verseEnd' | 'text' | 'translation'> & {
  /** The highlight on these verses that the note belongs to. */
  highlightId: string | null;
};

// ─── One-time chapter-swipe discoverability hint ──────────────────────────
// Nothing on the page says that chapters turn, so the next one looks in on its
// own the first time a chapter opens. Persisted so it shows once.
const bibleReaderHints = new MMKV({ id: 'unfold-bible-reader-hints' });
const HAS_SEEN_SWIPE_HINT_KEY = 'hasSeenChapterSwipeHint';
const HAS_USED_PLACE_KEY = 'hasUsedPlaceButton';
/** The route has shown every page turn by now. */
const TURNS_OVER_MS = 1000;

export default function BibleReaderScreen() {
  const { colors, isDark } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const adaptiveLayout = useAdaptiveLayout();
  const router = useRouter();
  const guardedBack = useGuardedBack();
  const params = useLocalSearchParams<{ bookId: string; chapter: string; verse?: string; visit?: string; fromSearch?: string; passed?: string; passedBy?: string; at?: string }>();
  // P3-4: clamp to the canon (1–66) and to the book's real chapter count so an
  // out-of-range deep link lands on the nearest real chapter, not an empty query.
  const { bookId, chapter } = resolveBibleReaderLocation(params);
  const number = chapterNumber({ bookId, chapter });

  const { isReady: isDbReady, isDownloading, progress: downloadProgress, download: downloadDb, error: downloadError } = useBibleDb();
  const bibleReaderSettings = useUnfoldStore((s) => s.bibleReaderSettings);
  const bibleHighlights = useUnfoldStore((s) => s.bibleHighlights);
  const addBibleHighlight = useUnfoldStore((s) => s.addBibleHighlight);
  const removeBibleHighlight = useUnfoldStore((s) => s.removeBibleHighlight);
  const updateBibleHighlightNote = useUnfoldStore((s) => s.updateBibleHighlightNote);
  const recordBibleReading = useUnfoldStore((s) => s.recordBibleReading);

  const insets = useSafeAreaInsets();
  const [headerHeight, setHeaderHeight] = useState(0);
  const sideRail = useSideRail();
  const tabBarHeight = useTabBarContentHeight() + insets.bottom;
  const readingFont = useReadingFont();
  const book = useMemo(() => BIBLE_BOOKS.find((b) => b.id === bookId), [bookId]);
  const translation = bibleReaderSettings.translation as BibleTranslation;
  const { verses } = useBibleChapter({ bookId, chapter, translation });
  const chapterName = `${citationBookName(book?.name ?? '')} ${chapter}`;

  // Verses are chosen in a chapter, so another chapter opened from outside has none.
  const [chosen, setChosen] = useState({ number, verses: NO_VERSES });
  const selectedVerses = chosen.number === number ? chosen.verses : NO_VERSES;
  const [trayHeight, setTrayHeight] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [showNavigator, setShowNavigator] = useState(false);
  useCoversFoot(showNavigator);
  const [toast, setToast] = useState<{ message: string; made: number } | null>(null);
  /** The verses a note is being written to. They stay these, whatever is tapped or opened meanwhile. */
  const [noteOn, setNoteOn] = useState<NotedVerses | null>(null);
  const noteTextRef = useRef('');
  const noteInputRef = useRef<TextInput>(null);
  // Note viewer sheet, for verses that already have a note
  const [noteSheetHighlight, setNoteSheetHighlight] = useState<BibleHighlight | null>(null);
  // Notebook notes anchored to the visible chapter (subtle header indicator)
  const [showChapterNotes, setShowChapterNotes] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  // Premium gating for highlight colors
  const premiumPolicy = usePremiumAccessPolicy();
  const isPremium = premiumPolicy === 'granted';
  const [showHighlightPremiumSheet, setShowHighlightPremiumSheet] = useState(false);
  const [showExplainSheet, setShowExplainSheet] = useState(false);
  const [selectedExplanationInput, setSelectedExplanationInput] = useState<ScriptureExplainRequest | null>(null);
  const [studied, setStudied] = useState<StudiedPassage | null>(null);
  const [showStudy, setShowStudy] = useState(false);
  const [trail, setTrail] = useState(NO_TRAIL);
  const pagerRef = useRef<ChapterPagerHandle>(null);

  // A window with room for two pages keeps the chapter in view beside Study.
  const hasRoomBeside = resolveAdaptivePanes(adaptiveLayout)?.axis === 'row';
  const studiesBeside = hasRoomBeside && showStudy;
  const studyWidth = studiesBeside ? adaptiveLayout.width / 2 : 0;
  const pageInsets = useMemo(() => (studiesBeside ? { ...insets, right: 0 } : insets), [insets, studiesBeside]);

  const showActions = selectedVerses.size > 0;
  const isFocused = useIsFocused();
  const screenReader = useScreenReaderEnabled();
  const { chrome, away, isAway, bringBack } = useReaderBars({
    choosing: showActions || showNavigator, hasSideRail: Boolean(sideRail), fixed: screenReader, inFront: isFocused,
  });
  const clearSelection = useCallback(() => setChosen((before) => ({ ...before, verses: NO_VERSES })), []);

  useLampRead(chrome.progress, isFocused);
  const stayAwake = useIdleKeepAwake({ tag: 'unfold-bible', forMs: READING_AWAKE_MS, active: isFocused });

  // ─── Where the page opens ─────────────────────────────────────────────────
  const [verse] = [params.verse].flat();
  // A reading can ask for the same verse again after the reader has scrolled away from it.
  const routeVerse = params.visit ? `${verse} ${params.visit}` : verse;
  const [lastPlace, setPlace] = useState(NOWHERE);
  let place = lastPlace;
  if (place.number !== number || place.routeVerse !== routeVerse || place.arrived !== (params.at ?? place.arrived)) {
    place = followRoute(lastPlace, {
      number,
      routeVerse,
      verse: resolveTargetVerse(verse, undefined),
      arrived: params.at,
      savedVerse: () => resolveInitialVerseAnchor({ bookId, chapter, history: useUnfoldStore.getState().bibleReadingHistory }),
    });
    setPlace(place);
  }
  const targetVerse = place.target?.verse;

  // Track keyboard height so note input stays above keyboard
  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => setKeyboardHeight(e.endCoordinates.height)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardHeight(0)
    );
    return () => { showSub.remove(); hideSub.remove(); };
  }, []);

  // ─── The reader's marks in this chapter ───────────────────────────────────
  const highlights = useMemo(
    () => bibleHighlights.filter((h) => h.bookId === bookId && h.chapter === chapter),
    [bibleHighlights, bookId, chapter],
  );

  /** A highlight is taken off in the translation it was made in, so only those count as on. */
  const ownColors = useMemo(
    () => buildVerseColorMap(highlights.filter((h) => h.translation === translation)),
    [highlights, translation],
  );

  // ─── Notebook notes anchored to this chapter ────────────────────────────
  // Read-side bridge between the Notebook and the Bible reader: the store's
  // getNotesForScripture owns the anchoring rules (bibleBookId/bibleChapter
  // or scriptureRefs). Memoized so it recomputes only when the chapter or
  // the Notebook data changes — never per scroll frame.
  const getNotesForScripture = useUnfoldStore((s) => s.getNotesForScripture);
  const notebookNotes = useUnfoldStore((s) => s.notes);
  const chapterNotebookNotes = useMemo(() => {
    // `notebookNotes` is referenced so edits/deletes in the Notebook refresh
    // the indicator; the getter reads the same slice from the store.
    void notebookNotes;
    return getNotesForScripture(bookId, chapter);
  }, [notebookNotes, getNotesForScripture, bookId, chapter]);

  const journalLocked = useJournalLock(isJournalLocked);

  const handleOpenChapterNotes = useCallback(() => {
    Touch.tap();
    setShowChapterNotes(true);
  }, []);

  const handleOpenNotebookNote = useCallback((noteId: string) => {
    Touch.tap();
    setShowChapterNotes(false);
    router.push({
      pathname: '/(tabs)/(journal)/note-detail',
      params: { noteId },
    });
  }, [router]);

  // ─── Reading position ─────────────────────────────────────────────────────
  const savePosition = useCallback((verse: number) => {
    if (!book) return;
    recordBibleReading({ bookId, bookName: book.name, chapter, verse, translation });
  }, [book, bookId, chapter, recordBibleReading, translation]);

  // A verse someone sent leaves the reader's own place alone. Reading on from it, or turning the page, moves that place.
  const targetRef = useRef(place.target);
  targetRef.current = place.target;
  const readOnFrom = useRef<string | null>(null);
  const visited = useCallback(() => {
    const target = targetRef.current;
    return target?.sent && readOnFrom.current !== target.key ? target : null;
  }, []);

  const readToRef = useRef<{ number: number; verse: number } | null>(null);
  useEffect(() => {
    if (visited()) return;
    const known = readToRef.current;
    const verse = known?.number === number ? known.verse : targetVerse ?? 1;
    readToRef.current = { number, verse };
    savePosition(verse);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a verse to go to is saved by the page once it is there
  }, [number, savePosition]);

  const handleReadTo = useCallback((page: number, verse: number) => {
    stayAwake();
    if (page !== number) return;
    const visit = visited();
    // The verses above it were on the page from the start.
    if (visit && verse <= visit.verse) return;
    if (visit) readOnFrom.current = visit.key;
    if (readToRef.current?.number === page && readToRef.current.verse === verse) return;
    readToRef.current = { number: page, verse };
    savePosition(verse);
  }, [number, savePosition, stayAwake, visited]);

  // ─── Verse selection ────────────────────────────────────────────────────────

  const writingRef = useRef(false);
  useEffect(() => { writingRef.current = noteOn !== null; }, [noteOn]);
  // PERF: these two stay the same from chapter to chapter. A new one would draw every
  // verse of the pages beside this one again, just as a page is turning.
  const chosenRef = useRef({ number, verses: selectedVerses });
  chosenRef.current = { number, verses: selectedVerses };
  const handleVersePress = useCallback((verseNum: number) => {
    if (writingRef.current) return;
    Touch.tap();
    stayAwake();
    const page = chosenRef.current.number;
    setChosen((before) => {
      const verses = new Set(before.number === page ? before.verses : NO_VERSES);
      if (!verses.delete(verseNum)) verses.add(verseNum);
      return { number: page, verses };
    });
  }, [stayAwake]);

  /** Holding a verse takes everything from the verses already chosen up to it, and on to where the finger goes. */
  const heldFromRef = useRef(1);
  const handleVerseHold = useCallback((verseNum: number, starts: boolean) => {
    if (writingRef.current) return;
    stayAwake();
    if (starts) {
      Touch.press();
      heldFromRef.current = holdsFrom(chosenRef.current.verses, verseNum);
    }
    setChosen({ number: chosenRef.current.number, verses: versesBetween(heldFromRef.current, verseNum) });
  }, [stayAwake]);

  const showToast = useCallback((message: string) => setToast((last) => ({ message, made: (last?.made ?? 0) + 1 })), []);
  const hideToast = useCallback(() => setToast(null), []);

  // Said once for each light, and when its verse can be seen: a new phone has the Bible to load first,
  // and whoever turned to another page by then isn't told of this one. That page keeps the route's words, but not the arrival.
  const light = useRef<{ arrived?: string; reference?: string; said?: boolean }>({});
  const { passed, passedBy } = params;
  useEffect(() => {
    if (passed === undefined || !book || !place.arrived) return;
    const { reference } = quoteVerses(book.name, chapter, passed.split(',').map(Number), () => '');
    if (light.current.arrived !== place.arrived) light.current = { arrived: place.arrived, reference };
    if (!isDbReady || light.current.said) return;
    light.current.said = true;
    if (light.current.reference === reference) showToast(passedBy ? `${reference}, from ${passedBy}` : reference);
  }, [book, chapter, isDbReady, passed, passedBy, place.arrived, showToast]);

  const handleHighlight = useCallback((color: BibleHighlightColor) => {
    if (!verses || selectedVerses.size === 0 || !book) return;

    const plan = planHighlightApplication({
      chapterHighlights: highlights,
      selectedVerses: Array.from(selectedVerses),
      color,
      translation: bibleReaderSettings.translation,
      bookId,
      bookName: book.name,
      chapter,
      verseText: (v) => verses.find((vr) => vr.verse === v)?.text ?? '',
    });

    for (const id of plan.toRemove) removeBibleHighlight(id);
    for (const h of plan.toAdd) addBibleHighlight(h);

    clearSelection();
    if (plan.toAdd.length > 0) Touch.kept();
    else Touch.gone();
  }, [verses, selectedVerses, book, bookId, chapter, addBibleHighlight, removeBibleHighlight, highlights, bibleReaderSettings.translation, clearSelection]);

  const handleCopy = useCallback(async () => {
    if (!verses || selectedVerses.size === 0 || !book) return;
    const { text: selectedTexts, reference: refStr } = quoteVerses(
      book.name, chapter, selectedVerses, (v) => verses.find((vr) => vr.verse === v)?.text ?? '',
    );

    await Clipboard.setStringAsync(`${selectedTexts}\n— ${refStr} (${bibleReaderSettings.translation})`);
    Touch.kept();
    showToast(`${refStr} copied`);
    clearSelection();
  }, [verses, selectedVerses, book, chapter, bibleReaderSettings.translation, showToast, clearSelection]);

  const handleExplain = useCallback(() => {
    if (!verses || selectedVerses.size === 0 || !book) return;
    const input = buildSelectedPassageForExplanation({
      verses,
      selectedVerses,
      bookName: book.name,
      chapter,
      translation: bibleReaderSettings.translation,
    });
    if (!input) return;

    Touch.tap();
    setSelectedExplanationInput(input);
    setShowExplainSheet(true);
    clearSelection();
  }, [verses, selectedVerses, book, chapter, bibleReaderSettings.translation, clearSelection]);

  const handleShare = useCallback(() => {
    if (!verses || selectedVerses.size === 0 || !book) return;
    Touch.tap();
    const { text: selectedTexts, reference: refStr } = quoteVerses(
      book.name, chapter, selectedVerses, (v) => verses.find((vr) => vr.verse === v)?.text ?? '',
    );

    if (canPass(selectedVerses, selectedTexts)) {
      router.push({ pathname: '/pass-light', params: { bookId: String(bookId), chapter: String(chapter), verses: Array.from(selectedVerses).join(), text: selectedTexts, translation: bibleReaderSettings.translation } });
      clearSelection();
      return;
    }
    router.push({
      pathname: '/share-card',
      params: {
        text: selectedTexts,
        reference: refStr,
        translation: bibleReaderSettings.translation,
        type: 'verse',
      },
    });
    clearSelection();
  }, [verses, selectedVerses, book, bookId, chapter, bibleReaderSettings.translation, router, clearSelection]);

  const handleRemoveHighlight = useCallback(() => {
    const plan = planHighlightRemoval({
      chapterHighlights: highlights,
      selectedVerses: Array.from(selectedVerses),
      translation: bibleReaderSettings.translation,
    });
    for (const id of plan.toRemove) removeBibleHighlight(id);
    Touch.gone();
    clearSelection();
  }, [selectedVerses, highlights, removeBibleHighlight, bibleReaderSettings.translation, clearSelection]);

  const handleNote = useCallback(() => {
    if (!verses || selectedVerses.size === 0 || !book) return;
    Touch.tap();
    // If the selection overlaps a highlight that already has a non-empty note,
    // open the read-first bottom sheet. Otherwise open the inline composer.
    const sorted = Array.from(selectedVerses).sort((a, b) => a - b);
    const existingHL = highlights.find((h) =>
      sorted.some((v) => v >= h.verseStart && v <= h.verseEnd)
    );
    if (existingHL && existingHL.note && existingHL.note.trim()) {
      clearSelection();
      setNoteSheetHighlight(existingHL);
      return;
    }
    noteTextRef.current = '';
    setNoteOn({
      bookId,
      bookName: book.name,
      chapter,
      verseStart: sorted[0],
      verseEnd: sorted[sorted.length - 1],
      text: sorted.map((v) => verses.find((vr) => vr.verse === v)?.text ?? '').join(' '),
      translation,
      highlightId: existingHL?.id ?? null,
    });
    setTimeout(() => noteInputRef.current?.focus(), 100);
  }, [verses, selectedVerses, book, bookId, chapter, translation, highlights, clearSelection]);

  const openNoteRef = useRef<NotedVerses | null>(null);
  useEffect(() => { openNoteRef.current = noteOn; }, [noteOn]);
  /** Writes the note in the composer to its verses. Returns their reference. */
  const commitNote = useCallback(() => {
    // Two turns can come before the first is drawn, and a note is written once.
    const open = openNoteRef.current;
    if (!open) return null;
    openNoteRef.current = null;
    const { highlightId, ...passage } = open;
    const note = noteTextRef.current.trim();
    const isStillThere = useUnfoldStore.getState().bibleHighlights.some((h) => h.id === highlightId);
    if (highlightId && isStillThere) updateBibleHighlightNote(highlightId, note);
    // No color: a marker next to the verse number, and no highlight on the words.
    else if (note) addBibleHighlight({ ...passage, color: null, note });
    return formatScriptureReference(passage.bookName, passage.chapter, passage.verseStart, passage.verseEnd);
  }, [addBibleHighlight, updateBibleHighlightNote]);

  const handleSaveNote = useCallback(() => {
    const refStr = commitNote();
    if (!refStr) return;
    if (noteTextRef.current.trim()) {
      Touch.kept();
      showToast(`Note saved on ${refStr}`);
    } else {
      Touch.gone();
    }
    setNoteOn(null);
    clearSelection();
  }, [commitNote, showToast, clearSelection]);

  // A half-written note is saved to its verses when the reader moves on, as
  // the note sheet does. Without this it was lost on leaving.
  const keepUnsavedNote = useCallback(() => {
    if (!noteOn) return;
    const refStr = noteTextRef.current.trim() ? commitNote() : null;
    if (refStr) showToast(`Note saved on ${refStr}`);
    setNoteOn(null);
  }, [commitNote, noteOn, showToast]);

  const saveNoteOnLeave = useRef<() => void>(() => {});
  useEffect(() => {
    saveNoteOnLeave.current = () => { if (noteTextRef.current.trim()) commitNote(); };
  }, [commitNote]);
  useEffect(() => () => saveNoteOnLeave.current(), []);

  const studyChosen = useCallback(() => {
    if (selectedVerses.size === 0 || !book) return;
    const { reference } = quoteVerses(book.name, chapter, new Set(selectedVerses), () => '');
    setStudied({ bookId, chapter, verses: [...selectedVerses], reference });
  }, [book, bookId, chapter, selectedVerses]);
  const handleStudy = useCallback(() => {
    Touch.tap();
    studyChosen();
    setShowStudy(true);
  }, [studyChosen]);
  // Beside the page, Study goes along with the verses that are chosen.
  useEffect(() => { if (studiesBeside) studyChosen(); }, [studiesBeside, studyChosen]);

  // ─── The highlight all of the chosen verses already have ──────────────────

  const existingHighlightColor = useMemo((): BibleHighlightColor | undefined => {
    const [first, ...others] = [...selectedVerses].map((verse) => ownColors[verse]);
    return others.every((color) => color === first) ? first : undefined;
  }, [selectedVerses, ownColors]);

  const selectedReference = useMemo(
    () => (book && showActions ? quoteVerses(book.name, chapter, new Set(selectedVerses), () => '').reference : ''),
    [book, chapter, selectedVerses, showActions],
  );

  // ─── What the reader already has here ─────────────────────────────────────

  const story = useReaderStory({
    bookId, chapter, bookName: book?.name ?? '', verses, translation, chosen: selectedVerses,
    locked: journalLocked, inFront: isFocused, onLeaveVerses: clearSelection,
  });

  // ─── Chapter navigation ───────────────────────────────────────────────────

  // Once it has played, no later chapter or launch plays it again. Whoever turned a page knows it already.
  const [peeks, setPeeks] = useState(() => {
    const hasSeenHint = bibleReaderHints.getBoolean(HAS_SEEN_SWIPE_HINT_KEY) ?? false;
    return !hasSeenHint && !reducedMotion;
  });
  const handlePeeked = useCallback(() => {
    bibleReaderHints.set(HAS_SEEN_SWIPE_HINT_KEY, true);
    setPeeks(false);
  }, []);

  /** The pager has turned the page. The route follows it. */
  const navigateChapter = useCallback((turningTo: number, from: number) => {
    if (peeks) handlePeeked();
    const beside = chapterAt(turningTo);
    Touch.soft();
    stayAwake();
    keepUnsavedNote();
    clearSelection();
    bringBack();
    setPlace((before) => turnsTo(before, turningTo));
    setTrail((before) => turnPage(before, from, turningTo));
    router.setParams({ bookId: String(beside.bookId), chapter: String(beside.chapter), verse: '1' });
  }, [router, peeks, handlePeeked, keepUnsavedNote, clearSelection, bringBack, stayAwake]);

  const isTurning = place.turning.length > 0;
  const isTurningRef = useRef(isTurning);
  isTurningRef.current = isTurning;
  useEffect(() => {
    if (!isTurning) return;
    const timer = setTimeout(() => setPlace(turnsOver), TURNS_OVER_MS);
    return () => clearTimeout(timer);
  }, [isTurning, number]);

  // Another tab can open a chapter here while verses of this one are chosen.
  const leaveVerses = useRef<() => void>(() => {});
  useEffect(() => {
    leaveVerses.current = () => {
      keepUnsavedNote();
      clearSelection();
      bringBack();
    };
  }, [bringBack, clearSelection, keepUnsavedNote]);
  useEffect(() => { leaveVerses.current(); }, [number]);

  // The place button says what it does until it has been used.
  const [teaches, setTeaches] = useState(() => !(bibleReaderHints.getBoolean(HAS_USED_PLACE_KEY) ?? false));
  const openNavigator = useCallback(() => {
    Keyboard.dismiss();
    setShowNavigator(true);
    setTeaches(false);
    bibleReaderHints.set(HAS_USED_PLACE_KEY, true);
  }, []);
  const pageRef = useRef<ChapterPageHandle>(null);
  const scrubTo = useCallback((verse: number, rests: boolean) => {
    stayAwake();
    pageRef.current?.follow(verse, rests);
  }, [stayAwake]);
  const closeNavigator = useCallback(() => setShowNavigator(false), []);
  const goToNextChapter = useCallback(() => pagerRef.current?.turn(1), []);

  const jumpTo = useCallback((selectedBookId: number, selectedChapter: number, verse?: number) => {
    keepUnsavedNote();
    clearSelection();
    bringBack();
    // This isn't one of the turns still on their way.
    setPlace(turnsOver);
    const selected = chapterNumber({ bookId: selectedBookId, chapter: selectedChapter });
    // From the ref, so a turned page doesn't draw the picker's books again.
    if (selected === chosenRef.current.number) {
      setPlace((before) => goToVerse(before, verse));
      return;
    }
    router.setParams({
      bookId: String(selectedBookId),
      chapter: String(selectedChapter),
      verse: String(verse ?? 1),
    });
  }, [router, clearSelection, bringBack, keepUnsavedNote]);

  const handleNavigatorSelect = useCallback((selectedBookId: number, selectedChapter: number, verse?: number) => {
    setShowNavigator(false);
    setTrail(NO_TRAIL);
    jumpTo(selectedBookId, selectedChapter, verse);
  }, [jumpTo]);

  // ─── The way back from a linked passage ───────────────────────────────────

  const wayBack = lastLeft(trail, number);
  const showsWayBack = (wayBack !== null || story.back !== null) && !showActions && !showNavigator;
  // A chapter reached some other way ends it for good, also if the reader returns here later.
  // While pages are still turning, the trail is ahead of the page.
  useEffect(() => { if (!isTurningRef.current) setTrail((before) => endUnlessAt(before, number)); }, [number]);

  const handleFollow = useCallback((to: VersePlace) => {
    if (!studied) return;
    const from = { bookId: studied.bookId, chapter: studied.chapter, verse: Math.min(...studied.verses) };
    // Study stays on its verse beside the page, so one step back is always to that verse.
    setTrail((before) => followPassage(studiesBeside ? NO_TRAIL : before, from, to));
    jumpTo(to.bookId, to.chapter, to.verse);
  }, [jumpTo, studied, studiesBeside]);

  const handleWayBack = useCallback(() => {
    if (!wayBack) return;
    Touch.tap();
    setTrail(goBack);
    jumpTo(wayBack.bookId, wayBack.chapter, wayBack.verse);
  }, [jumpTo, wayBack]);

  // ─── The page ─────────────────────────────────────────────────────────────

  const { fontSize, lineHeightMultiplier } = bibleReaderSettings;
  const lineHeight = Math.round(fontSize * Math.max(lineHeightMultiplier, CLOSEST_LINES));
  const { fontScale } = adaptiveLayout;
  const width = adaptiveLayout.width - studyWidth;
  const pageRoom = width - pageInsets.left - pageInsets.right;
  const margin = READING_MARGINS[bibleReaderSettings.margin ?? DEFAULT_READING_MARGIN];
  const readableMaxWidth = Math.min(margin.measure, pageRoom);
  // A screen reader moves from verse to verse, so each verse has to stand alone.
  const pageLayout = screenReader ? 'verses' : bibleReaderSettings.pageLayout ?? 'paragraphs';
  const showNumbers = bibleReaderSettings.showVerseNumbers;
  const layoutKey = `${buildBibleReaderLayoutKey({
    readableWidth: readableMaxWidth, fontSize, lineHeightMultiplier, fontScale, fontFamily: readingFont.body,
  })}:${showNumbers}:${margin.side}`;
  const inks = useMemo<ReaderInks>(() => ({
    isDark,
    text: colors.text,
    number: colors.textMuted,
    accent: colors.accent,
    red: isDark ? Fixed.redLetterDark : Fixed.redLetterLight,
    onInk: isDark ? WORDS_ON_INK.dark : WORDS_ON_INK.light,
  }), [colors.accent, colors.text, colors.textMuted, isDark]);
  const readerFrameStyle = useMemo<ViewStyle>(() => adaptiveFrameStyle(readableMaxWidth), [readableMaxWidth]);
  const contentStyle = useMemo<ViewStyle>(() => ({
    paddingTop: sideRail ? insets.top + Spacing['8'] : headerHeight || insets.top + HEADER_HEIGHT,
    paddingBottom: tabBarHeight + Spacing['20'],
    paddingLeft: pageInsets.left,
    paddingRight: pageInsets.right,
  }), [headerHeight, insets.top, pageInsets.left, pageInsets.right, sideRail, tabBarHeight]);

  const trayLift = noteOn && keyboardHeight > 0 ? keyboardHeight : 0;
  const headerSideSpace = Math.max(0, (pageRoom - adaptiveLayout.clusterMaxWidth) / 2) + Spacing['4'];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]} testID="bible-reader-screen">
      <View style={[styles.flex, { marginRight: studyWidth }]}>
        {isDbReady ? (
          <Animated.View
            key={place.jumps}
            entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
            style={styles.flex}
          >
            <ChapterPager
              ref={pagerRef}
              number={number}
              width={width}
              onTurn={navigateChapter}
              // Not over a verse someone sent, until they go on from it.
              peeks={peeks && !place.target?.sent}
              onPeeked={handlePeeked}
              renderPage={({ number: page, active, settled, scrollGesture }) => (
                <ChapterPage
                  ref={active ? pageRef : undefined}
                  number={page}
                  active={active}
                  settled={settled}
                  translation={translation}
                  pageLayout={pageLayout}
                  showNumbers={showNumbers}
                  redLetters={bibleReaderSettings.redLetters ?? true}
                  inks={inks}
                  layoutKey={layoutKey}
                  width={Math.min(width, readableMaxWidth)}
                  side={margin.side}
                  frameStyle={readerFrameStyle}
                  contentStyle={contentStyle}
                  chosen={active ? selectedVerses : NO_VERSES}
                  coveredBelow={active && showActions ? trayHeight + trayLift : 0}
                  story={active ? story.parts : undefined}
                  target={active ? place.target : null}
                  chrome={chrome}
                  scrollGesture={scrollGesture}
                  onPressVerse={handleVersePress}
                  onHoldVerse={handleVerseHold}
                  onReadTo={handleReadTo}
                  onNext={goToNextChapter}
                  onOpenNavigator={openNavigator}
                  fontSize={fontSize}
                  lineHeight={lineHeight}
                  fontFamily={readingFont.body}
                  fontScale={fontScale}
                />
              )}
            />
          </Animated.View>
        ) : (
          <View style={[styles.flex, contentStyle]}>
            <DownloadBibleSheet
              visible
              onComplete={() => {}}
              colors={colors}
              isDark={isDark}
              progress={downloadProgress}
              isDownloading={isDownloading}
              error={downloadError}
              onDownload={downloadDb}
            />
          </View>
        )}

        {sideRail ? null : (
          <ReaderHeader
            title={chapterName}
            translation={translation}
            away={away}
            isAway={isAway}
            offset={chrome.offset}
            progress={chrome.progress}
            insets={pageInsets}
            sideSpace={headerSideSpace}
            // The navigator has a bar of its own.
            covered={showNavigator}
            onOpenNavigator={openNavigator}
            onHeight={setHeaderHeight}
            leading={params.fromSearch === 'true' ? (
              <PressScale onPress={guardedBack} style={styles.headerButton} accessibilityRole="button" accessibilityLabel="Back to search">
                <CaretLeftIcon size={IconSize.xl} color={colors.text} weight={IconWeight.base} />
              </PressScale>
            ) : null}
            trailing={(
              <>
                {chapterNotebookNotes.length > 0 && (
                  <PressFade
                    onPress={handleOpenChapterNotes}
                    style={styles.headerButton}
                    testID="reader-chapter-notes-badge"
                    accessibilityRole="button"
                    accessibilityLabel={`${chapterNotebookNotes.length} notebook ${chapterNotebookNotes.length === 1 ? 'note' : 'notes'} reference this chapter`}
                  >
                    <NotepadIcon size={IconSize.xl} color={colors.text} weight={IconWeight.base} />
                    <View style={[styles.headerNoteBadge, { backgroundColor: colors.accent }]}>
                      <Text style={[styles.headerNoteBadgeText, { color: colors.background }]}>
                        {chapterNotebookNotes.length}
                      </Text>
                    </View>
                  </PressFade>
                )}
                <PressScale
                  onPress={() => setShowSettings(true)}
                  style={styles.headerButton}
                  testID="reader-settings-button"
                  accessibilityLabel="Reading settings"
                  accessibilityRole="button"
                  hitSlop={Reach.close}
                >
                  <GearSixIcon size={IconSize.xl} color={colors.text} weight={IconWeight.base} />
                </PressScale>
              </>
            )}
          />
        )}

        {showActions && (
          <VerseActions
            reference={selectedReference}
            color={existingHighlightColor}
            isPremium={isPremium}
            line={story.line}
            onHighlight={handleHighlight}
            onRemoveHighlight={handleRemoveHighlight}
            onLockedColor={() => {
              Touch.warning();
              setShowHighlightPremiumSheet(true);
            }}
            onExplain={handleExplain}
            onStudy={studiesBeside ? undefined : handleStudy}
            onNote={handleNote}
            onCopy={handleCopy}
            onShare={handleShare}
            onClose={() => {
              Touch.tap();
              keepUnsavedNote();
              clearSelection();
            }}
            writing={noteOn !== null}
            noteInputRef={noteInputRef}
            onChangeNote={(text) => { noteTextRef.current = text; }}
            onSaveNote={handleSaveNote}
            onCancelNote={() => setNoteOn(null)}
            insets={pageInsets}
            lift={trayLift}
            onHeight={setTrayHeight}
          />
        )}

        {showsWayBack ? (
          <WayBack
            label={wayBack ? `Back to ${passageReference({ start: verseId(wayBack), end: verseId(wayBack) })}` : 'Back to your reading'}
            away={away}
            isAway={isAway}
            inPage={studiesBeside}
            onBack={wayBack ? handleWayBack : () => story.back?.go()}
            onClose={wayBack ? () => { Touch.tap(); setTrail(NO_TRAIL); } : () => story.back?.stay()}
          />
        ) : null}
      </View>

      <Study
        passage={studied}
        translation={translation}
        visible={showStudy}
        beside={studiesBeside ? { width: studyWidth, bottom: tabBarHeight + Spacing['8'] } : null}
        onClose={() => setShowStudy(false)}
        onGo={handleFollow}
      />

      {selectedExplanationInput && (
        <ScriptureExplainSheet
          visible={showExplainSheet}
          onClose={() => setShowExplainSheet(false)}
          reference={selectedExplanationInput.reference}
          passageText={selectedExplanationInput.passageText}
          translation={selectedExplanationInput.translation}
          source={selectedExplanationInput.source}
          onAsk={(passage) => {
            setShowExplainSheet(false);
            beginQuestionAbout(passage, '(bible)');
            router.navigate('/(tabs)/(ask)');
          }}
        />
      )}

      {/* Reading Settings Sheet */}
      <ReadingSettingsSheet
        visible={showSettings}
        onClose={() => setShowSettings(false)}
        tabBarHeight={tabBarHeight}
        savedVersesCount={bibleHighlights.length}
        isPremium={isPremium}
        onLockedFontPress={() => setShowHighlightPremiumSheet(true)}
        onOpenSavedVerses={() => {
          setShowSettings(false);
          router.push(savedHref({ source: 'bible' }));
        }}
      />

      {/* Book & Chapter Navigator */}
      <PlacePicker
        bookId={bookId}
        chapter={chapter}
        translation={translation}
        open={showNavigator}
        onOpen={openNavigator}
        onClose={closeNavigator}
        onGo={handleNavigatorSelect}
        onScrub={scrubTo}
        teaches={teaches && !showsWayBack && toast === null}
        away={away}
        isAway={isAway}
        inFront={isFocused}
        hidden={showActions || !isDbReady}
        beside={studyWidth}
      />

      <Toast message={toast?.message ?? null} offer={toast?.made} raised={showsWayBack} onHide={hideToast} />
      {/* Premium upsell sheet for highlight colors */}
      <PremiumFeatureSheet
        visible={showHighlightPremiumSheet}
        onClose={() => setShowHighlightPremiumSheet(false)}
        feature="highlight"
      />
      {/* Notebook notes anchored to this chapter — lightweight list linking
          into note-detail (read-side bridge; same Sheet primitive as the
          Notebook's own action sheets) */}
      <Sheet
        visible={showChapterNotes}
        onClose={() => setShowChapterNotes(false)}
        bottomPadding={24}
      >
        <Text accessibilityRole="header" style={[styles.chapterNotesTitle, { color: colors.text }]} numberOfLines={1}>
          Notes on {chapterName}
        </Text>
        {chapterNotebookNotes.map((n) => {
          const { title: rowTitle, preview } = journalLocked ? { title: 'A locked note', preview: '' } : noteHeading(n);
          return (
            <PressFade
              key={n.id}
              onPress={() => handleOpenNotebookNote(n.id)}
              accessibilityRole="button"
              accessibilityLabel={`Open note: ${rowTitle}`}
              style={styles.chapterNotesRow}
            >
              <NotePencilIcon size={IconSize.lg} color={colors.accent} weight={IconWeight.base} />
              <View style={styles.chapterNotesRowBody}>
                <Text style={[styles.chapterNotesRowTitle, { color: colors.text }]} numberOfLines={1}>
                  {rowTitle}
                </Text>
                {preview ? (
                  <Text style={[styles.chapterNotesRowPreview, { color: colors.textMuted }]} numberOfLines={1}>
                    {preview}
                  </Text>
                ) : null}
              </View>
              <CaretRightIcon size={IconSize.sm} color={colors.textMuted} weight={IconWeight.base} />
            </PressFade>
          );
        })}
      </Sheet>
      {story.sheet}
      {/* The note already on the chosen verses */}
      <BibleNoteSheet
        highlight={noteSheetHighlight}
        onClose={() => setNoteSheetHighlight(null)}
        onSave={(id, note) => {
          updateBibleHighlightNote(id, note);
          setNoteSheetHighlight((prev) => (prev ? { ...prev, note } : prev));
        }}
        onDelete={(id) => {
          const target = bibleHighlights.find((h) => h.id === id);
          if (target && target.color !== null) {
            // Keep the highlight, just strip the note.
            updateBibleHighlightNote(id, '');
          } else {
            removeBibleHighlight(id);
          }
        }}
      />

      {showNavigator || showActions ? null : (
        <SideRailTools>
          {params.fromSearch === 'true' ? (
            <SideRailGroup>
              <SideRailButton
                icon={<CaretLeftIcon size={IconSize['2xl']} color={colors.text} weight={IconWeight.base} />}
                label="Back to search"
                onPress={guardedBack}
              />
            </SideRailGroup>
          ) : null}
          <SideRailGroup>
            <SideRailButton
              icon={<ListBulletsIcon size={IconSize['2xl']} color={colors.text} weight={IconWeight.base} />}
              label="Books and chapters"
              onPress={openNavigator}
            />
            {chapterNotebookNotes.length > 0 ? (
              <SideRailButton
                icon={<NotepadIcon size={IconSize['2xl']} color={colors.accent} weight={IconWeight.base} />}
                label={`${chapterNotebookNotes.length} notebook ${chapterNotebookNotes.length === 1 ? 'note' : 'notes'} reference this chapter`}
                onPress={handleOpenChapterNotes}
              />
            ) : null}
            <SideRailButton
              icon={<GearSixIcon size={IconSize['2xl']} color={colors.text} weight={IconWeight.base} />}
              label="Reading settings"
              testID="reader-settings-button"
              onPress={() => setShowSettings(true)}
            />
          </SideRailGroup>
        </SideRailTools>
      )}
    </View>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },

  headerButton: { width: Size.touch, height: Size.touch, alignItems: 'center', justifyContent: 'center' },
  headerNoteBadge: {
    position: 'absolute',
    top: 7,
    right: 5,
    minWidth: 14,
    minHeight: 14,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing[1],
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerNoteBadgeText: {
    ...Type.block.medium.micro,
  },

  // Chapter Notebook-notes sheet
  chapterNotesTitle: {
    ...Type.line.strong.lg,
    marginBottom: Spacing['3'],
  },
  chapterNotesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3'],
    paddingVertical: Spacing['3.5'],
  },
  chapterNotesRowBody: { flex: 1 },
  chapterNotesRowTitle: {
    ...Type.line.medium.sm,
  },
  chapterNotesRowPreview: {
    ...Type.read.text.xs,
    marginTop: Spacing['0.5'],
  },
});
