import { AnimatedText } from '@/components/ui/AnimatedText';
import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  AppState,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Platform,
  NativeSyntheticEvent,
  NativeScrollEvent,
  LayoutAnimation,
  Keyboard,
  ActivityIndicator,
  Dimensions,
  StyleSheet,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ADAPTIVE_CLUSTER_MEASURE, adaptiveFrameStyle } from '@/lib/adaptive-layout';
import { LinearGradient } from 'expo-linear-gradient';
import { Image as ExpoImage } from 'expo-image';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
  withDelay,
  Easing,
  FadeIn,
  FadeOut,
  useReducedMotion,
  type SharedValue,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { CaretLeftIcon, XIcon, HandIcon, FingerprintIcon, MoonIcon, CompassIcon, HeartIcon, EyeIcon, FireIcon, SparkleIcon, CloudRainIcon, ScalesIcon, CrosshairIcon, BookOpenIcon, UsersIcon, MusicNotesIcon, CrownIcon, LeafIcon, ChatCircleIcon, CalendarIcon, MagicWandIcon, SmileyIcon, GiftIcon, BinocularsIcon, CloudIcon, ShieldIcon, ShieldCheckIcon, SpeakerHighIcon, LockIcon, GavelIcon } from '@/components/icons';
import { logger } from '@/lib/logger';
import { useGuardedBack } from '@/hooks/useGuardedBack';

import { useTheme } from '@/lib/theme';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { Duration, Loop, Narrative, beat } from '@/constants/animations';
import { INPUT_LIMITS } from '@/lib/validation';
import { TypewriterText } from '@/components/TypewriterText';
import { CompanionOrb } from '@/components/CompanionOrb';
import { VoiceInputBar } from '@/components/VoiceInputBar';
import { LifeContextInput } from '@/components/LifeContextInput';
import { canSaveLifeContext, hasLifeContextAnswer, LIFE_CONTEXT_QUESTION, LIFE_CONTEXT_INVITATION } from '@/lib/life-context';
import { OnboardingVoiceAnswerSheet } from '@/components/onboarding/OnboardingVoiceAnswerSheet';
import { VoiceAnswerButton } from '@/components/onboarding/VoiceAnswerButton';
import { isVoiceCheckInsEnabled } from '@/lib/voice-feature';
import { useUnfoldStore, flushUnfoldStorePersistAsync, UserProfile, BibleTranslation, ThemeCategory, DevotionalType, WritingTone, ContentDepth, FaithBackground, LifeStage, RelationshipWithGod, BibleFrequency } from '@/lib/store';
import { generateAdaptiveQuestion, generateDiagnosticQuestions, generateMirrorBackText, type MirrorBackContent } from '@/lib/devotional-service';
import { onboardingMirrorBackReflection } from '@/lib/mirror-back-fallback';
import { THEME_CATEGORIES, DEVOTIONAL_TYPES, BIBLICAL_CHARACTERS, BIBLE_BOOKS_FOR_STUDY, ThemeCategoryInfo, DevotionalTypeInfo, getThemeById, getDevotionalTypeById } from '@/constants/devotional-types';
import {
  pickRandomFromArray,
  pickRandomVariation,
  getRandomDurationSubtext,
  getRandomReadingSubtext,
} from '@/constants/onboarding-questions';
import {
  getOfferings,
  purchasePackage,
  isRevenueCatEnabled,
  isTrialEligibleForProduct,
} from '@/lib/revenuecatClient';
import type { PurchasesPackage } from 'react-native-purchases';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { alpha } from '@/components/ui';
import { EmberSystem } from '@/components/EmberSystem';
import type { ExclusionZone } from '@/lib/ember-system';
import { Current } from '@/components/Current';
import { ScatterTitle } from '@/components/ScatterTitle';
import { PremiumFeatureSheet } from '@/components/PremiumFeatureSheet';
import { submitGenerationJob } from '@/lib/generation-api';
import {
  captureSyncSession,
  isSyncSessionCurrent,
  SyncSessionInvalidatedError,
} from '@/lib/generation-session';
import { getDeviceId } from '@/lib/mmkv-storage';
import {
  saveOnboardingSampleJob,
  getOnboardingSampleJob,
  clearOnboardingSampleJob,
} from '@/lib/onboarding-sample-job-store';
import {
  saveOnboardingDraft,
  saveOnboardingSampleDay,
  getOnboardingDraft,
  clearOnboardingDraft,
} from '@/lib/onboarding-draft-store';
import {
  trackOnboardingStarted,
  trackOnboardingStep,
  trackOnboardingResumed,
  trackOnboardingCompleted} from '@/lib/onboarding-telemetry';
import { createAutosaveController, shouldFlushAutosaveOnAppState } from '@/lib/autosave-controller';
import {
  buildOnboardingSampleGenerationRequest,
  formatDateOnly,
  formatDateOnlyForDisplay,
  getContextualSituationChips,
  getFilteredOnboardingSteps,
  resolveOnboardingBackTarget,
  getOnboardingStepLayoutMode,
  QUICK_DATE_CHIPS,
  resolveOnboardingResumeStep,
  resolveQuickDateChip,
  addKeyPerson,
  KEY_PEOPLE_MAX_COUNT,
  keyPeopleCapMessage,
  keyPersonChipAccessibility,
  keyPersonChipLabel,
  keyPersonRowLabel,
  removeKeyPerson,
  renameKeyPerson,
  shapeKeyPeople,
  shapeUpcomingEvent,
  shouldShowOnboardingTopContinue,
  shouldStartOnboardingSampleGeneration,
  withKeyPersonIds,
  type KeyPersonRow,
  type OnboardingSampleGenerationRequest,
} from '@/lib/onboarding-step-helpers';
import { ShockStat } from '@/components/onboarding/ShockStat';
import { GrowthGraph } from '@/components/onboarding/GrowthGraph';
import { MultiSelectPills } from '@/components/onboarding/MultiSelectPills';
import { VulnerabilityValidation } from '@/components/onboarding/VulnerabilityValidation';
import { FeatureSummaryCarousel } from '@/components/onboarding/FeatureSummaryCarousel';
import { DevotionalSegue } from '@/components/onboarding/DevotionalSegue';
import { ReadDevotionalStep } from '@/components/onboarding/ReadDevotionalStep';
import { OnboardingCelebration } from '@/components/onboarding/OnboardingCelebration';
import { CommitmentStep } from '@/components/onboarding/CommitmentStep';
import { ThreeStepPaywall } from '@/components/onboarding/ThreeStepPaywall';
import { WelcomeBackStep } from '@/components/onboarding/WelcomeBackStep';
import { isUsableSampleDevotionalDay } from '@/lib/onboarding-sample-day-shape';
import { persistOnboardingFirstReading } from '@/lib/onboarding-first-reading';
import { stripOuterQuotes } from '@/lib/cn';
import { Typography } from '@/constants/typography';
import { useOnboardingDarkColors } from '@/hooks/useOnboardingDarkColors';
import {
  resolveVerifiedEntitlementExit,
  type VerifiedEntitlementExit,
} from '@/lib/auto-trial-exit';
import {
  applyAutoTrialProfileOverrides,
  isAutoTrialIntentExpired,
  readAutoTrialIntent,
  transitionAutoTrialIntent,
} from '@/lib/auto-trial-intent';
import { runOnboardingCompletion } from '@/lib/onboarding-completion';
import { ensureInitialGenerationRequestId } from '@/lib/initial-generation-request';
import { forgetReplacedSeriesUnlessPending } from '@/lib/series-replacement';
import { resolveCompanionDisplayName, resolveCompanionNameToPersist } from '@/lib/support-clarity';
import { resolveCompanionPersonality } from '@/lib/companion-personality';
import { runOnboardingPurchaseSuccess } from '@/lib/onboarding-purchase-success';
import { runReminderTimeCommit } from '@/lib/reminder-time-commit';
import { askNotificationPermissionInContext } from '@/lib/notification-ask';
import { getPurchaseConfirmationCopy } from '@/lib/purchase-confirmation-copy';
import { refreshRemoteConfig } from '@/lib/remote-config';
import { seriesLengthOptions } from '@/lib/series-length-options';
import type { DevotionalLength } from '@/lib/series-length';
import { useChapteredSeriesSwitch } from '@/hooks/useChapteredSeriesEnabled';
import { useFrozenWhile } from '@/hooks/useFrozenWhile';
import { trialLabelToDays } from '@/lib/trial-reminder-copy';
import { DarkColors } from '@/constants/colors';
import { Glow } from '@/constants/shadows';

// Ember exclusion zones (normalized to the ember layer's container) — keep
// the quiet layers legible: welcome letter copy + "Tap anywhere", and the
// mirror-back scripture reveal.
const ONBOARDING_WELCOME_TEXT_EXCLUSION: ReadonlyArray<ExclusionZone> = [
  { x: 0.06, y: 0.32, width: 0.88, height: 0.4 },
];
const ONBOARDING_MIRROR_LOADING_EXCLUSION: ReadonlyArray<ExclusionZone> = [
  { x: 0.15, y: 0.4, width: 0.7, height: 0.2 },
];
const ONBOARDING_MIRROR_VERSE_EXCLUSION: ReadonlyArray<ExclusionZone> = [
  { x: 0, y: 0.3, width: 1, height: 0.4 },
];

// Slow-pulsing text — opacity breathes in and out gently
function PulsingText({ text, style }: { text: string; style: any }) {
  const opacity = useSharedValue(1);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 1;
      return;
    }
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.3, { duration: Loop.drift, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: Loop.drift, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [reducedMotion]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <AnimatedText style={[style, animStyle]}>
      {text}
    </AnimatedText>
  );
}

// Types with subject selection
const TYPES_WITH_SUBJECT_SELECTION = ['book_study', 'character_study'];

// Quippy biblical loading phrases for the adaptive question generation
const LOADING_QUIPS = [
  'Contemplating...',
  'Pondering...',
  'Seeking wisdom...',
  'Listening...',
  'In quietness...',
  'Stillness...',
  'Reflecting...',
  'Waiting...',
  'Be still...',
  'Resting...',
  'Considering...',
  'Meditating...',
  'Attending...',
  'Pausing...',
  'Dwelling...',
];

const getRandomLoadingQuip = () => LOADING_QUIPS[Math.floor(Math.random() * LOADING_QUIPS.length)];

// Scripture verses for mirror-back screen, mapped to theme categories
const THEME_SCRIPTURE: Record<string, { text: string; ref: string }> = {
  trust: { text: 'When I am afraid, I put my trust in you.', ref: 'Psalm 56:3' },
  identity: { text: 'See what kind of love the Father has given to us, that we should be called children of God; and so we are.', ref: '1 John 3:1' },
  rest: { text: 'Come to me, all who labor and are heavy laden, and I will give you rest.', ref: 'Matthew 11:28' },
  purpose: { text: 'For we are his workmanship, created in Christ Jesus for good works, which God prepared beforehand, that we should walk in them.', ref: 'Ephesians 2:10' },
  healing: { text: 'He heals the brokenhearted and binds up their wounds.', ref: 'Psalm 147:3' },
  gratitude: { text: 'Every good gift and every perfect gift is from above, coming down from the Father of lights.', ref: 'James 1:17' },
  surrender: { text: 'Trust in the Lord with all your heart, and do not lean on your own understanding.', ref: 'Proverbs 3:5' },
  courage: { text: 'Be strong and courageous. Do not be frightened, for the Lord your God is with you wherever you go.', ref: 'Joshua 1:9' },
  hope: { text: 'For I know the plans I have for you, declares the Lord, plans for welfare and not for evil, to give you a future and a hope.', ref: 'Jeremiah 29:11' },
  presence: { text: 'Where shall I go from your Spirit? Or where shall I flee from your presence?', ref: 'Psalm 139:7' },
  conviction: { text: 'For the word of God is living and active, sharper than any two-edged sword.', ref: 'Hebrews 4:12' },
  joy: { text: 'You make known to me the path of life; in your presence there is fullness of joy.', ref: 'Psalm 16:11' },
  lament: { text: 'The Lord is near to the brokenhearted and saves the crushed in spirit.', ref: 'Psalm 34:18' },
  justice: { text: 'He has told you, O man, what is good; and what does the Lord require of you but to do justice, and to love kindness, and to walk humbly with your God?', ref: 'Micah 6:8' },
  discipline: { text: 'I discipline my body and keep it under control.', ref: '1 Corinthians 9:27' },
  wonder: { text: 'The heavens declare the glory of God, and the sky above proclaims his handiwork.', ref: 'Psalm 19:1' },
};
const DEFAULT_SCRIPTURES = [
  { text: 'Be still, and know that I am God.', ref: 'Psalm 46:10' },
  { text: 'The Lord is my shepherd; I shall not want.', ref: 'Psalm 23:1' },
  { text: 'I am with you always, to the end of the age.', ref: 'Matthew 28:20' },
];
// One selection-state vocabulary: selected option controls share accent border +
// accent-tinted fill (this surface) + accent text. Keep the default tint aligned
// with the chip/pill controls (alpha 0.18) so every selected control matches.
const selectedAccentSurface = (accent: string, opacity = 0.18) => alpha(accent, opacity);

// Long-text inputs hit INPUT_LIMITS.LONG_TEXT.max silently — nothing told the
// user they were close to being cut off. Once the remaining budget drops to
// 10% of the cap or below, surface a quiet "<n> left" counter instead.
export function remainingCharsLabel(length: number, max: number): string | null {
  if (max <= 0) return null;
  const remaining = Math.max(0, max - length);
  if (remaining > max * 0.1) return null;
  return `${remaining} left`;
}

// MirrorBackContent type imported from devotional-service

// ThemePill component - defined at module scope to avoid nested component definition
interface ThemePillProps {
  theme: {
    id: ThemeCategory;
    name: string;
    description: string;
    scriptureFocus: string[];
    toneGuidance: string;
    icon: React.ReactNode;
  };
  isSelected: boolean;
  onPress: () => void;
  selectionOrder?: number;
  colors: {
    inputBackground: string;
    border: string;
    textMuted: string;
    accent: string;
    background: string;
  };
}

function ThemePill({ theme, isSelected, onPress, selectionOrder, colors }: ThemePillProps) {
  const [isPressed, setIsPressed] = useState(false);

  return (
    <TouchableOpacity activeOpacity={PressOpacity.none}
      onPress={onPress}
      onPressIn={() => setIsPressed(true)}
      onPressOut={() => setIsPressed(false)}
    >
      <View
        style={[
          obStyles.themePillContainer,
          {
            backgroundColor: isSelected
              ? selectedAccentSurface(colors.accent)
              : isPressed
                ? selectedAccentSurface(colors.accent, 0.10)
                : colors.inputBackground,
            borderColor: isSelected ? colors.accent : isPressed ? alpha(colors.accent, 0.65) : colors.border,
          },
        ]}
      >
        {theme.icon}
        <Text style={[obStyles.themePillText, { color: isSelected ? colors.accent : colors.textMuted }]}>
          {theme.name}
        </Text>
        {selectionOrder !== undefined && (
          <View style={[obStyles.selectionOrderBadge, { backgroundColor: colors.accent }]}>
            <Text style={[obStyles.selectionOrderText, { color: colors.background }]}>
              {selectionOrder}
            </Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

// Icon map for themes and types — factory function so accent color is dynamic
function getIconMap(accent: string): Record<string, React.ReactNode> {
  return {
    // Themes
    trust: <FingerprintIcon size={IconSize.lg} color={accent} weight="regular" />,
    courage: <FireIcon size={IconSize.lg} color={accent} weight="regular" />,
    joy: <SmileyIcon size={IconSize.lg} color={accent} weight="regular" />,
    lament: <CloudRainIcon size={IconSize.lg} color={accent} weight="regular" />,
    discipline: <CrosshairIcon size={IconSize.lg} color={accent} weight="regular" />,
    identity: <FingerprintIcon size={IconSize.lg} color={accent} weight="regular" />,
    purpose: <CompassIcon size={IconSize.lg} color={accent} weight="regular" />,
    healing: <HeartIcon size={IconSize.lg} color={accent} weight="regular" />,
    gratitude: <GiftIcon size={IconSize.lg} color={accent} weight="regular" />,
    hope: <SparkleIcon size={IconSize.lg} color={accent} weight="regular" />,
    rest: <MoonIcon size={IconSize.lg} color={accent} weight="regular" />,
    presence: <EyeIcon size={IconSize.lg} color={accent} weight="regular" />,
    conviction: <GavelIcon size={IconSize.lg} color={accent} weight="regular" />,
    surrender: <HandIcon size={IconSize.lg} color={accent} weight="regular" />,
    justice: <ScalesIcon size={IconSize.lg} color={accent} weight="regular" />,
    wonder: <BinocularsIcon size={IconSize.lg} color={accent} weight="regular" />,
    // Study types
    personal_journey: <CompassIcon size={IconSize.xl} color={accent} weight="regular" />,
    book_study: <BookOpenIcon size={IconSize.xl} color={accent} weight="regular" />,
    character_study: <UsersIcon size={IconSize.xl} color={accent} weight="regular" />,
    psalm_journey: <MusicNotesIcon size={IconSize.xl} color={accent} weight="regular" />,
    beatitudes: <CrownIcon size={IconSize.xl} color={accent} weight="regular" />,
    fruit_of_spirit: <LeafIcon size={IconSize.xl} color={accent} weight="regular" />,
    lords_prayer: <ChatCircleIcon size={IconSize.xl} color={accent} weight="regular" />,
    names_of_god: <FireIcon size={IconSize.xl} color={accent} weight="regular" />,
    seasons: <CalendarIcon size={IconSize.xl} color={accent} weight="regular" />,
    parables: <ChatCircleIcon size={IconSize.xl} color={accent} weight="regular" />,
  };
}

const HOOK_HEADLINE = 'Ever open your Bible and not know where to start?';

/** Bottom padding of the standard scrolling step layout. */
const STANDARD_STEP_BOTTOM_PADDING = 120;
/** Height of the fade above the pinned mirror-back actions. */
const MIRROR_BACK_FADE_HEIGHT = 48;

const ALL_STEPS = [
  // HOOK: Opening question — problem-naming with an obvious "yes"
  { id: 'hook', question: '', subtext: '', type: 'hook' as const, adaptive: false, skipIfHasValue: false, hasVariations: false },
  // SOLUTION: The feeling — chaos freezes on "still"
  { id: 'solution', question: '', subtext: '', type: 'solution' as const, adaptive: false, skipIfHasValue: false, hasVariations: false },
  // UNFOLD INTRO: The answer — what Unfold is, particles rise
  { id: 'unfoldIntro', question: '', subtext: '', type: 'unfoldIntro' as const, adaptive: false, skipIfHasValue: false, hasVariations: false },
  { id: 'name', question: "What's your name?", subtext: 'Just your first name is perfect.', type: 'text' as const, placeholder: 'Your name', adaptive: false, skipIfHasValue: true, hasVariations: false },
  { id: 'aboutMe', question: 'Tell me about\u00A0yourself.', subtext: 'The more you share, the more personal your devotionals become.', type: 'multiline' as const, placeholder: "I'm a dad, an entrepreneur, and lately I've been wrestling with...", adaptive: false, skipIfHasValue: true, hasVariations: false },
  // STYLE PREFERENCES: Faith background + life stage
  { id: 'stylePreferences1', question: "Your walk right\u00A0now.", subtext: 'This shapes the voice and depth of everything you read.', type: 'stylePreferences1' as const, placeholder: '', adaptive: false, skipIfHasValue: false, hasVariations: false },
  // STYLE PREFERENCES: Tone + depth
  { id: 'stylePreferences2', question: "Your reading\u00A0style.", subtext: 'The tone and depth that serves you best. You can always change this in settings.', type: 'stylePreferences2' as const, placeholder: '', adaptive: false, skipIfHasValue: false, hasVariations: false },
  // CONFRONT: Relationship with God — problem reinforcement
  { id: 'relationshipWithGod', question: "How would you describe your relationship with God right\u00A0now?", subtext: '', type: 'choice' as const, adaptive: false, skipIfHasValue: false, hasVariations: false, options: [
    { value: 'close', label: 'Close and consistent' },
    { value: 'ups-and-downs', label: 'Has its ups and downs' },
    { value: 'distant', label: 'Feeling distant lately' },
    { value: 'starting', label: 'Just starting or rebuilding' },
  ]},
  // CONFRONT: Bible reading frequency — feeds shock stat
  { id: 'bibleFrequency', question: "How often do you spend time in God's\u00A0Word?", subtext: '', type: 'choice' as const, adaptive: false, skipIfHasValue: false, hasVariations: false, options: [
    { value: 'daily', label: 'Every day' },
    { value: 'few-times-week', label: 'A few times a week' },
    { value: 'weekly', label: 'Once a week' },
    { value: 'couple-times-month', label: 'A couple times a month' },
    { value: 'rarely', label: 'Rarely' },
    { value: 'never', label: 'Never' },
  ]},
  // CONFRONT: Shock stat — pure problem, 93%/11% gap
  { id: 'shockStat', question: '', subtext: '', type: 'shockStat' as const, adaptive: false, skipIfHasValue: false, hasVariations: false },
  // CONFRONT: Growth graph — the turn, hope arrives
  { id: 'growthGraph', question: '', subtext: '', type: 'growthGraph' as const, adaptive: false, skipIfHasValue: false, hasVariations: false },
  // ASPIRATIONS: What do you want to grow in? (multi-select pills, max 3)
  { id: 'growthGoals', question: "What do you want to\u00A0grow\u00A0in?", subtext: 'Pick up to 3 that resonate most.', type: 'multiSelect' as const, adaptive: false, skipIfHasValue: false, hasVariations: false, options: [
    { value: 'prayer', label: 'Prayer life' },
    { value: 'scripture', label: 'Scripture knowledge' },
    { value: 'trust', label: 'Trusting God' },
    { value: 'peace', label: 'Finding peace' },
    { value: 'community', label: 'Community' },
    { value: 'discipline', label: 'Spiritual discipline' },
    { value: 'purpose', label: 'Sense of purpose' },
    { value: 'forgiveness', label: 'Forgiveness' },
    { value: 'gratitude', label: 'Gratitude' },
    { value: 'patience', label: 'Patience' },
  ], maxCount: 3 },
  // OBSTACLES: What gets in the way? (multi-select pills, no max)
  { id: 'obstacles', question: "What gets in the\u00A0way?", subtext: 'Select any that feel true right now.', type: 'multiSelect' as const, adaptive: false, skipIfHasValue: false, hasVariations: false, options: [
    { value: 'busy', label: 'Too busy' },
    { value: 'distracted', label: 'Easily distracted' },
    { value: 'alone', label: 'Doing it alone' },
    { value: 'doubt', label: 'Doubt & questions' },
    { value: 'consistency', label: 'Staying consistent' },
    { value: 'boring', label: 'Bible feels dry' },
    { value: 'guilt', label: 'Guilt or shame' },
    { value: 'understanding', label: "Don't know where to start" },
    { value: 'motivation', label: 'Lack of motivation' },
  ] },
  // KEY PEOPLE: Who's walking through this with you? (optional, first-run only \u2014 sits before themeType)
  { id: 'keyPeople', question: "Who's walking through this with\u00A0you?", subtext: 'Real names help your devotionals get concrete. Just for you \u2014 never shared.', type: 'keyPeople' as const, placeholder: '', adaptive: false, skipIfHasValue: false, hasVariations: false },
  // ASPIRATION: What would breakthrough look like? (text + pill starters)
  { id: 'aspiration', question: "When you imagine your faith 6\u00A0months from now, what\u2019s\u00A0different?", subtext: "If something could shift, what would you hope it would\u00A0be?", type: 'multiline' as const, placeholder: "I think what I really need is...", adaptive: true, skipIfHasValue: false, hasVariations: true },
  // VULNERABILITY VALIDATION: The exhale — acknowledge their courage before mirror-back
  { id: 'vulnerabilityValidation', question: '', subtext: '', type: 'vulnerabilityValidation' as const, adaptive: false, skipIfHasValue: false, hasVariations: false },
  // MIRROR-BACK: Poetic reflection — like a book introduction
  { id: 'mirrorBack', question: "We heard\u00A0you.", subtext: '', type: 'mirrorBack' as const, placeholder: '', adaptive: false, skipIfHasValue: false, hasVariations: false },
  // FEATURE SUMMARY: How-it-works carousel with companion naming
  { id: 'featureSummary', question: '', subtext: '', type: 'featureSummary' as const, adaptive: false, skipIfHasValue: false, hasVariations: false },
  // FOUNDER NOTE: A personal letter from the founder
  { id: 'founderNote', question: 'A note from the\u00A0founder', subtext: '', type: 'founderNote' as const, placeholder: '', adaptive: false, skipIfHasValue: false, hasVariations: false },
  // SEGUE: Build anticipation before the first devotional reveal
  { id: 'devotionalSegue', question: '', subtext: '', type: 'devotionalSegue' as const, adaptive: false, skipIfHasValue: false, hasVariations: false },
  // READ THE DEVOTIONAL: The actual first reading experience during onboarding
  { id: 'readDevotional', question: '', subtext: '', type: 'readDevotional' as const, adaptive: false, skipIfHasValue: false, hasVariations: false },
  // CELEBRATION: Emotional payoff after first devotional
  { id: 'celebration', question: '', subtext: '', type: 'celebration' as const, adaptive: false, skipIfHasValue: false, hasVariations: false },
  // COMMITMENT 1: Self-identification question
  { id: 'commitment1', question: "How committed are you to making space for this?", subtext: '', type: 'commitment1' as const, adaptive: false, skipIfHasValue: false, hasVariations: false },
  // COMMITMENT 2: Personalized affirmation
  { id: 'commitment2', question: '', subtext: '', type: 'commitment2' as const, adaptive: false, skipIfHasValue: false, hasVariations: false },
  // THREE STEP PAYWALL: Final premium pitch before generating — shown to ALL users
  { id: 'threeStepPaywall', question: '', subtext: '', type: 'threeStepPaywall' as const, adaptive: false, skipIfHasValue: false, hasVariations: false },
  // PURCHASE CONFIRMATION: premium success moment before discovery
  { id: 'purchaseConfirmation', question: '', subtext: '', type: 'purchaseConfirmation' as const, adaptive: false, skipIfHasValue: false, hasVariations: false },
  // AI CONSENT: explicit disclosure before first generation (PRIV-1 / Guideline 5.1.2(i))
  // EXPLORATION: Theme/topic selection (optional)
  { id: 'themeType', question: 'Is there something specific you want\u00A0to\u00A0explore?', subtext: 'Pick one that resonates, or skip to let us\u00A0guide\u00A0you.', type: 'themeType' as const, placeholder: '', adaptive: false, skipIfHasValue: false, hasVariations: false },
  // SUBJECT SELECTION: After choosing a study type, pick the specific subject (book, character, etc.)
  { id: 'studySubject', question: 'Which would you like to study?', subtext: 'Pick one to walk through together.', type: 'studySubject' as const, placeholder: '', adaptive: false, skipIfHasValue: false, hasVariations: false, conditionalOn: 'selectedType' },
  // DISCOVERY STEP 1: Opening - Where are you right now?
  { id: 'currentSituation', question: LIFE_CONTEXT_QUESTION, subtext: LIFE_CONTEXT_INVITATION, type: 'multiline' as const, placeholder: '', adaptive: false, skipIfHasValue: false, hasVariations: false },
  // DIAGNOSTIC ROUND: 3 targeted AI follow-up questions, asked one at a time. Auto-skips
  // if generation fails or the user left currentSituation empty entirely.
  { id: 'diagnosticRound', question: '', subtext: '', type: 'diagnosticRound' as const, placeholder: '', adaptive: false, skipIfHasValue: false, hasVariations: false },
  // DISCOVERY STEP 2: The longing - What would breakthrough look like?
  { id: 'spiritualSeeking', question: "When you imagine your faith 6 months from now, what's\u00A0different?", subtext: "If something could shift, what would you hope it\u00A0would\u00A0be?", type: 'multiline' as const, placeholder: "I think what I really need is...", adaptive: true, skipIfHasValue: false, hasVariations: true },
  // UPCOMING EVENT: optional \u2014 reachable from both first-run and new-series flows
  { id: 'upcomingEvent', question: "Anything coming up that's weighing on you, or that you're counting down to?", subtext: "A move, a birth, an anniversary, a court date. We'll walk toward it with you.", type: 'upcomingEvent' as const, placeholder: '', adaptive: false, skipIfHasValue: false, hasVariations: false },
  { id: 'readingDuration', question: 'How long should each devotional be?', subtext: 'Each day is crafted to fit your rhythm.', type: 'choice' as const, placeholder: '', adaptive: false, skipIfHasValue: false, hasVariations: false, hasDynamicOptions: true, options: [{ value: 5, label: '5 minutes', description: 'A quick breath' }, { value: 15, label: '15 minutes', description: 'A thoughtful pause' }, { value: 30, label: '30 minutes', description: 'A deep dive' }] },
  { id: 'devotionalLength', question: 'How long should this devotional series\u00A0be?', subtext: 'You can always create another when this\u00A0one\u00A0ends.', type: 'choice' as const, placeholder: '', adaptive: false, skipIfHasValue: false, hasVariations: false, hasDynamicOptions: true },
  { id: 'reminderTime', question: 'When should the\u00A0reminder\u00A0come?', subtext: 'A gentle nudge to pause and reflect. You can change\u00A0this\u00A0anytime.', type: 'timeChoice' as const, placeholder: '', adaptive: false, skipIfHasValue: true, hasVariations: false, options: [{ value: '6:00 AM', label: 'Early morning', time: '6:00 AM' }, { value: '8:00 AM', label: 'Morning', time: '8:00 AM' }, { value: '12:00 PM', label: 'Midday', time: '12:00 PM' }, { value: '6:00 PM', label: 'Evening', time: '6:00 PM' }, { value: '9:00 PM', label: 'Night', time: '9:00 PM' }] },
];

/** One card of a choice step. Only the length cards carry their own VoiceOver label. */
type ChoiceOption = { value: string | number; label: string; description?: string; time?: string; accessibilityLabel?: string };

type StepId = 'hook' | 'solution' | 'unfoldIntro' | 'name' | 'aboutMe' | 'stylePreferences1' | 'stylePreferences2' | 'relationshipWithGod' | 'bibleFrequency' | 'shockStat' | 'growthGraph' | 'growthGoals' | 'obstacles' | 'keyPeople' | 'aspiration' | 'vulnerabilityValidation' | 'mirrorBack' | 'featureSummary' | 'founderNote' | 'devotionalSegue' | 'readDevotional' | 'celebration' | 'commitment1' | 'commitment2' | 'threeStepPaywall' | 'purchaseConfirmation' | 'themeType' | 'studySubject' | 'currentSituation' | 'diagnosticRound' | 'spiritualSeeking' | 'upcomingEvent' | 'readingDuration' | 'devotionalLength' | 'reminderTime';

const ALL_STEP_IDS: readonly string[] = ALL_STEPS.map((step) => step.id);

// ─── Answer draft (ONB-RESUME-1) ─────────────────────────────────────────────
// Onboarding wrote to the store exactly once, on the last step, so anyone who
// quit at the paywall relaunched with a null user and started over from "What's
// your name?". The draft below is written as they answer, so leaving and coming
// back never costs an answer, a step, or a cutscene.

/** Coalesce keystrokes — one write shortly after typing settles, not per character. */
const ONBOARDING_DRAFT_DEBOUNCE_MS = 300;

/**
 * Ceiling on that coalescing. Someone typing steadily into a long free-text
 * answer never lets a plain debounce fire, so a force-quit mid-sentence would
 * still lose everything since the last step change.
 */
const ONBOARDING_DRAFT_MAX_WAIT_MS = 1_500;

/**
 * Nothing worth keeping exists before the name step: the opening cutscenes
 * carry no answer, and a draft written there would only route a returning
 * person back into onboarding with an empty record.
 */
const DRAFT_FIRST_SAVED_STEP_INDEX = ALL_STEP_IDS.indexOf('name');

function shouldPersistOnboardingDraft(stepId: string): boolean {
  const index = ALL_STEP_IDS.indexOf(stepId);
  return index !== -1 && index >= DRAFT_FIRST_SAVED_STEP_INDEX;
}

/**
 * How long someone must have been away before the return is worth marking.
 * Backgrounding the app for a moment must come back with no ceremony at all.
 */
const ONBOARDING_WELCOME_BACK_MIN_AGE_MS = 30 * 60 * 1000;

// Discovery chips — tappable quick-select options for the 3 discovery questions
// Each chip is a feeling/situation that seeds context without requiring typing
// Default discovery chips — used as fallback when AI chips aren't available
const DISCOVERY_CHIPS: Record<string, string[]> = {
  currentSituation: getContextualSituationChips({ selectedMainOption: 'guided' }),
  spiritualSeeking: [
    'Consistent rhythm', 'Peace in uncertainty', 'Hearing God clearly',
    'Deeper relationships', 'Freedom from guilt', 'Bible feels alive',
  ],
  aspiration: [
    'Consistent rhythm', 'Peace in uncertainty', 'Hearing God clearly',
    'Deeper relationships', 'Freedom from guilt', 'Bible feels alive',
    'Trusting more', 'Less anxiety', 'Stronger prayer life', 'Knowing my purpose',
  ],
};

// Key people relationship chips — tapping one reveals a name field for it (max 5 people)
const KEY_PEOPLE_RELATIONSHIP_CHIPS = ['Spouse', 'Friend', 'Mentor', 'Parent', 'Sibling', 'Small group'];

export interface OnboardingData {
  name: string;
  bibleTranslation: BibleTranslation;
  aboutMe: string;
  faithBackground: FaithBackground;
  lifeStage: LifeStage;
  tone: WritingTone;
  depth: ContentDepth;
  selectedMainOption?: 'theme' | 'type' | 'guided';
  selectedThemes: ThemeCategory[];
  selectedType?: DevotionalType;
  selectedStudySubject?: string;
  currentSituation: string;
  diagnosticAnswers: { question: string; answer: string }[];
  spiritualSeeking: string;
  upcomingEvent: { label: string; date: string };
  aspiration: string;
  growthGoals: string[];
  obstacles: string[];
  keyPeople: KeyPersonRow[];
  relationshipWithGod?: RelationshipWithGod;
  bibleFrequency?: BibleFrequency;
  readingDuration: 5 | 15 | 30;
  devotionalLength: DevotionalLength;
  reminderTime: string;
  mirrorBackCommitted: boolean;
  /** The mirror-back "working read" shown for ratification, stored whenever displayed. */
  mirrorWorkingRead?: string;
  /** What the user said the mirror-back working read got wrong, if they corrected it. */
  mirrorCorrection?: string;
}

// Step types where the progress bar stays hidden: the paywall and the
// celebration payoff aren't "steps toward a finish line" and showing
// percent-complete there would read as a countdown to a sales pitch.
const PROGRESS_HIDDEN_STEP_TYPES = new Set(['threeStepPaywall', 'purchaseConfirmation', 'celebration']);

// Progress indicator component — a thin, quiet bar so onboarding never feels
// like a form. Hidden on the paywall and celebration steps (see
// PROGRESS_HIDDEN_STEP_TYPES); respects reduced motion.
function ProgressIndicator({
  currentStepIndex,
  totalSteps,
  colors,
  stepType,
}: {
  currentStepIndex: number;
  totalSteps: number;
  colors: ReturnType<typeof useTheme>['colors'];
  stepType: string;
}) {
  const reducedMotion = useReducedMotion();
  const progress = totalSteps > 0 ? Math.min(1, Math.max(0, currentStepIndex / totalSteps)) : 0;
  const width = useSharedValue(progress);

  useEffect(() => {
    width.value = reducedMotion ? progress : withTiming(progress, { duration: Duration.normal, easing: Easing.out(Easing.ease) });
  }, [progress, reducedMotion, width]);

  const barStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: width.value }],
  }));

  if (PROGRESS_HIDDEN_STEP_TYPES.has(stepType)) return null;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Onboarding progress"
      accessibilityValue={{ min: 0, max: totalSteps, now: currentStepIndex }}
      style={{
        height: 2,
        marginHorizontal: Spacing[4],
        borderRadius: Radius.full,
        backgroundColor: alpha(colors.text, 0.08),
        overflow: 'hidden',
      }}
    >
      <Animated.View style={[{ width: '100%', height: 2, borderRadius: Radius.full, backgroundColor: alpha(colors.text, 0.28), transformOrigin: 'left center' }, barStyle]} />
    </View>
  );
}

export default function OnboardingScreen() {
  const router = useRouter();
  const guardedBack = useGuardedBack();
  const { startAt, flow } = useLocalSearchParams<{
    startAt?: string | string[];
    flow?: string | string[];
  }>();
  const requestedStartStepId = Array.isArray(startAt) ? startAt[0] : startAt;
  const isNewSeriesFlow = (Array.isArray(flow) ? flow[0] : flow) === 'newSeries';
  const { colors: _themeColors, isDark: _themeIsDark } = useTheme();
  const colors = useOnboardingDarkColors();
  const isDark = true;
  const reducedMotion = useReducedMotion();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();

  const iconMap = useMemo(() => getIconMap(colors.accent), [colors.accent]);

  const existingUser = useUnfoldStore((s) => s.user);
  const setUser = useUnfoldStore((s) => s.setUser);
  const updateUser = useUnfoldStore((s) => s.updateUser);
  const setCompanionName = useUnfoldStore((s) => s.setCompanionName);

  // ONB-RESUME-1: the answers this person already gave, from a walk-through
  // they left. Read once via a lazy initializer so getDeviceId() isn't hit on
  // every render. A user who has finished onboarding is doing something else
  // here (a new series), so their old first-run draft must not hydrate.
  const [restoredDraft] = useState(() => {
    if (existingUser?.hasCompletedOnboarding) return null;
    return getOnboardingDraft({ deviceId: getDeviceId() });
  });
  const [autoTrialMode, setAutoTrialMode] = useState(() => {
    const nowMs = Date.now();
    const intent = readAutoTrialIntent();
    if (intent && isAutoTrialIntentExpired(intent, nowMs)) {
      return false;
    }
    return restoredDraft?.purchasedDuringOnboarding === true
      && intent?.status === 'purchased'
      && intent.entry === 'onboarding';
  });
  useEffect(() => {
    const nowMs = Date.now();
    const intent = readAutoTrialIntent();
    if (intent && isAutoTrialIntentExpired(intent, nowMs)) {
      transitionAutoTrialIntent('abandoned', { abandonReason: 'trial_expired_before_submit' }, { nowMs });
    }
  }, []);
  const onboardingDeviceIdRef = useRef<string | null>(null);

  // The name the reader gives the companion on the feature summary. The draft
  // keeps what they typed across a relaunch, because a resume never returns to
  // the feature summary. Otherwise a saved name prefills it. Empty means no
  // name: nothing falls back to a default here.
  const [companionNameInput, setCompanionNameInput] = useState(() =>
    restoredDraft?.companionName
      ?? resolveCompanionDisplayName(existingUser?.companionName, useUnfoldStore.getState().companionName)
      ?? '',
  );
  const [companionPersonality, setCompanionPersonality] = useState(() =>
    resolveCompanionPersonality(restoredDraft?.companionPersonality ?? existingUser?.companionPersonality),
  );

  // RT-ONB-1: the name field is uncontrolled (defaultValue) so React never
  // writes back into the native field mid-typing; commitName is the single
  // writer for data.name; onEndEditing reconciles from the authoritative
  // native text; the reset key remounts the field after voice dictation.
  const [nameInputResetKey, setNameInputResetKey] = useState(0);
  const commitName = useCallback((text: string) => {
    setData((prev) => (prev.name === text ? prev : { ...prev, name: text }));
  }, []);

  // Form data (declared early — mirrorBackText useMemo depends on it).
  // Draft answers win over the defaults: they are what this person actually said.
  // A returning reader here is starting a new series: profile answers this flow
  // never asks again carry over (saving writes them back), while the series'
  // own answers start blank. The life question keeps only this intake's unsent answer.
  const [data, setData] = useState<OnboardingData>(() => ({
    name: existingUser?.name || '',
    bibleTranslation: existingUser?.bibleTranslation || 'BSB',
    aboutMe: existingUser?.aboutMe || '',
    faithBackground: existingUser?.writingStyle?.faithBackground || 'growing',
    lifeStage: existingUser?.writingStyle?.lifeStage || 'building',
    tone: existingUser?.writingStyle?.tone || 'warm',
    depth: existingUser?.writingStyle?.depth || 'balanced',
    selectedMainOption: undefined,
    selectedThemes: [],
    selectedType: undefined,
    selectedStudySubject: undefined,
    currentSituation: existingUser?.hasCompletedOnboarding ? useUnfoldStore.getState().newSeriesLifeDraft ?? '' : '',
    diagnosticAnswers: [],
    spiritualSeeking: '',
    upcomingEvent: { label: '', date: '' },
    aspiration: '',
    growthGoals: existingUser?.growthGoals ?? [],
    obstacles: existingUser?.obstacles ?? [],
    relationshipWithGod: existingUser?.relationshipWithGod,
    bibleFrequency: existingUser?.bibleFrequency,
    // A new series starts on the reader's last chosen duration.
    readingDuration: existingUser?.readingDuration ?? 15,
    devotionalLength: 7,
    reminderTime: existingUser?.reminderTime || '8:00 AM',
    mirrorBackCommitted: false,
    ...(restoredDraft?.data ?? {}),
    // Drafts written before key-people rows carried ids restore without them.
    keyPeople: withKeyPersonIds(restoredDraft?.data?.keyPeople),
  }));

  // RevenueCat — fetch offerings for direct purchase from threeStepPaywall
  const { data: offeringsResult, isLoading: isLoadingOfferings } = useQuery({
    queryKey: ['revenuecat', 'offerings'],
    queryFn: getOfferings,
    enabled: isRevenueCatEnabled(),
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
  });
  const rcOfferings = offeringsResult?.ok ? offeringsResult.data : null;
  const yearlyPackage = rcOfferings?.current?.availablePackages.find(
    (pkg) => pkg.identifier === '$rc_annual'
  );
  // Use RC's locale-aware priceString — never a hardcoded fallback (PRICE-1).
  // An empty string signals "offerings not yet loaded"; ThreeStepPaywall hides
  // price text and disables the purchase CTA until offeringsReady=true.
  const yearlyPrice = yearlyPackage?.product.priceString ?? '';
  // Honest source of truth: only true when (a) App Store Connect advertises
  // a zero-price intro offer on the yearly SKU AND (b) RevenueCat confirms
  // *this user* is eligible to receive it. Everywhere in the paywall UI reads
  // from this flag so we never promise a trial the user won't actually get
  // (Apple Guideline 3.1.2). Defaults to `false` while either query resolves
  // or on any error — showing non-trial pricing to a trial-eligible user is
  // merely a missed upsell; showing trial copy to an ineligible user is a lie.
  const yearlyProductId = yearlyPackage?.product.identifier;
  const { data: yearlyEligible } = useQuery({
    queryKey: ['revenuecat', 'trial-eligibility', yearlyProductId],
    queryFn: () =>
      yearlyProductId ? isTrialEligibleForProduct(yearlyProductId) : false,
    enabled: isRevenueCatEnabled() && !!yearlyProductId,
    staleTime: Infinity,
  });
  const yearlyHasZeroIntro = (() => {
    const intro = yearlyPackage?.product.introPrice;
    return !!intro && intro.price === 0;
  })();
  const yearlyHasFreeTrial = yearlyHasZeroIntro && yearlyEligible === true;
  const yearlyTrialDuration = (() => {
    const intro = yearlyPackage?.product.introPrice;
    if (!intro || intro.price !== 0) return '3-day';
    const count = intro.periodNumberOfUnits;
    const unit = intro.periodUnit.toLowerCase();
    if (unit === 'day') return `${count}-day`;
    if (unit === 'week') return `${count * 7}-day`;
    return `${count}-${unit}`;
  })();

  const trialPurchaseMutation = useMutation({
    mutationFn: (pkg: PurchasesPackage) => purchasePackage(pkg),
  });

  // Premium gating state for duration/length options in onboarding
  const [premiumGateFeature, setPremiumGateFeature] = useState<'devotionalLength' | 'readingDuration' | null>(null);
  const chapteredSeries = useChapteredSeriesSwitch();

  // Adaptive-question endpoint is now public (no auth required) — no early auth needed.

  // Mirror-back content — structured for the redesigned screen
  const mirrorBackContent = useMemo<MirrorBackContent>(() => {
    const themeId = (data?.selectedThemes?.length ?? 0) > 0 ? data.selectedThemes[0] : null;

    // Pick scripture based on selected theme
    const scripture = themeId && THEME_SCRIPTURE[themeId]
      ? THEME_SCRIPTURE[themeId]
      : pickRandomFromArray(DEFAULT_SCRIPTURES);

    const reflection = onboardingMirrorBackReflection({
      currentSituation: data?.currentSituation,
      spiritualSeeking: data?.spiritualSeeking,
      name: data?.name,
    });

    const anticipation = 'Something is being written for you right now\u00A0\u2014 crafted for exactly where you\u00A0are.';

    return { reflection, verse: scripture.text, verseRef: scripture.ref, anticipation };
  }, [data?.selectedThemes, data?.currentSituation, data?.spiritualSeeking, data?.name]);

  // Track which step we're on (from filtered list). A returning person resumes
  // where they stopped — never on a cutscene, a payoff, or a paywall they have
  // already bought past. An explicit ?startAt= still wins (dev + deep links).
  const [currentStepId, setCurrentStepId] = useState<StepId>(() => {
    // One filter pass for both decisions below — it was being computed here and
    // again inside getInitialOnboardingStepId.
    const filteredStepIds = getFilteredOnboardingSteps(ALL_STEPS, existingUser, {
      autoTrialActive: autoTrialMode,
    }).map(
      (step) => step.id,
    );
    // An explicit ?startAt= wins over a draft, for dev tools and deep links.
    if (requestedStartStepId && filteredStepIds.includes(requestedStartStepId)) {
      return requestedStartStepId as StepId;
    }
    return resolveOnboardingResumeStep({
      savedStepId: restoredDraft?.stepId ?? null,
      allStepIds: ALL_STEP_IDS,
      filteredStepIds,
      // Same guard as the state above: an unusable day must not send them to
      // the reading step with nothing to read.
      hasSampleDevotionalDay: isUsableSampleDevotionalDay(restoredDraft?.sampleDevotionalDay),
      purchasedDuringOnboarding: restoredDraft?.purchasedDuringOnboarding ?? false,
    }) as StepId;
  });


  // Warm re-entry: only for someone who has actually been away a while.
  const [showWelcomeBack, setShowWelcomeBack] = useState(
    () => !!restoredDraft && Date.now() - restoredDraft.savedAt > ONBOARDING_WELCOME_BACK_MIN_AGE_MS,
  );

  // ─── Funnel telemetry (ONB-TELEMETRY-1) ───────────────────────────────────
  // The P0 this instruments threw nothing: people were stranded at the paywall
  // and the app had no way to know anyone had started. Step ids and bucketed
  // ages only — never an answer, a name, a devotional, or the device id.
  //
  // A resumed session is not a fresh start, so its guard opens already closed
  // and it reports `resumed` instead of a second `started`.
  const onboardingStartedRef = useRef(!!restoredDraft);

  useEffect(() => {
    if (!restoredDraft) return;
    trackOnboardingResumed(restoredDraft.stepId, Date.now() - restoredDraft.savedAt);
  }, [restoredDraft]);

  useEffect(() => {
    trackOnboardingStep(currentStepId);
    // `name` is the first step that asks for anything, and the first one the
    // draft persists from — before it there is no funnel to be in.
    if (currentStepId !== 'name' || onboardingStartedRef.current) return;
    onboardingStartedRef.current = true;
    trackOnboardingStarted(currentStepId);
  }, [currentStepId, restoredDraft]);

  // Dev: step picker visibility + show-all toggle
  const [devStepPickerVisible, setDevStepPickerVisible] = useState(false);
  const [devShowAllSteps, setDevShowAllSteps] = useState(false);

  // Chaos particle speed — shared value so Current can freeze smoothly
  const chaosSpeed = useSharedValue(1);
  // Vertical drift — negative = upward. Used on Screen 3.
  const chaosDrift = useSharedValue(0);

  // Screen 2: "still." reveal state
  const [showStillWord, setShowStillWord] = useState(false);

  // Gate taps — prevents advancing while animations are still playing
  const [screenReady, setScreenReady] = useState(false);

  // Drive particle transitions when entering screens
  useEffect(() => {
    if (currentStepId === 'unfoldIntro') {
      // Screen 3: wait a beat, then gently wake particles and drift upward
      // Delay prevents the visual "jump" at transition
      setTimeout(() => {
        chaosSpeed.value = withTiming(0.5, { duration: 4000, easing: Easing.out(Easing.quad) });
      }, 600);
      setTimeout(() => {
        chaosDrift.value = withTiming(-2.5, { duration: 5000, easing: Easing.out(Easing.quad) });
      }, 1200);
    } else if (currentStepId === 'hook') {
      // Reset everything for Screen 1
      chaosSpeed.value = 1;
      chaosDrift.value = 0;
    } else if (currentStepId === 'shockStat') {
      // Shock stat: particles slow to near-still immediately, drift stops
      chaosSpeed.value = withTiming(0.08, { duration: Narrative.linger, easing: Easing.out(Easing.cubic) });
      chaosDrift.value = withTiming(0, { duration: Narrative.linger, easing: Easing.out(Easing.cubic) });
      // When 11% reveals (~3000ms), freeze particles completely
      setTimeout(() => {
        chaosSpeed.value = withTiming(0.01, { duration: Narrative.sweep, easing: Easing.out(Easing.cubic) });
      }, 3000);
    } else if (currentStepId === 'growthGraph') {
      // Screen 10: hope arriving — particles begin slow warm drift upward
      setTimeout(() => {
        chaosSpeed.value = withTiming(0.4, { duration: Narrative.epilogue, easing: Easing.out(Easing.quad) });
      }, 800);
      setTimeout(() => {
        chaosDrift.value = withTiming(-1.5, { duration: 4000, easing: Easing.out(Easing.quad) });
      }, 1500);
    }
  }, [currentStepId]);

  // Track pending auth data to merge into completeOnboarding's setUser/updateUser call.
  const pendingAuthDataRef = useRef<Partial<UserProfile> | null>(null);

  // Always-fresh mirror of `data` for callbacks that fire from setTimeout
  // chains. The choice-step onPress schedules advanceToNextStep 350ms out,
  // which on the LAST step runs completeOnboarding -> saveOnboardingData from
  // that render's STALE closure — silently dropping the final selection
  // (live bug: "3 days" tapped, 7-day series generated; first-run reminder
  // times were dropped the same way).
  const dataRef = useRef(data);
  dataRef.current = data;
  const companionNameInputRef = useRef(companionNameInput);
  companionNameInputRef.current = companionNameInput;
  const companionPersonalityRef = useRef(companionPersonality);
  companionPersonalityRef.current = companionPersonality;

  const onboardingMountedRef = useRef(true);
  useEffect(() => {
    onboardingMountedRef.current = true;
    return () => {
      onboardingMountedRef.current = false;
    };
  }, []);
  const ownsOnboardingWork = (session: number) =>
    onboardingMountedRef.current && isSyncSessionCurrent(session);

  // Track if user is in theme sub-selection mode
  const [themeSelectionMode, setThemeSelectionMode] = useState<'none' | 'theme' | 'type'>('none');

  // Track if we're preparing for discovery (generating adaptive questions)
  const [isPreparingDiscovery, setIsPreparingDiscovery] = useState(false);
  const [preparingQuip, setPreparingQuip] = useState('Contemplating...');

  // AI-generated mirror-back content
  const [aiMirrorBack, setAiMirrorBack] = useState<MirrorBackContent | null>(null);
  const [isLoadingMirrorBack, setIsLoadingMirrorBack] = useState(false);
  // Mirror-back v2: inline correction UI shown instead of immediately going back
  const [showMirrorCorrection, setShowMirrorCorrection] = useState(false);
  const [mirrorBackActionsHeight, setMirrorBackActionsHeight] = useState(0);

  // Re-entering mirrorBack must always offer ratification afresh — without
  // this, one tap of "Let me adjust something" locks the step into
  // correction mode forever (setShowMirrorCorrection(true) had no undo).
  useEffect(() => {
    if (currentStepId === 'mirrorBack') {
      setShowMirrorCorrection(false);
    }
  }, [currentStepId]);
  const [mirrorCorrectionDraft, setMirrorCorrectionDraft] = useState('');

  // Diagnostic round: 3 targeted follow-up questions asked one at a time
  const [diagnosticQuestions, setDiagnosticQuestions] = useState<{ question: string; subtext: string; chips: string[] }[] | null>(null);
  const [isLoadingDiagnostic, setIsLoadingDiagnostic] = useState(false);
  const [diagnosticIndex, setDiagnosticIndex] = useState(0);
  const [diagnosticDraft, setDiagnosticDraft] = useState('');

  // Upcoming event: inline date picker reveal
  const [showUpcomingDatePicker, setShowUpcomingDatePicker] = useState(false);

  // Adaptive question states
  const [adaptedSteps, setAdaptedSteps] = useState<Record<string, { question: string; subtext: string; chips?: string[] }>>({});
  const [isLoadingAdaptive, setIsLoadingAdaptive] = useState(false);
  const ripple1 = useSharedValue(0);
  const ripple2 = useSharedValue(0);
  const ripple3 = useSharedValue(0);

  // Discovery chips — multi-select state per step
  const [selectedChips, setSelectedChips] = useState<Record<string, string[]>>({
    currentSituation: [],
    spiritualSeeking: [],
    aspiration: [],
  });

  const isPremium = existingUser?.isPremium ?? false;
  // Restored from the draft too: dropping it would re-run saveOnboardingData
  // with isPremium false for someone who already paid this walk-through.
  const [purchasedDuringOnboarding, setPurchasedDuringOnboarding] = useState(
    restoredDraft?.purchasedDuringOnboarding ?? false,
  );

  // Transition state for animations
  const isTransitioningRef = useRef(false);
  // The reminder-time step is the in-context ask: the reader just chose when
  // they want a nudge, so the OS permission dialog lands on a "yes".
  const reminderPermissionAskedRef = useRef(false);

  // (data state declared earlier — before mirrorBackText useMemo)

  // UI animation states
  const [showInput, setShowInput] = useState(false);
  const [aboutMeVoiceVisible, setAboutMeVoiceVisible] = useState(false);
  const aboutMeVoiceEnabled = isVoiceCheckInsEnabled();
  const [showListScrollHint, setShowListScrollHint] = useState(true);
  const inputOpacity = useSharedValue(0);
  const scrollViewRef = useRef<ScrollView>(null);
  // The key-people row added by the latest chip tap opens the keyboard on
  // mount; the row clears this once it has focus so a remount (Back into the
  // step) does not reopen the keyboard.
  const lastAddedKeyPersonIdRef = useRef<string | null>(null);
  // Restore a persisted onboarding sample job (survives force-quit + relaunch):
  // the segue then resumes the SAME job instead of submitting a duplicate. Read
  // once via a lazy initializer so getDeviceId() isn't hit on every render.
  const [restoredSampleJob] = useState(() =>
    getOnboardingSampleJob({ deviceId: getDeviceId() }),
  );
  const onboardingJobIdRef = useRef<string | null>(restoredSampleJob?.jobId ?? null);
  const onboardingSubmittedDevotionalIdRef = useRef<string | null>(
    restoredSampleJob?.devotionalId ?? null,
  );
  const onboardingSubmittedRequestRef = useRef<OnboardingSampleGenerationRequest | null>(null);
  const onboardingDevotionalResultRef = useRef<any>(null);
  const [commitmentLevel, setCommitmentLevel] = useState<string>('');
  // The generated sample survives a relaunch with the draft, so a returning
  // person opens the SAME first devotional instead of waiting on a new one.
  const [onboardingDevotionalDay, setOnboardingDevotionalDay] = useState<any>(
    // A persisted day can outlive the shape that wrote it. An unusable one is
    // treated as absent so the segue re-polls rather than rendering a broken
    // reading screen or storing a broken devotional.
    isUsableSampleDevotionalDay(restoredDraft?.sampleDevotionalDay)
      ? restoredDraft?.sampleDevotionalDay
      : null,
  );
  const [onboardingDevotionalId, setOnboardingDevotionalId] = useState<string>(
    restoredDraft?.sampleDevotionalId ?? '',
  );

  // ─── Answer draft autosave (ONB-RESUME-1) ─────────────────────────────────
  // Answers are read from dataRef at write time, so a write scheduled before a
  // keystroke still persists the latest ones. The step and purchase flags come
  // from the closure and are dependencies below.
  const draftRetiredRef = useRef(false);
  const completionStateRef = useRef({ started: false });

  useEffect(() => {
    void refreshRemoteConfig();
  }, []);

  const writeOnboardingDraft = useCallback(() => {
    if (draftRetiredRef.current) return;
    if (!shouldPersistOnboardingDraft(currentStepId)) return;
    if (onboardingDeviceIdRef.current === null) {
      onboardingDeviceIdRef.current = getDeviceId();
    }
    saveOnboardingDraft({
      deviceId: onboardingDeviceIdRef.current,
      stepId: currentStepId,
      data: dataRef.current,
      companionPersonality: companionPersonalityRef.current,
      companionName: companionNameInputRef.current,
      purchasedDuringOnboarding,
      sampleDevotionalId: onboardingDevotionalId || null,
    });
  }, [currentStepId, purchasedDuringOnboarding, onboardingDevotionalId]);

  // The generated day is written once under its own key — see the comment on
  // SAMPLE_DAY_KEY for why it is kept out of the record above.
  useEffect(() => {
    if (!onboardingDevotionalDay) return;
    saveOnboardingSampleDay(onboardingDevotionalDay);
  }, [onboardingDevotionalDay]);

  // The save closure changes on every answer; the controller must not. Keep the
  // newest one in a ref so the controller and the AppState listener are built
  // exactly once.
  const writeOnboardingDraftRef = useRef(writeOnboardingDraft);
  writeOnboardingDraftRef.current = writeOnboardingDraft;

  // Coalesced write while they answer. The shared controller is used rather
  // than a bare timer for its max-wait ceiling: a plain debounce never fires
  // while someone types steadily under the window, which is exactly the long
  // free-text answers this flow asks for.
  const draftAutosave = useMemo(
    () =>
      createAutosaveController({
        save: () => writeOnboardingDraftRef.current(),
        debounceMs: ONBOARDING_DRAFT_DEBOUNCE_MS,
        maxWaitMs: ONBOARDING_DRAFT_MAX_WAIT_MS,
      }),
    [],
  );

  useEffect(() => {
    if (!shouldPersistOnboardingDraft(currentStepId)) return;
    draftAutosave.schedule();
  }, [data, companionPersonality, companionNameInput, currentStepId, draftAutosave]);

  // Land the pending write before iOS suspends the app — the debounce window is
  // exactly the gap that used to lose the last answer on a force-quit.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (!shouldFlushAutosaveOnAppState(nextState)) return;
      draftAutosave.flush();
    });
    return () => subscription.remove();
  }, [draftAutosave]);
  const [featureSummaryPage, setFeatureSummaryPage] = useState(0);

  // Animated styles
  const inputAnimatedStyle = useAnimatedStyle(() => ({
    opacity: inputOpacity.value,
  }));

  // A ring at rest (value 0) is hidden. The ripple is off on the diagnostic
  // step, with Reduce Motion, and during each ring's start delay, and a resting
  // ring read as a static circle around the mascot.
  const ripple1Style = useAnimatedStyle(() => ({
    opacity: ripple1.value > 0 ? 0.35 - ripple1.value * 0.35 : 0,
    transform: [{ scale: 0.35 + ripple1.value * 1.5 }],
  }));

  const ripple2Style = useAnimatedStyle(() => ({
    opacity: ripple2.value > 0 ? 0.3 - ripple2.value * 0.3 : 0,
    transform: [{ scale: 0.35 + ripple2.value * 1.5 }],
  }));

  const ripple3Style = useAnimatedStyle(() => ({
    opacity: ripple3.value > 0 ? 0.25 - ripple3.value * 0.25 : 0,
    transform: [{ scale: 0.35 + ripple3.value * 1.5 }],
  }));

  useEffect(() => {
    if (!isLoadingAdaptive || reducedMotion) {
      ripple1.value = 0;
      ripple2.value = 0;
      ripple3.value = 0;
      return;
    }

    ripple1.value = withRepeat(
      withTiming(1, { duration: Loop.drift, easing: Easing.out(Easing.ease) }),
      -1,
      false
    );
    ripple2.value = withDelay(
      550,
      withRepeat(withTiming(1, { duration: Loop.drift, easing: Easing.out(Easing.ease) }), -1, false)
    );
    ripple3.value = withDelay(
      1100,
      withRepeat(withTiming(1, { duration: Loop.drift, easing: Easing.out(Easing.ease) }), -1, false)
    );
  }, [isLoadingAdaptive, reducedMotion, ripple1, ripple2, ripple3]);

  // Generate AI mirror-back when reaching that step
  useEffect(() => {
    if (currentStepId === 'mirrorBack' && !aiMirrorBack && !isLoadingMirrorBack) {
      const session = captureSyncSession();
      if (!ownsOnboardingWork(session)) return;
      setIsLoadingMirrorBack(true);
      generateMirrorBackText({
        selectedThemes: data.selectedThemes,
        selectedType: data.selectedType,
        emotionalState: '',
        currentSituation: data.currentSituation,
        faithImpact: '',
        spiritualSeeking: data.spiritualSeeking || data.aspiration,
        name: data.name,
        aboutMe: data.aboutMe,
        relationshipWithGod: data.relationshipWithGod,
        growthGoals: data.growthGoals,
        obstacles: data.obstacles,
      }, session)
        .then(({ content }) => {
          if (!ownsOnboardingWork(session)) return;
          setAiMirrorBack(content);
          // Stored whenever a working read is shown, regardless of whether the
          // user later ratifies or corrects it.
          if (content.workingRead) {
            setData((prev) => ({ ...prev, mirrorWorkingRead: content.workingRead }));
          }
        })
        .catch((err) => {
          if (err instanceof SyncSessionInvalidatedError || !ownsOnboardingWork(session)) return;
          logger.warn('[MirrorBack] Generation failed, using fallback:', err);
          setAiMirrorBack(mirrorBackContent);
        })
        .finally(() => {
          if (!ownsOnboardingWork(session)) return;
          setIsLoadingMirrorBack(false);
        });
    }
  }, [currentStepId]);

  // Diagnostic round: fetch the 3 targeted follow-up questions when entering the
  // step. Auto-skips silently (no error UI) if the user left currentSituation
  // empty, or if generation fails for any reason — generateDiagnosticQuestions
  // returns null on any failure, with no legacy fallback.
  useEffect(() => {
    if (currentStepId !== 'diagnosticRound') return;
    if (diagnosticQuestions !== null) return;

    const situation = data.currentSituation.trim();
    if (!situation) {
      advanceToNextStep();
      return;
    }

    // Each visit owns its request. Leaving cancels this work so a later visit
    // can start a replacement. The cancelled result must not apply questions,
    // skip the step, or clear a newer entry's loading flag.
    let cancelled = false;
    const session = captureSyncSession();
    if (!ownsOnboardingWork(session)) return;

    setIsLoadingDiagnostic(true);
    generateDiagnosticQuestions({
      aboutMe: data.aboutMe,
      currentSituation: data.currentSituation,
      growthGoals: data.growthGoals,
      obstacles: data.obstacles,
      relationshipWithGod: data.relationshipWithGod,
      selectedThemes: data.selectedThemes,
      selectedType: data.selectedType,
    }, session)
      .then((result) => {
        if (cancelled || !ownsOnboardingWork(session)) return;
        if (result && result.questions.length > 0) {
          setDiagnosticIndex(0);
          setDiagnosticDraft('');
          setDiagnosticQuestions(result.questions);
        } else {
          advanceToNextStep();
        }
      })
      .catch((err) => {
        if (cancelled || err instanceof SyncSessionInvalidatedError || !ownsOnboardingWork(session)) return;
        advanceToNextStep();
      })
      .finally(() => {
        if (cancelled || !ownsOnboardingWork(session)) return;
        setIsLoadingDiagnostic(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentStepId]);

  // Keyboard height tracking for scroll adjustment
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // Filter steps based on what we already know
  const STEPS = useMemo(() => {
    // Dev: bypass all filtering to show every screen
    if (__DEV__ && devShowAllSteps) return ALL_STEPS;

    return getFilteredOnboardingSteps(ALL_STEPS, existingUser, {
      selectedMainOption: data.selectedMainOption,
      selectedType: data.selectedType,
      autoTrialActive: autoTrialMode,
    });
  }, [existingUser, data.selectedMainOption, data.selectedType, autoTrialMode, devShowAllSteps]);

  // Find current step from filtered STEPS array
  const step = useMemo(() => STEPS.find((s) => s.id === currentStepId), [STEPS, currentStepId]);
  // The length cards stay put while their step is on screen, even if a config refresh lands.
  // Before the first config answer they follow it, so a cold start cannot lock in "30 days".
  const lengthOptions = useFrozenWhile(
    currentStepId === 'devotionalLength' && chapteredSeries.settled,
    seriesLengthOptions(chapteredSeries.enabled),
  );
  const baseStep = ALL_STEPS.find((s) => s.id === currentStepId);

  // Helper to get the index of current step in STEPS array
  const currentStepIndex = useMemo(() => {
    return STEPS.findIndex((s) => s.id === currentStepId);
  }, [STEPS, currentStepId]);
  const isLastStep = currentStepIndex === STEPS.length - 1;
  const stepLayoutMode = getOnboardingStepLayoutMode({
    baseStepType: baseStep?.type,
    themeSelectionMode,
    stepType: step?.type,
  });

  useEffect(() => {
    if (step || STEPS.length === 0) return;

    // Don't auto-advance if we're in a theme/type sub-mode selection (wait for user to complete selection)
    if (baseStep?.type === 'themeType' && themeSelectionMode !== 'none') {
      return;
    }

    const allOrder = ALL_STEPS.map((s) => s.id);
    const currentOrder = allOrder.indexOf(currentStepId);
    const fallback =
      STEPS.find((s) => allOrder.indexOf(s.id) > currentOrder) ||
      STEPS[STEPS.length - 1] ||
      STEPS[0];

    if (fallback?.id && fallback.id !== currentStepId) {
      setCurrentStepId(fallback.id as StepId);
    }
  }, [step, STEPS, currentStepId, themeSelectionMode, baseStep?.type]);

  const getStepIds = () => STEPS.map((s) => s.id);

  // Get display text for current step (adaptive or default)
  const getStepQuestion = () => {
    if (!step) return '';
    // Character study gets "Who" instead of "Which"
    if (step.id === 'studySubject' && data.selectedType === 'character_study') {
      return 'Who would you like to study?';
    }
    // Diagnostic round rotates through 3 server-generated questions, one at a time
    if (step.id === 'diagnosticRound') {
      return diagnosticQuestions?.[diagnosticIndex]?.question ?? '';
    }
    const adapted = adaptedSteps[step.id];
    return adapted?.question ?? step.question;
  };

  const getStepSubtext = () => {
    if (!step) return '';
    if (step.id === 'diagnosticRound') {
      return diagnosticQuestions?.[diagnosticIndex]?.subtext ?? '';
    }
    const adapted = adaptedSteps[step.id];
    return adapted?.subtext ?? step.subtext;
  };

  // Check if current step can proceed
  const canProceed = () => {
    if (!step) return false;
    if (step.id === 'currentSituation') return canSaveLifeContext(data.currentSituation);

    // For themeType step
    if (baseStep?.type === 'themeType') {
      if (themeSelectionMode === 'none') {
        return !!data.selectedMainOption;
      }
      if (themeSelectionMode === 'theme') {
        return data.selectedThemes.length > 0;
      }
      if (themeSelectionMode === 'type') {
        return !!data.selectedType;
      }
    }

    // For studySubject step
    if (baseStep?.type === 'studySubject') {
      return !!data.selectedStudySubject;
    }

    // For multiSelect inputs — at least 1 pill selected
    if (step.type === 'multiSelect') {
      const arr = data[step.id as keyof OnboardingData];
      return Array.isArray(arr) && arr.length > 0;
    }

    // For text/multiline inputs
    if (step.type === 'text' || step.type === 'multiline') {
      const value = data[step.id as keyof OnboardingData];
      // Discovery steps can proceed with chips OR typed text
      const chips = selectedChips[step.id] ?? [];
      if (chips.length > 0) return true;
      if (typeof value === 'string') {
        return value.trim().length > 0;
      }
    }

    // For choice inputs
    if (step.type === 'choice' || step.type === 'timeChoice') {
      const value = data[step.id as keyof OnboardingData];
      return value !== undefined && value !== '';
    }

    // Mirror-back, AI consent, founder note, companion naming, style preferences, cinematic steps, and three-step paywall always allow proceeding
    if (step.type === 'mirrorBack' || step.type === 'founderNote' || step.type === 'featureSummary' || step.type === 'devotionalSegue' || step.type === 'readDevotional' || step.type === 'stylePreferences1' || step.type === 'stylePreferences2' || step.type === 'threeStepPaywall' || step.type === 'purchaseConfirmation' || step.type === 'shockStat' || step.type === 'growthGraph' || step.type === 'vulnerabilityValidation' || step.type === 'celebration' || step.type === 'commitment1' || step.type === 'commitment2') {
      return true;
    }

    return true;
  };

  // Handle typewriter animation complete
  const handleTypewriterComplete = () => {
    setShowInput(true);
    inputOpacity.value = withTiming(1, { duration: Duration.slow });
  };

  // Save all onboarding data to the store (without navigating).
  // Called by completeOnboarding and also before pushing to paywall so the
  // paywall can navigate directly to /generating on purchase success.
  const saveOnboardingData = useCallback((premiumOverride?: boolean) => {
    const isPrem = premiumOverride ?? purchasedDuringOnboarding;
    const pendingAuth = pendingAuthDataRef.current ?? {};
    // Read through the ref, never the closure — see dataRef above.
    const data = dataRef.current;
    // An empty field sends no name, never a default. Omitting the field keeps
    // a name saved on another device that this one has not loaded yet.
    const companionName = resolveCompanionNameToPersist(companionNameInputRef.current) || undefined;
    // A blank or skipped life answer keeps the saved context.
    const wroteSituation = hasLifeContextAnswer(data.currentSituation);
    const lifeDraftState = useUnfoldStore.getState();
    if (lifeDraftState.lifeContextDraft === data.currentSituation) lifeDraftState.setLifeContextDraft(null);
    // Submitting the intake ends its unsent answer; the next new series opens blank.
    if (lifeDraftState.newSeriesLifeDraft) lifeDraftState.setNewSeriesLifeDraft(null);

    if (existingUser) {
      updateUser({
        name: data.name,
        aboutMe: data.aboutMe,
        companionName,
        companionPersonality: companionPersonalityRef.current,
        currentSituation: wroteSituation ? data.currentSituation : existingUser.currentSituation ?? '',
        emotionalState: '',
        faithImpact: '',
        spiritualSeeking: data.spiritualSeeking || data.aspiration,
        growthGoals: data.growthGoals,
        obstacles: data.obstacles,
        relationshipWithGod: data.relationshipWithGod,
        bibleFrequency: data.bibleFrequency,
        readingDuration: data.readingDuration,
        devotionalLength: data.devotionalLength,
        reminderTime: data.reminderTime,
        bibleTranslation: data.bibleTranslation as BibleTranslation,
        hasCompletedOnboarding: true,
        writingStyle: { tone: data.tone, depth: data.depth, faithBackground: data.faithBackground, lifeStage: data.lifeStage },
        ...(shapeKeyPeople(data.keyPeople).length > 0 ? { keyPeople: shapeKeyPeople(data.keyPeople) } : {}),
        // Per-series fields overwrite unconditionally: a new series must never
        // inherit a previous pass's direction/event/answers/read (review finding).
        // "Just guide me" after a book study must not generate that study again.
        selectedTheme: data.selectedThemes[0],
        selectedType: data.selectedType,
        selectedStudySubject: data.selectedStudySubject,
        upcomingEvent: shapeUpcomingEvent(data.upcomingEvent),
        diagnosticAnswers: data.diagnosticAnswers.length > 0 ? data.diagnosticAnswers : undefined,
        mirrorWorkingRead: data.mirrorWorkingRead || undefined,
        mirrorCorrection: data.mirrorCorrection || undefined,
        ...pendingAuth,
        ...(isPrem ? { isPremium: true } : {}),
      });
      setCompanionName(companionName ?? null);
    } else {
      setUser({
        name: data.name,
        aboutMe: data.aboutMe,
        companionName,
        companionPersonality: companionPersonalityRef.current,
        personaTraits: [],
        currentSituation: data.currentSituation,
        emotionalState: '',
        faithImpact: '',
        spiritualSeeking: data.spiritualSeeking || data.aspiration,
        growthGoals: data.growthGoals,
        obstacles: data.obstacles,
        relationshipWithGod: data.relationshipWithGod,
        bibleFrequency: data.bibleFrequency,
        readingDuration: data.readingDuration,
        devotionalLength: data.devotionalLength,
        reminderTime: data.reminderTime,
        dailyReminderEnabled: true,
        hasCompletedOnboarding: true,
        hasCompletedStyleOnboarding: true,
        isPremium: isPrem,
        fontSize: 'medium',
        writingStyle: { tone: data.tone, depth: data.depth, faithBackground: data.faithBackground, lifeStage: data.lifeStage },
        bibleTranslation: data.bibleTranslation as BibleTranslation,
        themeMode: 'dark',
        accentTheme: 'gold',
        readingFont: 'source-serif',
        preferredVoice: 'arman',
        ...(data.selectedThemes.length > 0 ? { selectedTheme: data.selectedThemes[0] } : {}),
        ...(data.selectedType ? { selectedType: data.selectedType } : {}),
        ...(data.selectedStudySubject ? { selectedStudySubject: data.selectedStudySubject } : {}),
        ...(shapeKeyPeople(data.keyPeople).length > 0 ? { keyPeople: shapeKeyPeople(data.keyPeople) } : {}),
        // Per-series fields overwrite unconditionally: a new series must never
        // inherit a previous pass's event/answers/read (review finding).
        upcomingEvent: shapeUpcomingEvent(data.upcomingEvent),
        diagnosticAnswers: data.diagnosticAnswers.length > 0 ? data.diagnosticAnswers : undefined,
        mirrorWorkingRead: data.mirrorWorkingRead || undefined,
        mirrorCorrection: data.mirrorCorrection || undefined,
        ...pendingAuth,
      });
      setCompanionName(companionName ?? null);
    }
  }, [data, existingUser, updateUser, setUser, setCompanionName, purchasedDuringOnboarding]);

  const retireDraftAutosave = useCallback(() => {
    draftRetiredRef.current = true;
    draftAutosave.cancel();
  }, [draftAutosave]);

  const navigateCompletion = useCallback((target: '/generating' | '/(tabs)/(today)') => {
    router.replace(target);
  }, [router]);

  const persistFirstReading = useCallback(() => {
    if (!isUsableSampleDevotionalDay(onboardingDevotionalDay) || !onboardingDevotionalId) return;
    const answers = dataRef.current;
    persistOnboardingFirstReading({
      id: onboardingDevotionalId,
      day: onboardingDevotionalDay,
      userContext: {
        name: answers.name,
        aboutMe: answers.aboutMe,
        currentSituation: answers.currentSituation,
        emotionalState: '',
      },
    });
  }, [onboardingDevotionalDay, onboardingDevotionalId]);

  // Complete onboarding: save data + navigate through runOnboardingCompletion.
  const proceedToGeneration = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const intent = readAutoTrialIntent();
    const mode = autoTrialMode && intent?.status === 'purchased' ? 'auto_trial' : 'generated';
    if (mode === 'generated') {
      ensureInitialGenerationRequestId();
    }
    void runOnboardingCompletion(completionStateRef.current, mode, {
      retireDraftAutosave,
      clearSampleJob: () => {
        clearOnboardingSampleJob();
      },
      applyProfileOverrides: () => {
        dataRef.current = applyAutoTrialProfileOverrides(dataRef.current, readAutoTrialIntent());
      },
      saveProfile: () => {
        saveOnboardingData();
      },
      persistFirstReading,
      flushStoreAsync: async () => {
        await flushUnfoldStorePersistAsync();
      },
      clearDraft: () => {
        clearOnboardingDraft();
      },
      trackCompleted: (outcome) => trackOnboardingCompleted(outcome, { isFirstRun: true }),
      navigate: navigateCompletion,
    });
  }, [autoTrialMode, navigateCompletion, persistFirstReading, retireDraftAutosave, saveOnboardingData]);

  /**
   * "I'll decide later" on the three-step paywall.
   *
   * The paywall used to have no exit but a purchase, so anyone who wanted time
   * to think had to force-quit — and lost every answer with it. This lands them
   * in the app instead: profile saved, sample devotional in hand, nothing
   * generated. Creation from Today still meets the paywall through
   * useCreationGate, and re-entering onboarding later skips the marketing steps
   * for a completed user and asks only what is still missing.
   */
  const handleDecideLater = useCallback(() => {
    void runOnboardingCompletion(completionStateRef.current, 'deferred', {
      retireDraftAutosave,
      clearSampleJob: () => {
        clearOnboardingSampleJob();
      },
      applyProfileOverrides: () => undefined,
      saveProfile: () => {
        saveOnboardingData();
      },
      persistFirstReading,
      flushStoreAsync: async () => {
        await flushUnfoldStorePersistAsync();
      },
      clearDraft: () => {
        clearOnboardingDraft();
      },
      trackCompleted: (outcome) => trackOnboardingCompleted(outcome, { isFirstRun: true }),
      navigate: navigateCompletion,
    });
  }, [
    navigateCompletion,
    persistFirstReading,
    retireDraftAutosave,
    saveOnboardingData,
  ]);

  const completeOnboarding = proceedToGeneration;

  // Advance to next step
  const advanceToNextStep = useCallback(() => {
    const currentIdx = STEPS.findIndex((s) => s.id === currentStepId);
    if (currentIdx >= STEPS.length - 1) {
      // Last step — complete onboarding
      completeOnboarding();
      return;
    }

    const nextStepId = STEPS[currentIdx + 1].id as StepId;

    LayoutAnimation.configureNext({
      duration: Duration.normal,
      create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
      update: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
      delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
    });

    setCurrentStepId(nextStepId);
    setScreenReady(false);
    setShowStillWord(false);
    setShowInput(false);
    setShowListScrollHint(true);
    inputOpacity.value = 0;
  }, [STEPS, currentStepId, inputOpacity, completeOnboarding]);

  const handleOnboardingPurchaseSuccess = useCallback(async (exit: VerifiedEntitlementExit) => {
    if (onboardingDeviceIdRef.current === null) {
      onboardingDeviceIdRef.current = getDeviceId();
    }
    const deviceId = onboardingDeviceIdRef.current;
    const decision = await resolveVerifiedEntitlementExit({
      exit,
      surface: 'onboarding_paywall',
      deviceId,
      profile: existingUser
        ? { hasCompletedOnboarding: existingUser.hasCompletedOnboarding === true }
        : null,
    });
    runOnboardingPurchaseSuccess({
      decision,
      saveDraft: () => {
        saveOnboardingDraft({
          deviceId,
          stepId: 'purchaseConfirmation',
          data: dataRef.current,
          companionPersonality: companionPersonalityRef.current,
          companionName: companionNameInputRef.current,
          purchasedDuringOnboarding: true,
          sampleDevotionalId: onboardingDevotionalId || null,
        });
      },
      setPurchased: () => {
        setPurchasedDuringOnboarding(true);
      },
      setAutoTrialMode,
      markPremium: () => {
        updateUser({ isPremium: true });
      },
      advance: () => {
        advanceToNextStep();
      },
    });
  }, [advanceToNextStep, existingUser, onboardingDevotionalId, updateUser]);


  // Handle next button press
  const handleNext = () => {
    // Prevent double-clicks during transitions
    if (isTransitioningRef.current) return;

    if (step?.id === 'reminderTime' && !reminderPermissionAskedRef.current) {
      reminderPermissionAskedRef.current = true;
      isTransitioningRef.current = true;
      void askNotificationPermissionInContext({
        trigger: 'reminder_time',
        registration: 'background',
      })
        .catch((error) => logger.warn('[onboarding] reminder permission ask failed', error))
        .finally(() => {
          isTransitioningRef.current = false;
          handleNext();
        });
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    // Handle theme type selection sub-modes
    if (baseStep?.type === 'themeType') {
      if (themeSelectionMode === 'none' && data.selectedMainOption) {
        // User selected main option, now enter sub-mode or advance for guided
        if (data.selectedMainOption === 'theme') {
          LayoutAnimation.configureNext({
            duration: Duration.normal,
            create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
            update: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
          });
          setThemeSelectionMode('theme');
          return;
        } else if (data.selectedMainOption === 'type') {
          LayoutAnimation.configureNext({
            duration: Duration.normal,
            create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
            update: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
          });
          setThemeSelectionMode('type');
          return;
        } else if (data.selectedMainOption === 'guided') {
          // Guided mode - show preparation screen then advance to discovery
          startDiscoveryPreparation('guided');
          return;
        }
      } else if (themeSelectionMode !== 'none') {
        // In sub-mode with selection made
        if (themeSelectionMode === 'theme' && data.selectedThemes.length > 0) {
          startDiscoveryPreparation('theme');
          return;
        } else if (themeSelectionMode === 'type' && data.selectedType) {
          // Check if we need subject selection
          const needsSubject = TYPES_WITH_SUBJECT_SELECTION.includes(data.selectedType);
          if (needsSubject && !data.selectedStudySubject) {
            // Need to select subject first
            advanceToNextStep();
            return;
          }
          startDiscoveryPreparation('type');
          return;
        }
      }
    }

    // If on subject-selection step, prepare discovery before moving on
    if (baseStep?.type === 'studySubject' && data.selectedStudySubject) {
      startDiscoveryPreparation('type');
      return;
    }

    // Default: advance to next step
    // BUT: Never advance if we're in a themeType sub-mode (safety guard)
    if (baseStep?.type === 'themeType' && themeSelectionMode !== 'none') {
      return;
    }

    // Merge discovery chips into the text value before advancing
    // Also compute the merged value synchronously for adaptive question generation
    let mergedCurrentAnswer: string | undefined;
    const discoveryStepIds = ['spiritualSeeking'];
    if (discoveryStepIds.includes(currentStepId)) {
      const chips = selectedChips[currentStepId] ?? [];
      const currentText = (data[currentStepId as keyof OnboardingData] as string || '').trim();
      if (chips.length > 0) {
        const chipPrefix = chips.join(', ');
        // Merge: "Anxious, Searching — I've been thinking about..."
        const merged = currentText
          ? `${chipPrefix} — ${currentText}`
          : chipPrefix;
        mergedCurrentAnswer = merged;
        setData((prev) => ({ ...prev, [currentStepId]: merged }));
      } else if (currentText) {
        mergedCurrentAnswer = currentText;
      }
    }

    // Fire-and-forget: trigger the one-off onboarding sample devotional after aspiration
    // so content generates in the background while the user continues through buffer screens.
    if (currentStepId === 'aspiration') {
      const nextSampleGenerationRequest = buildOnboardingSampleGenerationRequest({
        answers: data,
        existingUser,
      });
      if (shouldStartOnboardingSampleGeneration({
        currentStepId,
        existingJobId: onboardingJobIdRef.current,
        existingDevotionalDay: onboardingDevotionalDay,
        submittedRequest: onboardingSubmittedRequestRef.current,
        nextRequest: nextSampleGenerationRequest,
      })) {
        // Accepted race (~30-45s): if a changed-context resubmit lands while the
        // original is pending/processing, backend dedupe can return its old jobId,
        // leaving this session on the stale sample.
        const session = captureSyncSession();
        const originatingDeviceId = getDeviceId();
        submitGenerationJob({ ...nextSampleGenerationRequest, session }).then(({ jobId, devotionalId }) => {
          if (!isSyncSessionCurrent(session)) return;
          onboardingJobIdRef.current = jobId;
          onboardingSubmittedDevotionalIdRef.current = devotionalId ?? null;
          onboardingSubmittedRequestRef.current = nextSampleGenerationRequest;
          saveOnboardingSampleJob({ jobId, devotionalId: devotionalId ?? null, deviceId: originatingDeviceId });
          logger.log('[Onboarding] Sample generation triggered, jobId:', jobId);
        }).catch((err) => {
          if (err instanceof SyncSessionInvalidatedError) return;
          logger.warn('[Onboarding] Background sample generation failed:', err);
        });
      }
    }

    // Dismiss keyboard first to prevent layout shift during animation
    Keyboard.dismiss();

    // If leaving an adaptive discovery step, generate the next adaptive question
    const adaptiveNextMap: Record<string, string> = {
      currentSituation: 'spiritualSeeking',
    };
    const nextAdaptiveStepId = adaptiveNextMap[currentStepId];
    if (nextAdaptiveStepId && baseStep?.adaptive) {
      // Fire-and-forget: generate adaptive question in background while advancing
      // The question will be ready by the time the typewriter finishes on the next step
      // Pass the merged answer directly since setData is async and data won't be updated yet
      generateNextAdaptiveQuestion(nextAdaptiveStepId, mergedCurrentAnswer);
    }

    // Small delay to let keyboard fully dismiss before animating
    isTransitioningRef.current = true;
    setShowInput(false);
    setShowListScrollHint(true);
    inputOpacity.value = 0;

    setTimeout(() => {
      advanceToNextStep();
      // Reset transitioning flag after animation duration
      setTimeout(() => { isTransitioningRef.current = false; }, 250);
    }, 50);
  };

  // Handle back button
  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (currentStepId === 'featureSummary' && featureSummaryPage > 0) {
      setFeatureSummaryPage((prev) => Math.max(prev - 1, 0));
      return;
    }

    // If in theme sub-mode, go back to main selection (but stay on same step)
    if (themeSelectionMode !== 'none') {
      setThemeSelectionMode('none');
      return;
    }

    // If on main selection screen with a selection, clear it
    if (baseStep?.type === 'themeType' && themeSelectionMode === 'none' && data.selectedMainOption) {
      setData((prev) => ({ ...prev, selectedMainOption: undefined }));
      return;
    }

    const prevStepId = resolveOnboardingBackTarget({
      stepIds: STEPS.map((s) => s.id),
      currentStepId,
      purchasedDuringOnboarding,
      entryStepId: isNewSeriesFlow ? requestedStartStepId ?? 'themeType' : undefined,
    }) as StepId | null;
    if (!prevStepId && isNewSeriesFlow) {
      Keyboard.dismiss();
      // Leaving before a new series is asked for keeps the current one.
      forgetReplacedSeriesUnlessPending();
      router.dismissTo('/(tabs)/(today)');
      return;
    }
    if (prevStepId) {

      // Dismiss keyboard first to prevent layout shift
      Keyboard.dismiss();

      LayoutAnimation.configureNext({
        duration: Duration.normal,
        create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
        update: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
        delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
      });

      // Reset particle + animation state when navigating back
      chaosSpeed.value = withTiming(1, { duration: Narrative.reveal, easing: Easing.out(Easing.cubic) });
      chaosDrift.value = withTiming(0, { duration: Narrative.reveal, easing: Easing.out(Easing.cubic) });
      setShowStillWord(false);
      setScreenReady(false);

      if (currentStepId === 'featureSummary') {
        setFeatureSummaryPage(0);
      }

      setCurrentStepId(prevStepId);
      setShowInput(false);
      inputOpacity.value = 0;
    }
  };

  // Prepare discovery by generating adaptive questions
  const startDiscoveryPreparation = async (_selectionType: 'theme' | 'type' | 'guided') => {
    setIsPreparingDiscovery(true);
    setPreparingQuip(getRandomLoadingQuip());

    // Rotate through quips
    const quipInterval = setInterval(() => {
      setPreparingQuip(getRandomLoadingQuip());
    }, 2000);

    try {
      const firstQuestion = { question: LIFE_CONTEXT_QUESTION, subtext: LIFE_CONTEXT_INVITATION };

      // Set the first adaptive question immediately
      setAdaptedSteps((prev) => ({ ...prev, currentSituation: firstQuestion }));
    } finally {
      clearInterval(quipInterval);
      setIsPreparingDiscovery(false);

      // Advance to discovery
      LayoutAnimation.configureNext({
        duration: Duration.slow,
        create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
        update: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
        delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
      });

      // Reset theme selection mode before advancing
      setThemeSelectionMode('none');
      setCurrentStepId('currentSituation');
      // Enter like advanceToNextStep does: the question types in first, then
      // its answer controls fade in. Without this the input mounted mid-reveal.
      setShowInput(false);
      inputOpacity.value = 0;
    }
  };

  // Generate AI adaptive question for the next discovery step
  // currentAnswerOverride: pass the merged chips+text for the step we're leaving,
  // since setData is async and data[currentStepId] won't reflect the merge yet
  const generateNextAdaptiveQuestion = async (nextStepId: string, currentAnswerOverride?: string) => {
    // Collect previous Q&A from all answered discovery steps
    const discoverySteps = ['currentSituation', 'spiritualSeeking'];
    const previousAnswers: { question: string; answer: string }[] = [];

    // The step immediately before nextStepId is the one we're leaving
    const leavingStepIdx = discoverySteps.indexOf(nextStepId) - 1;
    const leavingStepId = leavingStepIdx >= 0 ? discoverySteps[leavingStepIdx] : null;

    for (const stepId of discoverySteps) {
      if (stepId === nextStepId) break; // Stop before the next step
      // Use the override for the step we're leaving (data state hasn't updated yet)
      const answer = (stepId === leavingStepId && currentAnswerOverride !== undefined)
        ? currentAnswerOverride
        : data[stepId as keyof OnboardingData];
      if (typeof answer === 'string' && answer.trim()) {
        const adapted = adaptedSteps[stepId];
        const baseStepDef = STEPS.find((s) => s.id === stepId);
        previousAnswers.push({
          question: adapted?.question ?? baseStepDef?.question ?? '',
          answer: answer.trim(),
        });
      }
    }

    if (previousAnswers.length === 0) return; // No context to adapt from

    // Determine step position for the prompt
    const positionMap: Record<string, 'opening' | 'depth' | 'bridge' | 'longing'> = {
      currentSituation: 'opening',
      spiritualSeeking: 'longing',
    };
    const stepPosition = positionMap[nextStepId] ?? 'depth';

    // Get fallback from STEPS definition
    const nextStepDef = STEPS.find((s) => s.id === nextStepId);
    const fallbackQuestion = {
      question: nextStepDef?.question ?? "Tell me more about that.",
      subtext: nextStepDef?.subtext ?? "Take your time.",
    };

    const session = captureSyncSession();
    if (!ownsOnboardingWork(session)) return;

    setIsLoadingAdaptive(true);
    try {
      const result = await generateAdaptiveQuestion(previousAnswers, fallbackQuestion, stepPosition, {
        growthGoals: data.growthGoals,
        obstacles: data.obstacles,
        relationshipWithGod: data.relationshipWithGod,
      }, session);
      if (!ownsOnboardingWork(session)) return;
      setAdaptedSteps((prev) => ({
        ...prev,
        [nextStepId]: { question: result.question, subtext: result.subtext, chips: result.chips },
      }));
    } catch (err) {
      if (err instanceof SyncSessionInvalidatedError || !ownsOnboardingWork(session)) return;
      // Falls back to default step question (adaptedSteps won't have an entry)
    } finally {
      if (ownsOnboardingWork(session)) {
        setIsLoadingAdaptive(false);
      }
    }
  };

  // Handle list scroll to show/hide scroll hint
  const handleListScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    const isScrolledToBottom = layoutMeasurement.height + contentOffset.y >= contentSize.height - 20;
    if (isScrolledToBottom && showListScrollHint) {
      setShowListScrollHint(false);
    }
  };

  // Get adaptive source indicator for dev mode
  const getAdaptiveSource = () => {
    if (!step?.adaptive) return null;
    const adapted = adaptedSteps[step.id];
    if (!adapted) return 'fallback';
    return 'ai';
  };

  // Check if step is auto-advance (no Continue button needed)
  const isAutoAdvanceStep = (step: { type?: string } | null | undefined) => {
    if (!step) return false;
    return step.type === 'themeType' || step.type === 'studySubject';
  };

  // Render input based on step type
  const renderInput = () => {
    if (!step) return null;

    // Screen 1: Hook question — chaos particles, scatter title, pulsing CTA
    if (step.type === 'hook') {
      return (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
          <TouchableOpacity
            activeOpacity={PressOpacity.none}
            disabled={!screenReady}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              advanceToNextStep();
            }}
            style={{ flexGrow: 1, paddingHorizontal: Spacing['6'], paddingVertical: Spacing['4'] }}
          >
            {/* Heading — left-aligned, scatter letter animation */}
            <View style={{ flexGrow: 1, justifyContent: 'center' }}>
              {/* Each letter is its own element, so VoiceOver spelled the
                  heading out. One label carries the whole sentence. */}
              <View accessible accessibilityLabel={HOOK_HEADLINE}>
                <ScatterTitle
                  text={HOOK_HEADLINE}
                  fontSize={32}
                  baseDelay={400}
                  stagger={60}
                  color={colors.text}
                  onComplete={() => setScreenReady(true)}
                />
              </View>

              {/* Tap anywhere — always rendered to reserve space, opacity controlled */}
              <View style={{ marginTop: Spacing['4'], opacity: screenReady ? 1 : 0 }}>
                <PulsingText
                  text="Tap anywhere to continue"
                  style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, color: colors.textMuted }}
                />
              </View>
            </View>

            {/* Bottom spacer */}
            <View style={{ paddingBottom: Spacing['8'] }} />
          </TouchableOpacity>
        </ScrollView>
      );
    }

    // Screen 2: The feeling — chaos freezes on "still."
    // Typewriter runs the full text. "still." is gold via lastWordColor.
    // Chaos slows during "..." then freezes with haptic on "still."
    if (step.type === 'solution') {
      return (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
          <TouchableOpacity
            activeOpacity={PressOpacity.none}
            disabled={!screenReady}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              advanceToNextStep();
            }}
            style={{ flexGrow: 1, paddingHorizontal: Spacing['6'], paddingVertical: Spacing['4'] }}
          >
            <View style={{ flexGrow: 1, justifyContent: 'center' }}>
              <TypewriterText
                text="All that noise. The searching. The not knowing. You just want to be... still."
                style={{ ...Typography.onboardingHeadline, color: colors.text }}
                charDelay={40}
                delay={300}
                lastWordColor={colors.accent}
                lastWordPause={800}
                onLastWordStart={() => {
                  // Pause starts — slow particles down as tension builds
                  chaosSpeed.value = withTiming(0.15, { duration: Narrative.sweep, easing: Easing.out(Easing.cubic) });
                  // Freeze + haptic when "still." actually appears (after the pause + a beat)
                  setTimeout(() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                    chaosSpeed.value = withTiming(0.02, { duration: Narrative.settle, easing: Easing.out(Easing.cubic) });
                  }, 1800); // well after lastWordPause so "still." is fully visible when freeze hits
                }}
                onComplete={() => {
                  setShowStillWord(true);
                  setScreenReady(true);
                }}
              />

              {/* Tap anywhere — always rendered to reserve space, opacity controlled */}
              <View style={{ marginTop: Spacing['4'], opacity: screenReady ? 1 : 0 }}>
                <PulsingText
                  text="Tap anywhere to continue"
                  style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, color: colors.textMuted }}
                />
              </View>
            </View>

          </TouchableOpacity>
        </ScrollView>
      );
    }

    // Screen 3: Unfold intro — the answer. Particles rise. Gradient fades in.
    if (step.type === 'unfoldIntro') {
      return (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
          <TouchableOpacity
            activeOpacity={PressOpacity.none}
            disabled={!screenReady}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              advanceToNextStep();
            }}
            style={{ flexGrow: 1, paddingHorizontal: Spacing['6'], paddingVertical: Spacing['4'] }}
          >
            <View style={{ flexGrow: 1, justifyContent: 'center' }}>
              <TypewriterText
                text="That's why we built Unfold. God's word, written into your story — so every time you open it, you're already home."
                style={{ ...Typography.onboardingHeadline, color: colors.text }}
                charDelay={35}
                delay={400}
                highlightWord="Unfold"
                highlightColor={colors.accent}
                onComplete={() => setScreenReady(true)}
              />

              {/* Tap anywhere — always rendered to reserve space, opacity controlled */}
              <View style={{ marginTop: Spacing['4'], opacity: screenReady ? 1 : 0 }}>
                <PulsingText
                  text="Tap anywhere to continue"
                  style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, color: colors.textMuted }}
                />
              </View>
            </View>

          </TouchableOpacity>
        </ScrollView>
      );
    }

    if (step.type === 'purchaseConfirmation') {
      const confirmation = getPurchaseConfirmationCopy(autoTrialMode ? 'auto_trial' : 'setup');
      return (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
          <TouchableOpacity
            activeOpacity={PressOpacity.none}
            disabled={!screenReady}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              advanceToNextStep();
            }}
            style={{ flexGrow: 1, paddingHorizontal: Spacing['6'], paddingVertical: Spacing['4'] }}
          >
            <EmberSystem
              variant="ambient"
              direction="both"
              count={16}
              intensity={0.7}
              exclusionZones={ONBOARDING_WELCOME_TEXT_EXCLUSION}
            />
            <View style={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center' }}>
              <ExpoImage
                source={require('../../assets/icon-paywall.png')}
                style={{ width: 42, height: 42, opacity: 0.92, marginBottom: Spacing['6'] }}
                contentFit="contain"
                tintColor={colors.accent}
                cachePolicy="memory-disk"
              />

              <TypewriterText
                text={confirmation.text}
                style={{ fontSize: FontSize.headline, lineHeight: Leading[38], letterSpacing: Tracking.snug, color: colors.text, textAlign: 'center', fontFamily: FontFamily.display }}
                charDelay={34}
                delay={350}
                highlightWord={confirmation.highlightWord}
                highlightColor={colors.accent}
                onComplete={() => setScreenReady(true)}
              />

              <View style={{ marginTop: Spacing['4'], opacity: screenReady ? 1 : 0 }}>
                <PulsingText
                  text="Tap anywhere to continue"
                  style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, color: colors.textMuted }}
                />
              </View>
            </View>
          </TouchableOpacity>
        </ScrollView>
      );
    }

    // Screen 9: Shock stat — pure problem, sit in it
    if (step.type === 'shockStat') {
      return (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
          <TouchableOpacity
            activeOpacity={PressOpacity.none}
            disabled={!screenReady}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              advanceToNextStep();
            }}
            style={{ flexGrow: 1 }}
          >
            <ShockStat
              colors={colors}
              onReady={() => setScreenReady(true)}
            />

            <View style={{ paddingBottom: Spacing['8'], paddingHorizontal: Spacing['6'], opacity: screenReady ? 1 : 0 }}>
              <PulsingText
                text="Tap anywhere to continue"
                style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, color: colors.textMuted }}
              />
            </View>
          </TouchableOpacity>
        </ScrollView>
      );
    }

    // Screen 10: Growth graph — the turn, hope arrives
    if (step.type === 'growthGraph') {
      const userName = data.name || existingUser?.name || '';
      return (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: Spacing['6'],
            paddingTop: Spacing['4'],
            paddingBottom: Spacing['8'],
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <TouchableOpacity
            activeOpacity={PressOpacity.none}
            disabled={!screenReady}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              advanceToNextStep();
            }}
          >
            {/* Personal pivot — first time the app uses their name */}
            <AnimatedText
              entering={FadeIn.duration(Narrative.linger)}
              style={{
                ...Typography.onboardingHeadline,
                color: colors.text,
                marginBottom: Spacing['2'],
              }}
            >
              For you{userName ? `, ${userName}` : ''}, that changes today.
            </AnimatedText>

            <AnimatedText
              entering={FadeIn.delay(beat(3)).duration(Narrative.reveal)}
              style={{
                fontFamily: FontFamily.body,
                fontSize: FontSize.base,
                color: colors.textMuted,
                lineHeight: Leading[24],
                marginBottom: Spacing['8'],
              }}
            >
              Unfold writes devotionals around your life — every day more personal than the last.
            </AnimatedText>

            {/* Growth graph — draws after copy lands */}
            <Animated.View entering={FadeIn.delay(beat(7)).duration(Narrative.settle)}>
              <GrowthGraph
                colors={colors}
                animationDelay={600}
                onDrawComplete={() => {
                  setTimeout(() => setScreenReady(true), 1800);
                }}
              />
            </Animated.View>

            {/* Graph narration copy */}
            <AnimatedText
              entering={FadeIn.delay(beat(16)).duration(Narrative.reveal)}
              style={{
                fontFamily: FontFamily.bodyItalic,
                fontSize: FontSize.body,
                color: colors.text,
                lineHeight: Leading[26],
                marginTop: Spacing['6'],
              }}
            >
              Day 1, it's good. Day 7, it knows your story. Day 30, it feels like it was written by someone who's been walking beside you the whole time.
            </AnimatedText>

            {/* Closer */}
            <AnimatedText
              entering={FadeIn.delay(beat(19)).duration(Narrative.reveal)}
              style={{
                fontFamily: FontFamily.body,
                fontSize: FontSize.sm,
                color: colors.textMuted,
                lineHeight: Leading[22],
                marginTop: Spacing['3'],
              }}
            >
              This is the first adaptive Bible app in the world. Unfold is the only one that grows with you.
            </AnimatedText>

            {/* Tap anywhere */}
            <Animated.View entering={FadeIn.delay(beat(22)).duration(Narrative.settle)} style={{ marginTop: Spacing['8'] }}>
              <PulsingText
                text="Tap anywhere to continue"
                style={{ fontFamily: FontFamily.ui, fontSize: FontSize.subhead, color: colors.textMuted }}
              />
            </Animated.View>
          </TouchableOpacity>
        </ScrollView>
      );
    }

    if (baseStep?.type === 'themeType') {
      // Handle theme type selection
      if (themeSelectionMode === 'none') {
        const selectedMode = data.selectedMainOption;

        return (
          <View style={{ gap: Spacing['0'] }}>
            {/* Theme/Topic option */}
            <TouchableOpacity activeOpacity={PressOpacity.none}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setData((prev) => ({
                  ...prev,
                  selectedMainOption: 'theme',
                  selectedThemes: [],
                  selectedType: undefined,
                  selectedStudySubject: undefined,
                }));
                setThemeSelectionMode('theme');
              }}
            >
              <View style={{
                paddingVertical: Spacing['7'],
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
              }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: Spacing[4] }}>
                  <View style={{
                    width: 56, height: 56, borderRadius: Radius.lg,
                    backgroundColor: isDark ? alpha(colors.accent, 0.15) : alpha(colors.accent, 0.1),
                    justifyContent: 'center', alignItems: 'center',
                  }}>
                    <HeartIcon size={IconSize['2xl']} color={colors.accent} weight="light" />
                  </View>
                  <View style={{ flex: 1, paddingRight: Spacing[2] }}>
                    <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.xl, color: colors.text, letterSpacing: Tracking.tight }}>A theme or topic</Text>
                    <Text style={{ fontFamily: FontFamily.body, fontSize: FontSize.subhead, color: colors.textMuted, marginTop: Spacing[2], lineHeight: Leading[22] }}>
                      Trust, courage, joy, lament, discipline...
                    </Text>
                  </View>
                  <View style={{ marginTop: Spacing['3'] }}>
                    <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.lg, color: colors.accent }}>→</Text>
                  </View>
                </View>
              </View>
            </TouchableOpacity>

            {/* Study Type option */}
            <TouchableOpacity activeOpacity={PressOpacity.none}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setData((prev) => ({
                  ...prev,
                  selectedMainOption: 'type',
                  selectedThemes: [],
                  selectedType: undefined,
                  selectedStudySubject: undefined,
                }));
                setThemeSelectionMode('type');
              }}
            >
              <View style={{
                paddingVertical: Spacing['7'],
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
              }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: Spacing[4] }}>
                  <View style={{
                    width: 56, height: 56, borderRadius: Radius.lg,
                    backgroundColor: isDark ? alpha(colors.accent, 0.15) : alpha(colors.accent, 0.1),
                    justifyContent: 'center', alignItems: 'center',
                  }}>
                    <BookOpenIcon size={IconSize['2xl']} color={colors.accent} weight="light" />
                  </View>
                  <View style={{ flex: 1, paddingRight: Spacing[2] }}>
                    <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.xl, color: colors.text, letterSpacing: Tracking.tight }}>A style of study</Text>
                    <Text style={{ fontFamily: FontFamily.body, fontSize: FontSize.subhead, color: colors.textMuted, marginTop: Spacing[2], lineHeight: Leading[22] }}>
                      Book study, character study, psalms, parables...
                    </Text>
                  </View>
                  <View style={{ marginTop: Spacing['3'] }}>
                    <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.lg, color: colors.accent }}>→</Text>
                  </View>
                </View>
              </View>
            </TouchableOpacity>

            {/* Just guide me option */}
            <TouchableOpacity activeOpacity={PressOpacity.none}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setData((prev) => ({
                  ...prev,
                  selectedMainOption: 'guided',
                  selectedThemes: [],
                  selectedType: undefined,
                  selectedStudySubject: undefined,
                }));
                setThemeSelectionMode('none');
                startDiscoveryPreparation('guided');
              }}
            >
              <View style={{ paddingVertical: Spacing['7'] }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: Spacing[4] }}>
                  <View style={{
                    width: 56, height: 56, borderRadius: Radius.lg,
                    backgroundColor: isDark ? alpha(colors.accent, 0.15) : alpha(colors.accent, 0.1),
                    justifyContent: 'center', alignItems: 'center',
                  }}>
                    <MagicWandIcon size={IconSize['2xl']} color={colors.accent} weight="light" />
                  </View>
                  <View style={{ flex: 1, paddingRight: Spacing[2] }}>
                    <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.xl, color: colors.text, letterSpacing: Tracking.tight }}>Just guide me</Text>
                    <Text style={{ fontFamily: FontFamily.body, fontSize: FontSize.subhead, color: colors.textMuted, marginTop: Spacing[2], lineHeight: Leading[22] }}>
                      We'll craft something based on what you share
                    </Text>
                  </View>
                  <View style={{ marginTop: Spacing['3'] }}>
                    <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.lg, color: colors.accent }}>→</Text>
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          </View>
        );
      }

      if (themeSelectionMode === 'theme') {
        // Group themes by category for better organization
        const themeGroups: Record<string, ThemeCategory[]> = {
          'Inner Life': ['trust', 'identity', 'rest', 'presence'],
          'Heart & Emotion': ['healing', 'joy', 'gratitude', 'lament', 'hope'],
          'Growth & Action': ['purpose', 'courage', 'conviction', 'surrender', 'discipline', 'justice', 'wonder'],
        };

        return (
          <View style={{ flex: 1 }}>
            <View style={{ marginBottom: Spacing['4'] }}>
              <Text
                style={{
                  fontFamily: FontFamily.ui,
                  fontSize: FontSize.footnote,
                  color: data.selectedThemes.length >= 3 ? colors.accent : colors.textMuted,
                }}
              >
                {data.selectedThemes.length >= 3 
                  ? 'Maximum 3 themes selected'
                  : `Select up to 3 themes (${data.selectedThemes.length}/3)`}
              </Text>
            </View>

            <ScrollView
              ref={scrollViewRef}
              showsVerticalScrollIndicator={false}
              onScroll={handleListScroll}
              scrollEventThrottle={16}
            >
              <View style={{ paddingBottom: Spacing[48], gap: Spacing['6'] }}>
                {Object.entries(themeGroups).map(([groupName, themeIds]) => (
                  <View key={groupName} style={{ gap: Spacing['3'] }}>
                    <Text
                      style={{
                        ...Typography.sectionHeader,
                        color: colors.text,
                      }}
                    >
                      {groupName}
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['2.5'] }}>
                      {themeIds.map((themeId) => {
                        const theme = THEME_CATEGORIES.find((t) => t.id === themeId);
                        if (!theme) return null;
                        const isSelected = data.selectedThemes.includes(themeId);
                        const selectionOrder = isSelected 
                          ? data.selectedThemes.indexOf(themeId) + 1 
                          : undefined;
                        const isMaxedOut = data.selectedThemes.length >= 3 && !isSelected;

                        return (
                          <ThemePill
                            key={themeId}
                            theme={{
                              id: theme.id,
                              name: theme.name,
                              description: theme.description,
                              scriptureFocus: theme.scriptureFocus,
                              toneGuidance: theme.toneGuidance,
                              icon: iconMap[themeId] as React.ReactNode,
                            }}
                            isSelected={isSelected}
                            onPress={() => {
                              if (isMaxedOut) return;
                              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                              setData((prev) => {
                                if (prev.selectedThemes.includes(themeId)) {
                                  return { ...prev, selectedThemes: prev.selectedThemes.filter((t) => t !== themeId) };
                                }
                                if (prev.selectedThemes.length >= 3) return prev;
                                return { ...prev, selectedThemes: [...prev.selectedThemes, themeId] };
                              });
                            }}
                            selectionOrder={selectionOrder}
                            colors={colors}
                          />
                        );
                      })}
                    </View>
                  </View>
                ))}
              </View>
            </ScrollView>

            {showListScrollHint && (
              <Animated.View
                entering={FadeIn}
                exiting={FadeOut}
                style={{
                  position: 'absolute',
                  bottom: 0,
                  left: 0,
                  right: 0,
                  height: 60,
                  justifyContent: 'flex-end',
                  alignItems: 'center',
                  paddingBottom: Spacing['2'],
                }}
              >
                <LinearGradient
                  colors={[
                    alpha(colors.background, 0),
                    colors.background
                  ]}
                  style={{
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    height: 60,
                  }}
                />
                <View
                  style={{
                    width: 32,
                    height: 4,
                    borderRadius: Radius.full,
                    backgroundColor: colors.border,
                  }}
                />
              </Animated.View>
            )}
          </View>
        );
      }

      if (themeSelectionMode === 'type') {
        return (
          <View style={{ flex: 1 }}>
            <ScrollView showsVerticalScrollIndicator={false} onScroll={handleListScroll} scrollEventThrottle={16}>
              <View style={{ gap: Spacing['2.5'], paddingBottom: Spacing[48] }}>
                {DEVOTIONAL_TYPES.map((type) => {
                  const isSelected = data.selectedType === type.id;
                  const Icon = iconMap[type.id] || <BookOpenIcon size={IconSize.xl} color={colors.textMuted} weight="regular" />;
                  const needsSubject = TYPES_WITH_SUBJECT_SELECTION.includes(type.id);

                  return (
                    <TouchableOpacity activeOpacity={PressOpacity.none}
                      key={type.id}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        const newType = isSelected ? undefined : type.id;
                        setData((prev) => ({
                          ...prev,
                          selectedType: newType,
                          selectedStudySubject: undefined,
                        }));
                      }}
                    >
                          <View style={{
                            backgroundColor: isSelected ? selectedAccentSurface(colors.accent) : colors.inputBackground,
                            paddingHorizontal: Spacing[5],
                            paddingVertical: Spacing['4'],
                            borderRadius: Radius.md,
                            borderWidth: 1,
                            borderColor: isSelected ? colors.accent : colors.border,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: Spacing['3'],
                          }}>
                            <View style={{ width: 40, height: 40, borderRadius: Radius.chip, backgroundColor: isDark ? alpha(colors.accent, 0.12) : alpha(colors.accent, 0.08), justifyContent: 'center', alignItems: 'center' }}>
                              {Icon}
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.subhead, color: isSelected ? colors.accent : colors.text }}>{type.name}</Text>
                              <Text style={{ fontFamily: FontFamily.body, fontSize: FontSize.footnote, color: colors.textMuted, marginTop: Spacing['0.5'], lineHeight: Leading[18] }}>{type.description}</Text>
                            </View>
                          </View>
                    </TouchableOpacity>
                  );
                })}

                <View
                  style={{
                    marginTop: Spacing['6'],
                    padding: Spacing['4'],
                    backgroundColor: colors.inputBackground,
                    borderRadius: Radius.md,
                    borderWidth: 1,
                    borderColor: colors.border,
                    opacity: 0.7,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing['2.5'] }}>
                    <CrownIcon size={IconSize.lg} color={colors.textMuted} weight="light" />
                    <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, color: colors.textMuted }}>More study types coming soon</Text>
                  </View>
                </View>
              </View>
            </ScrollView>
          </View>
        );
      }

      return null;
    }

    if (baseStep?.type === 'studySubject') {
      const isCharacterStudy = data.selectedType === 'character_study';

      if (isCharacterStudy) {
        const otCharacters = BIBLICAL_CHARACTERS.filter(c => c.testament === 'ot');
        const ntCharacters = BIBLICAL_CHARACTERS.filter(c => c.testament === 'nt');

        const renderCharacterGrid = (characters: typeof BIBLICAL_CHARACTERS) => (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['2.5'] }}>
            {characters.map((char) => {
              const isSelected = data.selectedStudySubject === char.name;
              return (
                <TouchableOpacity activeOpacity={PressOpacity.none}
                  key={char.name}
                  style={{ width: '48%' }}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setData((prev) => ({
                      ...prev,
                      selectedStudySubject: isSelected ? undefined : char.name,
                    }));
                  }}
                >
                  <View style={{
                    backgroundColor: isSelected ? selectedAccentSurface(colors.accent) : colors.inputBackground,
                    paddingHorizontal: Spacing['3.5'],
                    paddingVertical: Spacing[3],
                    borderRadius: Radius.md,
                    borderWidth: 1,
                    borderColor: isSelected ? colors.accent : colors.border,
                    minHeight: 72,
                  }}>
                    <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, color: isSelected ? colors.accent : colors.text }} numberOfLines={1}>{char.name}</Text>
                    <Text style={{ fontFamily: FontFamily.body, fontSize: FontSize.xs, color: colors.textMuted, marginTop: Spacing[1], lineHeight: Leading[16] }} numberOfLines={3}>{char.description}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        );

        return (
          <View style={{ flex: 1 }}>
            <ScrollView showsVerticalScrollIndicator={false} onScroll={handleListScroll} scrollEventThrottle={16}>
              <View style={{ gap: Spacing['2.5'], paddingBottom: Spacing[48] }}>
                <Text style={{ ...Typography.sectionHeader, color: colors.text, marginBottom: Spacing['0.5'] }}>Old Testament</Text>
                {renderCharacterGrid(otCharacters)}

                <Text style={{ ...Typography.sectionHeader, color: colors.text, marginTop: Spacing['2.5'], marginBottom: Spacing['0.5'] }}>New Testament</Text>
                {renderCharacterGrid(ntCharacters)}
              </View>
            </ScrollView>
          </View>
        );
      }

      // Book study — keep original single-column layout
      const subjects = BIBLE_BOOKS_FOR_STUDY.map(book => ({
        id: book.name,
        name: book.name,
        description: book.description,
      }));

      return (
        <View style={{ flex: 1 }}>
          <ScrollView showsVerticalScrollIndicator={false} onScroll={handleListScroll} scrollEventThrottle={16}>
            <View style={{ gap: Spacing['2.5'], paddingBottom: Spacing[48] }}>
              {subjects.map((subject) => {
                const isSelected = data.selectedStudySubject === subject.id;
                return (
                  <TouchableOpacity activeOpacity={PressOpacity.none}
                    key={subject.id}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setData((prev) => ({
                        ...prev,
                        selectedStudySubject: isSelected ? undefined : subject.id,
                      }));
                    }}
                  >
                        <View style={{
                          backgroundColor: isSelected ? selectedAccentSurface(colors.accent) : colors.inputBackground,
                          paddingHorizontal: Spacing[5],
                          paddingVertical: Spacing['3.5'],
                          borderRadius: Radius.md,
                          borderWidth: 1,
                          borderColor: isSelected ? colors.accent : colors.border,
                        }}>
                          <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.base, color: isSelected ? colors.accent : colors.text }}>{subject.name}</Text>
                          <Text style={{ fontFamily: FontFamily.body, fontSize: FontSize.footnote, color: colors.textMuted, marginTop: Spacing[1], lineHeight: Leading[18] }}>{subject.description}</Text>
                        </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>
        </View>
      );
    }

    // Standard input types
    if (step.type === 'text') {
      return (
        <View style={{ marginTop: Spacing['2'] }}>
          <TextInput
            key={`name-input-${nameInputResetKey}`}
            defaultValue={data.name}
            onChangeText={commitName}
            onEndEditing={(e) => commitName(e.nativeEvent.text)}
            placeholder={step.placeholder}
            placeholderTextColor={colors.textMuted}
            selectionColor={colors.accent}
            cursorColor={colors.accent}
            style={{
              fontFamily: FontFamily.body,
              fontSize: FontSize.lg,
              color: colors.text,
              paddingVertical: Spacing['4'],
              paddingHorizontal: Spacing['5'],
              backgroundColor: colors.inputBackground,
              borderRadius: Radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
            }}
            autoFocus
            autoCapitalize="words"
            textContentType="givenName"
            maxLength={INPUT_LIMITS.NAME.max}
            onSubmitEditing={canProceed() ? handleNext : undefined}
            returnKeyType="done"
          />
          <VoiceInputBar
            value={data.name}
            onChangeText={(text) => {
              commitName(text);
              setNameInputResetKey((k) => k + 1);
            }}
          />
        </View>
      );
    }

    if (step.id === 'currentSituation') {
      return (
        <View style={{ gap: Spacing[4] }}>
          <LifeContextInput
            value={data.currentSituation}
            colors={colors}
            isDark={isDark}
            onChangeText={(text) => {
              setData((prev) => ({ ...prev, currentSituation: text }));
              // Unsent writing survives a close or an app stop until it is submitted or skipped.
              if (existingUser?.hasCompletedOnboarding) useUnfoldStore.getState().setNewSeriesLifeDraft(text || null);
            }}
          />
          {/* Skipping leaves the answer blank: saving keeps the saved context,
              and the follow-up questions never build on an old answer. */}
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Skip life update" style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }} onPress={() => {
            dataRef.current = { ...dataRef.current, currentSituation: '' };
            setData((prev) => ({ ...prev, currentSituation: '' }));
            useUnfoldStore.getState().setNewSeriesLifeDraft(null);
            advanceToNextStep();
          }}>
            <Text style={{ color: colors.textMuted, fontFamily: FontFamily.ui, fontSize: FontSize.subhead }}>Skip for now</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (step.type === 'multiline') {
      // Use AI-generated chips when available, fall back to static defaults
      const adapted = adaptedSteps[step.id];
      const chips = adapted?.chips ?? DISCOVERY_CHIPS[step.id];
      const isDiscoveryStep = !!chips;
      const currentChips = selectedChips[step.id] ?? [];

      return (
        <View style={{ flex: 1 }}>
          {/* Discovery chips — quick-select contextual answers */}
          {isDiscoveryStep && (
            <View style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: Spacing['2'],
              marginBottom: Spacing['4'],
            }}>
              {chips.map((chip) => {
                const isChipSelected = currentChips.includes(chip);
                return (
                  <TouchableOpacity activeOpacity={PressOpacity.none}
                    key={chip}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setSelectedChips((prev) => {
                        const current = prev[step.id] ?? [];
                        const updated = current.includes(chip)
                          ? current.filter((c) => c !== chip)
                          : [...current, chip];
                        return { ...prev, [step.id]: updated };
                      });
                    }}
                    accessibilityRole="checkbox"
                    accessibilityLabel={chip}
                    accessibilityState={{ selected: isChipSelected }}
                    style={{
                      paddingHorizontal: Spacing['3.5'],
                      paddingVertical: Spacing['3'],
                      borderRadius: Radius.xl,
                      backgroundColor: isChipSelected ? selectedAccentSurface(colors.accent, 0.18) : colors.inputBackground,
                      borderWidth: 1,
                      borderColor: isChipSelected ? colors.accent : colors.border,
                    }}
                  >
                    <Text style={{
                      fontFamily: isChipSelected ? FontFamily.uiMedium : FontFamily.ui,
                      fontSize: FontSize.sm,
                      color: isChipSelected ? colors.accent : colors.textMuted,
                    }}>
                      {chip}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Text input — primary for aboutMe, optional elaboration for discovery */}
          <View style={{
            flex: isDiscoveryStep ? undefined : 1,
            backgroundColor: colors.inputBackground,
            borderRadius: Radius.xl,
            borderWidth: 1,
            borderColor: colors.border,
            padding: Spacing['5'],
            minHeight: isDiscoveryStep ? 100 : 200,
          }}>
            <TextInput
              value={data[step.id as keyof OnboardingData] as string}
              onChangeText={(text) => setData((prev) => ({ ...prev, [step.id]: text }))}
              placeholder={isDiscoveryStep && currentChips.length > 0
                ? 'Want to share more? (optional)'
                : step.placeholder}
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.accent}
              cursorColor={colors.accent}
              style={{
                flex: isDiscoveryStep ? undefined : 1,
                fontFamily: FontFamily.body,
                fontSize: FontSize.body,
                color: colors.text,
                textAlignVertical: 'top',
                paddingTop: 0,
                minHeight: isDiscoveryStep ? 60 : undefined,
              }}
              multiline
              autoFocus={!isDiscoveryStep && step.id !== 'aboutMe'}
              maxLength={INPUT_LIMITS.LONG_TEXT.max}
              scrollEnabled
            />
          </View>
          {(() => {
            const label = remainingCharsLabel(
              ((data[step.id as keyof OnboardingData] as string) ?? '').length,
              INPUT_LIMITS.LONG_TEXT.max,
            );
            return label ? (
              <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.xs, color: colors.textMuted, marginTop: Spacing['1.5'], textAlign: 'right' }}>
                {label}
              </Text>
            ) : null;
          })()}
          {step.id === 'aboutMe' && aboutMeVoiceEnabled ? (
            <VoiceAnswerButton
              colors={colors}
              onPress={() => {
                Keyboard.dismiss();
                setAboutMeVoiceVisible(true);
              }}
            />
          ) : (
            <VoiceInputBar
              value={data[step.id as keyof OnboardingData] as string}
              onChangeText={(text) => setData((prev) => ({ ...prev, [step.id]: text }))}
            />
          )}
          {/* Encouragement to share more */}
          {isDiscoveryStep && (
            <Text style={{
              fontFamily: FontFamily.body,
              fontSize: FontSize.footnote,
              color: colors.textMuted,
              marginTop: Spacing['2.5'],
              opacity: 0.7,
            }}>
              The more you share, the more personal your devotional becomes.
            </Text>
          )}
        </View>
      );
    }

    // Diagnostic round — 3 server-generated follow-up questions, answered one at a
    // time. Each question reuses the discovery chip + multiline input pattern, with
    // its own Continue button (the header's top continue is hidden for this type).
    if (step.type === 'diagnosticRound') {
      const currentQuestion = diagnosticQuestions?.[diagnosticIndex];
      if (!currentQuestion) return null;

      const isLastDiagnosticQuestion = diagnosticIndex >= diagnosticQuestions!.length - 1;

      const submitDiagnosticAnswer = () => {
        const answer = diagnosticDraft.trim();
        if (!answer) return;

        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        Keyboard.dismiss();
        setData((prev) => {
          // Replace-by-question: backing into a completed round and re-submitting
          // must never produce duplicate entries in the generation context.
          const existing = prev.diagnosticAnswers.findIndex(
            (qa) => qa.question === currentQuestion.question,
          );
          const diagnosticAnswers =
            existing >= 0
              ? prev.diagnosticAnswers.map((qa, i) =>
                  i === existing ? { question: currentQuestion.question, answer } : qa,
                )
              : [...prev.diagnosticAnswers, { question: currentQuestion.question, answer }];
          return { ...prev, diagnosticAnswers };
        });
        setShowInput(false);
        inputOpacity.value = 0;

        if (isLastDiagnosticQuestion) {
          setTimeout(() => advanceToNextStep(), 50);
        } else {
          setTimeout(() => {
            setDiagnosticDraft('');
            setDiagnosticIndex((idx) => idx + 1);
          }, 50);
        }
      };

      return (
        <View style={{ flex: 1 }}>
          {currentQuestion.chips.length > 0 && (
            <View style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: Spacing['2'],
              marginBottom: Spacing['4'],
            }}>
              {currentQuestion.chips.map((chip) => {
                const isChipSelected = diagnosticDraft === chip;
                return (
                  <TouchableOpacity activeOpacity={PressOpacity.none}
                    key={chip}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setDiagnosticDraft(chip);
                    }}
                    style={{
                      paddingHorizontal: Spacing['3.5'],
                      paddingVertical: Spacing['3'],
                      borderRadius: Radius.xl,
                      backgroundColor: isChipSelected ? selectedAccentSurface(colors.accent, 0.18) : colors.inputBackground,
                      borderWidth: 1,
                      borderColor: isChipSelected ? colors.accent : colors.border,
                    }}
                  >
                    <Text style={{
                      fontFamily: isChipSelected ? FontFamily.uiMedium : FontFamily.ui,
                      fontSize: FontSize.sm,
                      color: isChipSelected ? colors.accent : colors.textMuted,
                    }}>
                      {chip}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <View style={{
            backgroundColor: colors.inputBackground,
            borderRadius: Radius.xl,
            borderWidth: 1,
            borderColor: colors.border,
            padding: Spacing['5'],
            minHeight: 100,
          }}>
            <TextInput
              value={diagnosticDraft}
              onChangeText={setDiagnosticDraft}
              placeholder="Type your answer..."
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.accent}
              cursorColor={colors.accent}
              style={{
                fontFamily: FontFamily.body,
                fontSize: FontSize.body,
                color: colors.text,
                textAlignVertical: 'top',
                paddingTop: 0,
                minHeight: 60,
              }}
              multiline
              maxLength={INPUT_LIMITS.LONG_TEXT.max}
              scrollEnabled
            />
          </View>
          {(() => {
            const label = remainingCharsLabel(diagnosticDraft.length, INPUT_LIMITS.LONG_TEXT.max);
            return label ? (
              <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.xs, color: colors.textMuted, marginTop: Spacing['1.5'], textAlign: 'right' }}>
                {label}
              </Text>
            ) : null;
          })()}
          <VoiceInputBar
            value={diagnosticDraft}
            onChangeText={setDiagnosticDraft}
          />

          <TouchableOpacity activeOpacity={PressOpacity.none}
            onPress={submitDiagnosticAnswer}
            disabled={!diagnosticDraft.trim()}
            style={{ marginTop: Spacing['5'] }}
          >
            <View style={{
              backgroundColor: diagnosticDraft.trim() ? colors.accent : alpha(colors.accent, 0.35),
              paddingVertical: Spacing[5],
              paddingHorizontal: Spacing['6'],
              borderRadius: Radius.lg,
              alignItems: 'center',
            }}>
              <Text style={{
                fontFamily: FontFamily.uiSemiBold,
                fontSize: FontSize.base,
                color: diagnosticDraft.trim() ? colors.background : alpha(colors.background, 0.8),
              }}>
                Continue
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      );
    }

    // Multi-select pill steps (growthGoals, obstacles)
    if (step.type === 'multiSelect') {
      const pillOptions: { value: string; label: string }[] = (step as any).options ?? [];
      const maxCount: number | undefined = (step as any).maxCount;
      const selected: string[] = (data[step.id as keyof OnboardingData] as string[]) ?? [];

      const handleToggle = (value: string) => {
        setData((prev) => {
          const current = (prev[step.id as keyof OnboardingData] as string[]) ?? [];
          if (current.includes(value)) {
            return { ...prev, [step.id]: current.filter((v) => v !== value) };
          }
          if (maxCount && current.length >= maxCount) return prev;
          return { ...prev, [step.id]: [...current, value] };
        });
      };

      return (
        <View style={{ marginTop: Spacing['2'] }}>
          <MultiSelectPills
            options={pillOptions}
            selected={selected}
            onToggle={handleToggle}
            maxCount={maxCount}
            colors={colors}
            isDark={isDark}
          />
        </View>
      );
    }

    // Key people — fully optional. Tapping a relationship chip adds a name
    // field for it, and tapping the same chip again adds another (two friends,
    // each with a name); each row carries its own remove control. The header
    // Continue is always enabled, plus an explicit Skip link since there's
    // nothing to require here.
    if (step.type === 'keyPeople') {
      const people = data.keyPeople;
      const maxPeopleReached = people.length >= KEY_PEOPLE_MAX_COUNT;
      const capMessage = keyPeopleCapMessage(people.length);
      const relationshipCounts: Record<string, number> = {};
      for (const person of people) {
        relationshipCounts[person.relationship] = (relationshipCounts[person.relationship] ?? 0) + 1;
      }

      const addPerson = (relationship: string) => {
        // The chips are disabled at the cap, so this only guards a stale press.
        if (maxPeopleReached) return;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        const next = addKeyPerson(people, relationship);
        lastAddedKeyPersonIdRef.current = next[next.length - 1]?.id ?? null;
        setData((prev) => ({ ...prev, keyPeople: next }));
      };

      const removePerson = (id: string) => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setData((prev) => ({ ...prev, keyPeople: removeKeyPerson(prev.keyPeople, id) }));
      };

      const updatePersonName = (id: string, name: string) => {
        setData((prev) => ({ ...prev, keyPeople: renameKeyPerson(prev.keyPeople, id, name, INPUT_LIMITS.NAME.max) }));
      };

      const consumeAutofocus = (id: string) => {
        if (lastAddedKeyPersonIdRef.current === id) lastAddedKeyPersonIdRef.current = null;
      };

      return (
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['2'] }}>
            {KEY_PEOPLE_RELATIONSHIP_CHIPS.map((relationship) => {
              const count = relationshipCounts[relationship] ?? 0;
              const isActive = count > 0;
              const chipA11y = keyPersonChipAccessibility(relationship, count, people.length);
              return (
                <TouchableOpacity activeOpacity={PressOpacity.none}
                  key={relationship}
                  onPress={() => addPerson(relationship)}
                  disabled={chipA11y.disabled}
                  accessibilityRole="button"
                  accessibilityLabel={chipA11y.label}
                  accessibilityHint={chipA11y.hint}
                  accessibilityState={{ disabled: chipA11y.disabled }}
                  style={{
                    paddingHorizontal: Spacing['3.5'],
                    paddingVertical: Spacing['3'],
                    borderRadius: Radius.xl,
                    backgroundColor: isActive ? selectedAccentSurface(colors.accent, 0.18) : colors.inputBackground,
                    borderWidth: 1,
                    borderColor: isActive ? colors.accent : colors.border,
                    // Same dim MultiSelectPills uses at its cap, so a locked
                    // chip reads as locked without a haptic or a press.
                    opacity: chipA11y.disabled ? 0.4 : 1,
                  }}
                >
                  <Text style={{
                    fontFamily: isActive ? FontFamily.uiMedium : FontFamily.ui,
                    fontSize: FontSize.sm,
                    color: isActive ? colors.accent : colors.textMuted,
                  }}>
                    {keyPersonChipLabel(relationship, count)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {capMessage && (
            <Text
              accessibilityRole="text"
              style={{
                fontFamily: FontFamily.ui,
                fontSize: FontSize.sm,
                // textMuted, not textMuted: the caption is the only sighted
                // explanation for the locked chips, and textMuted sits at
                // 2.0:1 dark / 2.5:1 light, under WCAG AA (WR-21 rule).
                color: colors.textMuted,
                marginTop: Spacing['3'],
              }}
            >
              {capMessage}
            </Text>
          )}

          {people.length > 0 && (
            <View style={{ gap: Spacing['3'], marginTop: Spacing['4'] }}>
              {people.map((person, index) => {
                const label = keyPersonRowLabel(people, index);
                return (
                  <View key={person.id}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing['1'] }}>
                      <Text style={{
                        fontFamily: FontFamily.ui,
                        fontSize: FontSize.sm,
                        color: colors.textMuted,
                      }}>
                        {label}
                      </Text>
                      <TouchableOpacity activeOpacity={PressOpacity.none}
                        onPress={() => removePerson(person.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${label}`}
                        hitSlop={{ top: 14, bottom: 14, left: 16, right: 16 }}
                      >
                        <XIcon size={IconSize.md} color={colors.textMuted} weight="light" />
                      </TouchableOpacity>
                    </View>
                    <TextInput
                      value={person.name}
                      onChangeText={(text) => updatePersonName(person.id, text)}
                      autoFocus={person.id === lastAddedKeyPersonIdRef.current}
                      onFocus={() => consumeAutofocus(person.id)}
                      placeholder="Their name"
                      placeholderTextColor={colors.textMuted}
                      selectionColor={colors.accent}
                      cursorColor={colors.accent}
                      style={{
                        fontFamily: FontFamily.body,
                        fontSize: FontSize.lg,
                        color: colors.text,
                        paddingVertical: Spacing['3.5'],
                        paddingHorizontal: Spacing['5'],
                        backgroundColor: colors.inputBackground,
                        borderRadius: Radius.lg,
                        borderWidth: 1,
                        borderColor: colors.border,
                      }}
                      maxLength={INPUT_LIMITS.NAME.max}
                      returnKeyType="done"
                    />
                  </View>
                );
              })}
            </View>
          )}

          <TouchableOpacity activeOpacity={PressOpacity.none}
            onPress={handleNext}
            style={{ marginTop: Spacing['6'], alignSelf: 'center' }}
            accessibilityRole="button"
            accessibilityLabel="Skip"
            hitSlop={{ top: 10, bottom: 10, left: 16, right: 16 }}
          >
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.sm, color: colors.textMuted }}>
              Skip
            </Text>
          </TouchableOpacity>
        </View>
      );
    }

    // Upcoming event — fully optional. A single-line label plus quick date chips
    // or an inline date picker (date-only, min today). Only persisted when both
    // the label and a date are set.
    if (step.type === 'upcomingEvent') {
      const event = data.upcomingEvent;
      const selectedDate = event.date ? new Date(`${event.date}T00:00:00`) : null;

      const setEventDate = (dateStr: string) => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setData((prev) => ({ ...prev, upcomingEvent: { ...prev.upcomingEvent, date: dateStr } }));
        setShowUpcomingDatePicker(false);
      };

      return (
        <View style={{ flex: 1 }}>
          <TextInput
            value={event.label}
            onChangeText={(text) => setData((prev) => ({ ...prev, upcomingEvent: { ...prev.upcomingEvent, label: text } }))}
            placeholder="A move, a due date, a court date..."
            placeholderTextColor={colors.textMuted}
            selectionColor={colors.accent}
            cursorColor={colors.accent}
            style={{
              fontFamily: FontFamily.body,
              fontSize: FontSize.lg,
              color: colors.text,
              paddingVertical: Spacing['4'],
              paddingHorizontal: Spacing['5'],
              backgroundColor: colors.inputBackground,
              borderRadius: Radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
            }}
            maxLength={INPUT_LIMITS.SHORT_TEXT.max}
            returnKeyType="done"
          />

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['2'], marginTop: Spacing['4'] }}>
            {QUICK_DATE_CHIPS.map((chip) => {
              const chipDate = resolveQuickDateChip(chip.id);
              const isSelected = event.date === chipDate;
              return (
                <TouchableOpacity activeOpacity={PressOpacity.none}
                  key={chip.id}
                  onPress={() => setEventDate(chipDate)}
                  style={{
                    paddingHorizontal: Spacing['3.5'],
                    paddingVertical: Spacing['3'],
                    borderRadius: Radius.xl,
                    backgroundColor: isSelected ? selectedAccentSurface(colors.accent, 0.18) : colors.inputBackground,
                    borderWidth: 1,
                    borderColor: isSelected ? colors.accent : colors.border,
                  }}
                >
                  <Text style={{
                    fontFamily: isSelected ? FontFamily.uiMedium : FontFamily.ui,
                    fontSize: FontSize.sm,
                    color: isSelected ? colors.accent : colors.textMuted,
                  }}>
                    {chip.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity activeOpacity={PressOpacity.none}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShowUpcomingDatePicker((prev) => !prev);
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: colors.inputBackground,
              borderRadius: Radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              paddingVertical: Spacing['3.5'],
              paddingHorizontal: Spacing['5'],
              marginTop: Spacing['3'],
            }}
          >
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.sm, color: colors.textMuted }}>
              Pick another date
            </Text>
            <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.sm, color: colors.accent }}>
              {event.date ? formatDateOnlyForDisplay(event.date) : 'Choose'}
            </Text>
          </TouchableOpacity>

          {showUpcomingDatePicker && (
            <DateTimePicker
              value={selectedDate ?? new Date()}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              minimumDate={new Date()}
              themeVariant="dark"
              onChange={(_, date) => {
                if (date) setEventDate(formatDateOnly(date));
              }}
              style={{ marginTop: Spacing['2'] }}
            />
          )}

          <TouchableOpacity activeOpacity={PressOpacity.none}
            onPress={handleNext}
            style={{ marginTop: Spacing['6'], alignSelf: 'center' }}
            accessibilityRole="button"
            accessibilityLabel="Skip"
            hitSlop={{ top: 10, bottom: 10, left: 16, right: 16 }}
          >
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.sm, color: colors.textMuted }}>
              Skip
            </Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (step.type === 'choice' || step.type === 'timeChoice') {
      const options: readonly ChoiceOption[] = step.hasDynamicOptions && step.id === 'devotionalLength'
        ? lengthOptions
        : step.options || [];

      return (
        <View
          style={{ gap: Spacing['3'], marginTop: Spacing['2'] }}
          accessibilityRole="radiogroup"
          accessibilityLabel={step.question || 'Choose one'}
        >
          {options.map((option) => {
            const isSelected = data[step.id as keyof OnboardingData] === option.value;

            // Onboarding should let users configure the experience they want
            // up front. If they churn later, backend progressive generation
            // stops via the premium gate in cron.ts.
            const isLockedOption = false;

            return (
              <TouchableOpacity activeOpacity={PressOpacity.none}
                key={option.value}
                onPress={() => {
                  if (isLockedOption) {
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                    setPremiumGateFeature(step.id === 'readingDuration' ? 'readingDuration' : 'devotionalLength');
                    return;
                  }
                  if (step.id === 'reminderTime') {
                    void runReminderTimeCommit({
                      isTransitioning: () => isTransitioningRef.current,
                      setTransitioning: (value) => {
                        isTransitioningRef.current = value;
                      },
                      select: () => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setData((prev) => ({ ...prev, reminderTime: String(option.value) }));
                      },
                      settleDelayMs: 300,
                      askPermissionOnce: async () => {
                        if (reminderPermissionAskedRef.current) return;
                        reminderPermissionAskedRef.current = true;
                        await askNotificationPermissionInContext({
                          trigger: 'reminder_time',
                          registration: 'background',
                        });
                      },
                      advance: () => {
                        Keyboard.dismiss();
                        setShowInput(false);
                        inputOpacity.value = 0;
                        advanceToNextStep();
                      },
                      wait: (ms) => new Promise((resolve) => {
                        setTimeout(resolve, ms);
                      }),
                    });
                    return;
                  }
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setData((prev) => ({ ...prev, [step.id]: option.value }));
                  // Auto-advance after a brief delay so user sees their selection
                  setTimeout(() => {
                    Keyboard.dismiss();
                    setShowInput(false);
                    inputOpacity.value = 0;
                    setTimeout(() => advanceToNextStep(), 50);
                  }, 300);
                }}
                accessibilityRole="radio"
                accessibilityLabel={isLockedOption ? `${option.label}, premium only` : option.accessibilityLabel ?? option.label}
                accessibilityState={{ selected: isSelected, disabled: isLockedOption }}
              >
                    <View style={{
                      backgroundColor: isSelected ? selectedAccentSurface(colors.accent) : colors.inputBackground,
                      paddingHorizontal: Spacing['5'],
                      paddingVertical: Spacing[5],
                      borderRadius: Radius.lg,
                      borderWidth: isSelected ? 1.5 : 1,
                      borderColor: isSelected ? colors.accent : isLockedOption ? alpha(colors.border, 0.06) : colors.border,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      opacity: isLockedOption ? 0.6 : 1,
                    }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.base, color: isSelected ? colors.accent : colors.text }}>{option.label}</Text>
                        {'description' in option && option.description && (
                          <Text style={{ fontFamily: FontFamily.body, fontSize: FontSize.footnote, color: colors.textMuted, marginTop: Spacing['0.5'] }}>{option.description}</Text>
                        )}
                      </View>
                      {isLockedOption && (
                        <View style={{ marginLeft: Spacing[2] }}>
                          <LockIcon size={IconSize.sm} color={colors.accent} weight="light" />
                        </View>
                      )}
                    </View>
              </TouchableOpacity>
            );
          })}
        </View>
      );
    }

    // Mirror-back step: AI-generated poetic reflection with scripture + floating embers
    if (step.type === 'mirrorBack') {
      const displayContent = aiMirrorBack || mirrorBackContent;

      // Loading state while AI generates
      if (isLoadingMirrorBack && !aiMirrorBack) {
        return (
          <View style={{ minHeight: 380, position: 'relative', justifyContent: 'center', alignItems: 'center' }}>
            <EmberSystem
              variant="ambient"
              direction="both"
              count={10}
              intensity={0.7}
              glow={false}
              exclusionZones={ONBOARDING_MIRROR_LOADING_EXCLUSION}
            />
            <View style={{ alignItems: 'center', gap: Spacing['4'] }}>
              <ActivityIndicator size="small" color={colors.accent} />
              <Text style={{ fontFamily: FontFamily.body, fontSize: FontSize.sm, color: colors.textMuted }}>
                Crafting something for you...
              </Text>
            </View>
          </View>
        );
      }

      return (
        <View style={{ minHeight: 380, position: 'relative' }}>
          {/* Floating ember particles */}
          <EmberSystem
            variant="ambient"
            direction="both"
            count={10}
            intensity={0.7}
            glow={false}
            exclusionZones={ONBOARDING_MIRROR_VERSE_EXCLUSION}
          />

          <View style={{ gap: Spacing['8'] }}>
            {/* Opening reflection */}
            <Animated.View entering={FadeIn.duration(Narrative.linger).delay(beat(1))}>
              <Text style={{
                fontFamily: FontFamily.body,
                fontSize: FontSize.lg,
                color: colors.text,
                lineHeight: Leading[30],
              }}>
                {displayContent.reflection}
              </Text>
            </Animated.View>

            {/* Scripture verse — framed by accent hairlines above/below with a
                faint wash, matching the reader's blockquote (no left sliver) */}
            <Animated.View
              entering={FadeIn.duration(Narrative.linger).delay(beat(4))}
              style={{
                paddingVertical: Spacing['4'],
                paddingHorizontal: Spacing['4'],
                borderTopWidth: StyleSheet.hairlineWidth,
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderTopColor: alpha(colors.accent, 0.28),
                borderBottomColor: alpha(colors.accent, 0.16),
                backgroundColor: alpha(colors.accent, 0.04),
              }}
            >
              <Text style={{
                fontFamily: FontFamily.bodyItalic,
                fontSize: FontSize.lg,
                color: alpha(colors.text, 0.85),
                lineHeight: Leading[30],
              }}>
                "{stripOuterQuotes(displayContent.verse)}"
              </Text>
              <Text style={{
                fontFamily: FontFamily.ui,
                fontSize: FontSize.sm,
                color: colors.accent,
                marginTop: Spacing['2'],
              }}>
                — {displayContent.verseRef}
              </Text>
            </Animated.View>

            {/* Anticipation */}
            <Animated.View entering={FadeIn.duration(Narrative.linger).delay(beat(6))}>
              <Text style={{
                fontFamily: FontFamily.body,
                fontSize: FontSize.base,
                color: colors.textMuted,
                lineHeight: Leading[24],
              }}>
                {displayContent.anticipation}
              </Text>
            </Animated.View>

            {/* Working read — the plain-language read of what's underneath, shown
                for ratification. Visually distinct from the reflection above it:
                italic, quieter — not another poetic beat. */}
            {displayContent.workingRead && (
              <Animated.View entering={FadeIn.duration(Narrative.linger).delay(beat(7))}>
                <Text style={{
                  fontFamily: FontFamily.bodyItalic,
                  fontSize: FontSize.base,
                  color: alpha(colors.text, 0.65),
                  lineHeight: Leading[24],
                }}>
                  {displayContent.workingRead}
                </Text>
              </Animated.View>
            )}
          </View>

          {/* Confirmation prompt */}
          <Animated.View entering={FadeIn.duration(Narrative.reveal).delay(beat(8))}>
            <Text style={{
              fontFamily: FontFamily.bodyItalic,
              fontSize: FontSize.sm,
              color: colors.textMuted,
              lineHeight: Leading[20],
              marginTop: Spacing['8'],
            }}>
              Does this feel like where you are right now?
            </Text>
          </Animated.View>

          {/* CTA buttons. The confirm pair is pinned below the scroll
              (renderMirrorBackActions); this spacer lets the last line
              scroll clear of it. */}
          <Animated.View entering={FadeIn.duration(Narrative.reveal).delay(beat(9))} style={{ marginTop: Spacing['4'], gap: Spacing['3'] }}>
            {!showMirrorCorrection ? (
              <View testID="mirror-back-scroll-spacer" style={{ height: Math.max(0, mirrorBackActionsHeight - STANDARD_STEP_BOTTOM_PADDING) }} />
            ) : (
              <Animated.View entering={FadeIn.duration(Duration.slow)} style={{ gap: Spacing['3'] }}>
                <View style={{
                  backgroundColor: colors.inputBackground,
                  borderRadius: Radius.xl,
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: Spacing['5'],
                  minHeight: 100,
                }}>
                  <TextInput
                    value={mirrorCorrectionDraft}
                    onChangeText={setMirrorCorrectionDraft}
                    placeholder="What did we get wrong?"
                    placeholderTextColor={colors.textMuted}
                    selectionColor={colors.accent}
                    cursorColor={colors.accent}
                    style={{
                      fontFamily: FontFamily.body,
                      fontSize: FontSize.body,
                      color: colors.text,
                      textAlignVertical: 'top',
                      paddingTop: 0,
                      minHeight: 60,
                    }}
                    multiline
                    maxLength={500}
                    autoFocus
                  />
                </View>

                <TouchableOpacity activeOpacity={PressOpacity.none}
                  disabled={!mirrorCorrectionDraft.trim()}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    setData((prev) => ({ ...prev, mirrorCorrection: mirrorCorrectionDraft.trim() }));
                    advanceToNextStep();
                  }}
                >
                  <View style={{
                    backgroundColor: mirrorCorrectionDraft.trim() ? colors.accent : alpha(colors.accent, 0.35),
                    paddingVertical: Spacing[5],
                    paddingHorizontal: Spacing['6'],
                    borderRadius: Radius.lg,
                    alignItems: 'center',
                  }}>
                    <Text style={{
                      fontFamily: FontFamily.uiSemiBold,
                      fontSize: FontSize.base,
                      color: mirrorCorrectionDraft.trim() ? colors.background : alpha(colors.background, 0.8),
                    }}>
                      Continue
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity activeOpacity={PressOpacity.none}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    handleBack();
                  }}
                >
                  <View style={{
                    paddingVertical: Spacing['3.5'],
                    paddingHorizontal: Spacing['6'],
                    borderRadius: Radius.lg,
                    alignItems: 'center',
                  }}>
                    <Text style={{
                      fontFamily: FontFamily.ui,
                      fontSize: FontSize.sm,
                      color: colors.textMuted,
                    }}>
                      Take me back to my answers instead
                    </Text>
                  </View>
                </TouchableOpacity>
              </Animated.View>
            )}
          </Animated.View>
        </View>
      );
    }

    // Vulnerability validation: the exhale — acknowledge courage with scripture
    if (step.type === 'vulnerabilityValidation') {
      return (
        <VulnerabilityValidation
          name={data.name}
          relationshipWithGod={data.relationshipWithGod}
          colors={colors}
          onContinue={advanceToNextStep}
        />
      );
    }

    // Feature summary: how-it-works carousel with companion personality
    if (step.type === 'featureSummary') {
      return (
        <FeatureSummaryCarousel
          colors={colors}
          companionName={companionNameInput}
          onCompanionNameChange={setCompanionNameInput}
          companionPersonality={companionPersonality}
          onCompanionPersonalityChange={setCompanionPersonality}
          currentPage={featureSummaryPage}
          onPageChange={setFeatureSummaryPage}
          onComplete={() => {
            setFeatureSummaryPage(0);
            // The store keeps the name across a relaunch until the profile is saved.
            const companionName = resolveCompanionNameToPersist(companionNameInput) || undefined;
            updateUser({ companionPersonality, companionName });
            setCompanionName(companionName ?? null);
            advanceToNextStep();
          }}
        />
      );
    }

    if (step.type === 'devotionalSegue') {
      return (
        <DevotionalSegue
          name={data.name}
          colors={colors}
          jobId={onboardingJobIdRef.current}
          devotionalId={onboardingSubmittedDevotionalIdRef.current}
          submitFallback={async () => {
            const session = captureSyncSession();
            const originatingDeviceId = getDeviceId();
            const fallbackRequest = buildOnboardingSampleGenerationRequest({
              answers: data,
              existingUser,
            });
            const { jobId, devotionalId } = await submitGenerationJob({
              ...fallbackRequest,
              session,
            });
            if (!isSyncSessionCurrent(session)) {
              throw new SyncSessionInvalidatedError('onboarding sample submit');
            }
            onboardingJobIdRef.current = jobId;
            onboardingSubmittedDevotionalIdRef.current = devotionalId ?? null;
            onboardingSubmittedRequestRef.current = fallbackRequest;
            saveOnboardingSampleJob({ jobId, devotionalId: devotionalId ?? null, deviceId: originatingDeviceId });
            return { jobId, devotionalId };
          }}
          onDevotionalReady={(result) => {
            onboardingDevotionalResultRef.current = result;
            if (result?.devotionalDay && result.devotionalId) {
              onboardingSubmittedDevotionalIdRef.current = result.devotionalId;
              setOnboardingDevotionalDay(result.devotionalDay);
              setOnboardingDevotionalId(result.devotionalId);
            }
            // The persisted job is deliberately KEPT here. Clearing it on
            // delivery meant a relaunch before the end of onboarding had no way
            // back to the devotional it had already generated. proceedToGeneration
            // clears it once onboarding actually finishes.
          }}
          onContinue={advanceToNextStep}
        />
      );
    }

    // Read devotional: the first reading experience
    if (step.type === 'readDevotional') {
      return (
        <ReadDevotionalStep
          devotionalDay={onboardingDevotionalDay}
          devotionalId={onboardingDevotionalId}
          colors={colors}
          onComplete={advanceToNextStep}
          onRetry={() => {
            setCurrentStepId('devotionalSegue');
          }}
        />
      );
    }

    // Celebration after first devotional
    if (step.type === 'celebration') {
      return (
        <OnboardingCelebration
          colors={colors}
          onContinue={advanceToNextStep}
          firstReadingId={onboardingDevotionalId}
          firstReadingDay={onboardingDevotionalDay}
          userContext={{
            name: data.name,
            aboutMe: data.aboutMe,
            currentSituation: data.currentSituation,
            emotionalState: '',
          }}
        />
      );
    }

    // Commitment 1 — choose commitment level
    if (step.type === 'commitment1') {
      return (
        <CommitmentStep
          step="choose"
          colors={colors}
          onSelect={(level) => {
            setCommitmentLevel(level);
            setTimeout(() => advanceToNextStep(), 300);
          }}
          onContinue={advanceToNextStep}
        />
      );
    }

    // Commitment 2 — personalized affirmation
    if (step.type === 'commitment2') {
      return (
        <CommitmentStep
          step="affirm"
          commitmentLevel={commitmentLevel}
          colors={colors}
          onSelect={() => {}}
          onContinue={advanceToNextStep}
        />
      );
    }

    // Founder's note step: a personal letter from Nick
    if (step.type === 'founderNote') {
      return (
        <View style={{ flex: 1, justifyContent: 'space-between', paddingHorizontal: Spacing['1'] }}>
          <View>
            {/* Gold accent line */}
            <Animated.View
              entering={FadeIn.delay(beat(1)).duration(Narrative.reveal)}
              style={{
                width: 40,
                height: 1.5,
                backgroundColor: colors.accent,
                opacity: 0.4,
                marginBottom: Spacing['5'],
                borderRadius: Radius.full,
              }}
            />

            {/* The note */}
            <View style={{ gap: Spacing['4'] }}>
              <AnimatedText
                entering={FadeIn.delay(beat(2)).duration(Narrative.linger)}
                style={{
                  fontFamily: FontFamily.bodyItalic,
                  fontSize: FontSize.body,
                  color: colors.text,
                  lineHeight: Leading[30],
                }}
              >
                I built Unfold because I needed it. I craved something deeper than a daily verse notification — something that actually knew where I was and met me there.
              </AnimatedText>

              <AnimatedText
                entering={FadeIn.delay(beat(4)).duration(Narrative.linger)}
                style={{
                  fontFamily: FontFamily.bodyItalic,
                  fontSize: FontSize.body,
                  color: colors.text,
                  lineHeight: Leading[30],
                }}
              >
                So this app is for me just as much as it is for you. I believe people everywhere deserve a space that takes their spiritual life seriously — not as a product, but as something sacred.
              </AnimatedText>

              <AnimatedText
                entering={FadeIn.delay(beat(5)).duration(Narrative.linger)}
                style={{
                  fontFamily: FontFamily.bodyItalic,
                  fontSize: FontSize.body,
                  color: colors.textMuted,
                  lineHeight: Leading[30],
                }}
              >
                I'm dedicating myself to making Unfold that space. Thank you for trusting me with yours.
              </AnimatedText>
            </View>

            {/* Signature */}
            <Animated.View
              entering={FadeIn.delay(beat(7)).duration(Narrative.linger)}
              style={{ marginTop: Spacing['5'] }}
            >
              <Text
                style={{
                  fontFamily: FontFamily.displayItalic,
                  fontSize: FontSize.headline,
                  letterSpacing: Tracking.snug,
                  color: colors.text,
                }}
              >
                Nick
              </Text>
              <View
                style={{
                  width: 48,
                  height: 1.5,
                  backgroundColor: colors.accent,
                  opacity: 0.5,
                  marginTop: Spacing['1.5'],
                  borderRadius: Radius.full,
                }}
              />
            </Animated.View>
          </View>

          {/* Bottom Continue button */}
          <Animated.View entering={FadeIn.delay(beat(9)).duration(Narrative.reveal)} style={{ paddingTop: Spacing['6'], paddingBottom: Spacing['4'] }}>
            <TouchableOpacity
              activeOpacity={PressOpacity.none}
              onPress={handleNext}
              accessibilityRole="button"
              style={{
                backgroundColor: colors.accent,
                paddingVertical: Spacing['4'],
                borderRadius: Radius.md,
                alignItems: 'center',
              }}
            >
              <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.base, color: colors.background, letterSpacing: Tracking.wide }}>
                Continue
              </Text>
            </TouchableOpacity>
          </Animated.View>
        </View>
      );
    }

    // Style preferences 1: Faith background + Life stage
    if (step.type === 'stylePreferences1') {
      const faithOptions: { value: FaithBackground; label: string; description: string }[] = [
        { value: 'new', label: "Exploring", description: "New to faith or rediscovering it" },
        { value: 'growing', label: "Growing", description: "Familiar, deepening understanding" },
        { value: 'mature', label: "Grounded", description: "Well-versed, seeking deeper study" },
      ];
      const lifeOptions: { value: LifeStage; label: string; description: string }[] = [
        { value: 'student', label: "Student", description: "Figuring things out" },
        { value: 'building', label: "Building", description: "Career, relationships, big decisions" },
        { value: 'midlife', label: "In the thick of it", description: "Family, work, responsibilities" },
        { value: 'reflective', label: "Reflective", description: "Looking back, finding meaning" },
      ];
      return (
        <View style={{ gap: Spacing['8'] }}>
          {/* Faith Background */}
          <View style={{ gap: Spacing['3'] }}>
            <Text style={{ ...Typography.sectionHeader, color: colors.text }}>
              Faith
            </Text>
            <View style={{ gap: Spacing['2'] }}>
              {faithOptions.map((opt) => {
                const isSelected = data.faithBackground === opt.value;
                return (
                  <TouchableOpacity key={opt.value} activeOpacity={PressOpacity.none}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isSelected }}
                    accessibilityLabel={`${opt.label}, ${opt.description}`}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setData((prev) => ({ ...prev, faithBackground: opt.value }));
                    }}
                    style={{
                      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
                      paddingVertical: Spacing['4'], paddingHorizontal: Spacing[5], borderRadius: Radius.card,
                      backgroundColor: isSelected ? selectedAccentSurface(colors.accent) : colors.inputBackground,
                      borderWidth: 1.5, borderColor: isSelected ? colors.accent : colors.border,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.base, color: isSelected ? colors.accent : colors.text }}>{opt.label}</Text>
                      <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.footnote, color: colors.textMuted, marginTop: Spacing['0.5'] }}>{opt.description}</Text>
                    </View>
                    <View style={{
                      width: 20, height: 20, borderRadius: Radius.full, borderWidth: 2,
                      borderColor: isSelected ? colors.accent : colors.border,
                      backgroundColor: isSelected ? colors.accent : 'transparent',
                      justifyContent: 'center', alignItems: 'center',
                    }}>
                      {isSelected && <View style={{ width: 7, height: 7, borderRadius: Radius.full, backgroundColor: colors.background }} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
          {/* Life Stage */}
          <View style={{ gap: Spacing['3'] }}>
            <Text style={{ ...Typography.sectionHeader, color: colors.text }}>
              Season of life
            </Text>
            <View style={{ gap: Spacing['2'] }}>
              {lifeOptions.map((opt) => {
                const isSelected = data.lifeStage === opt.value;
                return (
                  <TouchableOpacity key={opt.value} activeOpacity={PressOpacity.none}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isSelected }}
                    accessibilityLabel={`${opt.label}, ${opt.description}`}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setData((prev) => ({ ...prev, lifeStage: opt.value }));
                    }}
                    style={{
                      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
                      paddingVertical: Spacing['4'], paddingHorizontal: Spacing[5], borderRadius: Radius.card,
                      backgroundColor: isSelected ? selectedAccentSurface(colors.accent) : colors.inputBackground,
                      borderWidth: 1.5, borderColor: isSelected ? colors.accent : colors.border,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.base, color: isSelected ? colors.accent : colors.text }}>{opt.label}</Text>
                      <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.footnote, color: colors.textMuted, marginTop: Spacing['0.5'] }}>{opt.description}</Text>
                    </View>
                    <View style={{
                      width: 20, height: 20, borderRadius: Radius.full, borderWidth: 2,
                      borderColor: isSelected ? colors.accent : colors.border,
                      backgroundColor: isSelected ? colors.accent : 'transparent',
                      justifyContent: 'center', alignItems: 'center',
                    }}>
                      {isSelected && <View style={{ width: 7, height: 7, borderRadius: Radius.full, backgroundColor: colors.background }} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      );
    }

    // Style preferences 2: Tone + Depth
    if (step.type === 'stylePreferences2') {
      const toneOptions: { value: WritingTone; label: string; description: string; example: string }[] = [
        { value: 'warm', label: "Like a friend", description: "Gentle, encouraging, personal", example: '"You\'re not alone in this..."' },
        { value: 'direct', label: "Straight to the point", description: "Clear, practical, actionable", example: '"Here\'s what this means for today..."' },
        { value: 'poetic', label: "With beauty", description: "Lyrical, contemplative, evocative", example: '"In the quiet spaces between breaths..."' },
      ];
      const depthOptions: { value: ContentDepth; label: string; description: string }[] = [
        { value: 'simple', label: "Keep it simple", description: "One key idea to carry with you" },
        { value: 'balanced', label: "A good balance", description: "Context and application woven together" },
        { value: 'theological', label: "Take me deeper", description: "Word origins, cross-references, scholarly insight" },
      ];
      return (
        <View style={{ gap: Spacing['8'] }}>
          {/* Tone */}
          <View style={{ gap: Spacing['3'] }}>
            <Text style={{ ...Typography.sectionHeader, color: colors.text }}>
              Voice
            </Text>
            <View style={{ gap: Spacing['2'] }}>
              {toneOptions.map((opt) => {
                const isSelected = data.tone === opt.value;
                return (
                  <TouchableOpacity key={opt.value} activeOpacity={PressOpacity.none}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isSelected }}
                    accessibilityLabel={`${opt.label}, ${opt.description}`}
                    accessibilityHint={opt.example}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setData((prev) => ({ ...prev, tone: opt.value }));
                    }}
                    style={{
                      paddingVertical: Spacing['4'], paddingHorizontal: Spacing[5], borderRadius: Radius.card,
                      backgroundColor: isSelected ? selectedAccentSurface(colors.accent) : colors.inputBackground,
                      borderWidth: 1.5, borderColor: isSelected ? colors.accent : colors.border,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ flex: 1, marginRight: Spacing['3'] }}>
                        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.base, color: isSelected ? colors.accent : colors.text }}>{opt.label}</Text>
                        <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.footnote, color: colors.textMuted, marginTop: Spacing['0.5'] }}>{opt.description}</Text>
                        <Text style={{ fontFamily: FontFamily.bodyItalic, fontSize: FontSize.xs, color: colors.textMuted, marginTop: Spacing['1.5'] }}>{opt.example}</Text>
                      </View>
                      <View style={{
                        width: 20, height: 20, borderRadius: Radius.full, borderWidth: 2,
                        borderColor: isSelected ? colors.accent : colors.border,
                        backgroundColor: isSelected ? colors.accent : 'transparent',
                        justifyContent: 'center', alignItems: 'center',
                      }}>
                        {isSelected && <View style={{ width: 7, height: 7, borderRadius: Radius.full, backgroundColor: colors.background }} />}
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
          {/* Depth */}
          <View style={{ gap: Spacing['3'] }}>
            <Text style={{ ...Typography.sectionHeader, color: colors.text }}>
              Depth
            </Text>
            <View style={{ gap: Spacing['2'] }}>
              {depthOptions.map((opt) => {
                const isSelected = data.depth === opt.value;
                return (
                  <TouchableOpacity key={opt.value} activeOpacity={PressOpacity.none}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isSelected }}
                    accessibilityLabel={`${opt.label}, ${opt.description}`}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setData((prev) => ({ ...prev, depth: opt.value }));
                    }}
                    style={{
                      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
                      paddingVertical: Spacing['4'], paddingHorizontal: Spacing[5], borderRadius: Radius.card,
                      backgroundColor: isSelected ? selectedAccentSurface(colors.accent) : colors.inputBackground,
                      borderWidth: 1.5, borderColor: isSelected ? colors.accent : colors.border,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.base, color: isSelected ? colors.accent : colors.text }}>{opt.label}</Text>
                      <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.footnote, color: colors.textMuted, marginTop: Spacing['0.5'] }}>{opt.description}</Text>
                    </View>
                    <View style={{
                      width: 20, height: 20, borderRadius: Radius.full, borderWidth: 2,
                      borderColor: isSelected ? colors.accent : colors.border,
                      backgroundColor: isSelected ? colors.accent : 'transparent',
                      justifyContent: 'center', alignItems: 'center',
                    }}>
                      {isSelected && <View style={{ width: 7, height: 7, borderRadius: Radius.full, backgroundColor: colors.background }} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      );
    }

    // Three-step paywall: final premium pitch before generating
    if (step.type === 'threeStepPaywall') {
      const monthlyPkg = rcOfferings?.current?.availablePackages.find(
        (pkg) => pkg.identifier === '$rc_monthly'
      );
      // Use RC's locale-aware priceStrings — never hardcoded fallbacks (PRICE-1).
      // Empty string when absent; ThreeStepPaywall hides price text until offeringsReady.
      const mPrice = monthlyPkg?.product.priceString ?? '';
      const mRaw = monthlyPkg?.product.price ?? 0;
      const yRaw = yearlyPackage?.product.price ?? 0;
      const tDays = trialLabelToDays(yearlyTrialDuration);
      // Offerings are ready when both packages resolved from RC (not loading and not absent)
      const offeringsReady = !isLoadingOfferings && !!yearlyPackage && !!monthlyPkg;

      return (
        <ThreeStepPaywall
          colors={colors}
          isDark={isDark}
          yearlyPackage={yearlyPackage}
          monthlyPackage={monthlyPkg}
          yearlyPrice={yearlyPrice}
          monthlyPrice={mPrice}
          yearlyRaw={yRaw}
          monthlyRaw={mRaw}
          trialDuration={yearlyTrialDuration}
          trialDays={tDays}
          hasFreeTrial={yearlyHasFreeTrial}
          offeringsReady={offeringsReady}
          onRetryOfferings={() => { void queryClient.invalidateQueries({ queryKey: ['revenuecat', 'offerings'] }); }}
          onPurchaseSuccess={handleOnboardingPurchaseSuccess}
          onDecideLater={handleDecideLater}
          onSkip={() => {
            setCurrentStepId('themeType');
            setScreenReady(false);
            setShowInput(false);
            inputOpacity.value = 0;
          }}
        />
      );
    }

    return null;
  };

  // Mirror-back confirm actions, pinned below the scroll. The generated text
  // can run long, so they no longer sit under it below the screen edge. The
  // text scrolls behind a soft fade.
  const showMirrorBackActions = step?.type === 'mirrorBack'
    && showInput
    && !showMirrorCorrection
    && !(isLoadingMirrorBack && !aiMirrorBack);
  const renderMirrorBackActions = () => (
    <Animated.View
      entering={FadeIn.duration(Narrative.reveal).delay(beat(9))}
      testID="mirror-back-actions"
      onLayout={(e) => setMirrorBackActionsHeight(Math.ceil(e.nativeEvent.layout.height))}
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}
    >
      <LinearGradient
        colors={[alpha(colors.background, 0), colors.background]}
        style={{ height: MIRROR_BACK_FADE_HEIGHT }}
        pointerEvents="none"
      />
      <View style={{
        backgroundColor: colors.background,
        paddingHorizontal: Spacing['6'],
        paddingBottom: Math.max(insets.bottom, Spacing['4']),
        gap: Spacing['3'],
      }}>
        <TouchableOpacity activeOpacity={PressOpacity.none}
          accessibilityRole="button"
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setData((prev) => ({ ...prev, mirrorBackCommitted: true }));
            // Advance immediately — the feature summary is a full-screen step
            // that replaces the entire view, so no need for input fade-out
            advanceToNextStep();
          }}
        >
          <View style={{
            backgroundColor: colors.accent,
            paddingVertical: Spacing[5],
            paddingHorizontal: Spacing['6'],
            borderRadius: Radius.lg,
            alignItems: 'center',
            shadowColor: colors.accent,
            ...Glow.strong,
          }}>
            <Text style={{
              fontFamily: FontFamily.uiSemiBold,
              fontSize: FontSize.base,
              color: colors.background,
            }}>
              Yes, this feels right
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity activeOpacity={PressOpacity.none}
          accessibilityRole="button"
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setShowMirrorCorrection(true);
          }}
        >
          <View style={{
            paddingVertical: Spacing['3.5'],
            paddingHorizontal: Spacing['6'],
            borderRadius: Radius.lg,
            alignItems: 'center',
          }}>
            <Text style={{
              fontFamily: FontFamily.ui,
              fontSize: FontSize.sm,
              color: colors.textMuted,
            }}>
              Let me adjust something
            </Text>
          </View>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );

  // Loading state during discovery preparation
  if (isPreparingDiscovery) {
    return (
      <View style={{ flex: 1, backgroundColor: 'transparent', justifyContent: 'center', alignItems: 'center' }}>
        <SafeAreaView style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }} edges={['top', 'left', 'right']}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing['2'], marginBottom: Spacing['4'] }}>
            <View style={{ width: 6, height: 6, borderRadius: Radius.full, backgroundColor: colors.textMuted }} />
            <View style={{ width: 6, height: 6, borderRadius: Radius.full, backgroundColor: colors.textMuted, opacity: 0.6 }} />
            <View style={{ width: 6, height: 6, borderRadius: Radius.full, backgroundColor: colors.textMuted, opacity: 0.3 }} />
          </View>
          <Text style={{
            fontFamily: FontFamily.ui,
            fontSize: FontSize.subhead,
            color: colors.textMuted,
            letterSpacing: Tracking.wider,
            textAlign: 'center',
          }}>
            {preparingQuip}
          </Text>
        </SafeAreaView>
      </View>
    );
  }

  // Warm re-entry. Rendered instead of the step rather than over it: the
  // resolved step can be the paywall, whose looping video would otherwise start
  // decoding behind an opaque overlay while the copy is being read. It is still
  // not a step — ALL_STEPS indices are untouched and currentStepId already
  // holds the resume target.
  if (showWelcomeBack) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
          <WelcomeBackStep
            name={data.name}
            hasDevotional={!!onboardingDevotionalDay}
            // Honest copy: someone resuming onto the subscription pitch must
            // not be told their devotional opens on the next tap.
            resumesOnDecision={currentStepId === 'threeStepPaywall'}
            colors={colors}
            onContinue={() => setShowWelcomeBack(false)}
          />
        </SafeAreaView>
      </View>
    );
  }

  if (!step) {
    return (
      <View style={{ flex: 1, backgroundColor: 'transparent', justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ fontFamily: FontFamily.body, fontSize: FontSize.sm, color: colors.textMuted }}>Loading next question…</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>

      {/* Currents — one continuous particle layer across intro screens */}
      {(currentStepId === 'hook' || currentStepId === 'solution' || currentStepId === 'unfoldIntro' || currentStepId === 'purchaseConfirmation' || currentStepId === 'shockStat' || currentStepId === 'growthGraph') && (
        <Current type="chaos" color={colors.accent} speed={chaosSpeed} drift={chaosDrift} />
      )}

      {/* Accent gradient — fades in on Screen 3 (unfoldIntro) */}
      {(currentStepId === 'unfoldIntro' || currentStepId === 'purchaseConfirmation') && (
        <Animated.View entering={FadeIn.duration(Narrative.hold)} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 1 }} pointerEvents="none">
          <LinearGradient
            colors={['transparent', alpha(colors.accent, 0.13), alpha(colors.accent, 0.25)]}
            style={{ height: 350 }}
          />
        </Animated.View>
      )}
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <View style={[{ flex: 1 }, adaptiveFrameStyle(ADAPTIVE_CLUSTER_MEASURE)]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing[4], paddingVertical: Spacing[3], minHeight: 52 }}>
            {currentStepIndex > 0 ? (
              <TouchableOpacity activeOpacity={PressOpacity.none}
                onPress={handleBack}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={{ width: 40, height: 40, justifyContent: 'center', alignItems: 'center' }}
                accessibilityLabel="Go back"
                accessibilityRole="button"
              >
                <CaretLeftIcon size={IconSize['2xl']} color={colors.textMuted} weight="light" />
              </TouchableOpacity>
            ) : existingUser?.hasCompletedOnboarding ? (
              <TouchableOpacity activeOpacity={PressOpacity.none}
                onPress={guardedBack}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={{ width: 40, height: 40, justifyContent: 'center', alignItems: 'center' }}
                accessibilityLabel="Close"
                accessibilityRole="button"
              >
                <XIcon size={IconSize['2xl']} color={colors.textMuted} weight="light" />
              </TouchableOpacity>
            ) : (
              <View style={{ width: 40, height: 40 }} />
            )}

            {/* Primary advance affordance — one vocabulary across onboarding: an
                accent-filled pill that reads as clearly enabled (never grey chrome).
                Only rendered once a step can proceed; self-navigating and cinematic
                "tap anywhere" steps keep their own affordance. */}
            {shouldShowOnboardingTopContinue({ canProceed: canProceed(), stepType: step.type }) ? (
              <TouchableOpacity activeOpacity={PressOpacity.none}
                onPress={handleNext}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel={isLastStep ? 'Create' : 'Continue'}
                style={{
                  minHeight: 44,
                  justifyContent: 'center',
                  alignItems: 'center',
                  paddingHorizontal: Spacing['4'],
                  borderRadius: Radius.xl,
                  backgroundColor: colors.accent,
                }}
              >
                <Text style={{
                  fontFamily: FontFamily.uiSemiBold,
                  fontSize: FontSize.sm,
                  color: colors.background,
                  letterSpacing: Tracking.wide,
                }}>
                  {isLastStep ? 'Create' : 'Continue'}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={{ width: 40, height: 40 }} />
            )}
          </View>

          {/* Progress indicator — hidden on the paywall/celebration steps */}
          <ProgressIndicator
            currentStepIndex={currentStepIndex}
            totalSteps={STEPS.length}
            colors={colors}
            stepType={step.type}
          />

          <Animated.View
            key={`${currentStepId}-${currentStepId === 'diagnosticRound' ? diagnosticIndex : JSON.stringify(adaptedSteps[currentStepId] || {})}`}
            entering={FadeIn.duration(Duration.fast)}
            exiting={FadeOut.duration(Duration.instant)}
            style={{ flex: 1 }}
          >
            {/* Full-screen steps that bypass the TypewriterText + showInput layout */}
            {stepLayoutMode === 'fullScreen' ? (
              <View style={{ flex: 1 }}>
                {renderInput()}
              </View>
            ) : stepLayoutMode === 'selectionScroll' ? (
              <KeyboardAwareScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bottomOffset={60}>
                <View style={{ flex: 1, paddingHorizontal: Spacing['6'], paddingTop: Spacing['10'] }}>
                  <View>
                    <TypewriterText
                      text={
                        baseStep?.type === 'themeType' && themeSelectionMode === 'theme'
                          ? "What themes are on your heart?"
                          : baseStep?.type === 'themeType' && themeSelectionMode === 'type'
                          ? "What would you like to study?"
                          : getStepQuestion()
                      }
                      onComplete={handleTypewriterComplete}
                      style={{ ...Typography.onboardingHeadline, color: colors.text }}
                    />
                  </View>
                  {showInput && (
                    <Animated.View entering={FadeIn.duration(Duration.slow)} style={{ marginTop: Spacing['3'], marginBottom: Spacing['6'] }}>
                      <Text style={{ fontFamily: FontFamily.body, fontSize: FontSize.lg, color: colors.textMuted, lineHeight: Leading[26] }}>
                        {baseStep?.type === 'themeType' && themeSelectionMode === 'theme'
                          ? "Select up to 3 themes that resonate with where you are."
                          : baseStep?.type === 'themeType' && themeSelectionMode === 'type'
                          ? "Choose a study style for your series."
                          : getStepSubtext()}
                      </Text>
                    </Animated.View>
                  )}
                  {showInput && <Animated.View style={[inputAnimatedStyle, { flex: 1 }]}>{renderInput()}</Animated.View>}
                </View>
              </KeyboardAwareScrollView>
            ) : (
              <KeyboardAwareScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bottomOffset={100}>
                <View style={{ flex: 1, paddingHorizontal: Spacing['6'], paddingTop: Spacing['10'], paddingBottom: STANDARD_STEP_BOTTOM_PADDING }}>
                  <View>
                    {(isLoadingAdaptive && step?.adaptive) || (isLoadingDiagnostic && step?.id === 'diagnosticRound') ? (
                      <>
                        <View style={{
                          flex: 1,
                          minHeight: 420,
                          justifyContent: 'center',
                          alignItems: 'center',
                        }}>
                          <View style={{ width: 88, height: 88, justifyContent: 'center', alignItems: 'center' }}>
                            <Animated.View
                              style={[
                                {
                                  position: 'absolute',
                                  width: 88,
                                  height: 88,
                                  borderRadius: Radius.full,
                                  borderWidth: 1,
                                  borderColor: colors.accent,
                                },
                                ripple1Style,
                              ]}
                            />
                            <Animated.View
                              style={[
                                {
                                  position: 'absolute',
                                  width: 88,
                                  height: 88,
                                  borderRadius: Radius.full,
                                  borderWidth: 1,
                                  borderColor: colors.accent,
                                },
                                ripple2Style,
                              ]}
                            />
                            <Animated.View
                              style={[
                                {
                                  position: 'absolute',
                                  width: 88,
                                  height: 88,
                                  borderRadius: Radius.full,
                                  borderWidth: 1,
                                  borderColor: colors.accent,
                                },
                                ripple3Style,
                              ]}
                            />
                            <CompanionOrb
                              accentColor={colors.accent}
                              size={36}
                              isActive
                              showBadge={false}
                              expression="welcome"
                              idleStyle="off"
                            />
                          </View>
                          <Text style={{
                            fontFamily: FontFamily.body,
                            fontSize: FontSize.subhead,
                            color: colors.textMuted,
                            letterSpacing: Tracking.wider,
                            textAlign: 'center',
                            marginTop: Spacing['6'],
                          }}>
                            {preparingQuip}
                          </Text>
                        </View>
                      </>
                    ) : (
                      <>
                        <TypewriterText
                          text={getStepQuestion()}
                          onComplete={handleTypewriterComplete}
                          style={{ ...Typography.onboardingHeadline, color: colors.text }}
                        />
                        {showInput && (
                          <Animated.View entering={FadeIn.duration(Duration.slow)} style={{ marginTop: Spacing['3'], marginBottom: Spacing['6'] }}>
                            <Text style={{ fontFamily: FontFamily.body, fontSize: FontSize.lg, color: colors.textMuted, lineHeight: Leading[26] }}>
                              {getStepSubtext()}
                            </Text>
                          </Animated.View>
                        )}
                        {showInput && <Animated.View style={inputAnimatedStyle}>{renderInput()}</Animated.View>}
                      </>
                    )}
                  </View>
                </View>
              </KeyboardAwareScrollView>
            )}
            {showMirrorBackActions && renderMirrorBackActions()}
          </Animated.View>
        </View>
      </SafeAreaView>

      {aboutMeVoiceEnabled ? (
        <OnboardingVoiceAnswerSheet
          autoStart
          visible={aboutMeVoiceVisible}
          existingText={data.aboutMe}
          previewColors={colors}
          previewIsDark
          onClose={() => setAboutMeVoiceVisible(false)}
          onAccept={(text) => {
            setData((prev) => ({ ...prev, aboutMe: text }));
            setAboutMeVoiceVisible(false);
          }}
        />
      ) : null}

      {/* Premium upsell sheet for gated onboarding options */}
      <PremiumFeatureSheet
        visible={!!premiumGateFeature}
        onClose={() => setPremiumGateFeature(null)}
        feature={premiumGateFeature ?? 'general'}
      />

      {/* DEV: Floating step picker — jump to any onboarding screen */}
      {__DEV__ && (
        <>
          <TouchableOpacity
            onPress={() => setDevStepPickerVisible(!devStepPickerVisible)}
            style={{
              position: 'absolute',
              bottom: 50,
              right: 16,
              width: 36,
              minHeight: 44,
              borderRadius: Radius.xl,
              backgroundColor: alpha(DarkColors.accent, 0.3),
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 999,
            }}
          >
            <Text style={{ fontSize: FontSize.sm, color: colors.accent }}>⚙</Text>
          </TouchableOpacity>

          {devStepPickerVisible && (
            <View
              style={{
                position: 'absolute',
                bottom: 95,
                right: 16,
                width: 220,
                maxHeight: 400,
                backgroundColor: DarkColors.backgroundElevated,
                borderRadius: Radius.md,
                borderWidth: 1,
                borderColor: alpha(DarkColors.accent, 0.2),
                zIndex: 999,
                overflow: 'hidden',
              }}
            >
              <TouchableOpacity
                onPress={() => setDevShowAllSteps(!devShowAllSteps)}
                style={{
                  paddingVertical: Spacing[2],
                  paddingHorizontal: Spacing[3],
                  borderBottomWidth: 1,
                  borderBottomColor: alpha(DarkColors.accent, 0.15),
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.micro, color: colors.accent }}>
                  Show all steps
                </Text>
                <Text style={{ fontSize: FontSize.micro, color: devShowAllSteps ? colors.accent : colors.textMuted }}>
                  {devShowAllSteps ? 'ON' : 'OFF'}
                </Text>
              </TouchableOpacity>
              <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
                {ALL_STEPS.map((s) => {
                  const isFiltered = !STEPS.find((fs) => fs.id === s.id);
                  return (
                  <TouchableOpacity
                    key={s.id}
                    onPress={() => {
                      setCurrentStepId(s.id as StepId);
                      setShowInput(false);
                      setScreenReady(false);
                      setDevStepPickerVisible(false);
                    }}
                    style={{
                      paddingVertical: Spacing[2],
                      paddingHorizontal: Spacing[3],
                      backgroundColor: currentStepId === s.id ? alpha(DarkColors.accent, 0.15) : 'transparent',
                      opacity: isFiltered && !devShowAllSteps ? 0.35 : 1,
                    }}
                  >
                    <Text style={{
                      fontFamily: FontFamily.ui,
                      fontSize: FontSize.xs,
                      color: currentStepId === s.id ? colors.accent : isFiltered ? colors.textMuted : colors.textMuted,
                    }}>
                      {s.id}{isFiltered ? ' (skipped)' : ''}
                    </Text>
                  </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}
        </>
      )}
    </View>
  );
}

const obStyles = StyleSheet.create({
  themePillContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing['2.5'],
    paddingHorizontal: Spacing['4'],
    borderRadius: Radius.xl,
    borderWidth: 1.5,
    gap: Spacing['2'],
  },
  themePillText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.sm,
  },
  selectionOrderBadge: {
    minWidth: 18,
    minHeight: 18,
    borderRadius: Radius.full,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: Spacing['1'],
  },
  selectionOrderText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: FontSize.micro,
  },
});
