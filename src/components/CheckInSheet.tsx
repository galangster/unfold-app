import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import {
  View,
  TouchableOpacity,
  Modal,
  StyleSheet,
  useWindowDimensions,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  AccessibilityInfo,
  Alert,
  Keyboard,
  type LayoutChangeEvent,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  FadeIn,
  SlideInDown,
  SlideOutDown,
  useReducedMotion,
} from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import {
  SmileySadIcon,
  SmileyNervousIcon,
  SmileyBlankIcon,
  SmileyIcon,
  SmileyMehIcon,
  SmileyWinkIcon,
  HeartIcon,
  SunIcon,
  XIcon,
  PencilSimpleIcon,
  CaretLeftIcon,
} from '@/components/icons';
import { useTheme } from '@/lib/theme';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { Duration, Ease } from '@/constants/animations';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { adaptiveFrameStyle, adaptiveSafeGutterStyle, resolveAdaptiveLayout } from '@/lib/adaptive-layout';
import {
  CHECKIN_CLOSE_WITH_DRAFT,
  CHECKIN_CLOSE_WITHOUT_WORDS,
  CHECKIN_NOT_SAVED_REASON,
  CHECKIN_NOT_SAVED_TITLE,
  CHECKIN_NOT_SAVED_WORDS_HINT,
  getCheckInCelebrationMessage,
} from '@/constants/check-in-messages';
import { copyVariationFor } from '@/lib/copy-variation';
import { VoiceInputBar } from '@/components/VoiceInputBar';
import { alpha } from '@/components/ui';
import { CrisisHelp } from '@/components/journal/CrisisHelp';
import { crisisMentions, namesCrisis } from '@/lib/crisis-words';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { SheetHandle } from '@/components/ui/SheetHandle';
import { useSheetDrag, useSheetMotion } from '@/components/ui/useSheetMotion';
import { Fixed } from '@/constants/colors';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Chip } from '@/components/ui/Chip';
import { PressScale } from '@/components/ui/PressScale';

// iOS may update glyph sizes before invalidating native text measurements.
// Remount text leaves on scale changes without resetting answers or inputs.
function CheckInText(props: React.ComponentProps<typeof Text>) {
  const { fontScale } = useWindowDimensions();
  return <Text key={fontScale} {...props} />;
}

const TOTAL_STEPS = 3;

type MoodValue = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

const MOOD_LABELS: string[] = ['Struggling', 'Anxious', 'Tired', 'Low', 'Okay', 'Peaceful', 'Good', 'Grateful'];

const MOOD_OPTIONS: Array<{
  value: MoodValue;
  label: string;
  Icon: typeof SmileySadIcon;
}> = [
  { value: 1, label: 'Struggling', Icon: SmileySadIcon },
  { value: 2, label: 'Anxious', Icon: SmileyNervousIcon },
  { value: 3, label: 'Tired', Icon: SmileyBlankIcon },
  { value: 4, label: 'Low', Icon: SmileyMehIcon },
  { value: 5, label: 'Okay', Icon: SmileyIcon },
  { value: 6, label: 'Peaceful', Icon: SunIcon },
  { value: 7, label: 'Good', Icon: SmileyWinkIcon },
  { value: 8, label: 'Grateful', Icon: HeartIcon },
];

export interface CheckInSheetProps {
  visible: boolean;
  onClose: () => void;
  /**
   * Saves the answer. Returns false when it could not be saved: the sheet then
   * shows why, with the words the reader wrote, for as long as it stays visible.
   */
  onComplete: (data: {
    mood: MoodValue;
    moodLabel: string;
    chipAnswer?: string;
    freeText?: string;
  }) => boolean | void;
  question?: string;
  chips?: string[];
}

/** Fits the tallest step, the note with its buttons, at the standard text size. */
const MIN_SHEET_HEIGHT = 440;

/** Step indicator dots rendered at the top of the sheet. */
function StepDots({
  currentStep,
  totalSteps,
  accentColor,
  mutedColor,
}: {
  currentStep: number;
  totalSteps: number;
  accentColor: string;
  mutedColor: string;
}) {
  return (
    <View
      accessible
      accessibilityLabel={`Step ${currentStep + 1} of ${totalSteps}`}
      style={styles.stepDotsContainer}
    >
      {Array.from({ length: totalSteps }).map((_, i) => (
        <View
          key={i}
          style={[
            styles.stepDot,
            {
              backgroundColor: i <= currentStep ? accentColor : mutedColor,
              width: i === currentStep ? 20 : 8,
            },
          ]}
        />
      ))}
    </View>
  );
}

/** Step 1 -- Mood Selection */
function MoodStep({
  selected,
  onSelect,
  colors,
  isDark,
}: {
  /** The mood already picked, shown again when the reader comes back. */
  selected: MoodValue | null;
  onSelect: (mood: MoodValue) => void;
  colors: ReturnType<typeof useTheme>['colors'];
  isDark: boolean;
}) {
  const { fontScale } = useWindowDimensions();
  const moodWidth = 76 * Math.max(1, Math.min(fontScale, 1.8));
  const [hoveredMood, setHoveredMood] = useState<MoodValue | null>(null);
  // Picking a mood moves on by itself. Only a reader who came back needs a button.
  const [cameBack] = useState(selected !== null);
  const reducedMotion = useReducedMotion();

  return (
    <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)} style={styles.stepContent}>
      <CheckInText
        accessibilityRole="header"
        style={[
          styles.stepTitle,
          { color: colors.text, fontFamily: FontFamily.display },
        ]}
      >
        How are you today?
      </CheckInText>
      <CheckInText
        style={[
          styles.stepSubtitle,
          { color: colors.textMuted, fontFamily: FontFamily.body },
        ]}
      >
        Tap the one that fits
      </CheckInText>
      <View
        style={styles.moodRow}
        accessibilityRole="radiogroup"
        accessibilityLabel="Mood"
      >
        {MOOD_OPTIONS.map(({ value, label, Icon }) => {
          const isSelected = hoveredMood === value || (hoveredMood === null && selected === value);
          return (
            <TouchableOpacity activeOpacity={PressOpacity.default}
              key={value}
              onPressIn={() => setHoveredMood(value)}
              onPressOut={() => setHoveredMood(null)}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onSelect(value);
              }}
              style={[
                styles.moodItem,
                { width: moodWidth },
                {
                  backgroundColor: isSelected
                    ? alpha(colors.text, isDark ? 0.08 : 0.04)
                    : 'transparent',
                },
              ]}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked: selected === value }}
            >
              <Icon
                size={IconSize['4xl']}
                color={isSelected ? colors.accent : colors.textMuted}
                weight={isSelected ? 'fill' : 'light'}
              />
              <CheckInText
                style={[
                  styles.moodLabel,
                  {
                    color: isSelected ? colors.text : colors.textMuted,
                    fontFamily: FontFamily.ui,
                  },
                ]}
              >
                {label}
              </CheckInText>
            </TouchableOpacity>
          );
        })}
      </View>
      {cameBack && selected !== null && (
        <Button size="md" shape="pill" label="Continue" onPress={() => onSelect(selected)} style={styles.continueButton} />
      )}
    </Animated.View>
  );
}

/** Step 2 -- Question with chip answers */
function QuestionStep({
  question,
  chips,
  answer,
  draft,
  onDraftChange,
  onAnswer,
  colors,
  isDark,
}: {
  question: string;
  chips: string[];
  /** The answer already given, shown again when the reader comes back. */
  answer: { text: string; typed: boolean } | null;
  /** Words typed so far. The sheet holds them, so a step back keeps them. */
  draft: string;
  onDraftChange: (text: string) => void;
  /** `typed` tells an answer the reader wrote from a suggestion they tapped. */
  onAnswer: (answer: string, typed: boolean) => void;
  colors: ReturnType<typeof useTheme>['colors'];
  isDark: boolean;
}) {
  const [selectedChip, setSelectedChip] = useState<string | null>(answer && !answer.typed ? answer.text : null);
  const [isTyping, setIsTyping] = useState(draft.length > 0);
  const inputRef = useRef<TextInput>(null);
  const chipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    return () => {
      if (chipTimerRef.current) clearTimeout(chipTimerRef.current);
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
    };
  }, []);

  const handleChipPress = useCallback(
    (chip: string) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setSelectedChip(chip);
      // Short delay so the user sees the selection before advancing
      if (chipTimerRef.current) clearTimeout(chipTimerRef.current);
      chipTimerRef.current = setTimeout(() => onAnswer(chip, false), 300);
    },
    [onAnswer]
  );

  const handleTypeOwn = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setIsTyping(true);
    if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
    focusTimerRef.current = setTimeout(() => inputRef.current?.focus(), 100);
  }, []);

  const handleSubmitTyped = useCallback(() => {
    if (draft.trim().length > 0) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onAnswer(draft.trim(), true);
    }
  }, [draft, onAnswer]);

  return (
    <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)} style={styles.stepContent}>
      <CheckInText
        accessibilityRole="header"
        style={[
          styles.stepTitle,
          { color: colors.text, fontFamily: FontFamily.display },
        ]}
      >
        {question}
      </CheckInText>

      <View style={styles.chipsContainer}>
        {chips.map((chip) => {
          const isSelected = selectedChip === chip;
          return (
            <Chip
              key={chip}
              size="lg"
              haptic={false}
              label={chip}
              selected={isSelected}
              onPress={() => handleChipPress(chip)}
            />
          );
        })}
      </View>

      {isTyping ? (
        <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)} style={styles.typeOwnContainer}>
          <Input
            ref={inputRef}
            value={draft}
            onChangeText={onDraftChange}
            placeholder="Your answer"
            returnKeyType="done"
            onSubmitEditing={handleSubmitTyped}
            maxLength={200}
            autoCorrect
            style={{ fontFamily: FontFamily.body, fontSize: FontSize.sm }}
          />
          <Button
            size="md"
            shape="pill"
            haptic={false}
            label="Done"
            accessibilityLabel="Submit answer"
            disabled={draft.trim().length === 0}
            onPress={handleSubmitTyped}
            style={styles.submitTypedButton}
          />
        </Animated.View>
      ) : (
        <TouchableOpacity activeOpacity={PressOpacity.default}
          onPress={handleTypeOwn}
          style={styles.typeOwnButton}
          accessibilityRole="button"
          accessibilityLabel="Type my own answer"
        >
          <PencilSimpleIcon size={IconSize.md} color={colors.textMuted} weight="light" />
          <CheckInText
            style={[
              styles.typeOwnText,
              { color: colors.textMuted, fontFamily: FontFamily.ui },
            ]}
          >
            Type my own
          </CheckInText>
        </TouchableOpacity>
      )}
      {!isTyping && answer !== null && selectedChip === answer.text && (
        <Button size="md" shape="pill" label="Continue" onPress={() => onAnswer(answer.text, answer.typed)} style={styles.continueButton} />
      )}
      <CrisisHelp words={draft} />
    </Animated.View>
  );
}

/** Step 3 -- Freeform note */
function NoteStep({
  typedAnswer,
  note,
  onNoteChange,
  onSubmit,
  onSkip,
  colors,
  isDark,
}: {
  /** What the reader typed on the question step, so its help stays in view. */
  typedAnswer?: string;
  /** Words typed so far. The sheet holds them, so a step back keeps them. */
  note: string;
  onNoteChange: (text: string) => void;
  onSubmit: (text: string) => void;
  onSkip: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
  isDark: boolean;
}) {
  const inputRef = useRef<TextInput>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 200);
    return () => clearTimeout(timer);
  }, []);

  // The sheet gives the one vibration, and only once the check-in is saved.
  const handleSubmit = useCallback(() => {
    onSubmit(note.trim());
  }, [note, onSubmit]);

  const handleSkip = useCallback(() => {
    onSkip();
  }, [onSkip]);

  return (
    <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)} style={styles.stepContent}>
      <CheckInText
        accessibilityRole="header"
        style={[
          styles.stepTitle,
          { color: colors.text, fontFamily: FontFamily.display },
        ]}
      >
        Anything on your heart?
      </CheckInText>
      <CheckInText
        style={[
          styles.stepSubtitle,
          { color: colors.textMuted, fontFamily: FontFamily.body },
        ]}
      >
        Optional, just for you
      </CheckInText>

      <Input
        ref={inputRef}
        value={note}
        onChangeText={onNoteChange}
        placeholder="Write or speak a thought, prayer or feeling"
        multiline
        maxLength={500}
        autoCorrect
        containerStyle={{ height: 100 }}
        style={{ alignSelf: 'stretch', fontSize: FontSize.sm, lineHeight: Leading[20] }}
      />
      <VoiceInputBar value={note} onChangeText={onNoteChange} />

      <View style={styles.noteActions}>
        <TouchableOpacity activeOpacity={PressOpacity.default}
          onPress={handleSkip}
          style={styles.skipButton}
          accessibilityRole="button"
          accessibilityLabel="Skip this step"
        >
          <CheckInText
            style={[
              styles.skipText,
              { color: colors.textMuted, fontFamily: FontFamily.uiMedium },
            ]}
          >
            Skip
          </CheckInText>
        </TouchableOpacity>

        <Button
          size="md"
          shape="pill"
          haptic={false}
          label="Done"
          accessibilityLabel="Submit note"
          disabled={note.trim().length === 0}
          onPress={handleSubmit}
        />
      </View>
      <CrisisHelp words={[typedAnswer, note]} />
    </Animated.View>
  );
}

/** Single character in the magic text reveal */
function MagicChar({ char, delay, colors }: { char: string; delay: number; colors: ReturnType<typeof useTheme>['colors'] }) {
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.6);

  useEffect(() => {
    opacity.value = withDelay(delay, withTiming(1, { duration: Duration.slow, easing: Ease.out }));
    scale.value = withDelay(delay, withTiming(1, { duration: Duration.slow, easing: Ease.out }));
  }, [delay, opacity, scale]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.Text
      style={[
        {
          fontFamily: FontFamily.body,
          fontSize: FontSize.xl,
          color: colors.text,
          lineHeight: Leading[30],
        },
        style,
      ]}
    >
      {char}
    </Animated.Text>
  );
}

/** Gentle celebration shown within the sheet after completing check-in */
function CheckInCelebration({ colors, onDismiss }: { colors: ReturnType<typeof useTheme>['colors']; onDismiss: () => void }) {
  const reducedMotion = useReducedMotion();
  const message = useMemo(() => getCheckInCelebrationMessage(copyVariationFor(new Date())), []);

  // Generate staggered delays with slight randomness for a sparkle feel
  const charDelays = useMemo(() => {
    const delays: number[] = [];
    let cumulative = 400; // initial pause before text starts
    for (let i = 0; i < message.length; i++) {
      delays.push(cumulative);
      // Base interval per character + small random jitter
      cumulative += message[i] === ' ' ? 20 : 30 + Math.random() * 25;
    }
    return delays;
  }, [message]);

  return (
    <TouchableOpacity
      activeOpacity={PressOpacity.none}
      onPress={onDismiss}
      // Each letter of the message is its own element, so one label reads it whole.
      accessibilityLabel={message}
      accessibilityHint="Continues"
      accessibilityRole="button"
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing[10] }}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
        {reducedMotion ? (
          <CheckInText
            style={{
              fontFamily: FontFamily.body,
              fontSize: FontSize.xl,
              color: colors.text,
              lineHeight: Leading[30],
              textAlign: 'center',
            }}
          >
            {message}
          </CheckInText>
        ) : (
          message.split('').map((char, i) => (
            <MagicChar key={`${char}-${i}`} char={char} delay={charDelays[i]} colors={colors} />
          ))
        )}
      </View>
      <CheckInText
        style={{
          fontFamily: FontFamily.ui,
          fontSize: FontSize.xs,
          color: colors.textMuted,
          marginTop: Spacing[7],
        }}
      >
        Tap anywhere to continue
      </CheckInText>
    </TouchableOpacity>
  );
}

function NotSavedButton({
  label,
  widthLabel = label,
  primary,
  onPress,
  colors,
}: {
  label: string;
  /** The label that sets the width, so the button does not move when its label changes. */
  widthLabel?: string;
  primary: boolean;
  onPress: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  const textStyle = primary
    ? [styles.doneButtonText, { color: colors.background, fontFamily: FontFamily.uiSemiBold }]
    : [styles.skipText, { color: colors.textMuted, fontFamily: FontFamily.uiMedium }];
  // The width label holds the size, and the label in view is drawn over it.
  const overlaid = widthLabel !== label;

  return (
    <TouchableOpacity activeOpacity={PressOpacity.default}
      onPress={onPress}
      style={primary ? [styles.doneButton, { backgroundColor: colors.accent }] : styles.skipButton}
      hitSlop={{ top: 8, bottom: 8 }}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <CheckInText style={[textStyle, overlaid && styles.widthLabel]}>
        {widthLabel}
      </CheckInText>
      {overlaid && (
        <View pointerEvents="none" style={styles.labelOverWidthLabel}>
          <CheckInText style={textStyle}>{label}</CheckInText>
        </View>
      )}
    </TouchableOpacity>
  );
}

const COPIED_MS = 2000;

/**
 * Shown in place of the steps when the answer could not be saved: the reason,
 * the words the reader wrote, and the actions. The actions stay in view below
 * the scrolling words.
 */
function NotSavedPanel({
  words,
  onCopied,
  onClose,
  colors,
  bottomInset,
}: {
  words: string;
  onCopied: () => void;
  onClose: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
  bottomInset: number;
}) {
  const reducedMotion = useReducedMotion();
  // The time of the last copy, while the button says so.
  const [copiedAt, setCopiedAt] = useState<number | null>(null);
  const holdsWords = words.length > 0;
  const reason = holdsWords ? `${CHECKIN_NOT_SAVED_REASON} ${CHECKIN_NOT_SAVED_WORDS_HINT}` : CHECKIN_NOT_SAVED_REASON;

  // The announcement carries the message. The words stay text on the screen,
  // which a screen reader reads to the reader like any other text.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`${CHECKIN_NOT_SAVED_TITLE}. ${reason}`);
  }, [reason]);

  // Each copy starts the two seconds again.
  useEffect(() => {
    if (copiedAt === null) return;
    const timer = setTimeout(() => setCopiedAt(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copiedAt]);

  // The words go to the clipboard and nowhere else. A copy that fails leaves
  // them on screen, where the reader can copy again or select them.
  const handleCopy = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    void Clipboard.setStringAsync(words).then((didCopy) => {
      if (!didCopy) return;
      setCopiedAt(Date.now());
      onCopied();
      AccessibilityInfo.announceForAccessibility('Copied');
    }, () => undefined);
  }, [onCopied, words]);

  return (
    <>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.stepContainer, { paddingBottom: Spacing['4'] }]}>
        <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(Duration.normal).easing(Ease.out)} style={styles.stepContent}>
          <CheckInText
            accessibilityRole="header"
            style={[
              styles.stepTitle,
              { color: colors.text, fontFamily: FontFamily.display },
            ]}
          >
            {CHECKIN_NOT_SAVED_TITLE}
          </CheckInText>
          <CheckInText
            style={[
              styles.notSavedReason,
              { color: colors.textMuted, fontFamily: FontFamily.body },
            ]}
          >
            {reason}
          </CheckInText>
          {holdsWords && (
            <View
              style={[
                styles.keptWords,
                { backgroundColor: colors.inputBackground, borderColor: colors.border },
              ]}
            >
              <CheckInText
                selectable
                style={[
                  styles.keptWordsText,
                  { color: colors.text, fontFamily: FontFamily.body },
                ]}
              >
                {words}
              </CheckInText>
            </View>
          )}
          <CrisisHelp words={words} />
        </Animated.View>
      </ScrollView>

      {/* The copy action comes first. The row is reversed, so that action
          sits at the right, and on top when large text makes the row wrap. */}
      <View
        style={[
          styles.notSavedActions,
          { paddingBottom: Spacing['4'] + bottomInset, borderTopColor: colors.border },
        ]}
      >
        {holdsWords && (
          <NotSavedButton
            label={copiedAt === null ? 'Copy my words' : 'Copied'}
            widthLabel="Copy my words"
            primary
            onPress={handleCopy}
            colors={colors}
          />
        )}
        <NotSavedButton label="Close" primary={!holdsWords} onPress={onClose} colors={colors} />
      </View>
    </>
  );
}

/**
 * CheckInSheet -- A 3-step bottom sheet for midday check-ins.
 *
 * Step 1: Mood selection (auto-advances on tap after 300ms).
 * Step 2: Question with tappable chips or freeform text input.
 * Step 3: Optional freeform note with Skip / Done.
 * Then: Brief celebration before dismissing. An answer the caller could not
 * save shows the reason instead, with the words the reader wrote.
 */
export function CheckInSheet({
  visible,
  onClose,
  onComplete,
  question = 'What are you carrying today?',
  chips = ['Work stress', 'Relationship', 'Health'],
}: CheckInSheetProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: screenHeight, fontScale } = useWindowDimensions();
  const adaptiveLayout = resolveAdaptiveLayout({
    width: windowWidth,
    height: screenHeight,
    fontScale,
    insetLeft: insets.left,
    insetRight: insets.right,
  });
  const sheetMaxWidth = adaptiveLayout.sheetMaxWidth;
  const [containerHeight, setContainerHeight] = useState(0);
  const handleContainerLayout = useCallback((event: LayoutChangeEvent) => {
    setContainerHeight(event.nativeEvent.layout.height);
  }, []);
  const sheetHeight = Math.min(
    // Half the screen, but never so short that a step's buttons need a scroll.
    Math.max(MIN_SHEET_HEIGHT, screenHeight * Math.min(0.85, 0.5 * Math.max(1, fontScale))),
    containerHeight || Math.max(0, screenHeight - insets.top),
  );
  const reducedMotion = useReducedMotion();
  const [currentStep, setCurrentStep] = useState(0);
  const [selectedMood, setSelectedMood] = useState<MoodValue | null>(null);
  // A typed answer is the reader's own words. A tapped suggestion is not.
  const [answer, setAnswer] = useState<{ text: string; typed: boolean } | null>(null);
  const [typedDraft, setTypedDraft] = useState('');
  const [note, setNote] = useState('');
  const [showCelebration, setShowCelebration] = useState(false);
  /** The reader's saved words, kept only to decide whether help shows. */
  const [savedWords, setSavedWords] = useState('');
  // Set when the caller could not save the answer, with the words the reader
  // wrote: a typed answer and the note. `copied` is true after a copy of them
  // that succeeded.
  const [notSaved, setNotSaved] = useState<{ words: string; copied: boolean } | null>(null);

  // Animated backdrop opacity
  const backdropOpacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      backdropOpacity.value = withTiming(1, { duration: Duration.slow });
    } else {
      backdropOpacity.value = withTiming(0, { duration: Duration.normal });
    }
  }, [visible]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  // Auto-advance timer. Retained so a close/reopen inside the 300ms window
  // (or an unmount) cannot advance the freshly reset sheet.
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearAdvanceTimer = useCallback(() => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);
  useEffect(() => clearAdvanceTimer, [clearAdvanceTimer]);

  // Reset state when the sheet opens. A closed sheet keeps none of the
  // reader's words.
  useEffect(() => {
    if (visible) {
      clearAdvanceTimer();
      setCurrentStep(0);
      setSelectedMood(null);
      setShowCelebration(false);
    } else {
      setAnswer(null);
      setTypedDraft('');
      setNote('');
      setNotSaved(null);
      setSavedWords('');
    }
  }, [clearAdvanceTimer, visible]);

  const advanceAfterDelay = useCallback((step: number) => {
    clearAdvanceTimer();
    advanceTimerRef.current = setTimeout(() => {
      advanceTimerRef.current = null;
      setCurrentStep(step);
    }, 300);
  }, [clearAdvanceTimer]);

  const handleMoodSelect = useCallback((mood: MoodValue) => {
    setSelectedMood(mood);
    // Auto-advance after a short delay so user sees their selection
    advanceAfterDelay(1);
  }, [advanceAfterDelay]);

  const handleAnswer = useCallback((text: string, typed: boolean) => {
    setAnswer({ text, typed });
    advanceAfterDelay(2);
  }, [advanceAfterDelay]);

  const handleBack = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCurrentStep((step) => Math.max(0, step - 1));
  }, []);

  const submitCheckIn = useCallback(
    (data: { mood: MoodValue; moodLabel: string; chipAnswer?: string; freeText?: string }) => {
      // An answer that was not saved is no success: no haptic, no celebration.
      // The sheet says why and keeps the words the reader wrote.
      const words = [answer?.typed ? answer.text : undefined, data.freeText].filter(Boolean).join('\n\n');
      if (onComplete(data) === false) {
        Keyboard.dismiss();
        setNotSaved({ words, copied: false });
        return;
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSavedWords(words);
      setShowCelebration(true);
    },
    [answer, onComplete]
  );

  const handleNoteSubmit = useCallback(
    (text: string) => {
      if (selectedMood == null) return;
      submitCheckIn({
        mood: selectedMood,
        moodLabel: MOOD_LABELS[selectedMood - 1],
        chipAnswer: answer?.text,
        freeText: text.length > 0 ? text : undefined,
      });
    },
    [selectedMood, answer, submitCheckIn]
  );

  const handleNoteSkip = useCallback(() => {
    if (selectedMood == null) return;
    submitCheckIn({
      mood: selectedMood,
      moodLabel: MOOD_LABELS[selectedMood - 1],
      chipAnswer: answer?.text,
      freeText: undefined,
    });
  }, [selectedMood, answer, submitCheckIn]);

  const handleWordsCopied = useCallback(() => {
    setNotSaved((state) => (state && !state.copied ? { ...state, copied: true } : state));
  }, []);

  const hasDraft = !showCelebration && !notSaved && (typedDraft.trim().length > 0 || note.trim().length > 0);
  const mustAskFirst = hasDraft || (!!notSaved?.words && !notSaved.copied);

  // Every way to close that the reader has. Words that are not saved or copied
  // exist only in this sheet, so it asks before it drops them.
  const handleClose = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (notSaved?.words && !notSaved.copied) {
      Alert.alert(CHECKIN_CLOSE_WITHOUT_WORDS.title, CHECKIN_CLOSE_WITHOUT_WORDS.message, [
        { text: CHECKIN_CLOSE_WITHOUT_WORDS.stay, style: 'cancel' },
        { text: CHECKIN_CLOSE_WITHOUT_WORDS.close, style: 'destructive', onPress: onClose },
      ]);
      return;
    }
    if (hasDraft) {
      clearAdvanceTimer();
      Alert.alert(CHECKIN_CLOSE_WITH_DRAFT.title, CHECKIN_CLOSE_WITH_DRAFT.message, [
        { text: CHECKIN_CLOSE_WITH_DRAFT.stay, style: 'cancel' },
        { text: CHECKIN_CLOSE_WITH_DRAFT.close, style: 'destructive', onPress: onClose },
      ]);
      return;
    }
    onClose();
  }, [clearAdvanceTimer, hasDraft, notSaved, onClose]);

  const sheetMotion = useSheetMotion({ visible, reducedMotion, enterFrom: 0 });
  const { translateY } = sheetMotion;
  const handleDragDismiss = useCallback(() => {
    // The sheet may still have to ask about unsaved words, so it returns to rest first.
    if (mustAskFirst) translateY.value = 0;
    handleClose();
  }, [handleClose, mustAskFirst, translateY]);
  const dragGesture = useSheetDrag(sheetMotion, handleDragDismiss);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <GestureHandlerRootView style={styles.modalContainer}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        // The parent centers its children, so without a width this shrinks to the step's words.
        style={[styles.modalContainer, { width: '100%' }]}
      >
        <View style={[styles.modalContainer, { width: '100%', marginTop: insets.top }]} onLayout={handleContainerLayout}>
        {/* Backdrop. A stray tap must not drop words that exist only in this sheet. */}
        <TouchableOpacity
          testID="check-in-backdrop"
          // The sheet has its own Close button.
          accessible={false}
          activeOpacity={PressOpacity.none}
          style={StyleSheet.absoluteFill}
          onPress={notSaved?.words || hasDraft ? undefined : handleClose}
        >
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: alpha(Fixed.black, 0.5) },
              backdropStyle,
            ]}
          />
        </TouchableOpacity>

        {/* Sheet */}
        {visible && (
          <Animated.View pointerEvents="box-none" style={[adaptiveSafeGutterStyle(insets.left, insets.right), { width: '100%' }, sheetMotion.sheetMotionStyle]}>
          <Animated.View
            accessibilityViewIsModal
            onAccessibilityEscape={handleClose}
            entering={reducedMotion ? undefined : SlideInDown.duration(Duration.normal).easing(Ease.out)}
            exiting={reducedMotion ? undefined : SlideOutDown.duration(Duration.fast).easing(Ease.out)}
            style={[
              styles.sheet,
              adaptiveFrameStyle(sheetMaxWidth),
              {
                height: sheetHeight,
                backgroundColor: isDark
                  ? colors.backgroundElevated
                  : colors.backgroundPure,
                borderColor: colors.border,
              },
            ]}
          >
            <GestureDetector gesture={dragGesture}>
              <SheetHandle />
            </GestureDetector>

            {/* Header row: back + step dots + close button. The steps are over once an answer was not saved. */}
            <View style={styles.headerRow}>
              <View style={styles.headerLeft}>
                {!showCelebration && !notSaved && currentStep > 0 && (
                  <PressScale activeOpacity={PressOpacity.default}
                    onPress={handleBack}
                    style={styles.backButton}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                  >
                    <CaretLeftIcon size={IconSize.lg} color={colors.textMuted} weight="light" />
                  </PressScale>
                )}
                {!notSaved && (
                  <StepDots
                    currentStep={currentStep}
                    totalSteps={TOTAL_STEPS}
                    accentColor={colors.accent}
                    mutedColor={alpha(colors.text, isDark ? 0.12 : 0.08)}
                  />
                )}
              </View>
              <PressScale activeOpacity={PressOpacity.default}
                onPress={handleClose}
                style={styles.closeButton}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Close check-in"
              >
                <XIcon size={IconSize.xl} color={colors.textMuted} weight="light" />
              </PressScale>
            </View>

            {/* Step content */}
            {notSaved ? (
              <NotSavedPanel
                words={notSaved.words}
                onCopied={handleWordsCopied}
                onClose={handleClose}
                colors={colors}
                bottomInset={insets.bottom}
              />
            ) : (
              <ScrollView key={showCelebration ? 'celebration' : currentStep} style={{ flex: 1 }} contentContainerStyle={[styles.stepContainer, { paddingBottom: 24 + insets.bottom }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
                {showCelebration ? (
                  // Help stays on screen after saving, in place of the celebration.
                  namesCrisis(crisisMentions(savedWords))
                    ? <CrisisHelp words={savedWords} />
                    : <CheckInCelebration colors={colors} onDismiss={handleClose} />
                ) : (
                  <>
                    {currentStep === 0 && (
                      <MoodStep
                        selected={selectedMood}
                        onSelect={handleMoodSelect}
                        colors={colors}
                        isDark={isDark}
                      />
                    )}
                    {currentStep === 1 && (
                      <QuestionStep
                        question={question}
                        chips={chips}
                        answer={answer}
                        draft={typedDraft}
                        onDraftChange={setTypedDraft}
                        onAnswer={handleAnswer}
                        colors={colors}
                        isDark={isDark}
                      />
                    )}
                    {currentStep === 2 && (
                      <NoteStep
                        typedAnswer={answer?.typed ? answer.text : undefined}
                        note={note}
                        onNoteChange={setNote}
                        onSubmit={handleNoteSubmit}
                        onSkip={handleNoteSkip}
                        colors={colors}
                        isDark={isDark}
                      />
                    )}
                  </>
                )}
              </ScrollView>
            )}
          </Animated.View>
          </Animated.View>
        )}
        </View>
      </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },

  /* Sheet card */
  sheet: {
    borderTopLeftRadius: Radius['2xl'],
    borderTopRightRadius: Radius['2xl'],
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  /* Header */
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing['6'],
    paddingTop: Spacing['2'],
    paddingBottom: Spacing[1],
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.full,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2'],
  },
  backButton: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Step dots */
  stepDotsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['1.5'],
  },
  stepDot: {
    height: 4,
    borderRadius: Radius.full,
  },

  /* Step content */
  stepContainer: {
    flexGrow: 1,
    paddingBottom: Spacing[6],
    paddingHorizontal: Spacing['6'],
    paddingTop: Spacing['2'],
  },
  stepContent: {
    flexGrow: 1,
  },
  stepTitle: {
    fontSize: FontSize.title,
    marginBottom: Spacing[1],
  },
  stepSubtitle: {
    fontSize: FontSize.sm,
    marginBottom: Spacing['6'],
  },

  /* Mood row — wraps into 2 rows of 4 */
  moodRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-evenly',
    paddingTop: Spacing['2'],
    rowGap: Spacing['1.5'],
  },
  moodItem: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing['2.5'],
    paddingHorizontal: Spacing['0.5'],
    borderRadius: Radius.card,
    width: 76,
  },
  moodLabel: {
    textAlign: 'center',
    fontSize: FontSize.xs,
    marginTop: Spacing['2'],
  },

  /* Chips */
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing['2.5'],
    marginTop: Spacing['4'],
    marginBottom: Spacing['5'],
  },

  /* Type own answer */
  typeOwnButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['2'],
    minHeight: Spacing[11],
    alignSelf: 'flex-start',
  },
  typeOwnText: {
    fontSize: FontSize.sm,
  },
  typeOwnContainer: {
    gap: Spacing['2.5'],
  },
  submitTypedButton: { alignSelf: 'flex-end' },
  continueButton: { alignSelf: 'flex-end', marginTop: Spacing['4'] },

  /* Note step */
  noteActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing['4'],
  },
  skipButton: {
    minHeight: Spacing[11],
    justifyContent: 'center',
    marginLeft: -Spacing[4],
    paddingHorizontal: Spacing['4'],
  },
  skipText: {
    fontSize: FontSize.sm,
  },
  doneButton: {
    paddingHorizontal: Spacing['7'],
    paddingVertical: Spacing['3'],
    borderRadius: Radius['2xl'],
  },
  doneButtonText: {
    fontSize: FontSize.sm,
  },

  /* Answer that was not saved */
  notSavedReason: {
    fontSize: FontSize.sm,
    lineHeight: Leading[20],
    marginBottom: Spacing['4'],
  },
  keptWords: {
    borderRadius: Radius.card,
    borderWidth: 1,
    paddingHorizontal: Spacing['4'],
    paddingVertical: Spacing['3.5'],
  },
  keptWordsText: {
    fontSize: FontSize.sm,
    lineHeight: Leading[20],
  },
  notSavedActions: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    rowGap: Spacing['2'],
    paddingHorizontal: Spacing['6'],
    paddingTop: Spacing['3'],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  widthLabel: {
    opacity: 0,
  },
  labelOverWidthLabel: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default CheckInSheet;
