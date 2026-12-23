import { AnimatedText } from '@/components/ui/AnimatedText';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { logger } from '@/lib/logger';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import {
  AppState,
  View,
  TextInput,
  TouchableOpacity,
  Keyboard,
  ActivityIndicator,
  AccessibilityInfo,
  StyleSheet,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useRouter, useLocalSearchParams, useNavigation, useSegments } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withDelay,
  interpolateColor,
} from 'react-native-reanimated';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import * as Haptics from 'expo-haptics';
import {
  XIcon,
  CheckIcon,
  SparkleIcon,
  LockIcon,
  CheckCircleIcon,
  CaretDownIcon,
  CaretUpIcon,
  ArrowRightIcon,
  PlusIcon,
} from '@/components/icons';
import { FontFamily, FontSize, Tracking, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, IconSize, PressOpacity, KEYBOARD_CLEARANCE } from '@/constants/spacing';
import { Delay, Duration, Ease, Spring } from '@/constants/animations';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useKeyboardFoldedPanes } from '@/hooks/useKeyboardFoldedPanes';
import { adaptiveFrameStyle, PRIMARY_SAFE_AREA_EDGES, resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { FacingPanes } from '@/components/ui/FacingPanes';
import { JournalSourcePage } from '@/components/journal/JournalSourcePage';
import { CrisisResourcesCard } from '@/components/journal/CrisisResourcesCard';
import { crisisMentions, namesCrisis } from '@/lib/crisis-words';
import { useTheme } from '@/lib/theme';
import { flushUnfoldStorePersist, useUnfoldStore, JournalMode, SoapResponses } from '@/lib/store';
import { isOnline } from '@/lib/network-error-handler';
import { buildGoDeeperRequest } from '@/lib/go-deeper-prompt';
import { copySeed } from '@/lib/copy-variation';
import { PremiumFeatureSheet } from '@/components/PremiumFeatureSheet';
import { PRIMARY_BACKEND_URL, getAuthHeaders } from '@/lib/api-config';
import { authenticatedFetch } from '@/lib/device-credential';
import { checkRateLimit, incrementRateLimit } from '@/lib/rate-limit';
import { VoiceInputBar } from '@/components/VoiceInputBar';
import { alpha } from '@/components/ui';
import { buildFreeWritePlaceholder } from '@/lib/journal-freewrite-placeholder';
import {
  EMPTY_SOAP_RESPONSES,
  SOAP_FIELDS,
  buildInitialQuestionResponses,
  diffSoapWrites,
  normalizeSoapResponses,
  resolveInitialJournalMode,
  resolveJournalCloseAction,
} from '@/lib/journal-entry-state';
import { rebaseJournalDraft } from '@/lib/journal-entry-merge';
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

const SOAP_SECTIONS: { key: keyof SoapResponses; letter: string; label: string; placeholder: string }[] = [
  {
    key: 'scripture',
    letter: 'S',
    label: 'Scripture',
    placeholder: 'Write or paste the verse that stood out to you...',
  },
  {
    key: 'observation',
    letter: 'O',
    label: 'Observation',
    placeholder: 'What does this passage say? What details do you notice?',
  },
  {
    key: 'application',
    letter: 'A',
    label: 'Application',
    placeholder: 'How does this apply to your life right now?',
  },
  {
    key: 'prayer',
    letter: 'P',
    label: 'Prayer',
    placeholder: 'Write a prayer response to what you\'ve read...',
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
      fillProgress.value = withTiming(1, { duration: Duration.slow });
      checkScale.value = withDelay(Delay.sm, withSpring(1, Spring.press));
    } else {
      fillProgress.value = withTiming(0, { duration: Duration.normal });
      checkScale.value = withTiming(0, { duration: Duration.fast });
    }
  }, [isAnswered, reducedMotion, fillProgress, checkScale]);

  const circleStyle = useAnimatedStyle(() => ({
    width: 20,
    height: 20,
    borderRadius: Radius.full,
    borderWidth: fillProgress.value > 0.5 ? 0 : 1.5,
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
        <CheckIcon size={IconSize.xs} color={checkColor} weight="bold" />
      </Animated.View>
    </Animated.View>
  );
}

export default function JournalScreen({ hostTab }: { hostTab?: TabGroup } = {}) {
  const router = useRouter();
  const guardedBack = useGuardedBack();
  const segments = useSegments();
  const navigation = useNavigation();
  const { colors, isDark } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const adaptiveLayout = useAdaptiveLayout();
  const clusterFrameStyle = adaptiveFrameStyle(adaptiveLayout.clusterMaxWidth);
  const readableFrameStyle = adaptiveFrameStyle(adaptiveLayout.readableMaxWidth);
  const params = useLocalSearchParams<{ devotionalId: string; dayNumber: string; focusQuestion?: string }>();

  const devotionalId = params.devotionalId ?? '';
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
  const devotionals = useUnfoldStore((s) => s.devotionals);
  const premiumPolicy = usePremiumAccessPolicy();
  const isPremium = premiumPolicy === 'granted';
  const { gate, showExclusiveOffer, dismissOffer, handleOfferVerifiedExit } = useCreationGate();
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
  const [justSaved, setJustSaved] = useState(false);
  const savedEntryIdRef = useRef<string | null>(existingEntry?.id ?? null);
  const isMountedRef = useRef(true);

  // Journal mode
  // Initialize mode from existing entry, or auto-suggest based on study method
  const [activeMode, setActiveMode] = useState<JournalMode>(() =>
    resolveInitialJournalMode(existingEntry, currentDay)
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
  const flushSoapSavesRef = useRef<() => void>(() => {});
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const justSavedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    const followedId = savedEntryIdRef.current;
    const live = state.journalEntries.find((e) => e.devotionalId === devotionalId && e.dayNumber === dayNumber);
    if (!live) return;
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
  const prayerInputRef = useRef<TextInput>(null);

  const handlePrayerTextChange = useCallback((text: string) => {
    newPrayerTextRef.current = text;
    setNewPrayerText(text);
  }, []);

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
  const [expandedQuestionIndex, setExpandedQuestionIndex] = useState<number | null>(null);
  const [questionResponses, setQuestionResponses] = useState<Map<string, string>>(() =>
    buildInitialQuestionResponses(existingEntry)
  );
  const questionInputRefs = useRef<Map<number, TextInput | null>>(new Map());

  const inputRef = useRef<TextInput>(null);
  const scrollViewRef = useRef<any>(null);

  // Track refs for unmount save
  const contentRef = useRef(content);
  contentRef.current = content;
  const hasChangesRef = useRef(hasChanges);
  hasChangesRef.current = hasChanges;

  // Handle focusQuestion param from the hub / reader: expand that reflection
  // question (allQuestions renders the reflection list in this flow).
  useEffect(() => {
    if (focusQuestionIndex != null && currentDay?.reflectionQuestions?.length) {
      setExpandedQuestionIndex(focusQuestionIndex);
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      focusTimerRef.current = setTimeout(() => {
        if (!isMountedRef.current) return;
        const ref = questionInputRefs.current.get(focusQuestionIndex);
        if (ref) {
          ref.focus();
        }
      }, 600);
    }
  }, [focusQuestionIndex, currentDay?.reflectionQuestions]);

  useEffect(() => {
    // Today's resume card opens the series this pointer names, so only the
    // current series may leave one. A reflection on a paused series from the
    // library must not switch the active series (reading.tsx has the same rule).
    if (!devotionalId || Number.isNaN(dayNumber) || devotionalId !== activeDevotionalId) return;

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
  }, [devotionalId, dayNumber, activeDevotionalId, currentDevotional?.title, currentDay?.title, setResumeContext]);

  useEffect(() => {
    if (focusQuestionIndex == null && activeMode === 'freewrite') {
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      focusTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) inputRef.current?.focus();
      }, 300);
    }
  }, [focusQuestionIndex, activeMode]);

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
    hasChangesRef.current = false;
    if (!isMountedRef.current) return;
    setHasChanges(false);
    setJustSaved(true);
    if (justSavedTimerRef.current) clearTimeout(justSavedTimerRef.current);
    justSavedTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) setJustSaved(false);
    }, 2000);
  }, [saveEntry]);
  freewriteSaveRef.current = performFreewriteSave;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      if (justSavedTimerRef.current) clearTimeout(justSavedTimerRef.current);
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
      flushPrayerDraftRef.current();
      // The store registered its own persist flush at module load, so it ran
      // BEFORE this one; the writes just made above would otherwise sit in the
      // 1000 ms coalescing window (WR-23) and die with a force-kill.
      flushUnfoldStorePersist();
    });

    return () => subscription.remove();
  }, []);

  const handleTextChange = (text: string) => {
    if (!gate()) return;
    contentRef.current = text;
    setContent(text);
    hasChangesRef.current = true;
    setHasChanges(true);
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
    if (!gate()) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (activeMode === 'freewrite') {
      // Flush any pending debounced save; fall back to an unconditional save
      // (pre-existing behavior) when nothing is pending.
      if (!freewriteAutosaveRef.current?.flush()) {
        saveEntry(content);
      }
    } else if (activeMode === 'soap') {
      if (!soapAutosaveRef.current?.flush()) {
        flushSoapSaves();
      }
    }
    AccessibilityInfo.announceForAccessibility('Journal entry saved');
    closeJournal();
  };

  const handleSkip = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    closeJournal();
  };

  // Mode switching
  const handleModeSwitch = useCallback((mode: JournalMode) => {
    if (mode === activeMode) return;
    if (!gate()) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setActiveMode(mode);
    Keyboard.dismiss();

    const entryId = ensureEntry();
    if (entryId) {
      updateJournalMode(entryId, mode);
    }

    if (mode === 'soap' && !expandedSoapSection) {
      setExpandedSoapSection('scripture');
    }
    if (mode === 'freewrite') {
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      focusTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) inputRef.current?.focus();
      }, 300);
    }
  }, [activeMode, ensureEntry, updateJournalMode, expandedSoapSection, gate]);

  // SOAP handlers
  const handleSoapChange = useCallback((field: keyof SoapResponses, text: string) => {
    if (!gate()) return;
    // Sync the ref immediately (not at next render) so a background/unmount
    // flush inside the same tick persists this keystroke. flushSoapSaves reads
    // soapValuesRef, so ALL pending fields are persisted (FAP-UI-1 / COR-6).
    const next = { ...soapValuesRef.current, [field]: text };
    soapValuesRef.current = next;
    setSoapValues(next);
    hasPendingSoapRef.current = true;
    hasChangesRef.current = true;
    setHasChanges(true);
    soapAutosaveRef.current?.schedule();
  }, [gate]);

  // Flush all pending SOAP values to the store immediately. Writes every
  // field that differs from the persisted entry — including cleared (empty)
  // fields — so deletions made inside the debounce window stick (COR-6).
  // Drives the same hasChanges/justSaved state as the free-write path so the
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
    hasPendingSoapRef.current = false;
    hasChangesRef.current = false;
    if (!isMountedRef.current) return;
    setHasChanges(false);
    setJustSaved(true);
    if (justSavedTimerRef.current) clearTimeout(justSavedTimerRef.current);
    justSavedTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) setJustSaved(false);
    }, 2000);
  }, [ensureEntry, updateSoapResponse, getJournalEntry, devotionalId, dayNumber]);
  flushSoapSavesRef.current = flushSoapSaves;

  const handleSoapSectionTap = useCallback((field: keyof SoapResponses) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (expandedSoapSection === field) {
      Keyboard.dismiss();
      setExpandedSoapSection(null);
    } else {
      setExpandedSoapSection(field);
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      focusTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) soapInputRefs.current.get(field)?.focus();
      }, 350);
    }
  }, [expandedSoapSection]);

  // Prayer handlers
  const handleAddPrayer = useCallback(() => {
    if (!newPrayerText.trim()) return;
    if (!gate()) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const entryId = ensureEntry();
    if (entryId) {
      addPrayerRequest(entryId, newPrayerText.trim());
    }
    newPrayerTextRef.current = '';
    setNewPrayerText('');
    setShowPrayerInput(false);
  }, [newPrayerText, ensureEntry, addPrayerRequest, gate]);

  // An uncommitted prayer draft used to die with the process: unlike freewrite
  // and SOAP it had no autosave controller and no flush, so text typed but not
  // submitted was lost on force-quit. Commit it on background/unmount.
  //
  // Deliberately does NOT call gate(): this runs while the app is backgrounding
  // or the screen is unmounting, where surfacing a paywall/offer (gate's side
  // effect) or calling setState would be wrong. It only writes to an entry that
  // already exists, so it never creates content a blocked user couldn't — the
  // freewrite/SOAP flushes run first and will have created the entry if the
  // user wrote anything at all.
  const flushPendingPrayerDraft = useCallback(() => {
    const text = newPrayerTextRef.current.trim();
    if (!text) return;
    const entryId = savedEntryIdRef.current;
    if (!entryId) return;
    addPrayerRequest(entryId, text);
    newPrayerTextRef.current = '';
  }, [addPrayerRequest]);
  flushPrayerDraftRef.current = flushPendingPrayerDraft;

  const handleTogglePrayer = useCallback((prayerId: string) => {
    if (!gate()) return;
    const entryId = savedEntryIdRef.current ?? ensureEntry();
    if (!entryId) return;
    // Find current prayer state to determine direction
    const prayer = existingEntry?.prayerRequests?.find((p) => p.id === prayerId);
    const willBeAnswered = !prayer?.isAnswered;
    if (willBeAnswered) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    togglePrayerAnswered(entryId, prayerId);
  }, [togglePrayerAnswered, ensureEntry, existingEntry, gate]);

  // SOAP completion count
  const soapCompletedCount = useMemo(() => {
    return SOAP_SECTIONS.filter((s) => soapValues[s.key].trim().length > 0).length;
  }, [soapValues]);

  // Save a question response to the store
  const handleQuestionResponseChange = useCallback(
    (question: string, response: string) => {
      if (!gate()) return;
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
      }
    },
    [content, devotionalId, dayNumber, addJournalEntry, saveEntry, updateQuestionResponse, activeMode, gate]
  );

  const handleToggleQuestion = useCallback(
    (index: number) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (expandedQuestionIndex === index) {
        Keyboard.dismiss();
        setExpandedQuestionIndex(null);
      } else {
        setExpandedQuestionIndex(index);
        if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
        focusTimerRef.current = setTimeout(() => {
          if (!isMountedRef.current) return;
          const ref = questionInputRefs.current.get(index);
          if (ref) {
            ref.focus();
          }
        }, 300);
      }
    },
    [expandedQuestionIndex]
  );

  // The list the prompts section renders: the day's reflection questions when
  // the hub/reader deep-linked to one of them, otherwise the AI prompts.
  const reflectionQuestions = currentDay?.reflectionQuestions;
  const allQuestions = useMemo(() => {
    if (focusQuestionIndex != null && reflectionQuestions?.length) return reflectionQuestions;
    return deeperPrompts;
  }, [focusQuestionIndex, reflectionQuestions, deeperPrompts]);

  const getResponseForQuestion = useCallback(
    (question: string): string => {
      const local = questionResponses.get(question);
      if (local != null) return local;
      const persisted = existingEntry?.questionResponses?.find((qr) => qr.question === question);
      return persisted?.response ?? '';
    },
    [questionResponses, existingEntry]
  );

  const answeredCount = useMemo(
    () => allQuestions.filter((question) => getResponseForQuestion(question).trim().length > 0).length,
    [allQuestions, getResponseForQuestion]
  );

  const handleGoDeeper = async () => {
    if (loadingDeeper) return;
    if (!gate()) return;

    if (!isPremium) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setShowPremiumSheet(true);
      return;
    }

    if (content.trim().length < 10) return;

    const online = await isOnline();
    if (!online) {
      setDeeperError(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    // Rate limit check before network call
    try {
      const rateCheck = await checkRateLimit('go-deeper');
      if (!rateCheck.allowed) {
        logger.warn('[Go Deeper] Rate limit reached');
        setDeeperError(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }
    } catch (rateLimitError) {
      // Fail open — don't block Go Deeper if rate limit storage fails
      logger.warn('[Go Deeper] Rate limit check failed, proceeding:', rateLimitError);
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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
        const prompts = parsed.slice(0, 3);
        setDeeperPrompts(prompts);

        // Persist to store so questions survive navigation
        if (!savedEntryIdRef.current) {
          savedEntryIdRef.current = addJournalEntry({ devotionalId, dayNumber, content: content || '', journalMode: activeMode });
        }
        if (savedEntryIdRef.current) {
          setDeeperQuestions(savedEntryIdRef.current, prompts);
        }

        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        throw new Error('Invalid response format');
      }
    } catch (error) {
      logger.error('Go Deeper error:', error);
      setDeeperError(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoadingDeeper(false);
    }
  };

  const showDeeperButton = activeMode === 'freewrite' && content.trim().length >= 10 && deeperPrompts.length === 0 && focusQuestionIndex == null && !deeperError;

  // Prayer requests from existing entry
  const prayerRequests = existingEntry?.prayerRequests ?? [];

  // Every field the reader writes in on this screen, checked for crisis words.
  const crisis = useMemo(
    () => crisisMentions([
      content,
      ...questionResponses.values(),
      ...Object.values(soapValues),
      newPrayerText,
      ...(existingEntry?.prayerRequests ?? []).map((prayer) => prayer.text),
    ].join('\n')),
    [content, questionResponses, soapValues, newPrayerText, existingEntry?.prayerRequests],
  );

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

  return (
    <TouchableOpacity accessible={false} activeOpacity={PressOpacity.none} style={[jStyles.flex1, { backgroundColor: colors.background }]} onPress={Keyboard.dismiss}>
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
            <PressScale
              onPress={handleSkip}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              activeOpacity={PressOpacity.default}
              accessibilityRole="button"
              accessibilityLabel="Close journal"
              style={jStyles.headerButton}
            >
              <XIcon size={IconSize['2xl']} color={colors.textMuted} weight="light" />
            </PressScale>

            {/* Words save as they are typed, so this only says "I'm finished". With
                nothing written there is nothing to finish, and Close is enough. */}
            {content.trim() || soapCompletedCount > 0 ? (
              <PressScale
                onPress={handleDone}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                activeOpacity={PressOpacity.default}
                accessibilityRole="button"
                accessibilityLabel="Done"
                accessibilityHint="Saves and closes"
                testID="journal-done"
                style={jStyles.doneButton}
              >
                <Text style={[jStyles.doneText, { color: colors.accent }]}>Done</Text>
              </PressScale>
            ) : null}
          </View>

          {/* Mode Selector */}
          <View style={jStyles.modeSelector}>
            {([
              { mode: 'freewrite' as JournalMode, label: 'Free write' },
              { mode: 'soap' as JournalMode, label: 'SOAP' },
            ]).map(({ mode, label }) => (
              <TouchableOpacity
                key={mode}
                onPress={() => handleModeSwitch(mode)}
                hitSlop={{ top: 6, bottom: 6 }}
                accessibilityRole="tab"
                accessibilityState={{ selected: activeMode === mode }}
                activeOpacity={PressOpacity.default}
                style={[jStyles.modeTab, { borderBottomColor: activeMode === mode ? colors.accent : 'transparent' }]}
              >
                <Text
                  style={[
                    jStyles.modeTabText,
                    {
                      fontFamily: activeMode === mode ? FontFamily.uiMedium : FontFamily.ui,
                      color: activeMode === mode ? colors.text : colors.textMuted,
                    },
                  ]}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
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
            {/* Scripture anchor — tappable link back to today's reading */}
            {currentDay && (
              <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}>
                <PressScale
                  activeOpacity={PressOpacity.default}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    router.push({
                      pathname: resolveStackRoute(hostTab, 'reading'),
                      params: {
                        dayNumber: String(dayNumber),
                        ...(devotionalId ? { devotionalId } : {}),
                      },
                    });
                  }}
                  style={[jStyles.scriptureAnchor, { backgroundColor: colors.inputBackground }]}
                  accessibilityLabel={`Return to reading: ${currentDay.title}`}
                  accessibilityRole="link"
                >
                  <Text style={[jStyles.scriptureAnchorText, { color: colors.textMuted }]}>
                    {currentDay.title}
                    {currentDay.scriptureReference ? ` — ${currentDay.scriptureReference}` : ''}
                  </Text>
                  <ArrowRightIcon size={IconSize.sm} color={colors.textMuted} weight="light" style={{ marginLeft: Spacing[2] }} />
                </PressScale>
              </Animated.View>
            )}

            {/* ===== FREE WRITE MODE ===== */}
            {activeMode === 'freewrite' && (
              <>
                <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}>
                  <Text accessibilityRole="header" style={[jStyles.freewriteTitle, { color: colors.text }]}>
                    What's stirring?
                  </Text>
                </Animated.View>

                <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).delay(Delay.sm).easing(Ease.out)}>
                  <TextInput
                    ref={inputRef}
                    value={content}
                    onChangeText={handleTextChange}
                    placeholder={buildFreeWritePlaceholder({ reflectionQuestions: currentDay?.reflectionQuestions })}
                    placeholderTextColor={colors.textMuted}
                    selectionColor={colors.accent}
                    cursorColor={colors.accent}
                    multiline
                    textAlignVertical="top"
                    keyboardAppearance={isDark ? 'dark' : 'light'}
                    accessibilityLabel="Journal entry"
                    style={[jStyles.freewriteInput, { color: colors.text, paddingBottom: Spacing[10], fontSize: typography.responseFontSize, lineHeight: typography.responseLineHeight }]}
                  />
                  <VoiceInputBar inline value={content} onChangeText={handleTextChange} />
                </Animated.View>

                {/* Go Deeper button */}
                {showDeeperButton && (
                  <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).easing(Ease.out)} style={jStyles.deeperButtonWrapper}>
                    <PressScale
                      onPress={handleGoDeeper}
                      disabled={loadingDeeper}
                      activeOpacity={PressOpacity.default}
                      accessibilityRole="button"
                      accessibilityLabel={isPremium ? "Go deeper" : "Go deeper, premium feature"}
                      style={[jStyles.deeperButton, { borderColor: colors.accent, opacity: loadingDeeper ? 0.6 : 0.9 }]}
                    >
                      {loadingDeeper ? (
                        <>
                          <ActivityIndicator size="small" color={colors.accent} />
                          <Text style={[jStyles.deeperButtonText, { color: colors.accent }]}>
                            Reflecting...
                          </Text>
                        </>
                      ) : (
                        <>
                          {isPremium ? (
                            <SparkleIcon size={IconSize.md} color={colors.accent} weight="light" />
                          ) : (
                            <LockIcon size={IconSize.sm} color={colors.accent} weight="light" />
                          )}
                          <Text
                            style={[jStyles.deeperButtonText, { color: colors.accent }]}
                          >
                            Go deeper
                          </Text>
                        </>
                      )}
                    </PressScale>
                  </Animated.View>
                )}

                {/* Error state */}
                {deeperError && (
                  <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).easing(Ease.out)} style={jStyles.errorWrapper}>
                    <TouchableOpacity accessibilityRole="button" onPress={handleGoDeeper} activeOpacity={PressOpacity.default}>
                      <Text style={[jStyles.errorText, { color: colors.textMuted }]}>
                        Couldn't generate prompts. Tap to try again.
                      </Text>
                    </TouchableOpacity>
                  </Animated.View>
                )}

                {/* Deeper prompts */}
                {allQuestions.length > 0 && (
                  <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).easing(Ease.out)} style={jStyles.deeperPromptsSection}>
                    <View style={jStyles.deeperHeaderRow}>
                      <Text style={[jStyles.deeperProgress, { color: answeredCount === allQuestions.length ? colors.accent : colors.textMuted }]}>
                        {answeredCount} of {allQuestions.length} complete
                      </Text>
                    </View>

                    {allQuestions.map((prompt, index) => {
                      const isExpanded = expandedQuestionIndex === index;
                      const responseText = getResponseForQuestion(prompt);
                      const isAnswered = responseText.trim().length > 0;

                      return (
                        <Animated.View
                          key={`q-${index}`}
                          entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).delay(index * 100).easing(Ease.out)}
                          style={jStyles.questionItem}
                        >
                          <TouchableOpacity
                            onPress={() => handleToggleQuestion(index)}
                            activeOpacity={PressOpacity.default}
                            accessibilityRole="button"
                            accessibilityLabel={`Reflection prompt ${index + 1}: ${prompt}`}
                            accessibilityState={{ expanded: isExpanded }}
                            style={jStyles.questionRow}
                          >
                            <View style={jStyles.questionIconWrapper}>
                              {isAnswered ? (
                                <CheckCircleIcon size={IconSize.md} color={colors.accent} weight="fill" />
                              ) : isExpanded ? (
                                <CaretUpIcon size={IconSize.sm} color={colors.textSubtle} weight="light" />
                              ) : (
                                <CaretDownIcon size={IconSize.sm} color={colors.textSubtle} weight="light" />
                              )}
                            </View>
                            <Text style={[jStyles.questionText, { color: colors.text }]}>
                              {prompt}
                            </Text>
                          </TouchableOpacity>

                          {isExpanded && (
                            <Animated.View
                              entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).easing(Ease.out)}
                              style={jStyles.questionInputWrapper}
                            >
                              <View style={[jStyles.questionInputCard, { backgroundColor: colors.inputBackground, borderColor: colors.borderFocused }]}>
                                <TextInput
                                  ref={(ref) => {
                                    questionInputRefs.current.set(index, ref);
                                  }}
                                  value={responseText}
                                  onChangeText={(text) => handleQuestionResponseChange(prompt, text)}
                                  placeholder="Write your response..."
                                  placeholderTextColor={colors.textMuted}
                                  selectionColor={colors.accent}
                                  cursorColor={colors.accent}
                                  multiline
                                  textAlignVertical="top"
                                  keyboardAppearance={isDark ? 'dark' : 'light'}
                                  accessibilityLabel={`Response to prompt ${index + 1}`}
                                  style={[jStyles.questionTextInput, { color: colors.text, paddingBottom: Spacing[10], fontSize: typography.responseFontSize, lineHeight: typography.responseLineHeight }]}
                                />
                                <VoiceInputBar
                                  inline
                                  value={responseText}
                                  onChangeText={(text) => handleQuestionResponseChange(prompt, text)}
                                />
                              </View>
                            </Animated.View>
                          )}

                          {!isExpanded && isAnswered && (
                            <TouchableOpacity
                              activeOpacity={PressOpacity.default}
                              onPress={() => handleToggleQuestion(index)}
                              accessibilityRole="button"
                              accessibilityLabel={`Edit your response to prompt ${index + 1}`}
                              accessibilityHint="Tap to edit your response"
                            >
                              <Animated.View
                                entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}
                                style={jStyles.questionPreview}
                              >
                                <Text style={[jStyles.questionPreviewText, { color: colors.textMuted }]} numberOfLines={2}>
                                  {responseText}
                                </Text>
                              </Animated.View>
                            </TouchableOpacity>
                          )}
                        </Animated.View>
                      );
                    })}
                  </Animated.View>
                )}
              </>
            )}

            {/* ===== SOAP MODE ===== */}
            {activeMode === 'soap' && (
              <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)}>
                {/* SOAP Sections */}
                {SOAP_SECTIONS.map((section, idx) => {
                  const isExpanded = expandedSoapSection === section.key;
                  const hasContent = soapValues[section.key].trim().length > 0;

                  return (
                    <Animated.View
                      key={section.key}
                      entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).delay(idx * 80).easing(Ease.out)}
                      style={{ marginBottom: isExpanded ? Spacing[5] : Spacing[3] }}
                    >
                      <TouchableOpacity
                        onPress={() => handleSoapSectionTap(section.key)}
                        activeOpacity={PressOpacity.default}
                        accessibilityRole="button"
                        accessibilityLabel={`${section.label} section`}
                        accessibilityState={{ expanded: isExpanded }}
                        style={[
                          jStyles.soapSectionButton,
                          {
                            backgroundColor: isExpanded
                              ? alpha(colors.accent, 0.04)
                              : hasContent
                              ? alpha(colors.accent, 0.02)
                              : 'transparent',
                            borderColor: isExpanded
                              ? alpha(colors.accent, 0.19)
                              : hasContent
                              ? alpha(colors.accent, 0.08)
                              : alpha(colors.border, 0.38),
                          },
                        ]}
                      >
                        {/* Letter badge */}
                        <View style={[jStyles.soapLetterBadge, { backgroundColor: hasContent ? colors.accent : alpha(colors.border, 0.50) }]}>
                          <Text style={[jStyles.soapLetterText, { color: hasContent ? colors.background : colors.textMuted }]}>
                            {section.letter}
                          </Text>
                        </View>

                        <Text style={[jStyles.soapSectionLabel, { color: colors.text }]}>
                          {section.label}
                        </Text>

                        {hasContent && !isExpanded && (
                          <CheckCircleIcon size={IconSize.md} color={colors.accent} weight="fill" />
                        )}
                      </TouchableOpacity>

                      {/* Expanded input */}
                      {isExpanded && (
                        <Animated.View
                          entering={reducedMotion ? undefined : FadeInDown.duration(Duration.normal).easing(Ease.out)}
                          style={jStyles.soapExpandedWrapper}
                        >
                          <View style={[jStyles.soapInputCard, { backgroundColor: colors.inputBackground, borderColor: alpha(colors.accent, 0.19) }]}>
                            <TextInput
                              ref={(ref) => { soapInputRefs.current.set(section.key, ref); }}
                              value={soapValues[section.key]}
                              onChangeText={(text) => handleSoapChange(section.key, text)}
                              placeholder={section.placeholder}
                              placeholderTextColor={colors.textMuted}
                              selectionColor={colors.accent}
                              cursorColor={colors.accent}
                              multiline
                              textAlignVertical="top"
                              keyboardAppearance={isDark ? 'dark' : 'light'}
                              accessibilityLabel={`${section.label} journal entry`}
                              style={[jStyles.soapTextInput, { color: colors.text, paddingBottom: Spacing[10], fontSize: typography.responseFontSize, lineHeight: typography.responseLineHeight }]}
                            />
                            <VoiceInputBar
                              inline
                              value={soapValues[section.key]}
                              onChangeText={(text) => handleSoapChange(section.key, text)}
                            />
                          </View>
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

            {namesCrisis(crisis) && <CrisisResourcesCard abuse={crisis.abuse} />}

            {/* ===== PRAYER REQUESTS SECTION ===== */}
            <Animated.View
              entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).delay(Delay.md).easing(Ease.out)}
              style={{ marginTop: activeMode === 'soap' ? Spacing[8] : allQuestions.length > 0 ? 0 : Spacing[10] }}
            >
              {/* Existing prayer requests */}
              {prayerRequests.map((prayer) => (
                <Animated.View
                  key={prayer.id}
                  entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).easing(Ease.out)}
                  style={jStyles.prayerItemWrapper}
                >
                  <TouchableOpacity
                    onPress={() => handleTogglePrayer(prayer.id)}
                    activeOpacity={PressOpacity.default}
                    hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                    accessibilityRole="checkbox"
                    accessibilityLabel={prayer.text}
                    accessibilityState={{ checked: prayer.isAnswered }}
                    accessibilityHint={
                      prayer.isAnswered ? 'Marks the prayer as unanswered' : 'Marks the prayer as answered'
                    }
                    style={[
                      jStyles.prayerItemButton,
                      {
                        backgroundColor: prayer.isAnswered ? alpha(colors.accent, 0.05) : 'transparent',
                        borderColor: prayer.isAnswered ? alpha(colors.accent, 0.19) : alpha(colors.border, 0.38),
                      },
                    ]}
                  >
                    <AnimatedPrayerCircle
                      isAnswered={prayer.isAnswered}
                      accentColor={colors.accent}
                      hintColor={colors.textHint}
                      checkColor={colors.background}
                    />
                    <Text
                      style={[
                        jStyles.prayerText,
                        {
                          color: prayer.isAnswered ? colors.textMuted : colors.text,
                          textDecorationLine: prayer.isAnswered ? 'line-through' : 'none',
                        },
                      ]}
                    >
                      {prayer.text}
                    </Text>
                  </TouchableOpacity>
                </Animated.View>
              ))}

              {/* Add prayer input */}
              {showPrayerInput ? (
                <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)} style={jStyles.prayerInputMargin}>
                  <View style={[jStyles.prayerInputCard, { backgroundColor: colors.inputBackground, borderColor: alpha(colors.accent, 0.19) }]}>
                    <TextInput
                      ref={prayerInputRef}
                      value={newPrayerText}
                      onChangeText={handlePrayerTextChange}
                      placeholder="What would you like to pray for?"
                      placeholderTextColor={colors.textMuted}
                      selectionColor={colors.accent}
                      cursorColor={colors.accent}
                      multiline
                      textAlignVertical="top"
                      autoFocus
                      keyboardAppearance={isDark ? 'dark' : 'light'}
                      accessibilityLabel="New prayer request"
                      style={[jStyles.prayerTextInput, { color: colors.text, paddingBottom: Spacing[10], fontSize: typography.responseFontSize, lineHeight: typography.responseLineHeight }]}
                      onSubmitEditing={handleAddPrayer}
                      blurOnSubmit
                    />
                    <VoiceInputBar inline value={newPrayerText} onChangeText={handlePrayerTextChange} />
                  </View>
                  {/* Action buttons below input */}
                  <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: Spacing[4], marginTop: Spacing['2.5'] }}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={() => { setShowPrayerInput(false); newPrayerTextRef.current = ''; setNewPrayerText(''); }}
                      activeOpacity={PressOpacity.default}
                      hitSlop={8}
                    >
                      <Text style={[jStyles.prayerCancelText, { color: colors.textMuted }]}>
                        Cancel
                      </Text>
                    </TouchableOpacity>
                    <PressScale
                      onPress={handleAddPrayer}
                      activeOpacity={PressOpacity.default}
                      disabled={!newPrayerText.trim()}
                      hitSlop={8}
                      style={{
                        backgroundColor: newPrayerText.trim() ? colors.accent : alpha(colors.accent, 0.25),
                        paddingHorizontal: Spacing['5'],
                        paddingVertical: Spacing['2'],
                        borderRadius: Radius.lg,
                        opacity: newPrayerText.trim() ? 1 : 0.5,
                      }}
                      accessibilityLabel="Add prayer"
                      accessibilityRole="button"
                      accessibilityState={{ disabled: !newPrayerText.trim() }}
                    >
                      <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.footnote, color: colors.background }}>
                        Add prayer
                      </Text>
                    </PressScale>
                  </View>
                </Animated.View>
              ) : (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => {
                    if (!gate()) return;
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setShowPrayerInput(true);
                  }}
                  activeOpacity={PressOpacity.default}
                  style={jStyles.addPrayerButton}
                >
                  <PlusIcon size={IconSize.sm} color={colors.textMuted} weight="light" />
                  <Text style={[jStyles.addPrayerText, { color: colors.textMuted }]}>
                    Add a prayer request
                  </Text>
                </TouchableOpacity>
              )}
            </Animated.View>
          </KeyboardAwareScrollView>

          {/* Bottom hint — crossfade between states */}
          <Animated.View
            entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).delay(Delay.md).easing(Ease.out)}
            style={[jStyles.bottomHint, clusterFrameStyle]}
          >
            <AnimatedText
              key={hasChanges ? 'saving' : justSaved ? 'saved' : 'idle'}
              entering={reducedMotion ? undefined : FadeIn.duration(Duration.slow).easing(Ease.out)}
              exiting={reducedMotion ? undefined : FadeOut.duration(Duration.fast).easing(Ease.out)}
              style={[jStyles.bottomHintText, { color: justSaved ? colors.accent : colors.textMuted }]}
            >
              {hasChanges ? 'Saving...' : justSaved ? 'Saved' : 'Your response is saved automatically'}
            </AnimatedText>
          </Animated.View>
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
    </TouchableOpacity>
  );
}

const jStyles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  headerRow: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['3'],
  },
  headerButton: {
    padding: Spacing['2'],
  },
  doneButton: { minHeight: 44, minWidth: 44, paddingHorizontal: Spacing['2'], alignItems: 'center', justifyContent: 'center' },
  doneText: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.base },
  modeSelector: {
    flexDirection: 'row',
    paddingHorizontal: Spacing['6'],
    marginBottom: Spacing['2'],
    gap: 0,
  },
  modeTab: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: Spacing['2'],
    paddingHorizontal: Spacing['4'],
    borderBottomWidth: 2,
  },
  modeTabText: {
    fontSize: FontSize.footnote,
    letterSpacing: Tracking.wide,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing['6'],
    paddingTop: Spacing['6'],
    paddingBottom: KEYBOARD_CLEARANCE,
  },
  scriptureAnchor: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing['6'],
    borderRadius: Radius.md,
    paddingVertical: Spacing['2.5'],
    paddingHorizontal: Spacing['3'],
  },
  scriptureAnchorText: {
    flex: 1,
    fontFamily: FontFamily.bodyItalic,
    fontSize: FontSize.sm,
    lineHeight: Leading[20],
  },
  freewriteTitle: {
    fontFamily: FontFamily.display,
    // Rescaled from 30 (ex-FontSize.headline) for the display serif's larger optical size.
    // "What's stirring?" is short enough not to wrap at common widths.
    fontSize: FontSize.headline,
    letterSpacing: Tracking.snug,
    marginBottom: Spacing['8'],
  },
  freewriteInput: {
    minHeight: 160,
    fontFamily: FontFamily.body,
    fontSize: FontSize.base,
    lineHeight: Leading[26],
    paddingTop: 0,
  },
  deeperButtonWrapper: {
    marginTop: Spacing['6'],
  },
  deeperButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['2'],
    paddingVertical: Spacing['3.5'],
    paddingHorizontal: Spacing['6'],
    borderRadius: Radius.md,
    borderWidth: 1,
    backgroundColor: 'transparent',
    alignSelf: 'center',
  },
  deeperButtonText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
  },
  errorWrapper: {
    marginTop: Spacing['6'],
    alignItems: 'center',
  },
  errorText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.footnote,
    textAlign: 'center',
  },
  deeperPromptsSection: {
    marginTop: Spacing['8'],
    marginBottom: Spacing['8'],
  },
  deeperHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing['4'],
  },
  deeperProgress: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
  },
  questionItem: {
    marginBottom: Spacing['3.5'],
  },
  questionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing['2.5'],
  },
  questionIconWrapper: {
    marginTop: Spacing[1],
  },
  questionText: {
    flex: 1,
    fontFamily: FontFamily.bodyItalic,
    fontSize: FontSize.subhead,
    lineHeight: Leading[24],
  },
  questionInputWrapper: {
    marginLeft: Spacing[7],
    marginTop: Spacing['2.5'],
  },
  questionInputCard: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing['3.5'],
  },
  questionTextInput: {
    minHeight: 80,
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    lineHeight: Leading[24],
    padding: 0,
  },
  questionPreview: {
    marginLeft: Spacing['10'],
    marginTop: Spacing['1.5'],
  },
  questionPreviewText: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.footnote,
    lineHeight: Leading[20],
  },
  soapSectionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing['3'],
    paddingHorizontal: Spacing['3.5'],
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  soapLetterBadge: {
    minWidth: 28,
    minHeight: 28,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing['3'],
  },
  soapLetterText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
  },
  soapSectionLabel: {
    flex: 1,
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.subhead,
  },
  soapExpandedWrapper: {
    marginTop: Spacing['2.5'],
    paddingHorizontal: Spacing[1],
  },
  soapInputCard: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing['3.5'],
  },
  soapTextInput: {
    minHeight: 100,
    fontFamily: FontFamily.body,
    fontSize: FontSize.subhead,
    lineHeight: Leading[24],
    padding: 0,
  },
  soapPreview: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.footnote,
    lineHeight: Leading[20],
    marginTop: Spacing['1.5'],
    marginLeft: Spacing[14],
    marginRight: Spacing['2'],
  },
  prayerItemWrapper: {
    marginBottom: Spacing['2.5'],
  },
  prayerItemButton: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing['2.5'],
    paddingVertical: Spacing['2.5'],
    paddingHorizontal: Spacing['3'],
    borderRadius: Radius.chip,
    borderWidth: 1,
  },
  // prayerCheckWrapper and prayerEmptyCircle replaced by AnimatedPrayerCircle
  prayerText: {
    flex: 1,
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[22],
  },
  prayerInputMargin: {
    marginTop: Spacing[1],
  },
  prayerInputCard: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing['3'],
  },
  prayerTextInput: {
    flex: 1,
    minHeight: 44,
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[22],
    padding: 0,
  },
  prayerCancelText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
  },
  addPrayerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing['1.5'],
    paddingVertical: Spacing['3'],
    marginTop: Spacing['1'],
  },
  addPrayerText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.footnote,
  },
  bottomHint: {
    paddingHorizontal: Spacing['6'],
    paddingBottom: Spacing['6'],
    alignItems: 'center',
  },
  bottomHintText: {
    fontFamily: FontFamily.ui,
    fontSize: FontSize.footnote,
    textAlign: 'center',
  },
});
