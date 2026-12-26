/**
 * CompanionInput — the message field: what the companion can do, the words,
 * the microphone, and one round button that sends or stops.
 *
 * BEHAVIOR:
 *   - One line: a pill, with the words in the middle beside the buttons
 *   - More: the words take the whole width and the buttons their own row below,
 *     until the field is empty again. The buttons never move under a finger.
 *   - Past a few lines the words scroll, and soften at the top
 *   - A recording takes the field's place
 */
import { memo, useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  AccessibilityInfo,
  View,
  TextInput,
  StyleSheet,
  Linking,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { PlusIcon, MicrophoneIcon } from '@/components/icons';
import { alpha } from '@/components/ui';
import { ComposerSendButton } from './ComposerSendButton';
import { useTheme } from '@/lib/theme';
import { solidOver } from '@/constants/contrast';
import { Move } from '@/constants/animations';
import { Tint } from '@/constants/tint';
import { Corner } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize, IconWeight, Size, Stroke } from '@/constants/spacing';
import { PressScale } from '@/components/ui/PressScale';
import { Button } from '@/components/ui/Button';
import { VoiceInputBar, type VoiceInputOutcome } from '@/components/VoiceInputBar';
import { COMPOSER_EDGE, composerMeasures } from '@/lib/companion-composer';
import { COMPANION_MESSAGE_MAX_CHARS } from '@/lib/companion-limits';
import { passageOpening } from '@/lib/ask-companion';
import { companionDraftKey, companionRecordingSlot, holdCompanionDraftForSend, readCompanionDraft, startCompanionRecording, writeCompanionDraft } from '@/lib/companion-drafts';
import { companionInputPlaceholder } from '@/constants/daily-copy';
import { copySeed } from '@/lib/copy-variation';
import { dayIndexFor } from '@/lib/variation-bag';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { Touch } from '@/lib/haptics';
import { TextCap, Type } from '@/constants/typography';
import { CHAT_GUTTER } from '@/lib/companion-layout';

const COMPANION_MESSAGE_COUNTER_THRESHOLD = 3500;
/** Beside the words where no button stands, in line with the round corners. */
const WORDS_INSET = Spacing['4'];

/** A long reference would be cut off beside the buttons. The passage itself stands above. */
const REFERENCE_THAT_FITS = 15;
const askAbout = (reference: string) => `Ask about ${reference.length <= REFERENCE_THAT_FITS ? reference : 'this passage'}`;

/** Why the last recording ended. One line, cleared by the next try or edit. */
type VoiceNotice = VoiceInputOutcome | 'denied';
const VOICE_NOTICES: Record<VoiceNotice, string> = {
  denied: 'The microphone is off.',
  empty: 'Nothing heard. Try again.',
  failed: 'It stopped. Try again, or type.',
  stopped: 'Stopped. Your words are here.',
  limit: 'One minute is the limit. Your words are here.',
};

const styles = StyleSheet.create({
  notice: {
    alignItems: 'center',
    marginBottom: Spacing['2'],
    paddingHorizontal: Spacing['2'],
  },
  noticeText: {
    ...Type.line.text.xs,
    textAlign: 'center',
  },
  actionFrame: {
    width: Size.touch,
    height: Size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: {
    paddingHorizontal: CHAT_GUTTER,
    paddingVertical: Spacing['2'],
  },
  field: {
    borderWidth: Stroke.line,
    borderRadius: Corner.fieldRound,
  },
  focus: {
    ...StyleSheet.absoluteFill,
    borderWidth: Stroke.line,
    borderRadius: Corner.fieldRound,
    // Over the field's own line, not inside it.
    margin: -Stroke.line,
  },
  words: { justifyContent: 'center' },
  input: { ...Type.line.text.base },
  topEdge: { position: 'absolute', top: 0, left: 0, right: 0, height: Spacing['6'] },
  actions: {
    position: 'absolute',
    bottom: COMPOSER_EDGE,
    flexDirection: 'row',
    alignItems: 'center',
  },
  leading: { left: COMPOSER_EDGE },
  trailing: { right: COMPOSER_EDGE },
  counter: {
    ...Type.line.text.xs,
    marginRight: Spacing['1.5'],
    fontVariant: ['tabular-nums'],
  },
});

interface Props {
  onSend: (text: string) => boolean | void;
  onStop: () => void;
  isStreaming: boolean;
  fontScale?: number;
  /** The active conversation. Each keeps its own unsent text. */
  conversationId: string | null;
  /** The passage a new chat was opened about. What is sent begins with it. */
  passageReference?: string;
  /** Whether there are unsent words, so the page can step aside for them. */
  onWritingChange?: (writing: boolean) => void;
  /** Opens everything the companion can do. */
  onOpenActions?: () => void;
  /** What the companion is waiting to hear, in place of the day's placeholder. */
  prompt?: string;
  /** Words to put in the field, once for each `at`. */
  putBack?: { text: string; at: number } | null;
}

/** Less is the bounce of a field at rest. */
const SCROLLED = Spacing['1'];

// Memoized: the companion screen re-renders on every streaming token flush —
// the input bar's props (stable callbacks + isStreaming/fontScale) only change
// at stream or text-size boundaries, so the memo skips token-flush rerenders.
export const CompanionInput = memo(function CompanionInput({ onSend, onStop, isStreaming, fontScale = 1, conversationId, passageReference, onWritingChange, onOpenActions, prompt, putBack }: Props) {
  const { colors, isDark } = useTheme();
  const draftKey = companionDraftKey(conversationId);
  const [shown, setShown] = useState(() => ({ draftKey, text: readCompanionDraft(draftKey) }));
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  // The bar shows only once the microphone is on. Until then the field stays.
  const [isRecording, setIsRecording] = useState(false);
  const [recordingToken, setRecordingToken] = useState<number | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<VoiceNotice | null>(null);
  if (shown.draftKey !== draftKey) {
    // Another conversation shows its own unsent text. A recording in progress
    // ends, so words meant for one conversation are never sent to another,
    // unless the store created this conversation from the recording's slot.
    setShown({ draftKey, text: readCompanionDraft(draftKey) });
    setVoiceNotice(null);
    if (companionRecordingSlot(recordingToken) !== draftKey) setIsVoiceMode(false);
  }
  const { text } = shown;
  const setText = useCallback((next: string) => {
    writeCompanionDraft(draftKey, next);
    setShown({ draftKey, text: next });
    setVoiceNotice(null);
  }, [draftKey]);
  // A voice result belongs to the conversation it was recorded in.
  const activeKeyRef = useRef(draftKey);
  useEffect(() => {
    activeKeyRef.current = draftKey;
  }, [draftKey]);
  const inputRef = useRef<TextInput>(null);

  const { height: windowHeight } = useWindowDimensions();
  const measures = composerMeasures(fontScale, windowHeight);
  // Once the words have wrapped they keep the whole width, or the last word
  // of a line would send the field back and forth between its two shapes.
  const [wrappedDraft, setWrappedDraft] = useState<string | null>(null);
  const wrapped = wrappedDraft === draftKey;
  if (wrapped && text === '') setWrappedDraft(null);
  // Words above the first line on show fade out. The true first line never does.
  const [isScrolled, setIsScrolled] = useState(false);
  const handleWordsLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    if (layout.height > measures.wraps) setWrappedDraft(draftKey);
  };

  const { reducedMotion } = useAccessibleAnimation();
  const focus = useSharedValue(0);
  const setFocused = (focused: boolean) => {
    const target = focused ? 1 : 0;
    focus.value = reducedMotion ? target : withTiming(target, Move.arrive);
  };
  const focusStyle = useAnimatedStyle(() => ({ opacity: focus.value }));

  // One placeholder per local day from the bag. The day moves at midnight
  // and on resume, so a tab left mounted overnight shows the next day's.
  const calendarNow = useCalendarNow();
  const placeholderDay = dayIndexFor(calendarNow);
  const dailyPlaceholder = useMemo(
    () => companionInputPlaceholder({ seed: copySeed(), dayIndex: placeholderDay }),
    [placeholderDay],
  );
  const placeholder = prompt ?? (passageReference ? askAbout(passageReference) : dailyPlaceholder);

  useEffect(() => {
    if (!putBack) return;
    // Words already waiting there stay, under the ones that came back.
    const waiting = text.trim();
    setText(waiting && waiting !== putBack.text.trim() ? `${putBack.text}\n\n${waiting}` : putBack.text);
    inputRef.current?.focus();
    // Only a new request puts words back, never a change of conversation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [putBack]);

  const writing = text.trim().length > 0;
  useEffect(() => {
    onWritingChange?.(writing);
  }, [writing, onWritingChange]);
  const canSend = writing && !isStreaming;
  const opening = passageReference ? passageOpening(passageReference) : '';
  const messageLength = opening.length + text.trim().length;
  const showCharacterCounter = messageLength > COMPANION_MESSAGE_COUNTER_THRESHOLD;
  const isOverMessageLimit = messageLength > COMPANION_MESSAGE_MAX_CHARS;

  const over = messageLength - COMPANION_MESSAGE_MAX_CHARS;
  const tooLong = isOverMessageLimit
    ? `Too long to send. Shorten it by ${over.toLocaleString()} ${over === 1 ? 'character' : 'characters'}.`
    : null;

  const handleSend = useCallback(() => {
    if (!canSend) return;

    const message = opening + text.trim();
    // The line above the field already says so; a tap says it aloud as well.
    if (tooLong) AccessibilityInfo.announceForAccessibility(tooLong);
    // Take the draft out first: sending with no conversation creates one, and
    // the store hands it whatever unsent text is still waiting.
    const putDraftBack = holdCompanionDraftForSend(draftKey);
    if (onSend(message) === false) {
      putDraftBack();
      return;
    }

    Touch.tap();

    setText('');
  }, [canSend, text, opening, tooLong, onSend, setText, draftKey]);

  const handleStop = useCallback(() => {
    Touch.press();
    onStop();
  }, [onStop]);

  const handleMicPress = useCallback(() => {
    // No vibration here: the bar gives one when it is really recording.
    // Re-tapping the mic after a permission denial retries the request
    // (iOS won't re-prompt, but the user may have flipped it in Settings).
    setVoiceNotice(null);
    setIsRecording(false);
    setRecordingToken(startCompanionRecording(draftKey));
    setIsVoiceMode(true);
  }, [draftKey]);

  // Leaving voice mode matters as much as the words: a bar left mounted after
  // its recording ended is invisible and makes the next tap on the mic do nothing.
  const handleVoiceEnded = useCallback((notice: VoiceNotice) => {
    setIsVoiceMode(false);
    setVoiceNotice(notice);
  }, []);
  const handleMicPermissionDenied = useCallback(() => handleVoiceEnded('denied'), [handleVoiceEnded]);

  // When voice input changes text, auto-send or update field. The callback
  // holds its recording's token: a late result of an earlier recording, or one
  // whose conversation is no longer active, is dropped.
  const handleVoiceText = useCallback((newText: string) => {
    if (companionRecordingSlot(recordingToken) !== activeKeyRef.current) return;
    setText(newText);
    setIsVoiceMode(false);
    // Focus the text input so user can edit before sending
    setTimeout(() => inputRef.current?.focus(), 100);
  }, [setText, recordingToken]);

  const fieldFill = solidOver(colors.inputBackground, colors.background);
  const isRecordingShown = isVoiceMode && isRecording;

  return (
    <View style={styles.bar}>
      {/* The recording takes the field's place: one place to put words at a time. */}
      {isVoiceMode && (
        <View>
          <VoiceInputBar
            value={text}
            onChangeText={handleVoiceText}
            accentColor={colors.accent}
            autoStart
            showsValue
            onCancel={() => setIsVoiceMode(false)}
            onStarted={() => setIsRecording(true)}
            onPermissionDenied={handleMicPermissionDenied}
            onEnded={handleVoiceEnded}
          />
        </View>
      )}

      {/* A recording that ends on its own says why instead of silently closing */}
      {voiceNotice && !isVoiceMode && (
        <View style={styles.notice}>
          <Text
            key={`voice-notice-font-scale-${fontScale}`}
            accessibilityRole="alert"
            style={[styles.noticeText, { color: colors.textMuted }]}
          >
            {VOICE_NOTICES[voiceNotice]}
          </Text>
          {voiceNotice === 'denied' && (
            <Button
              variant="ghost"
              size="md"
              label="Open Settings"
              onPress={() => void Linking.openSettings()}
            />
          )}
        </View>
      )}
      {tooLong && (
        <View style={styles.notice}>
          <Text key={`too-long-font-scale-${fontScale}`} style={[styles.noticeText, { color: colors.error }]}>
            {tooLong}
          </Text>
        </View>
      )}
      <View
        // Anywhere in the field starts writing, also between the buttons.
        onStartShouldSetResponder={() => true}
        onResponderRelease={() => inputRef.current?.focus()}
        style={[
          styles.field,
          {
            display: isRecordingShown ? 'none' : 'flex',
            backgroundColor: colors.inputBackground,
            borderColor: colors.border,
          },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[styles.focus, { borderColor: alpha(colors.accent, Tint.bold) }, focusStyle]}
        />
        {onOpenActions && (
          <View style={[styles.actions, styles.leading]}>
            <PressScale
              activeOpacity={PressOpacity.default}
              onPress={() => {
                Touch.tap();
                onOpenActions();
              }}
              testID="companion-actions-button"
              // One thing at a time: a reply that is coming in finishes first.
              disabled={isStreaming}
              accessibilityState={{ disabled: isStreaming }}
              accessibilityLabel="What I can do"
              accessibilityHint="Opens everything your companion can do for you"
              accessibilityRole="button"
              style={styles.actionFrame}
            >
              <PlusIcon size={IconSize.xl} color={isStreaming ? colors.textHint : colors.textMuted} weight={IconWeight.base} />
            </PressScale>
          </View>
        )}
        <View
          style={[
            styles.words,
            wrapped
              ? { marginHorizontal: WORDS_INSET, marginBottom: Size.touch + COMPOSER_EDGE }
              : {
                minHeight: measures.oneLine,
                marginLeft: onOpenActions ? COMPOSER_EDGE + Size.touch : WORDS_INSET,
                marginRight: COMPOSER_EDGE + Size.touch * 2,
              },
          ]}
        >
          <TextInput
            ref={inputRef}
            testID="companion-input"
            value={text}
            maxFontSizeMultiplier={Math.min(TextCap.app, Math.max(TextCap.fixed, fontScale))}
            onChangeText={setText}
            onLayout={handleWordsLayout}
            onScroll={({ nativeEvent: { contentOffset } }) => setIsScrolled(contentOffset.y > SCROLLED)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={placeholder}
            placeholderTextColor={colors.textMuted}
            selectionColor={colors.accent}
            cursorColor={colors.accent}
            multiline
            scrollEnabled
            // No maxLength: voice input appends programmatically and can pass
            // the cap regardless — the counter + over-limit send guard (which
            // preserves the draft) are the single enforcement path.
            textAlignVertical="center"
            keyboardAppearance={isDark ? 'dark' : 'light'}
            returnKeyType="default"
            blurOnSubmit={false}
            onSubmitEditing={handleSend}
            style={[
              styles.input,
              {
                color: colors.text,
                paddingTop: measures.padding,
                // The buttons' row below brings its own room.
                paddingBottom: wrapped ? Spacing['1'] : measures.padding,
                // A placeholder that needs more room ends in an ellipsis and never makes the empty field taller.
                maxHeight: text === '' ? measures.oneLine : measures.tallest,
              },
            ]}
          />
          {isScrolled && text !== '' && (
            <LinearGradient pointerEvents="none" colors={[fieldFill, alpha(fieldFill, 0)]} style={styles.topEdge} />
          )}
        </View>

        <View style={[styles.actions, styles.trailing]}>
          {showCharacterCounter && (
            <Text
              key={`counter-font-scale-${fontScale}`}
              style={[styles.counter, { color: isOverMessageLimit ? colors.error : colors.textMuted }]}
            >
              {`${messageLength.toLocaleString()} / ${COMPANION_MESSAGE_MAX_CHARS.toLocaleString()}`}
            </Text>
          )}
          {/* The mic stays beside send, so a reader can add to what is written. */}
          <PressScale
            activeOpacity={PressOpacity.default}
            onPress={handleMicPress}
            disabled={isStreaming}
            accessibilityState={{ disabled: isStreaming }}
            accessibilityLabel="Voice input"
            accessibilityRole="button"
            style={styles.actionFrame}
          >
            <MicrophoneIcon size={IconSize.xl} color={isStreaming ? colors.textHint : colors.textMuted} weight={IconWeight.base} />
          </PressScale>
          <ComposerSendButton canSend={canSend} isStreaming={isStreaming} onSend={handleSend} onStop={handleStop} />
        </View>
      </View>
    </View>
  );
});
