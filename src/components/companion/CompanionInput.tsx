/**
 * CompanionInput — pill-shaped input bar with send/stop + voice input.
 *
 * BEHAVIOR:
 *   - Empty field, not streaming → show mic button (STT)
 *   - Text entered, not streaming → show send arrow (accent)
 *   - Streaming → show stop button (red)
 *   - Multiline: grows up to 5 lines (~120px), then scrolls internally
 *   - Voice recording replaces the entire input bar with waveform UI
 */
import { memo, useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import * as Haptics from 'expo-haptics';
import Animated, {
  useAnimatedStyle,
  withTiming,
  useSharedValue,
} from 'react-native-reanimated';
import { ArrowUpIcon, StopCircleIcon, MicrophoneIcon } from '@/components/icons';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { Radius } from '@/constants/radius';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { Duration } from '@/constants/animations';
import { VoiceInputBar } from '@/components/VoiceInputBar';
import { COMPANION_MESSAGE_MAX_CHARS } from '@/lib/companion-limits';
import { companionDraftKey, companionRecordingSlot, holdCompanionDraftForSend, readCompanionDraft, startCompanionRecording, writeCompanionDraft } from '@/lib/companion-drafts';
import { companionInputPlaceholder } from '@/constants/daily-copy';
import { copySeed } from '@/lib/copy-variation';
import { dayIndexFor } from '@/lib/variation-bag';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { Fixed } from '@/constants/colors';

const COMPANION_MESSAGE_COUNTER_THRESHOLD = 3500;
const MAX_APP_FONT_SCALE = 1.8;

const styles = StyleSheet.create({
  actionFrame: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionVisual: {
    width: 32,
    height: 32,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

interface Props {
  onSend: (text: string) => boolean | void;
  onStop: () => void;
  isStreaming: boolean;
  fontScale?: number;
  /** The active conversation. Each keeps its own unsent text. */
  conversationId: string | null;
}

// Memoized: the companion screen re-renders on every streaming token flush —
// the input bar's props (stable callbacks + isStreaming/fontScale) only change
// at stream or text-size boundaries, so the memo skips token-flush rerenders.
export const CompanionInput = memo(function CompanionInput({ onSend, onStop, isStreaming, fontScale = 1, conversationId }: Props) {
  const { colors, isDark } = useTheme();
  const draftKey = companionDraftKey(conversationId);
  const [shown, setShown] = useState(() => ({ draftKey, text: readCompanionDraft(draftKey) }));
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  const [recordingToken, setRecordingToken] = useState<number | null>(null);
  if (shown.draftKey !== draftKey) {
    // Another conversation shows its own unsent text. A recording in progress
    // ends, so words meant for one conversation are never sent to another,
    // unless the store created this conversation from the recording's slot.
    setShown({ draftKey, text: readCompanionDraft(draftKey) });
    if (companionRecordingSlot(recordingToken) !== draftKey) setIsVoiceMode(false);
  }
  const { text } = shown;
  const setText = useCallback((next: string) => {
    writeCompanionDraft(draftKey, next);
    setShown({ draftKey, text: next });
  }, [draftKey]);
  // A voice result belongs to the conversation it was recorded in.
  const activeKeyRef = useRef(draftKey);
  useEffect(() => {
    activeKeyRef.current = draftKey;
  }, [draftKey]);
  const [micPermissionDenied, setMicPermissionDenied] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const sendScale = useSharedValue(1);

  // One placeholder per local day from the bag. The day moves at midnight
  // and on resume, so a tab left mounted overnight shows the next day's.
  const calendarNow = useCalendarNow();
  const placeholderDay = dayIndexFor(calendarNow);
  const placeholder = useMemo(
    () => companionInputPlaceholder({ seed: copySeed(), dayIndex: placeholderDay }),
    [placeholderDay],
  );

  const canSend = text.trim().length > 0 && !isStreaming;
  const showMic = !canSend && !isStreaming;
  const messageLength = text.trim().length;
  const showCharacterCounter = messageLength > COMPANION_MESSAGE_COUNTER_THRESHOLD;
  const isOverMessageLimit = messageLength > COMPANION_MESSAGE_MAX_CHARS;

  const handleSend = useCallback(() => {
    if (!canSend) return;

    const trimmed = text.trim();
    // Take the draft out first: sending with no conversation creates one, and
    // the store hands it whatever unsent text is still waiting.
    const putDraftBack = holdCompanionDraftForSend(draftKey);
    if (onSend(trimmed) === false) {
      putDraftBack();
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    sendScale.value = withTiming(0.9, { duration: Duration.instant }, () => {
      sendScale.value = withTiming(1, { duration: Duration.instant });
    });

    setText('');
  }, [canSend, text, onSend, sendScale, setText, draftKey]);

  const handleStop = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onStop();
  }, [onStop]);

  const handleMicPress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // Re-tapping the mic after a permission denial retries the request
    // (iOS won't re-prompt, but the user may have flipped it in Settings).
    setMicPermissionDenied(false);
    setRecordingToken(startCompanionRecording(draftKey));
    setIsVoiceMode(true);
  }, [draftKey]);

  const handleMicPermissionDenied = useCallback(() => {
    setIsVoiceMode(false);
    setMicPermissionDenied(true);
  }, []);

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

  const sendAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: sendScale.value }],
  }));

  return (
    <View
      style={{
        backgroundColor: colors.backgroundElevated,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.border,
        paddingHorizontal: Spacing['2'],
        paddingVertical: Spacing['2'],
      }}
    >
      {/* Voice recording bar — shown above the text input, not replacing it */}
      {isVoiceMode && (
        <View style={{ marginBottom: Spacing['2'] }}>
          <VoiceInputBar
            value={text}
            onChangeText={handleVoiceText}
            accentColor={colors.accent}
            autoStart
            onCancel={() => setIsVoiceMode(false)}
            onPermissionDenied={handleMicPermissionDenied}
          />
        </View>
      )}

      {/* Mic permission denied — explain instead of silently doing nothing */}
      {micPermissionDenied && !isVoiceMode && (
        <Text
          key={`permission-font-scale-${fontScale}`}
          accessibilityRole="alert"
          style={{
            fontFamily: FontFamily.ui,
            fontSize: FontSize.xs,
            color: colors.textMuted,
            textAlign: 'center',
            marginBottom: Spacing['2'],
            paddingHorizontal: Spacing['2'],
          }}
        >
          Microphone access is off. Allow it in Settings, then tap the mic to try again.
        </Text>
      )}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.inputBackground,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: Radius.full,
          paddingLeft: Spacing['4'],
          paddingRight: Spacing['0.5'],
          minHeight: 44,
        }}
      >
        <TextInput
          ref={inputRef}
          testID="companion-input"
          value={text}
          maxFontSizeMultiplier={Math.min(MAX_APP_FONT_SCALE, Math.max(1, fontScale))}
          onChangeText={setText}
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
          style={{
            flex: 1,
            fontFamily: FontFamily.body,
            fontSize: FontSize.base,
            color: colors.text,
            // iOS multiline TextInput adds its own top inset; extra padding
            // plus the old flex-end row sat the placeholder ~8pt low in the
            // 44pt pill. Center the row and drop iOS padding so empty /
            // 1-line sit on the mic's optical center. Parent still grows
            // with the field, so 5-line + counter stay usable.
            paddingTop: Platform.OS === 'ios' ? 0 : Spacing['2'],
            paddingBottom: Platform.OS === 'ios' ? 0 : Spacing['2'],
            maxHeight: 120,
          }}
        />

        {showCharacterCounter && (
          <Text
            key={`counter-font-scale-${fontScale}`}
            style={{
              fontFamily: FontFamily.ui,
              fontSize: FontSize.xs,
              color: isOverMessageLimit ? colors.error : colors.textMuted,
              marginLeft: Spacing['1.5'],
              minWidth: 74,
              textAlign: 'right',
              fontVariant: ['tabular-nums'],
            }}
          >
            {`${messageLength.toLocaleString()} / ${COMPANION_MESSAGE_MAX_CHARS.toLocaleString()}`}
          </Text>
        )}

        {/* Action button: mic / send / stop */}
        <Animated.View style={[styles.actionFrame, sendAnimStyle]}>
          {isStreaming ? (
            <TouchableOpacity
              activeOpacity={PressOpacity.default}
              onPress={handleStop}
              accessibilityLabel="Stop generating"
              accessibilityRole="button"
              style={styles.actionFrame}
            >
              <View style={[styles.actionVisual, { backgroundColor: alpha(colors.error, 0.60) }]}>
                <StopCircleIcon size={IconSize.lg} color={isDark ? Fixed.white : colors.backgroundPure} weight="fill" />
              </View>
            </TouchableOpacity>
          ) : showMic ? (
            <TouchableOpacity
              activeOpacity={PressOpacity.default}
              onPress={handleMicPress}
              accessibilityLabel="Voice input"
              accessibilityRole="button"
              style={styles.actionFrame}
            >
              <View style={[styles.actionVisual, { backgroundColor: colors.buttonBackground }]}>
                <MicrophoneIcon size={IconSize.lg} color={colors.textMuted} weight="light" />
              </View>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              activeOpacity={PressOpacity.default}
              onPress={handleSend}
              disabled={!canSend}
              testID="companion-send"
              accessibilityLabel="Send message"
              accessibilityRole="button"
              style={styles.actionFrame}
            >
              <View style={[styles.actionVisual, { backgroundColor: colors.accent }]}>
                <ArrowUpIcon
                  size={IconSize.lg}
                  color={isDark ? Fixed.white : colors.backgroundPure}
                  weight="bold"
                />
              </View>
            </TouchableOpacity>
          )}
        </Animated.View>
      </View>
    </View>
  );
});
