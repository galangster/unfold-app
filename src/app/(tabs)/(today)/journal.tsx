import { Arrive } from '@/lib/arrive';
import { CloseButton } from '@/components/ui/CloseButton';
import { AnimatedText } from '@/components/ui/AnimatedText';
import { PressFade } from '@/components/ui/PressFade';
import { WritingField } from '@/components/ui/WritingField';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { logger } from '@/lib/logger';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import {
  AppState,
  View,
  TextInput,
  Keyboard,
  AccessibilityInfo,
  StyleSheet,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useRouter, useLocalSearchParams, useNavigation, useSegments } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withDelay,
  interpolateColor,
} from 'react-native-reanimated';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import {
  CheckIcon,
  SparkleIcon,
  LockIcon,
  CheckCircleIcon,
  CaretDownIcon,
  CaretRightIcon,
  PlusIcon,
} from '@/components/icons';
import { Tracking } from '@/constants/fonts';
import { Type } from '@/constants/typography';
import { Radius } from '@/constants/radius';
import { Spacing, IconSize, PressOpacity, KEYBOARD_CLEARANCE, IconWeight, Size, Stroke, Page, Reach } from '@/constants/spacing';
import { Delay, Spring, stagger, Move } from '@/constants/animations';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useKeyboardFoldedPanes } from '@/hooks/useKeyboardFoldedPanes';
import { adaptiveFrameStyle, PRIMARY_SAFE_AREA_EDGES, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { FacingPanes } from '@/components/ui/FacingPanes';
import { JournalGate, useHasOpened } from '@/components/journal/JournalGate';
import { JournalSourcePage } from '@/components/journal/JournalSourcePage';
import { CrisisResourcesCard } from '@/components/journal/CrisisResourcesCard';
import { useCrisisMentions } from '@/hooks/useCrisisMentions';
import { namesCrisis } from '@/lib/crisis-words';
import { useTheme } from '@/lib/theme';
import { flushUnfoldStorePersist, useUnfoldStore, JournalMode, SoapResponses } from '@/lib/store';
import { followSetupReading } from '@/lib/followed-reading';
import { isLockedNow } from '@/lib/journal-lock';
import { isOnline } from '@/lib/network-error-handler';
import { buildGoDeeperRequest } from '@/lib/go-deeper-prompt';
import { copySeed } from '@/lib/copy-variation';
import { PremiumFeatureSheet } from '@/components/PremiumFeatureSheet';
import { PRIMARY_BACKEND_URL, getAuthHeaders } from '@/lib/api-config';
import { authenticatedFetch } from '@/lib/device-credential';
import { checkRateLimit, incrementRateLimit } from '@/lib/rate-limit';
import { Button } from '@/components/ui/Button';
import { VoiceInputBar } from '@/components/VoiceInputBar';
import { alpha } from '@/components/ui';
import { buildFreeWritePlaceholder } from '@/lib/journal-freewrite-placeholder';
import {
  EMPTY_SOAP_RESPONSES,
  SOAP_FIELDS,
  SOAP_NAMES,
  buildInitialQuestionResponses,
  diffSoapWrites,
  normalizeSoapResponses,
  resolveInitialJournalMode,
  resolveJournalCloseAction,
} from '@/lib/journal-entry-state';
import { rebaseJournalDraft } from '@/lib/journal-entry-merge';
import { captureSyncSession, isSyncSessionCurrent } from '@/lib/sync-session-fence';
import { dropJournalDraft, hasJournalDrafts, keepJournalDraft, type JournalDraftField } from '@/lib/writing-drafts';
import { useCreationGate } from '@/hooks/useCreationGate';
import {
  createAutosaveController,
  shouldFlushAutosaveOnAppState,
  type AutosaveController,
} from '@/lib/autosave-controller';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { ExclusiveOfferSheet } from '@/components/ExclusiveOfferSheet';
import { PressScale } from '@/components/ui/PressScale';
import { getReflectionTypography } from '@/lib/reflection-typography';
import { resolveStackRoute, type TabGroup } from '@/lib/tab-stack-routes';
import { SONNET_REQUEST_MODEL } from '@/lib/ai-model';
import { SegmentTabs } from '@/components/ui/SegmentTabs';
import { Touch } from '@/lib/haptics';
import { Tint } from '@/constants/tint';
import { Hush, useStillness } from '@/components/journal/Hush';
import { useHiddenTabBar } from '@/hooks/useHiddenTabBar';
import { PageLight } from '@/components/light/PageLight';
import { Unveil } from '@/components/light/Unveil';

const SOAP_SECTIONS: { key: keyof SoapResponses; letter: string; label: string; placeholder: string }[] = [
  {
    key: 'scripture',
    letter: 'S',
    label: SOAP_NAMES.scripture,
    placeholder: 'A verse that stood out',
  },
  {
    key: 'observation',
    letter: 'O',
    label: SOAP_NAMES.observation,
    placeholder: 'What does it say?',
  },
  {
    key: 'application',
    letter: 'A',
    label: SOAP_NAMES.application,
    placeholder: 'What does it change?',
  },
  {
    key: 'prayer',
    letter: 'P',
    label: SOAP_NAMES.prayer,
    placeholder: 'Pray it back',
  },
];

/** Animated prayer circle — fills with accent color + checkmark when answered */
function AnimatedPrayerCircle({ isAnswered, accentColor, hintColor, checkColor }: {
  isAnswered: boolean;
  accentColor: string;
  hintColor: string;
  checkColor: string;
}) {
  const { reducedMotion } = useAccessibleAnimation();
  const fillProgress = useSharedValue(isAnswered ? 1 : 0);
  const checkScale = useSharedValue(isAnswered ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      fillProgress.value = isAnswered ? 1 : 0;
      checkScale.value = isAnswered ? 1 : 0;
      return;
    }
    if (isAnswered) {
      fillProgress.value = withTiming(1, Move.settle);
      checkScale.value = withDelay(Delay.sm, withSpring(1, Spring.press));
    } else {
      fillProgress.value = withTiming(0, Move.arrive);
      checkScale.value = withTiming(0, Move.leave);
    }
  }, [isAnswered, reducedMotion, fillProgress, checkScale]);

  const circleStyle = useAnimatedStyle(() => ({
    width: 20,
    height: 20,
    borderRadius: Radius.full,
    borderWidth: fillProgress.value > 0.5 ? 0 : Stroke.strong,
    borderColor: hintColor,
    backgroundColor: interpolateColor(fillProgress.value, [0, 1], ['transparent', accentColor]),
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  }));

  const checkStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkScale.value }],
    opacity: checkScale.value,
  }));

  return (
    <Animated.View style={circleStyle}>
      <Animated.View style={checkStyle}>
        <CheckIcon size={IconSize.xs} color={checkColor} weight={IconWeight.small} />
      </Animated.View>
    </Animated.View>
  );
}

const MODE_TABS = [
  { id: 'freewrite', label: 'Free write' },
  { id: 'soap', label: 'SOAP' },
] as const satisfies readonly { id: JournalMode; label: string }[];

/** The page to write a day on. Wherever it is opened, it stands behind the journal's lock. */
export default function JournalScreen(props: { hostTab?: TabGroup } = {}) {
  return (
    <JournalGate withBack>
      <WritingPage {...props} />
    </JournalGate>
  );
}

function WritingPage({ hostTab }: { hostTab?: TabGroup }) {
  const hasOpened = useHasOpened();
  const router = useRouter();
  const guardedBack = useGuardedBack();
  const segments = useSegments();
  const navigation = useNavigation();
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const adaptiveLayout = useAdaptiveLayout();
  const clusterFrameStyle = adaptiveFrameStyle(adaptiveLayout.clusterMaxWidth);
  const readableFrameStyle = adaptiveFrameStyle(adaptiveLayout.readableMaxWidth);
  const params = useLocalSearchParams<{ devotionalId: string; dayNumber: string; focusQuestion?: string }>();

  const devotionals = useUnfoldStore((s) => s.devotionals);
  const devotionalId = followSetupReading(params.devotionalId ?? '', devotionals);
  const dayNumber = parseInt(params.dayNumber ?? '1', 10);
  const focusQuestionIndex = params.focusQuestion != null ? parseInt(params.focusQuestion, 10) : null;

  const user = useUnfoldStore((s) => s.user);
  const fontSize = user?.fontSize ?? 'medium';
  const typography = getReflectionTypography(fontSize);
  const getJournalEntry = useUnfoldStore((s) => s.getJournalEntry);
  const addJournalEntry = useUnfoldStore((s) => s.addJournalEntry);
  const updateJournalEntry = useUnfoldStore((s) => s.updateJournalEntry);
  const updateJournalMode = useUnfoldStore((s) => s.updateJournalMode);
  const updateSoapResponse = useUnfoldStore((s) => s.updateSoapResponse);
  const addPrayerRequest = useUnfoldStore((s) => s.addPrayerRequest);
  const togglePrayerAnswered = useUnfoldStore((s) => s.togglePrayerAnswered);
  const updateQuestionResponse = useUnfoldStore((s) => s.updateQuestionResponse);
  const setDeeperQuestions = useUnfoldStore((s) => s.setDeeperQuestions);
  const setResumeContext = useUnfoldStore((s) => s.setResumeContext);
  const activeDevotionalId = useUnfoldStore((s) => s.currentDevotionalId);
  const premiumPolicy = usePremiumAccessPolicy();
  const isPremium = premiumPolicy === 'granted';
  const { gate, showExclusiveOffer, dismissOffer, handleOfferVerifiedExit } = useCreationGate();
  // Words come before the subscription check: until it answers, everything the
  // reader writes is taken. Only a known "no" stops writing.
  // "Erase everything" ends the session. A page still open then saves nothing more.
  const [syncSession] = useState(captureSyncSession);
  const mayWrite = useCallback(
    () => isSyncSessionCurrent(syncSession) && (premiumPolicy === 'unknown' || gate()),
    [syncSession, premiumPolicy, gate],
  );
  // Subscribe to journalEntries for reactive updates (prayer toggles, etc.)
  const journalEntries = useUnfoldStore((s) => s.journalEntries);

  // Derive existingEntry from reactive journalEntries (not the stable getJournalEntry function)
  // so that prayer toggles and other updates trigger re-renders
  const existingEntry = useMemo(
    () => journalEntries.find((e) => e.devotionalId === devotionalId && e.dayNumber === dayNumber),
    [journalEntries, devotionalId, dayNumber],
  );

  // Get devotional context — MUST stay above the useState lazy initializers
  // below; they read currentDay during the first render (was a TDZ
  // use-before-declaration that silently produced undefined on Hermes).
  const currentDevotional = devotionals.find((d) => d.id === devotionalId);
  const currentDay = currentDevotional?.days.find((d) => d.dayNumber === dayNumber);

  const [content, setContent] = useState(existingEntry?.content ?? '');
  const [hasChanges, setHasChanges] = useState(false);
  const [saved, setSaved] = useState(false);
  const savedEntryIdRef = useRef<string | null>(existingEntry?.id ?? null);
  const isMountedRef = useRef(true);

  // Journal mode
  // Initialize mode from existing entry, or auto-suggest based on study method
  // A reader who tapped a question sees that question, and questions live on the free page.
  const [activeMode, setActiveMode] = useState<JournalMode>(() =>
    focusQuestionIndex != null && currentDay?.reflectionQuestions?.length
      ? 'freewrite'
      : resolveInitialJournalMode(existingEntry, currentDay)
  );

  // SOAP state. Read the persisted object through normalizeSoapResponses: an
  // entry restored by sync can carry `{}` (NULL column) or a partial object,
  // and the SOAP UI indexes the four fields unguarded.
  const [soapValues, setSoapValues] = useState<SoapResponses>(
    () => normalizeSoapResponses(existingEntry?.soapResponses) ?? EMPTY_SOAP_RESPONSES
  );
  const [expandedSoapSection, setExpandedSoapSection] = useState<keyof SoapResponses | null>(
    () => (normalizeSoapResponses(existingEntry?.soapResponses) ? null : 'scripture')
  );
  const soapInputRefs = useRef<Map<string, TextInput | null>>(new Map());
  const soapValuesRef = useRef(soapValues);
  soapValuesRef.current = soapValues;
  const hasPendingSoapRef = useRef(false);
  const hasPendingPageRef = useRef(false);
  const flushSoapSavesRef = useRef<() => void>(() => {});
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Shared debounced autosave (800 ms debounce / 2 s max-wait) — one controller
  // per writing surface, both flushed on background/unmount so a force-quit
  // never loses more than the debounce window.
  const freewriteSaveRef = useRef<() => void>(() => {});
  const freewriteAutosaveRef = useRef<AutosaveController | null>(null);
  if (!freewriteAutosaveRef.current) {
    freewriteAutosaveRef.current = createAutosaveController({
      save: () => freewriteSaveRef.current(),
    });
  }
  const soapAutosaveRef = useRef<AutosaveController | null>(null);
  if (!soapAutosaveRef.current) {
    soapAutosaveRef.current = createAutosaveController({
      save: () => flushSoapSavesRef.current(),
    });
  }

  // Resync local state when the store entry changes (MMKV hydration, sync pull)
  // but only if no local edits are pending. This prevents the "disappear then reappear"
  // issue where local state gets stale while the store has the correct data.
  useEffect(() => {
    if (!existingEntry || hasChanges || hasPendingSoapRef.current) return;
    // Resync content if store has newer data
    if (existingEntry.content && existingEntry.content !== content) {
      setContent(existingEntry.content);
    }
    // Resync SOAP values (normalised: a pulled entry may hold `{}` or a partial object)
    const storeVals = normalizeSoapResponses(existingEntry.soapResponses);
    if (storeVals) {
      const localVals = soapValuesRef.current;
      const hasStoreDiff = (['scripture', 'observation', 'application', 'prayer'] as const).some(
        (k) => (storeVals[k] ?? '') !== (localVals[k] ?? '')
      );
      if (hasStoreDiff) {
        setSoapValues(storeVals);
      }
    }
    // Resync deeper prompts
    if (existingEntry.deeperQuestions?.length && !deeperPrompts.length) {
      setDeeperPrompts(existingEntry.deeperQuestions);
    }
    // Resync saved entry ID ref
    if (existingEntry.id && !savedEntryIdRef.current) {
      savedEntryIdRef.current = existingEntry.id;
    }
  }, [existingEntry]);

  // A sync pull can change this day's entry while the editor is open: a merge
  // can move it to its canonical id, or fold another device's writing in under
  // the same id. Every save addresses savedEntryIdRef and writes the editor's
  // own copy. So the ref follows the store's entry for the day as soon as the
  // store changes, before any pending autosave, and whatever the pull brought
  // in is rebased into the editor's copy. An editor that opened before the day
  // had an entry follows the first one that arrives, and its pending draft is
  // rebased onto it as onto an empty entry: the save that follows would
  // otherwise find that entry and drop the draft.
  useEffect(() => useUnfoldStore.subscribe((state, previous) => {
    const letGo = () => {
      freewriteAutosaveRef.current?.cancel();
      soapAutosaveRef.current?.cancel();
      newPrayerTextRef.current = '';
    };
    if (!isSyncSessionCurrent(syncSession)) {
      savedEntryIdRef.current = null;
      letGo();
      return;
    }
    const followedId = savedEntryIdRef.current;
    const live = state.journalEntries.find((e) => e.devotionalId === devotionalId && e.dayNumber === dayNumber);
    if (!live) {
      // The series was deleted. Words still waiting for a save, and what is typed
      // from here, get a page of their own. A deletion made here took them already.
      const hadSeries = (from: typeof state) => from.devotionals.some((d) => d.id === devotionalId);
      const seriesWent = hadSeries(previous) && !hadSeries(state);
      if (!seriesWent && !previous.journalEntries.some((e) => e.id === followedId)) return;
      savedEntryIdRef.current = null;
      if (!hasJournalDrafts(devotionalId, dayNumber)) letGo();
      return;
    }
    if (live.id !== followedId) savedEntryIdRef.current = live.id;
    const before = followedId
      ? previous.journalEntries.find((e) => e.id === followedId)
      : { ...live, content: '', soapResponses: undefined, questionResponses: [] };
    if (!before || before === live) return;
    // Answers save on every keystroke, so the editor's answers hold nothing the
    // store lacks. They take each answer the store changed, edits or not.
    const answersBefore = new Map((before.questionResponses ?? []).map((qr) => [qr.question, qr.response]));
    const changedAnswers = (live.questionResponses ?? [])
      .filter((qr) => qr.response !== (answersBefore.get(qr.question) ?? ''));
    if (changedAnswers.length > 0) {
      setQuestionResponses((current) => {
        const next = new Map(current);
        for (const qr of changedAnswers) {
          const base = answersBefore.get(qr.question) ?? '';
          next.set(qr.question, rebaseJournalDraft(base, qr.response, current.get(qr.question) ?? base));
        }
        return next;
      });
    }
    // Unsaved edits were made over the entry as it stood before the pull, and
    // the pull can bring in text merged from another device. The pending save
    // would replace that text, so the draft is rebased onto the merged entry.
    // With no edits pending, the resync effect loads the merged entry.
    if (!hasChangesRef.current) return;
    const content = rebaseJournalDraft(before.content ?? '', live.content ?? '', contentRef.current);
    if (content !== contentRef.current) {
      contentRef.current = content;
      setContent(content);
    }
    const beforeSoap = normalizeSoapResponses(before.soapResponses) ?? EMPTY_SOAP_RESPONSES;
    const liveSoap = normalizeSoapResponses(live.soapResponses) ?? EMPTY_SOAP_RESPONSES;
    const soap = { ...soapValuesRef.current };
    for (const field of SOAP_FIELDS) {
      soap[field] = rebaseJournalDraft(beforeSoap[field] ?? '', liveSoap[field] ?? '', soap[field] ?? '');
    }
    if (SOAP_FIELDS.some((field) => soap[field] !== soapValuesRef.current[field])) {
      soapValuesRef.current = soap;
      setSoapValues(soap);
    }
  }), [devotionalId, dayNumber]);

  // Prayer state
  const [newPrayerText, setNewPrayerText] = useState('');
  // Mirrors the draft so background/unmount flushes read the latest text
  // instead of a stale closure — the same rule the freewrite/SOAP saves follow.
  const newPrayerTextRef = useRef('');
  const flushPrayerDraftRef = useRef<() => void>(() => {});
  const [showPrayerInput, setShowPrayerInput] = useState(false);
  // While it listens, the voice bar holds the only ways to keep or drop the words.
  const [prayerListening, setPrayerListening] = useState(false);
  const prayerInputRef = useRef<TextInput>(null);

  // Every keystroke is kept outside the autosave's pause, so a crash in the
  // middle of a sentence cannot take it. A save lets its field go.
  const keepDraft = useCallback((field: JournalDraftField, base: string, text: string) => {
    if (!isSyncSessionCurrent(syncSession)) return;
    keepJournalDraft({ devotionalId, dayNumber, field, base, text });
  }, [devotionalId, dayNumber, syncSession]);
  const dropDraft = useCallback((field: JournalDraftField) => {
    dropJournalDraft({ devotionalId, dayNumber, field });
  }, [devotionalId, dayNumber]);

  const handlePrayerTextChange = useCallback((text: string) => {
    newPrayerTextRef.current = text;
    setNewPrayerText(text);
    if (text.trim()) keepDraft('prayer', '', text);
    else dropDraft('prayer');
  }, [keepDraft, dropDraft]);

  const handlePrayerHeard = useCallback((text: string) => {
    setPrayerListening(false);
    handlePrayerTextChange(text);
  }, [handlePrayerTextChange]);
  const handlePrayerListeningEnd = useCallback(() => setPrayerListening(false), []);

  // Go Deeper state — restore from persisted entry if available
  const [deeperPrompts, setDeeperPrompts] = useState<string[]>(
    () => existingEntry?.deeperQuestions ?? []
  );
  const [loadingDeeper, setLoadingDeeper] = useState(false);
  const [deeperError, setDeeperError] = useState(false);

  const [showPremiumSheet, setShowPremiumSheet] = useState(false);

  // Expandable question response state. Local answers are keyed by QUESTION
  // TEXT — the store's key — never by index: the rendered list is either the
  // day's reflection questions (focusQuestion flow) or the AI prompts, and an
  // index into one is meaningless in the other.
  // The open one is held by its words: a sync or "Ask me more" can move its row.
  const [openQuestion, setOpenQuestion] = useState<string | null>(null);
  const [questionResponses, setQuestionResponses] = useState<Map<string, string>>(() =>
    buildInitialQuestionResponses(existingEntry)
  );
  const questionInputRefs = useRef<Map<string, TextInput | null>>(new Map());
  // When the page follows the setup reading to day one, another device may have
  // answered there already. Answers save on every keystroke, so the entry has all of them.
  const answersOfRef = useRef(devotionalId);
  useEffect(() => {
    if (answersOfRef.current === devotionalId) return;
    answersOfRef.current = devotionalId;
    setQuestionResponses(buildInitialQuestionResponses(existingEntry));
  }, [devotionalId, existingEntry]);

  const inputRef = useRef<TextInput>(null);
  const { writing, wrote } = useStillness();
  useHiddenTabBar();
  const scrollViewRef = useRef<any>(null);

  // Track refs for unmount save
  const contentRef = useRef(content);
  contentRef.current = content;
  const hasChangesRef = useRef(hasChanges);
  hasChangesRef.current = hasChanges;

  // Handle focusQuestion param from the hub / reader: expand that reflection
  // question (allQuestions renders the reflection list in this flow).
  const focused = focusQuestionIndex != null ? currentDay?.reflectionQuestions?.[focusQuestionIndex] : undefined;
  // By its words: a sync hands over the same questions as a new list, and must not reopen this one.
  useEffect(() => {
    if (focused && hasOpened) {
      setOpenQuestion(focused);
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      focusTimerRef.current = setTimeout(() => {
        if (!isMountedRef.current || isLockedNow()) return;
        const ref = questionInputRefs.current.get(focused);
        if (ref) {
          ref.focus();
        }
      }, 600);
    }
  }, [focused, hasOpened]);

  useEffect(() => {
    // Today's resume card opens the series this pointer names, so only the
    // current series may leave one. A reflection on a paused series from the
    // library must not switch the active series (reading.tsx has the same rule).
    if (!devotionalId || Number.isNaN(dayNumber) || devotionalId !== activeDevotionalId) return;
    // A page left open in another tab that only followed its reading to day one
    // is nothing the reader just did, so Today gets no card for it.
    if (devotionalId !== params.devotionalId) return;

    setResumeContext({
      route: 'journal',
      devotionalId,
      dayNumber,
      devotionalTitle: currentDevotional?.title,
      dayTitle: currentDay?.title,
      // NOTE: Do NOT set touchedAt here. touchedAt is only used by reveal.tsx
      // to trigger the auto-navigate effect in home index.tsx. Setting it here
      // causes the home screen to auto-push to reading while the user is in
      // the journal, stealing focus when the Journal tab closes.
    });
  }, [devotionalId, params.devotionalId, dayNumber, activeDevotionalId, currentDevotional?.title, currentDay?.title, setResumeContext]);

  useEffect(() => {
    if (hasOpened && focusQuestionIndex == null && activeMode === 'freewrite') {
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      focusTimerRef.current = setTimeout(() => {
        if (isMountedRef.current && !isLockedNow()) inputRef.current?.focus();
      }, 300);
    }
  }, [focusQuestionIndex, activeMode, hasOpened]);

  // Ensure an entry exists (for SOAP/prayer saves). addJournalEntry returns
  // the day's entry id — the existing one when the day already has an entry.
  const ensureEntry = useCallback((): string | null => {
    if (savedEntryIdRef.current) return savedEntryIdRef.current;

    const id = addJournalEntry({ devotionalId, dayNumber, content: '', journalMode: activeMode });
    savedEntryIdRef.current = id;
    return id;
  }, [devotionalId, dayNumber, addJournalEntry, activeMode]);

  const saveEntry = useCallback((text: string) => {
    if (savedEntryIdRef.current) {
      // Always persist to the existing entry — including empty text (user deleted content)
      updateJournalEntry(savedEntryIdRef.current, text);
    } else if (text.trim()) {
      // Only create a brand-new entry if there's actual content
      savedEntryIdRef.current = addJournalEntry({
        devotionalId,
        dayNumber,
        content: text,
        journalMode: activeMode,
      });
    }
  }, [devotionalId, dayNumber, addJournalEntry, updateJournalEntry, activeMode]);

  // Debounced freewrite save — invoked by the shared autosave controller.
  // Reads refs (not closures) so background/unmount flushes never save stale text.
  const performFreewriteSave = useCallback(() => {
    saveEntry(contentRef.current);
    dropDraft('content');
    hasPendingPageRef.current = false;
    // The other layout can still have words waiting for their own save.
    hasChangesRef.current = hasPendingSoapRef.current;
    if (!isMountedRef.current) return;
    setHasChanges(hasChangesRef.current);
    setSaved(true);
  }, [saveEntry, dropDraft]);
  freewriteSaveRef.current = performFreewriteSave;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      // Flush (never cancel) pending edits on unmount so nothing is lost.
      // Controllers no-op when idle. isMountedRef is cleared first so the
      // save callbacks skip setState on the unmounted screen.
      isMountedRef.current = false;
      soapAutosaveRef.current?.flush();
      freewriteAutosaveRef.current?.flush();
      flushPrayerDraftRef.current();
    };
  }, []);

  // Flush pending autosaves the moment the app is backgrounded (or goes
  // inactive) so a force-quit inside the debounce window can't drop writing.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (!shouldFlushAutosaveOnAppState(nextState)) return;
      freewriteAutosaveRef.current?.flush();
      soapAutosaveRef.current?.flush();
      // The store registered its own persist flush at module load, so it ran
      // BEFORE this one; the writes just made above would otherwise sit in the
      // 1000 ms coalescing window (WR-23) and die with a force-kill.
      flushUnfoldStorePersist();
    });

    return () => subscription.remove();
  }, []);

  const handleTextChange = (text: string) => {
    if (!mayWrite()) return;
    wrote();
    contentRef.current = text;
    setContent(text);
    hasPendingPageRef.current = true;
    hasChangesRef.current = true;
    setHasChanges(true);
    keepDraft('content', getJournalEntry(devotionalId, dayNumber)?.content ?? '', text);
    freewriteAutosaveRef.current?.schedule();
  };

  const closeJournal = useCallback(() => {
    // Segments keep route groups (usePathname() reports '/entry' for the
    // Journal-tab mount, so a group-qualified pathname compare never matched).
    const action = resolveJournalCloseAction({
      segments,
      stackIndex: navigation.getState()?.index ?? 0,
    });
    if (action === 'replace-journal-hub') {
      router.replace('/(tabs)/(journal)');
      return;
    }
    // Mounted in two tabs — as (today)/journal and re-exported as
    // (journal)/entry — so a deep-link cold start falls back to whichever
    // tab root the reader is actually in.
    guardedBack();
  }, [segments, navigation, router, guardedBack]);

  const handleDone = () => {
    Touch.tap();
    // Both, whichever is showing: the reader can switch before a save is due.
    freewriteAutosaveRef.current?.flush();
    soapAutosaveRef.current?.flush();
    // A prayer still being spoken is added whole when the screen closes.
    if (!prayerListening) flushPrayerDraftRef.current();
    AccessibilityInfo.announceForAccessibility('Journal entry saved');
    closeJournal();
  };

  const handleSkip = () => {
    Touch.tap();
    closeJournal();
  };

  // Mode switching
  const handleModeSwitch = useCallback((mode: JournalMode) => {
    if (mode === activeMode) return;
    if (!mayWrite()) return;
    Touch.tap();
    setActiveMode(mode);
    Keyboard.dismiss();

    // With nothing written yet there is no entry. The first save makes it in
    // this mode, so looking at the other layout leaves no blank page behind.
    if (savedEntryIdRef.current) updateJournalMode(savedEntryIdRef.current, mode);

    if (mode === 'soap' && !expandedSoapSection) {
      setExpandedSoapSection('scripture');
    }
    if (mode === 'freewrite') {
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      focusTimerRef.current = setTimeout(() => {
        if (isMountedRef.current && !isLockedNow()) inputRef.current?.focus();
      }, 300);
    }
  }, [activeMode, updateJournalMode, expandedSoapSection, mayWrite]);

  // SOAP handlers
  const handleSoapChange = useCallback((field: keyof SoapResponses, text: string) => {
    if (!mayWrite()) return;
    // Sync the ref immediately (not at next render) so a background/unmount
    // flush inside the same tick persists this keystroke. flushSoapSaves reads
    // soapValuesRef, so ALL pending fields are persisted (FAP-UI-1 / COR-6).
    wrote();
    const next = { ...soapValuesRef.current, [field]: text };
    soapValuesRef.current = next;
    setSoapValues(next);
    hasPendingSoapRef.current = true;
    hasChangesRef.current = true;
    setHasChanges(true);
    const saved = normalizeSoapResponses(getJournalEntry(devotionalId, dayNumber)?.soapResponses);
    keepDraft(`soap:${field}`, saved?.[field] ?? '', text);
    soapAutosaveRef.current?.schedule();
  }, [mayWrite, wrote, keepDraft, getJournalEntry, devotionalId, dayNumber]);

  // Flush all pending SOAP values to the store immediately. Writes every
  // field that differs from the persisted entry — including cleared (empty)
  // fields — so deletions made inside the debounce window stick (COR-6).
  // Drives the same hasChanges/saved state as the free-write path so the
  // Saving/Saved band (and the section's "Auto-saved" caption) reflect the
  // actual flush, not a static label.
  const flushSoapSaves = useCallback(() => {
    if (!hasPendingSoapRef.current) return;
    const entryId = ensureEntry();
    if (entryId) {
      const persisted = getJournalEntry(devotionalId, dayNumber)?.soapResponses;
      for (const { field, value } of diffSoapWrites(soapValuesRef.current, persisted)) {
        updateSoapResponse(entryId, field, value);
      }
    }
    for (const field of SOAP_FIELDS) dropDraft(`soap:${field}`);
    hasPendingSoapRef.current = false;
    hasChangesRef.current = hasPendingPageRef.current;
    if (!isMountedRef.current) return;
    setHasChanges(hasChangesRef.current);
    setSaved(true);
  }, [ensureEntry, updateSoapResponse, getJournalEntry, devotionalId, dayNumber, dropDraft]);
  flushSoapSavesRef.current = flushSoapSaves;

  const handleSoapSectionTap = useCallback((field: keyof SoapResponses) => {
    Touch.tap();
    if (expandedSoapSection === field) {
      Keyboard.dismiss();
      setExpandedSoapSection(null);
    } else {
      setExpandedSoapSection(field);
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      focusTimerRef.current = setTimeout(() => {
        if (isMountedRef.current && !isLockedNow()) soapInputRefs.current.get(field)?.focus();
      }, 350);
    }
  }, [expandedSoapSection]);

  // Prayer handlers
  const handleAddPrayer = useCallback(() => {
    if (prayerListening || !newPrayerText.trim()) return;
    if (!mayWrite()) return;
    Touch.tap();

    const entryId = ensureEntry();
    if (entryId) {
      addPrayerRequest(entryId, newPrayerText.trim());
    }
    newPrayerTextRef.current = '';
    dropDraft('prayer');
    setNewPrayerText('');
    setShowPrayerInput(false);
  }, [newPrayerText, prayerListening, ensureEntry, addPrayerRequest, mayWrite, dropDraft]);

  // A prayer typed but not added is added on the way out. Leaving the app keeps
  // it in the field instead: its draft is already on disk, and the reader comes
  // back to an unfinished sentence, not to half a prayer in the list.
  //
  // Deliberately does NOT call gate(): the screen can be unmounting, where
  // surfacing a paywall/offer (gate's side effect) would be wrong.
  // The field only opens for a reader who may write, so its words are kept. A
  // prayer can be the first thing written in a day and makes the entry itself.
  const flushPendingPrayerDraft = useCallback(() => {
    const text = newPrayerTextRef.current.trim();
    if (!text || !isSyncSessionCurrent(syncSession)) return;
    const entryId = savedEntryIdRef.current ?? ensureEntry();
    if (!entryId) return;
    addPrayerRequest(entryId, text);
    newPrayerTextRef.current = '';
    dropDraft('prayer');
    if (!isMountedRef.current) return;
    setNewPrayerText('');
    setShowPrayerInput(false);
  }, [addPrayerRequest, ensureEntry, dropDraft, syncSession]);
  flushPrayerDraftRef.current = flushPendingPrayerDraft;

  const handleTogglePrayer = useCallback((prayerId: string) => {
    if (!mayWrite()) return;
    const entryId = savedEntryIdRef.current ?? ensureEntry();
    if (!entryId) return;
    // Find current prayer state to determine direction
    const prayer = existingEntry?.prayerRequests?.find((p) => p.id === prayerId);
    const willBeAnswered = !prayer?.isAnswered;
    if (willBeAnswered) {
      Touch.success();
    } else {
      Touch.tap();
    }
    togglePrayerAnswered(entryId, prayerId);
  }, [togglePrayerAnswered, ensureEntry, existingEntry, mayWrite]);

  // SOAP completion count
  const soapCompletedCount = useMemo(() => {
    return SOAP_SECTIONS.filter((s) => soapValues[s.key].trim().length > 0).length;
  }, [soapValues]);

  // Save a question response to the store
  const handleQuestionResponseChange = useCallback(
    (question: string, response: string) => {
      if (!mayWrite()) return;
      wrote();
      setQuestionResponses((prev) => {
        const next = new Map(prev);
        next.set(question, response);
        return next;
      });

      if (!savedEntryIdRef.current) {
        if (!content.trim()) {
          savedEntryIdRef.current = addJournalEntry({ devotionalId, dayNumber, content: '', journalMode: activeMode });
        } else {
          saveEntry(content);
        }
      }

      if (savedEntryIdRef.current) {
        updateQuestionResponse(savedEntryIdRef.current, question, response);
        setSaved(true);
      }
    },
    [content, devotionalId, dayNumber, addJournalEntry, saveEntry, updateQuestionResponse, activeMode, mayWrite, wrote]
  );

  const handleToggleQuestion = useCallback(
    (question: string) => {
      Touch.tap();
      if (openQuestion === question) {
        Keyboard.dismiss();
        setOpenQuestion(null);
      } else {
        setOpenQuestion(question);
        if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
        focusTimerRef.current = setTimeout(() => {
          if (!isMountedRef.current || isLockedNow()) return;
          const ref = questionInputRefs.current.get(question);
          if (ref) {
            ref.focus();
          }
        }, 300);
      }
    },
    [openQuestion]
  );

  // The questions on the page: the day's own when the hub or the reader opened
  // one of them, otherwise the AI prompts, and then what the other list answered.
  const reflectionQuestions = currentDay?.reflectionQuestions;
  const allQuestions = useMemo(() => {
    const asked = reflectionQuestions ?? [];
    // Whichever list leads, every answer the reader gave stays on the page.
    return [...new Set(focusQuestionIndex != null && asked.length > 0
      ? [...asked, ...deeperPrompts]
      : [...deeperPrompts, ...asked.filter((question) => questionResponses.has(question))])];
  }, [focusQuestionIndex, reflectionQuestions, deeperPrompts, questionResponses]);

  const getResponseForQuestion = useCallback(
    (question: string): string => {
      const local = questionResponses.get(question);
      if (local != null) return local;
      const persisted = existingEntry?.questionResponses?.find((qr) => qr.question === question);
      return persisted?.response ?? '';
    },
    [questionResponses, existingEntry]
  );

  /** The reader opened one of the day's questions, so the questions lead the page. */
  const answering = focusQuestionIndex != null && Boolean(reflectionQuestions?.length);
  // Stays once there were words: a bar that is listening must not leave with them.
  const hadPageWordsRef = useRef(false);
  if (content) hadPageWordsRef.current = true;
  const hasAnswer = allQuestions.some((question) => getResponseForQuestion(question).trim().length > 0);
  /** The next question without an answer, after the open one and then from the top. */
  const nextQuestion = useMemo(() => {
    const from = openQuestion === null ? 0 : allQuestions.indexOf(openQuestion) + 1;
    return [...allQuestions.slice(from), ...allQuestions.slice(0, from)]
      .find((question) => question !== openQuestion && !getResponseForQuestion(question).trim());
  }, [allQuestions, getResponseForQuestion, openQuestion]);

  const handleGoDeeper = async () => {
    if (loadingDeeper) return;
    if (!gate()) return;

    if (!isPremium) {
      Touch.warning();
      setShowPremiumSheet(true);
      return;
    }

    if (content.trim().length < 10) return;

    const online = await isOnline();
    if (!online) {
      setDeeperError(true);
      Touch.error();
      return;
    }

    // Rate limit check before network call
    try {
      const rateCheck = await checkRateLimit('go-deeper');
      if (!rateCheck.allowed) {
        logger.warn('[Go Deeper] Rate limit reached');
        setDeeperError(true);
        Touch.error();
        return;
      }
    } catch (rateLimitError) {
      // Fail open — don't block Go Deeper if rate limit storage fails
      logger.warn('[Go Deeper] Rate limit check failed, proceeding:', rateLimitError);
    }

    Touch.press();
    Keyboard.dismiss();
    setLoadingDeeper(true);
    setDeeperError(false);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 20000);

      // The request's three angles come from the bag, and the reader's recent
      // prompts go along so the model does not write them again.
      const { system: systemPrompt, userMessage } = buildGoDeeperRequest({
        devotionalTitle: currentDevotional?.title ?? 'Devotional',
        dayTitle: currentDay?.title ?? `Day ${dayNumber}`,
        scriptureReference: currentDay?.scriptureReference ?? 'N/A',
        entryText: content,
        journalEntries,
        seed: copySeed(),
      });

      const response = await authenticatedFetch(`${PRIMARY_BACKEND_URL}/api/generate/go-deeper`, {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          model: SONNET_REQUEST_MODEL,
          max_tokens: 400,
          temperature: 0.8,
          system: systemPrompt,
          messages: [{ role: 'user', content: userMessage }],
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        // The body is already logged (__DEV__ only); keeping it out of the
        // Error message keeps it out of Sentry's `exception.value`.
        logger.error('[Go Deeper] Backend error:', response.status, errBody);
        throw new Error(`Backend ${response.status}`);
      }

      const data = await response.json();
      logger.log('[Go Deeper] Backend response:', JSON.stringify(data).slice(0, 300));

      let parsed: string[];
      if (Array.isArray(data)) {
        parsed = data;
      } else {
        const text = data?.content?.[0]?.text ?? data?.text ?? (typeof data === 'string' ? data : null);
        if (!text) throw new Error('Empty response from backend');

        try {
          parsed = JSON.parse(text);
        } catch {
          const match = text.match(/\[[\s\S]*\]/);
          if (match) {
            try {
              parsed = JSON.parse(match[0]);
            } catch (innerErr) {
              if (__DEV__) logger.warn('[Go Deeper] Fallback JSON parse failed:', innerErr);
              throw new Error('Could not parse response (fallback failed)');
            }
          } else {
            throw new Error('Could not parse response');
          }
        }
      }

      if (Array.isArray(parsed) && parsed.length > 0) {
        await incrementRateLimit('go-deeper');
        if (!isSyncSessionCurrent(syncSession)) return;
        const prompts = parsed.slice(0, 3);
        setDeeperPrompts(prompts);

        // Persist to store so questions survive navigation
        if (!savedEntryIdRef.current) {
          savedEntryIdRef.current = addJournalEntry({ devotionalId, dayNumber, content: content || '', journalMode: activeMode });
        }
        if (savedEntryIdRef.current) {
          setDeeperQuestions(savedEntryIdRef.current, prompts);
        }

        Touch.success();
      } else {
        throw new Error('Invalid response format');
      }
    } catch (error) {
      logger.error('Go Deeper error:', error);
      setDeeperError(true);
      Touch.error();
    } finally {
      setLoadingDeeper(false);
    }
  };

  const showDeeperButton = activeMode === 'freewrite' && content.trim().length >= 10 && deeperPrompts.length === 0 && !deeperError;

  // Prayer requests from existing entry
  const prayerRequests = existingEntry?.prayerRequests ?? [];

  // Every field the reader writes in on this screen, checked for crisis words.
  const ownWords = useMemo(
    () => [
      content,
      ...questionResponses.values(),
      ...Object.values(soapValues),
      newPrayerText,
      ...(existingEntry?.prayerRequests ?? []).map((prayer) => prayer.text),
    ].join('\n'),
    [content, questionResponses, soapValues, newPrayerText, existingEntry?.prayerRequests],
  );
  const crisis = useCrisisMentions(ownWords);

  // The writing desk (DESIGN.md, Journal, write): writing from a day's reading
  // puts that day on a source page beside the draft, or above it in a tall
  // window. The draft keeps its place in the tree in every layout, so opening
  // or closing the device never remounts the fields or their autosave. In a
  // tall window the source folds away while the keyboard would leave the draft
  // too short to write in.
  const sourceDay = devotionalId ? currentDay : undefined;
  const { panes: deskPanes } = useKeyboardFoldedPanes(
    sourceDay ? resolveAdaptivePanes(adaptiveLayout, { stacked: true }) : null,
    { insetBottom: adaptiveLayout.insetBottom, reducedMotion },
  );

  // What this entry is about, and the way back to it. A quiet line, so the
  // question and the words lead the page.
  const sourceLink = currentDay ? (
    <PressFade
      onPress={() => {
        Touch.tap();
        router.push({
          pathname: resolveStackRoute(hostTab, 'reading'),
          params: {
            dayNumber: String(dayNumber),
            ...(devotionalId ? { devotionalId } : {}),
          },
        });
      }}
      style={jStyles.scriptureAnchor}
      accessibilityLabel={`Return to reading: ${currentDay.title}`}
      accessibilityRole="link"
    >
      <Text style={[jStyles.scriptureAnchorText, { color: colors.textMuted }]}>
        {[currentDay.title, currentDay.scriptureReference].filter(Boolean).join(' · ')}
      </Text>
      <CaretRightIcon size={IconSize.xs} color={colors.textMuted} weight={IconWeight.base} />
    </PressFade>
  ) : null;

  // The free page. When the reader came to answer a question, it waits under the questions without a title of its own.
  const freePage = (
    <>
      {answering ? null : (
        <Hush quiet={writing}>
          <Unveil text="What's stirring?" style={[jStyles.freewriteTitle, { color: colors.text }]} containerStyle={{ marginBottom: sourceLink ? 0 : Spacing['6'] }} />
          {sourceLink}
        </Hush>
      )}
                <Animated.View entering={reducedMotion ? undefined : Arrive.soft(Delay.sm)}>
                  <WritingField
                    maxFontSizeMultiplier={0}
                    ref={inputRef}
                    value={content}
                    onChangeText={handleTextChange}
                    placeholder={answering ? 'Anything else' : buildFreeWritePlaceholder({ reflectionQuestions: currentDay?.reflectionQuestions })}
                    multiline
                    accessibilityLabel="Journal entry"
                    style={[jStyles.freewriteInput, { color: colors.text, paddingBottom: Spacing[4], fontSize: typography.responseFontSize, lineHeight: typography.responseLineHeight }]}
                  />
                  {/* What can be done with the writing, in one row. A recording takes the whole row. */}
                  <View style={jStyles.writingActions}>
                    {/* Under the questions, an empty page has no button of its own: the open question has one. */}
                    {answering && !hadPageWordsRef.current ? null : <VoiceInputBar named keepsHeard value={content} onChangeText={handleTextChange} />}
                    {showDeeperButton && (
                      <Animated.View entering={reducedMotion ? undefined : Arrive.page()}>
                        <Button
                          variant="soft"
                          label="Ask me more"
                          loading={loadingDeeper}
                          loadingLabel="Reflecting…"
                          icon={isPremium ? <SparkleIcon /> : <LockIcon />}
                          onPress={handleGoDeeper}
                          haptic={false}
                          accessibilityLabel={isPremium ? 'Ask me more' : 'Go deeper, premium feature'}
                        />
                      </Animated.View>
                    )}
                  </View>
                </Animated.View>

                {/* Error state */}
                {deeperError && (
                  <Animated.View entering={reducedMotion ? undefined : Arrive.page()} style={jStyles.errorWrapper}>
                    <Button
                      variant="ghost"
                      haptic={false}
                      label="No questions loaded. Try again."
                      onPress={handleGoDeeper}
                    />
                  </Animated.View>
                )}

    </>
  );

  // One question at a time holds the page. The others wait as quiet lines.
  const questionPages = allQuestions.length > 0 ? (
    <Animated.View entering={reducedMotion ? undefined : Arrive.rise()} style={answering ? jStyles.questionsFirst : jStyles.questionsAfter}>
      {answering ? <Hush quiet={writing}>{sourceLink}</Hush> : null}
      {allQuestions.map((prompt, index) => {
        const isExpanded = openQuestion === prompt;
        const responseText = getResponseForQuestion(prompt);
        const isAnswered = responseText.trim().length > 0;

        return (
          <Animated.View
            key={prompt}
            entering={reducedMotion ? undefined : Arrive.rise(stagger(index, Delay.sm))}
            style={jStyles.questionItem}
          >
            <PressFade
              onPress={() => handleToggleQuestion(prompt)}
              accessibilityRole="button"
              accessibilityLabel={`Reflection prompt ${index + 1}: ${prompt}`}
              accessibilityValue={isAnswered && !isExpanded ? { text: responseText } : undefined}
              accessibilityState={{ expanded: isExpanded }}
              style={jStyles.questionRow}
            >
              <View style={jStyles.questionWords}>
                <Text style={[isExpanded ? jStyles.questionOpen : jStyles.questionText, { color: colors.text }]}>{prompt}</Text>
                {!isExpanded && isAnswered ? (
                  <Text style={[jStyles.questionPreviewText, { color: colors.textMuted }]} numberOfLines={2}>{responseText}</Text>
                ) : null}
              </View>
              {isExpanded ? null : isAnswered ? (
                <CheckCircleIcon size={IconSize.md} color={colors.accent} weight={IconWeight.on} />
              ) : (
                <CaretDownIcon size={IconSize.sm} color={colors.textSubtle} weight={IconWeight.base} />
              )}
            </PressFade>

            {isExpanded && (
              <Animated.View entering={reducedMotion ? undefined : Arrive.rise()}>
                <WritingField
                  maxFontSizeMultiplier={0}
                  ref={(ref) => {
                    questionInputRefs.current.set(prompt, ref);
                  }}
                  value={responseText}
                  onChangeText={(text) => handleQuestionResponseChange(prompt, text)}
                  placeholder="Write a line"
                  multiline
                  accessibilityLabel={`Response to prompt ${index + 1}`}
                  style={[jStyles.questionTextInput, { color: colors.text, fontSize: typography.responseFontSize, lineHeight: typography.responseLineHeight }]}
                />
                <View style={jStyles.writingActions}>
                  <VoiceInputBar named keepsHeard value={responseText} onChangeText={(text) => handleQuestionResponseChange(prompt, text)} />
                  {isAnswered && nextQuestion ? (
                    <Button variant="ghost" quiet haptic={false} label="Next question" onPress={() => handleToggleQuestion(nextQuestion)} />
                  ) : null}
                </View>
              </Animated.View>
            )}
          </Animated.View>
        );
      })}
    </Animated.View>
  ) : null;

  return (
    <PressFade accessible={false} activeOpacity={PressOpacity.none} surface style={[jStyles.flex1, { backgroundColor: colors.background }]} onPress={Keyboard.dismiss}>
      <PageLight strength={writing ? 0.45 : 1} rises />
      <SafeAreaView style={jStyles.flex1} edges={PRIMARY_SAFE_AREA_EDGES}>
        {/* The draft is always the second pane: an unpaired window stacks it
            alone, so it keeps one tree position in every layout. */}
        <FacingPanes
          panes={deskPanes}
          unpaired="stack"
          testID="journal-desk"
          first={sourceDay && deskPanes ? (
            <JournalSourcePage day={sourceDay} bottomInset={adaptiveLayout.insetBottom} />
          ) : null}
          second={
            <>
          {/* Header */}
          <View style={clusterFrameStyle}>
          <View style={jStyles.headerRow}>
            <CloseButton
              on="page"
              onPress={handleSkip}
              accessibilityLabel="Close journal"
            />

            {/* In the header, so the keyboard and the lamp never cover it. */}
            <AnimatedText
              key={writing ? 'writing' : saved ? 'saved' : 'idle'}
              testID="journal-save-status"
              numberOfLines={1}
              entering={reducedMotion ? undefined : Arrive.soft()}
              style={[jStyles.saveStatus, { color: colors.textMuted }]}
            >
              {writing ? '' : saved ? 'Saved' : 'Saves as you write'}
            </AnimatedText>

            {/* Words save as they are typed, so this only says "I'm finished". With
                nothing written there is nothing to finish, and Close is enough. */}
            {content.trim() || soapCompletedCount > 0 || hasAnswer ? (
              <PressScale
                onPress={handleDone}
                hitSlop={Reach.base}
                activeOpacity={PressOpacity.default}
                accessibilityRole="button"
                accessibilityLabel="Done"
                accessibilityHint="Saves and closes"
                testID="journal-done"
                style={jStyles.doneButton}
              >
                <Text style={[jStyles.doneText, { color: colors.accent }]}>Done</Text>
              </PressScale>
            ) : (
              // Keeps the status centered while there is nothing to finish.
              <View style={jStyles.doneButton} />
            )}
          </View>

          {/* Mode Selector */}
          <Hush quiet={writing}>
            <SegmentTabs tabs={MODE_TABS} value={activeMode} onChange={handleModeSwitch} haptic={false} inset={false} style={jStyles.modeSelector} />
          </Hush>
          </View>

          {/* Content */}
          <KeyboardAwareScrollView
            ref={scrollViewRef}
            style={jStyles.flex1}
            contentContainerStyle={[jStyles.scrollContent, readableFrameStyle]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            bottomOffset={20}
            extraKeyboardSpace={120}
          >
            {activeMode === 'soap' ? <Hush quiet={writing}>{sourceLink}</Hush> : null}

            {/* ===== FREE WRITE MODE ===== */}
            {activeMode === 'freewrite' && (
              <>
                {answering ? questionPages : freePage}
                {answering ? freePage : questionPages}
              </>
            )}

            {/* ===== SOAP MODE ===== */}
            {activeMode === 'soap' && (
              <Animated.View entering={reducedMotion ? undefined : Arrive.soft()}>
                {/* SOAP Sections */}
                {SOAP_SECTIONS.map((section, idx) => {
                  const isExpanded = expandedSoapSection === section.key;
                  const hasContent = soapValues[section.key].trim().length > 0;

                  return (
                    <Animated.View
                      key={section.key}
                      entering={reducedMotion ? undefined : Arrive.rise(stagger(idx, Delay.sm))}
                      style={[jStyles.soapSection, { borderBottomColor: colors.border }]}
                    >
                      <PressFade
                        onPress={() => handleSoapSectionTap(section.key)}
                        accessibilityRole="button"
                        accessibilityLabel={`${section.label} section`}
                        accessibilityState={{ expanded: isExpanded }}
                        style={jStyles.soapSectionButton}
                      >
                        <Text style={[jStyles.soapLetter, { color: hasContent || isExpanded ? colors.accent : colors.textMuted }]}>{section.letter}</Text>
                        <Text style={[jStyles.soapSectionLabel, { color: colors.text }]}>{section.label}</Text>
                        {hasContent && !isExpanded && (
                          <CheckCircleIcon size={IconSize.md} color={colors.accent} weight={IconWeight.on} />
                        )}
                      </PressFade>

                      {/* Expanded input */}
                      {isExpanded && (
                        <Animated.View
                          entering={reducedMotion ? undefined : Arrive.rise()}
                          style={jStyles.soapExpandedWrapper}
                        >
                            <WritingField
                              maxFontSizeMultiplier={0}
                              ref={(ref) => { soapInputRefs.current.set(section.key, ref); }}
                              value={soapValues[section.key]}
                              onChangeText={(text) => handleSoapChange(section.key, text)}
                              placeholder={section.placeholder}
                              multiline
                              accessibilityLabel={`${section.label} journal entry`}
                              style={[jStyles.soapTextInput, { color: colors.text, fontSize: typography.responseFontSize, lineHeight: typography.responseLineHeight }]}
                            />
                          <VoiceInputBar named keepsHeard value={soapValues[section.key]} onChangeText={(text) => handleSoapChange(section.key, text)} />
                        </Animated.View>
                      )}

                      {/* Collapsed preview */}
                      {!isExpanded && hasContent && (
                        <Text style={[jStyles.soapPreview, { color: colors.textMuted }]} numberOfLines={2}>
                          {soapValues[section.key]}
                        </Text>
                      )}
                    </Animated.View>
                  );
                })}

              </Animated.View>
            )}

            {namesCrisis(crisis) && <CrisisResourcesCard crisis={crisis} />}

            {/* ===== PRAYER REQUESTS SECTION ===== */}
            <Animated.View
              entering={reducedMotion ? undefined : Arrive.soft(Delay.md)}
              style={{ marginTop: Spacing['8'] }}
            >
              {/* Existing prayer requests */}
              {prayerRequests.map((prayer) => (
                <Animated.View
                  key={prayer.id}
                  entering={reducedMotion ? undefined : Arrive.page()}
                >
                  <PressFade
                    onPress={() => handleTogglePrayer(prayer.id)}
                    hitSlop={Spacing['1']}
                    accessibilityRole="checkbox"
                    accessibilityLabel={prayer.text}
                    accessibilityState={{ checked: prayer.isAnswered }}
                    accessibilityHint={
                      prayer.isAnswered ? 'Marks the prayer as unanswered' : 'Marks the prayer as answered'
                    }
                    style={jStyles.prayerItemButton}
                  >
                    <AnimatedPrayerCircle
                      isAnswered={prayer.isAnswered}
                      accentColor={colors.accent}
                      hintColor={colors.textHint}
                      checkColor={colors.background}
                    />
                    <View style={jStyles.prayerWords}>
                      <Text style={[jStyles.prayerText, { color: prayer.isAnswered ? colors.textMuted : colors.text }]}>{prayer.text}</Text>
                      {prayer.isAnswered ? <Text style={[jStyles.prayerAnswered, { color: colors.accent }]}>Answered</Text> : null}
                    </View>
                  </PressFade>
                </Animated.View>
              ))}

              {/* Add prayer input */}
              {showPrayerInput ? (
                <Animated.View entering={reducedMotion ? undefined : Arrive.soft()} style={jStyles.prayerInputMargin}>
                  <View style={[jStyles.prayerInputCard, { borderBottomColor: alpha(colors.accent, Tint.bold) }]}>
                    <WritingField
                      maxFontSizeMultiplier={0}
                      ref={prayerInputRef}
                      value={newPrayerText}
                      onChangeText={handlePrayerTextChange}
                      placeholder="Pray for"
                      multiline
                      autoFocus
                      accessibilityLabel="New prayer request"
                      style={[jStyles.prayerTextInput, { color: colors.text, paddingBottom: Spacing[10], fontSize: typography.responseFontSize, lineHeight: typography.responseLineHeight }]}
                      onSubmitEditing={handleAddPrayer}
                      blurOnSubmit
                    />
                    <VoiceInputBar
                      inline
                      keepsHeard
                      value={newPrayerText}
                      onChangeText={handlePrayerHeard}
                      onStarted={() => setPrayerListening(true)}
                      onCancel={handlePrayerListeningEnd}
                      onEnded={handlePrayerListeningEnd}
                    />
                  </View>
                  {/* Action buttons below input */}
                  {prayerListening ? null : (
                    <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: Spacing[4], marginTop: Spacing['2.5'] }}>
                      <Button
                        variant="ghost"
                        quiet
                        haptic={false}
                        label="Cancel"
                        onPress={() => { setShowPrayerInput(false); handlePrayerTextChange(''); }}
                      />
                      <Button haptic={false} label="Add" accessibilityLabel="Add prayer" onPress={handleAddPrayer} disabled={!newPrayerText.trim()} />
                    </View>
                  )}
                </Animated.View>
              ) : (
                <PressFade
                  accessibilityRole="button"
                  onPress={() => {
                    if (!mayWrite()) return;
                    Touch.tap();
                    setShowPrayerInput(true);
                  }}
                  style={jStyles.addPrayerButton}
                >
                  <PlusIcon size={IconSize.sm} color={colors.textMuted} weight={IconWeight.base} />
                  <Text style={[jStyles.addPrayerText, { color: colors.textMuted }]}>
                    Add a prayer
                  </Text>
                </PressFade>
              )}
            </Animated.View>
          </KeyboardAwareScrollView>
            </>
          }
        />
      </SafeAreaView>

      <PremiumFeatureSheet
        visible={showPremiumSheet}
        onClose={() => setShowPremiumSheet(false)}
        feature="journal"
      />
      <ExclusiveOfferSheet
        visible={showExclusiveOffer}
        onDismiss={dismissOffer}
        onPurchaseSuccess={handleOfferVerifiedExit}
        surface="churned_sheet"
        context="churned"
      />
    </PressFade>
  );
}

const jStyles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  headerRow: {
    minHeight: Size.rowTall,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['3'],
  },
  doneButton: { minHeight: Size.touch, minWidth: Size.touch, paddingHorizontal: Spacing['2'], alignItems: 'center', justifyContent: 'center' },
  saveStatus: { flex: 1, textAlign: 'center', ...Type.line.text.footnote },
  doneText: { ...Type.line.medium.base },
  modeSelector: { marginHorizontal: Page.gutter, marginBottom: Spacing['2'] },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: Page.gutter,
    paddingTop: Spacing['6'],
    paddingBottom: KEYBOARD_CLEARANCE,
  },
  scriptureAnchor: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing['1'],
    minHeight: Size.touch,
    marginBottom: Spacing['2'],
  },
  scriptureAnchorText: {
    flexShrink: 1,
    ...Type.read.text.footnote,
  },
  freewriteTitle: {
    ...Type.block.title.headline,
    // Rescaled from 30 (ex-FontSize.headline) for the display serif's larger optical size.
    // "What's stirring?" is short enough not to wrap at common widths.
    letterSpacing: Tracking.snug,
  },
  freewriteInput: {
    minHeight: 120,
    ...Type.read.text.base,
    paddingTop: 0,
  },
  writingActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing['2'],
    marginTop: Spacing['3'],
  },
  errorWrapper: {
    marginTop: Spacing['6'],
    alignItems: 'center',
  },
  questionsFirst: { marginBottom: Spacing['6'] },
  questionsAfter: { marginTop: Spacing['8'] },
  questionItem: { marginBottom: Spacing['5'] },
  questionRow: { minHeight: Size.touch, flexDirection: 'row', alignItems: 'center', gap: Spacing['3'] },
  questionWords: { flex: 1, gap: Spacing['1'] },
  questionOpen: { ...Type.block.title.headline, letterSpacing: Tracking.snug, marginBottom: Spacing['3'] },
  questionText: { ...Type.read.text.subhead },
  questionTextInput: {
    minHeight: 80,
    ...Type.read.text.subhead,
    padding: 0,
  },
  questionPreviewText: {
    ...Type.read.text.footnote,
  },
  soapSection: { borderBottomWidth: Stroke.hair, paddingVertical: Spacing['2'] },
  soapSectionButton: { minHeight: Size.field, flexDirection: 'row', alignItems: 'center' },
  soapLetter: { width: Spacing['9'], ...Type.block.title['2xl'] },
  soapSectionLabel: {
    flex: 1,
    ...Type.line.medium.subhead,
  },
  soapExpandedWrapper: { paddingLeft: Spacing['9'], paddingBottom: Spacing['4'] },
  soapTextInput: {
    minHeight: 100,
    ...Type.read.text.subhead,
    padding: 0,
  },
  soapPreview: { ...Type.read.text.sm, marginLeft: Spacing['9'], marginBottom: Spacing['3'] },
  prayerItemButton: { minHeight: Size.touch, flexDirection: 'row', alignItems: 'flex-start', gap: Spacing['3'], paddingVertical: Spacing['2.5'] },
  prayerWords: { flex: 1, gap: Spacing['0.5'] },
  prayerAnswered: { ...Type.line.medium.xs },
  // prayerCheckWrapper and prayerEmptyCircle replaced by AnimatedPrayerCircle
  prayerText: { ...Type.read.text.subhead },
  prayerInputMargin: {
    marginTop: Spacing[1],
  },
  prayerInputCard: { borderBottomWidth: Stroke.line },
  prayerTextInput: {
    flex: 1,
    minHeight: Size.touch,
    ...Type.read.text.sm,
    padding: 0,
  },
  addPrayerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    minHeight: Size.touch,
    gap: Spacing['1.5'],
    marginTop: Spacing['1'],
  },
  addPrayerText: {
    ...Type.line.text.footnote,
  },
});
