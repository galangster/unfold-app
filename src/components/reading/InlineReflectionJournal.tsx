/** @jsxImportSource react */
import { Arrive } from '@/lib/arrive';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type { RefObject } from 'react';
import { AppState, View, TextInput, Keyboard } from 'react-native';
import { PressFade } from '@/components/ui/PressFade';
import { WritingField } from '@/components/ui/WritingField';
import { ReaderText as Text } from './ReaderText';
import type { ReflectionKeyboardToolbarState } from './ReflectionQuestionNav';
import Animated, { LayoutAnimationConfig, useReducedMotion } from 'react-native-reanimated';
import { ArrowRightIcon, CaretDownIcon, CaretUpIcon } from '@/components/icons';
import { FontFamily } from '@/constants/fonts';
import { Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { Corner } from '@/constants/radius';
import { Spacing, IconSize, IconWeight, Size, Stroke } from '@/constants/spacing';
import { beat, Delay, stagger } from '@/constants/animations';
import {
  flushUnfoldStoreOnLeaving,
  flushUnfoldStorePersistAsync,
  useUnfoldStore,
  FontSize,
} from '@/lib/store';
import { getReflectionTypography, type ReflectionTypography } from '@/lib/reflection-typography';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import {
  createAutosaveController,
  shouldFlushAutosaveOnAppState,
  type AutosaveController,
} from '@/lib/autosave-controller';
import { rebaseJournalDraft } from '@/lib/journal-entry-merge';
import { dropJournalDraft, keepJournalDraft } from '@/lib/writing-drafts';
import { reflectionCheckMode } from '@/lib/meaningful-motion';
import { DrawnCheck } from '@/components/motion/DrawnCheck';
import { Touch } from '@/lib/haptics';

type MeasurableTextInput = TextInput & {
  measureLayout?: (
    relativeToNativeNode: unknown,
    onSuccess: (x: number, y: number, width: number, height: number) => void,
    onFail: () => void
  ) => void;
};

interface InlineReflectionJournalProps {
  questions: string[];
  devotionalId: string;
  dayNumber: number;
  onOpenFullJournal: (focusQuestion?: number) => void;
  fontSize?: FontSize;
  scrollContentRef?: RefObject<View | null>;
  onFocusInput?: (contentY: number) => void;
  layoutCommitSignal?: number;
  onKeyboardToolbarChange?: (toolbar: ReflectionKeyboardToolbarState | null) => void;
  /** The question open on mount. Null opens none. Defaults to the first. */
  initialExpandedIndex?: number | null;
  /** Reports each change of the open question, so a remount can reopen it. */
  onExpandedIndexChange?: (index: number | null) => void;
  /**
   * Plays the question cards' entrance on mount. A pane handoff passes false,
   * so the journal moves without replaying it. Read once, on mount.
   */
  animateEntrance?: boolean;
  /**
   * The one question at the end of a reading: large, always open, without the
   * heading, the numbering or the link to the Journal. Pass one question.
   */
  single?: boolean;
}

/** The one question is set larger than a section heading. */
const SINGLE_QUESTION_RATIO = 1.25;

type ReflectionSaveState = 'saving' | 'saved' | 'error';

type PendingResponse = {
  index: number;
  question: string;
  response: string;
  devotionalId: string;
  dayNumber: number;
  revision: number;
};

/**
 * Answers whose latest save failed, by devotional, day, and question. A pane
 * change unmounts the journal and mounts a new one, which reads the in-memory
 * store; this keeps the failure and its retry visible across that remount.
 */
const failedReflectionSaves = new Map<string, PendingResponse>();
/** The latest save attempt per answer, so an older attempt settles nothing. */
const latestReflectionSaveAttempts = new Map<string, PendingResponse>();
/** Mounted journals, told when a save that outlived its journal fails. */
const failedReflectionSaveListeners = new Set<(failed: PendingResponse) => void>();

type ReflectionAnswer = Pick<PendingResponse, 'devotionalId' | 'dayNumber' | 'question'>;

function reflectionSaveKey({ devotionalId, dayNumber, question }: ReflectionAnswer): string {
  return `${devotionalId}\u001f${dayNumber}\u001f${question}`;
}

/**
 * Interactive inline reflection journal that appears in the reading screen.
 * Each question is a tappable prompt that reveals a TextInput for quick capture.
 * Responses auto-save to the same store used by the full journal editor.
 */
export function InlineReflectionJournal({
  questions,
  devotionalId,
  dayNumber,
  onOpenFullJournal,
  fontSize = 'medium',
  scrollContentRef,
  onFocusInput,
  layoutCommitSignal,
  onKeyboardToolbarChange,
  initialExpandedIndex,
  onExpandedIndexChange,
  animateEntrance = true,
  single = false,
}: InlineReflectionJournalProps) {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  // Latched, so a later prop change never swaps the wrapper and remounts the cards.
  const [skipEntrance] = useState(!animateEntrance);
  const typography = getReflectionTypography(fontSize);
  const premiumPolicy = usePremiumAccessPolicy();
  // Words come before the subscription check. Only a known "no" stops writing.
  const editable = premiumPolicy !== 'denied';

  // Store actions
  const getJournalEntry = useUnfoldStore((s) => s.getJournalEntry);
  const addJournalEntry = useUnfoldStore((s) => s.addJournalEntry);
  const updateQuestionResponse = useUnfoldStore((s) => s.updateQuestionResponse);

  const existingEntry = getJournalEntry(devotionalId, dayNumber);

  // Track which question is expanded
  // Auto-open the first question so users discover the inline journal
  // A remembered question past the end of this day's list opens the first.
  const [expandedIndex, setExpandedIndex] = useState<number | null>(
    initialExpandedIndex === undefined || (initialExpandedIndex !== null && initialExpandedIndex >= questions.length)
      ? 0
      : initialExpandedIndex
  );

  // Local response state (before debounced save)
  const [localResponses, setLocalResponses] = useState<Map<number, string>>(new Map());
  const [saveStatuses, setSaveStatuses] = useState<Map<number, ReflectionSaveState>>(new Map());
  const [persistedResponses, setPersistedResponses] = useState<Map<number, boolean>>(new Map());
  const [checkSignals, setCheckSignals] = useState<Map<number, { finishRevision: number | null; savedRevision: number | null }>>(new Map());
  const localResponsesRef = useRef<Map<number, string>>(localResponses);
  localResponsesRef.current = localResponses;
  const hasPendingSaveRef = useRef(false);
  const pendingResponseRef = useRef<PendingResponse | null>(null);
  const failedResponsesRef = useRef<Map<number, PendingResponse>>(new Map());
  const latestRevisionsRef = useRef<Map<number, number>>(new Map());
  const revisionCounterRef = useRef(0);
  const currentScopeRef = useRef({ devotionalId, dayNumber });
  currentScopeRef.current = { devotionalId, dayNumber };
  const isMountedRef = useRef(true);
  const flushPendingResponseRef = useRef<() => void>(() => {});
  const autoSaveControllerRef = useRef<AutosaveController | null>(null);
  if (!autoSaveControllerRef.current) {
    autoSaveControllerRef.current = createAutosaveController({
      save: () => flushPendingResponseRef.current(),
    });
  }
  const laidOutInputsRef = useRef(new Set<number>());
  const inputRefs = useRef<Map<number, TextInput | null>>(new Map());
  const focusedInputIndexRef = useRef<number | null>(null);
  const measurementRequestRef = useRef(0);
  const [heldIndex, setHeldIndex] = useState<number | null>(null);
  const [navFocusIndex, setNavFocusIndex] = useState<number | null>(null);
  const [toolbarActive, setToolbarActive] = useState(false);
  const heldIndexRef = useRef<number | null>(null);
  const navFocusIndexRef = useRef<number | null>(null);
  heldIndexRef.current = heldIndex;

  const questionsKey = useMemo(() => questions.join('\u001f'), [questions]);
  const questionsRef = useRef(questions);
  questionsRef.current = questions;

  // Takes over an answer whose latest save failed, so its retry saves it.
  const adoptFailedSave = useCallback((index: number, failed: PendingResponse) => {
    const revision = ++revisionCounterRef.current;
    latestRevisionsRef.current.set(index, revision);
    failedResponsesRef.current.set(index, { ...failed, index, revision });
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      focusedInputIndexRef.current = null;
      measurementRequestRef.current += 1;
    };
  }, []);

  useEffect(() => {
    focusedInputIndexRef.current = null;
    measurementRequestRef.current += 1;
  }, [devotionalId, dayNumber, questionsKey]);

  // Load day-scoped responses from store. This must also clear stale local state when
  // swiping from an answered day to an unanswered day, because the component instance
  // is reused across devotional days.
  useEffect(() => {
    navFocusIndexRef.current = null;
    heldIndexRef.current = null;
    laidOutInputsRef.current.clear();
    setNavFocusIndex(null);
    setHeldIndex(null);
    setToolbarActive(false);
    autoSaveControllerRef.current?.flush();
    latestRevisionsRef.current.clear();
    pendingResponseRef.current = null;
    failedResponsesRef.current.clear();
    hasPendingSaveRef.current = false;
    setCheckSignals(new Map());
    // A shorter list opens its first question when the open one is gone.
    setExpandedIndex((open) => (open !== null && open >= questions.length ? 0 : open));

    const initial = new Map<number, string>();
    const persisted = new Map<number, boolean>();
    const initialStatuses = new Map<number, ReflectionSaveState>();
    // Read now, since the saves just above may have changed it after this render.
    const stored = getJournalEntry(devotionalId, dayNumber);
    if (stored?.questionResponses) {
      for (const qr of stored.questionResponses) {
        const idx = questions.findIndex((q) => q === qr.question);
        if (idx >= 0) {
          initial.set(idx, qr.response);
          if (qr.response.trim().length > 0) {
            persisted.set(idx, true);
            initialStatuses.set(idx, 'saved');
          }
        }
      }
    }
    questions.forEach((question, idx) => {
      const key = reflectionSaveKey({ devotionalId, dayNumber, question });
      const failed = failedReflectionSaves.get(key);
      // A save of this answer that is still running settles the record itself.
      if (!failed || latestReflectionSaveAttempts.has(key)) return;
      // The store holds the words of a failed save. Other words mean the
      // answer changed elsewhere since, so that failure is stale.
      if (initial.get(idx) !== failed.response) {
        failedReflectionSaves.delete(key);
        return;
      }
      adoptFailedSave(idx, failed);
      initialStatuses.set(idx, 'error');
    });
    setPersistedResponses(persisted);
    setSaveStatuses(initialStatuses);

    localResponsesRef.current = initial;
    setLocalResponses(initial);
  }, [devotionalId, dayNumber, questionsKey, questions, adoptFailedSave]);

  // A save that outlived the journal before this one can fail after this one
  // mounted. Show it here unless this journal has written that answer since.
  useEffect(() => {
    const handleFailedSave = (failed: PendingResponse) => {
      const scope = currentScopeRef.current;
      const index = questionsRef.current.indexOf(failed.question);
      if (
        failed.devotionalId !== scope.devotionalId ||
        failed.dayNumber !== scope.dayNumber ||
        index < 0 ||
        latestRevisionsRef.current.has(index)
      ) return;
      // Another writer, such as the Journal screen, may have replaced the words since.
      const stored = getJournalEntry(failed.devotionalId, failed.dayNumber)
        ?.questionResponses?.find((qr) => qr.question === failed.question)?.response;
      if (stored !== failed.response) return;
      adoptFailedSave(index, failed);
      setSaveStatuses((current) => new Map(current).set(index, 'error'));
    };
    failedReflectionSaveListeners.add(handleFailedSave);
    return () => {
      failedReflectionSaveListeners.delete(handleFailedSave);
    };
  }, [adoptFailedSave, getJournalEntry]);

  // A sync can bring in another phone's answers while this card is open. A
  // save writes the whole answer, so it must hold their words before the next
  // one, and an answer that is not being written shows them.
  useEffect(() => useUnfoldStore.subscribe((state, previous) => {
    if (state.journalEntries === previous.journalEntries) return;
    const answersOf = (entries: typeof state.journalEntries) => new Map(
      (entries.find((entry) => entry.devotionalId === devotionalId && entry.dayNumber === dayNumber)?.questionResponses ?? [])
        .map((qr) => [qr.question, qr.response]),
    );
    const before = answersOf(previous.journalEntries);
    const now = answersOf(state.journalEntries);
    const next = new Map(localResponsesRef.current);
    questionsRef.current.forEach((question, index) => {
      const was = before.get(question) ?? '';
      const stored = now.get(question) ?? '';
      if (stored === was) return;
      const typed = next.get(index) ?? was;
      const merged = rebaseJournalDraft(was, stored, typed);
      if (merged === typed) return;
      next.set(index, merged);
      const pending = pendingResponseRef.current;
      if (pending?.index === index) pendingResponseRef.current = { ...pending, response: merged };
      else setSaveStatuses((current) => new Map(current).set(index, 'saved'));
    });
    if ([...next].every(([index, response]) => localResponsesRef.current.get(index) === response)) return;
    localResponsesRef.current = next;
    setLocalResponses(next);
  }), [devotionalId, dayNumber]);

  const isCurrentSaveAttempt = useCallback((pending: PendingResponse): boolean => {
    const currentScope = currentScopeRef.current;
    return (
      isMountedRef.current &&
      latestRevisionsRef.current.get(pending.index) === pending.revision &&
      currentScope.devotionalId === pending.devotionalId &&
      currentScope.dayNumber === pending.dayNumber
    );
  }, []);

  // Auto-save a response after 800ms of inactivity
  const saveResponse = useCallback(
    async (
      index: number,
      question: string,
      response: string,
      targetDevotionalId = devotionalId,
      targetDayNumber = dayNumber,
      revision = latestRevisionsRef.current.get(index) ?? ++revisionCounterRef.current,
    ) => {
      const pending: PendingResponse = {
        index,
        question,
        response,
        devotionalId: targetDevotionalId,
        dayNumber: targetDayNumber,
        revision,
      };
      const key = reflectionSaveKey(pending);
      latestReflectionSaveAttempts.set(key, pending);
      // True once, for the newest attempt at this answer, which then owns its record.
      const settleLatestAttempt = () => {
        if (latestReflectionSaveAttempts.get(key) !== pending) return false;
        latestReflectionSaveAttempts.delete(key);
        return true;
      };

      try {
        // The day's entry, made now if there is none. Asked for on every save:
        // a sync can move the day's writing to another id.
        const entryId = addJournalEntry({ devotionalId: targetDevotionalId, dayNumber: targetDayNumber, content: '' });
        updateQuestionResponse(entryId, question, response);
        // Unless more was typed since, which only the draft holds.
        if (latestRevisionsRef.current.get(index) === revision || !isMountedRef.current) {
          dropJournalDraft({ devotionalId: targetDevotionalId, dayNumber: targetDayNumber, field: `answer:${question}` });
        }
        const wrote = await flushUnfoldStorePersistAsync();
        if (!wrote) throw new Error('Journal persistence unavailable');

        if (settleLatestAttempt()) failedReflectionSaves.delete(key);
        if (isCurrentSaveAttempt(pending)) {
          failedResponsesRef.current.delete(index);
          setSaveStatuses((current) => new Map(current).set(index, 'saved'));
          setCheckSignals((current) => {
            const next = new Map(current);
            const previous = next.get(index) ?? { finishRevision: null, savedRevision: null };
            next.set(index, { ...previous, savedRevision: pending.revision });
            return next;
          });
        }
      } catch {
        if (isCurrentSaveAttempt(pending)) {
          failedResponsesRef.current.set(index, pending);
          setSaveStatuses((current) => new Map(current).set(index, 'error'));
        }
        if (settleLatestAttempt()) {
          failedReflectionSaves.set(key, pending);
          failedReflectionSaveListeners.forEach((listener) => listener(pending));
        }
      }
    },
    [devotionalId, dayNumber, addJournalEntry, isCurrentSaveAttempt, updateQuestionResponse]
  );
  const saveResponseRef = useRef(saveResponse);
  saveResponseRef.current = saveResponse;

  const flushPendingResponse = useCallback(() => {
    const pending = pendingResponseRef.current;
    if (!pending) return;

    saveResponseRef.current(
      pending.index,
      pending.question,
      pending.response,
      pending.devotionalId,
      pending.dayNumber,
      pending.revision,
    );
    pendingResponseRef.current = null;
    hasPendingSaveRef.current = false;
  }, []);
  flushPendingResponseRef.current = flushPendingResponse;

  const handleResponseChange = useCallback(
    (index: number, question: string, text: string) => {
      // At once, not at the next render: a save in between compares against it.
      localResponsesRef.current = new Map(localResponsesRef.current).set(index, text);
      setLocalResponses(localResponsesRef.current);

      // Debounced save
      const revision = ++revisionCounterRef.current;
      latestRevisionsRef.current.set(index, revision);
      hasPendingSaveRef.current = true;
      failedResponsesRef.current.delete(index);
      setSaveStatuses((current) => new Map(current).set(index, 'saving'));
      pendingResponseRef.current = {
        index,
        question,
        response: text,
        devotionalId,
        dayNumber,
        revision,
      };
      keepJournalDraft({
        devotionalId,
        dayNumber,
        field: `answer:${question}`,
        base: getJournalEntry(devotionalId, dayNumber)?.questionResponses?.find((qr) => qr.question === question)?.response ?? '',
        text,
      });
      autoSaveControllerRef.current?.schedule();
    },
    [devotionalId, dayNumber, getJournalEntry]
  );

  const handleRetrySave = useCallback((index: number) => {
    const failed = failedResponsesRef.current.get(index);
    if (!failed) return;

    setSaveStatuses((current) => new Map(current).set(index, 'saving'));
    void saveResponseRef.current(
      failed.index,
      failed.question,
      failed.response,
      failed.devotionalId,
      failed.dayNumber,
      failed.revision,
    );
  }, []);

  const measureFocusedInput = useCallback(
    (index: number) => {
      const request = ++measurementRequestRef.current;
      const input = inputRefs.current.get(index) as MeasurableTextInput | null | undefined;
      const scrollContent = scrollContentRef?.current;
      if (!input || !scrollContent || typeof input.measureLayout !== 'function') return;

      input.measureLayout(
        scrollContent,
        (_x, y) => {
          if (
            measurementRequestRef.current === request
            && focusedInputIndexRef.current === index
            && Number.isFinite(y)
          ) {
            onFocusInput?.(y);
          }
        },
        () => {}
      );
    },
    [onFocusInput, scrollContentRef]
  );

  useEffect(() => {
    if (layoutCommitSignal === undefined) return;
    const focusedIndex = focusedInputIndexRef.current;
    if (focusedIndex !== null) measureFocusedInput(focusedIndex);
  }, [layoutCommitSignal, measureFocusedInput]);

  const handleInputFocus = useCallback((index: number) => {
    focusedInputIndexRef.current = index;
    if (navFocusIndexRef.current === index) {
      navFocusIndexRef.current = null;
      heldIndexRef.current = null;
      setNavFocusIndex(null);
      setHeldIndex(null);
    }
    setToolbarActive(true);
    measureFocusedInput(index);
  }, [measureFocusedInput]);

  const handleInputBlur = useCallback((index: number) => {
    if (focusedInputIndexRef.current === index) {
      focusedInputIndexRef.current = null;
      measurementRequestRef.current += 1;
      if (navFocusIndexRef.current === null && heldIndexRef.current === null) {
        setToolbarActive(false);
      }
    }

    const latest = latestRevisionsRef.current.get(index);
    if (latest == null) return;

    setCheckSignals((current) => {
      const next = new Map(current);
      const previous = next.get(index) ?? { finishRevision: null, savedRevision: null };
      next.set(index, { ...previous, finishRevision: latest });
      return next;
    });

    if (pendingResponseRef.current?.index === index) {
      autoSaveControllerRef.current?.flush();
    }
  }, []);

  const cancelPendingFocus = useCallback(() => {
    navFocusIndexRef.current = null;
    heldIndexRef.current = null;
    setNavFocusIndex(null);
    setHeldIndex(null);
  }, []);

  const handleInputRef = useCallback((index: number, input: TextInput | null) => {
    inputRefs.current.set(index, input);
    if (!input) laidOutInputsRef.current.delete(index);
  }, []);

  const handleInputReady = useCallback((index: number) => {
    laidOutInputsRef.current.add(index);
    if (navFocusIndexRef.current === index) inputRefs.current.get(index)?.focus();
  }, []);

  // An already mounted field may not emit another layout event.
  useEffect(() => {
    if (navFocusIndex !== null && laidOutInputsRef.current.has(navFocusIndex)) {
      inputRefs.current.get(navFocusIndex)?.focus();
    }
  }, [navFocusIndex]);

  const expandQuestion = useCallback((index: number) => {
    autoSaveControllerRef.current?.flush();
    const outgoing = focusedInputIndexRef.current;
    heldIndexRef.current = outgoing !== index ? outgoing : null;
    setHeldIndex(heldIndexRef.current);
    navFocusIndexRef.current = index;
    setNavFocusIndex(index);
    setExpandedIndex(index);
  }, []);

  const handleQuestionTap = useCallback(
    (index: number) => {
      Touch.tap();
      if (expandedIndex !== null) {
        autoSaveControllerRef.current?.flush();
      }

      if (expandedIndex === index) {
        cancelPendingFocus();
        setToolbarActive(false);
        if (focusedInputIndexRef.current === index) {
          focusedInputIndexRef.current = null;
          measurementRequestRef.current += 1;
        }
        Keyboard.dismiss();
        setExpandedIndex(null);
      } else {
        expandQuestion(index);
      }
    },
    [cancelPendingFocus, expandQuestion, expandedIndex]
  );

  const handlePreviousQuestion = useCallback(() => {
    if (expandedIndex === null || expandedIndex <= 0) return;
    Touch.tap();
    expandQuestion(expandedIndex - 1);
  }, [expandQuestion, expandedIndex]);

  const handleNextQuestion = useCallback(() => {
    if (expandedIndex === null || expandedIndex >= questions.length - 1) return;
    Touch.tap();
    expandQuestion(expandedIndex + 1);
  }, [expandQuestion, expandedIndex, questions.length]);

  const handleDoneEditing = useCallback(() => {
    Touch.tap();
    cancelPendingFocus();
    focusedInputIndexRef.current = null;
    measurementRequestRef.current += 1;
    setToolbarActive(false);
    autoSaveControllerRef.current?.flush();
    Keyboard.dismiss();
  }, [cancelPendingFocus]);

  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardDidHide', () => {
      cancelPendingFocus();
      focusedInputIndexRef.current = null;
      setToolbarActive(false);
      autoSaveControllerRef.current?.flush();
    });
    return () => subscription.remove();
  }, [cancelPendingFocus]);

  useEffect(() => {
    onExpandedIndexChange?.(expandedIndex);
  }, [expandedIndex, onExpandedIndexChange]);

  useEffect(() => {
    if (!onKeyboardToolbarChange) return;
    if (!toolbarActive || expandedIndex === null) {
      onKeyboardToolbarChange(null);
      return;
    }
    onKeyboardToolbarChange({
      questionIndex: expandedIndex,
      questionCount: questions.length,
      onPrevious: handlePreviousQuestion,
      onNext: handleNextQuestion,
      onDone: handleDoneEditing,
    });
  }, [
    expandedIndex,
    handleDoneEditing,
    handleNextQuestion,
    handlePreviousQuestion,
    onKeyboardToolbarChange,
    questions.length,
    toolbarActive,
  ]);

  // Save any pending responses on unmount
  useEffect(() => {
    return () => {
      onKeyboardToolbarChange?.(null);
      navFocusIndexRef.current = null;
      heldIndexRef.current = null;
      autoSaveControllerRef.current?.cancel();
      // Flush all local responses on unmount if there's a pending debounced save.
      // Uses refs to access the latest values (not stale closure from mount time).
      // Saves empty responses too so deletions persist.
      if (hasPendingSaveRef.current) {
        localResponsesRef.current.forEach((response, index) => {
          if (index < questions.length) {
            void saveResponseRef.current(index, questions[index], response);
          }
        });
      }
    };
  }, [questions]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (shouldFlushAutosaveOnAppState(nextState)) {
        autoSaveControllerRef.current?.flush();
        // The store's persist flush (registered at module load) ran before
        // this one, so land the response just written (WR-23 debounce).
        flushUnfoldStoreOnLeaving();
      }
    });

    return () => subscription.remove();
  }, []);

  const getResponse = useCallback(
    (index: number, question: string): string => {
      const local = localResponses.get(index);
      if (local != null) return local;
      if (existingEntry?.questionResponses) {
        const persisted = existingEntry.questionResponses.find((qr) => qr.question === question);
        if (persisted) return persisted.response;
      }
      return '';
    },
    [localResponses, existingEntry]
  );

  const journal = (
    <View>
      {single ? null : <View
        style={{
          alignItems: 'flex-start',
          marginBottom: Spacing['7'],
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'baseline',
            flexWrap: 'wrap',
            gap: Spacing['2'],
          }}
        >
          <Text
            testID="reflection-heading"
            accessibilityRole="header"
            style={{
              fontFamily: FontFamily.display,
              fontSize: typography.headingFontSize,
              lineHeight: typography.headingLineHeight,
              color: colors.text,
              textAlign: 'left',
            }}
          >
            Reflection
          </Text>
        </View>
      </View>}

      {/* Questions */}
      {questions.map((question, index) => {
        const isExpanded = single || expandedIndex === index;
        const response = getResponse(index, question);
        const isAnswered = response.trim().length > 0;
        const signal = checkSignals.get(index);
        const checkMode = reflectionCheckMode({
          saveState: saveStatuses.get(index) ?? null,
          hadPersistedResponse: persistedResponses.get(index) === true,
          finishRevision: signal?.finishRevision ?? null,
          savedRevision: signal?.savedRevision ?? null,
        });

        return (
          <ReflectionQuestionCard
            key={`${devotionalId}:${dayNumber}:${question}`}
            index={index}
            question={question}
            isExpanded={isExpanded}
            isHeld={heldIndex === index}
            isAnswered={isAnswered}
            response={response}
            onTap={handleQuestionTap}
            isLastQuestion={index === questions.length - 1}
            onResponseChange={handleResponseChange}
            saveState={saveStatuses.get(index) ?? null}
            checkMode={checkMode}
            checkPlayKey={signal?.savedRevision ?? 0}
            onRetrySave={handleRetrySave}
            onInputRef={handleInputRef}
            onInputFocus={handleInputFocus}
            onInputBlur={handleInputBlur}
            onInputLayout={handleInputReady}
            colors={colors}
            isDark={isDark}
            typography={typography}
            editable={editable}
            reducedMotion={reducedMotion ?? false}
            single={single}
          />
        );
      })}

      {single ? null : <Animated.View
        entering={reducedMotion ? undefined : Arrive.soft(beat(1) + stagger(questions.length, Delay.sm))}
        style={{ marginTop: Spacing['5'], alignItems: 'flex-start' }}
      >
        <PressFade
          testID="reflection-journal-link"
          accessibilityRole="button"
          accessibilityLabel="Continue in Journal"
          onPress={() => {
            Touch.tap();
            onOpenFullJournal();
          }}
          style={{ alignSelf: 'flex-start' }}
        >
          <View
            testID="reflection-journal-link-target"
            style={{
              minHeight: Size.touch,
              justifyContent: 'center',
            }}
          >
            <Text
              style={{
                ...Type.line.medium.sm,
                color: colors.accent,
                textAlign: 'left',
              }}
            >
              Open in Journal
            </Text>
          </View>
        </PressFade>
      </Animated.View>}
    </View>
  );

  // Skips the entering animations of this mount only. A question opened
  // later still animates.
  return skipEntrance ? <LayoutAnimationConfig skipEntering>{journal}</LayoutAnimationConfig> : journal;
}

/**
 * Individual reflection question card with expand/collapse and inline TextInput.
 */
function ReflectionQuestionCard({
  index,
  question,
  isExpanded,
  isHeld,
  isAnswered,
  response,
  onTap,
  isLastQuestion,
  onResponseChange,
  saveState,
  checkMode,
  checkPlayKey,
  onRetrySave,
  onInputRef,
  onInputFocus,
  onInputBlur,
  onInputLayout,
  colors,
  isDark,
  typography,
  editable = true,
  reducedMotion = false,
  single = false,
}: {
  index: number;
  question: string;
  isExpanded: boolean;
  isHeld: boolean;
  isAnswered: boolean;
  response: string;
  onTap: (index: number) => void;
  isLastQuestion: boolean;
  onResponseChange: (index: number, question: string, text: string) => void;
  saveState: ReflectionSaveState | null;
  checkMode: ReturnType<typeof reflectionCheckMode>;
  checkPlayKey: number;
  onRetrySave: (index: number) => void;
  onInputRef: (index: number, input: TextInput | null) => void;
  onInputFocus: (index: number) => void;
  onInputBlur: (index: number) => void;
  onInputLayout: (index: number) => void;
  colors: any;
  isDark: boolean;
  typography: ReflectionTypography;
  editable?: boolean;
  reducedMotion?: boolean;
  single?: boolean;
}) {
  const inputRef = useCallback((input: TextInput | null) => onInputRef(index, input), [index, onInputRef]);
  const playedCheckRef = useRef(0);
  const [isFocused, setIsFocused] = useState(false);
  return (
    <Animated.View
      entering={reducedMotion ? undefined : Arrive.rise(stagger(index, Delay.md))}
      style={{ marginBottom: isExpanded ? Spacing['6'] : Spacing['4'] }}
    >
      {/* Question — tappable, unless it is the only one and always open */}
      {single ? (
        <Text
          testID={`reflection-question-text-${index}`}
          accessibilityRole="header"
          style={{
            fontFamily: FontFamily.display,
            fontSize: typography.headingFontSize * SINGLE_QUESTION_RATIO,
            lineHeight: Math.round(typography.headingFontSize * SINGLE_QUESTION_RATIO * 1.15),
            color: colors.text,
            marginBottom: Spacing['3'],
          }}
        >
          {question}
        </Text>
      ) : <PressFade
        onPress={() => onTap(index)}
        accessibilityRole="button"
        accessibilityLabel={`Reflection question ${index + 1}: ${question}`}
        accessibilityHint={isExpanded ? 'Tap to collapse' : 'Tap to write your thoughts'}
        accessibilityState={{ expanded: isExpanded }}
      >
        <View style={{ paddingVertical: Spacing['3'], paddingRight: Spacing[8] }}>
          {/* Question text */}
          <Text
            testID={`reflection-question-text-${index}`}
            textBreakStrategy="highQuality"
            lineBreakStrategyIOS="standard"
            style={{
              // Leave room for native line rounding without constraining prompt height.
              paddingBottom: Spacing['0.5'],
              fontFamily: FontFamily.body,
              fontSize: typography.questionFontSize,
              color: colors.text,
              lineHeight: typography.questionLineHeight,
            }}
          >
            {question}
          </Text>

          {/* Expand affordance — matches journal.tsx's Go Deeper prompts */}
          <View style={{ position: 'absolute', top: Spacing['3'] + 3, right: 8 }}>
            {isExpanded ? (
              <CaretUpIcon size={IconSize.sm} color={colors.textSubtle} weight={IconWeight.base} />
            ) : (
              <CaretDownIcon size={IconSize.sm} color={colors.textSubtle} weight={IconWeight.base} />
            )}
          </View>
        </View>
      </PressFade>}

      {/* Expanded: TextInput area. A held prior field stays mounted until Next is ready. */}
      {(isExpanded || isHeld) && (
        <Animated.View
          entering={reducedMotion || isHeld ? undefined : Arrive.rise()}
          style={isExpanded ? {
            marginTop: Spacing['3'],
            paddingHorizontal: 0,
          } : {
            position: 'absolute',
            width: 1,
            height: 1,
            opacity: 0,
            overflow: 'hidden',
          }}
          importantForAccessibility={isExpanded ? 'yes' : 'no-hide-descendants'}
          accessibilityElementsHidden={!isExpanded}
        >
          <View
            testID={`reflection-input-${index}`}
            style={{
              backgroundColor: isFocused ? colors.inputBackgroundFocused : colors.inputBackground,
              borderRadius: Corner.field,
              borderWidth: Stroke.hair,
              borderColor: isFocused ? (colors.borderFocused ?? colors.accent) : colors.border,
              paddingVertical: Spacing['3'],
              paddingHorizontal: Spacing['4'],
            }}
          >
            <WritingField
              ref={inputRef}
              value={response}
              editable={editable}
              onLayout={() => onInputLayout(index)}
              onFocus={() => {
                setIsFocused(true);
                onInputFocus(index);
              }}
              onBlur={() => {
                setIsFocused(false);
                onInputBlur(index);
              }}
              onChangeText={(text) => onResponseChange(index, question, text)}
              placeholder={editable ? (single ? 'Think about it, or write a line' : 'Write a line') : 'Write with Premium'}
              multiline
              submitBehavior="newline"
              blurOnSubmit={false}
              accessibilityLabel={`Your response to: ${question}`}
              accessibilityHint={editable ? 'Write your reflection. Save status appears below.' : 'Unlock Premium to write reflections.'}
              style={{
                minHeight: 80,
                fontFamily: FontFamily.body,
                fontSize: typography.responseFontSize,
                color: colors.text,
                lineHeight: typography.responseLineHeight,
                padding: 0,
              }}
            />
          </View>

          {isExpanded && editable ? (
            <View
              style={{
                marginTop: Spacing['2'],
                minHeight: Size.touch,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: Spacing['2'],
              }}
            >
              {saveState === 'error' ? (
                <PressFade
                  onPress={() => onRetrySave(index)}
                  accessibilityRole="button"
                  accessibilityLabel="Not saved. Try again"
                  accessibilityLiveRegion="assertive"
                  style={{
                    minHeight: Size.touch,
                    flexShrink: 1,
                    justifyContent: 'center',
                    paddingHorizontal: Spacing['2'],
                  }}
                >
                  <Text
                    testID={`reflection-save-status-${index}`}
                    style={{
                      ...Type.line.text.xs,
                      color: colors.error,
                      textAlign: 'left',
                    }}
                  >
                    Not saved. Try again
                  </Text>
                </PressFade>
              ) : (
                <View
                  testID={`reflection-save-slot-${index}`}
                  style={{
                    minHeight: 20,
                    flexShrink: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: Spacing[2],
                  }}
                >
                  {checkMode !== 'hidden' ? <DrawnCheck
                    visible
                    playKey={checkMode === 'draw' ? checkPlayKey : 0}
                    playedKeyRef={playedCheckRef}
                    color={colors.accent}
                    testID={`reflection-save-check-${index}-${checkMode === 'draw' ? 'draw' : 'static'}`}
                  /> : null}
                  {saveState ? (
                    <Text
                      testID={`reflection-save-status-${index}`}
                      accessibilityLiveRegion="polite"
                      style={{
                        ...Type.line.text.xs,
                        color: colors.textMuted,
                        textAlign: 'left',
                      }}
                    >
                      {saveState === 'saving' ? 'Saving...' : 'Saved'}
                    </Text>
                  ) : null}
                </View>
              )}
              {single ? null : <PressFade
                testID={isLastQuestion ? `reflection-done-question-${index}` : `reflection-next-question-${index}`}
                accessibilityRole="button"
                accessibilityLabel={isLastQuestion ? 'Done' : 'Next question'}
                onPress={() => onTap(isLastQuestion ? index : index + 1)}
                style={{
                  minHeight: Size.touch,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: Spacing['1'],
                  paddingHorizontal: Spacing['2'],
                }}
              >
                <Text
                  style={{
                    ...Type.line.medium.xs,
                    color: colors.accent,
                  }}
                >
                  {isLastQuestion ? 'Done' : 'Next'}
                </Text>
                {isLastQuestion ? null : (
                  <ArrowRightIcon size={IconSize.xs} color={colors.accent} weight={IconWeight.base} />
                )}
              </PressFade>}
            </View>
          ) : null}
        </Animated.View>
      )}

      {/* Collapsed: Show response preview if answered — tap to re-open editing */}
      {!isExpanded && isAnswered && (
        <PressFade
          onPress={() => onTap(index)}
          accessibilityRole="button"
          accessibilityLabel={`Edit your response to question ${index + 1}`}
          accessibilityHint="Tap to edit your response"
        >
          <Animated.View
            entering={reducedMotion ? undefined : Arrive.soft()}
            style={{
              marginLeft: Spacing[12],
              marginTop: Spacing['1.5'],
              paddingRight: Spacing['4'],
            }}
          >
            <Text
              style={{
                fontFamily: FontFamily.body,
                fontSize: typography.previewFontSize,
                color: colors.textMuted,
                lineHeight: typography.previewLineHeight,
              }}
              numberOfLines={2}
            >
              {response}
            </Text>
          </Animated.View>
        </PressFade>
      )}
    </Animated.View>
  );
}
