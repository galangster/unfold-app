/**
 * CompanionInput — pill-shaped input bar with send/stop + voice input.
 *
 * BEHAVIOR:
 *   - Empty field, not streaming → show mic button (STT)
 *   - Text entered, not streaming → show send arrow (accent)
 *   - Streaming → show stop button (neutral: stopping is not an error)
 *   - Multiline: grows up to 5 lines (~120px), then scrolls internally
 *   - Voice recording replaces the entire input bar with waveform UI
 */
import { memo, useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  AccessibilityInfo,
  View,
  TextInput,
  StyleSheet,
  Platform,
  Linking,
} from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { ArrowUpIcon, PlusIcon, StopIcon, MicrophoneIcon } from '@/components/icons';
import { useTheme } from '@/lib/theme';
import { accentFillInk } from '@/constants/contrast';
import { Corner, Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize, IconWeight, Size, Stroke } from '@/constants/spacing';
import { PressScale } from '@/components/ui/PressScale';
import { Button } from '@/components/ui/Button';
import { VoiceInputBar, type VoiceInputOutcome } from '@/components/VoiceInputBar';
import { COMPANION_MESSAGE_MAX_CHARS } from '@/lib/companion-limits';
import { passageOpening } from '@/lib/ask-companion';
import { companionDraftKey, companionRecordingSlot, holdCompanionDraftForSend, readCompanionDraft, startCompanionRecording, writeCompanionDraft } from '@/lib/companion-drafts';
import { companionInputPlaceholder } from '@/constants/daily-copy';
import { copySeed } from '@/lib/copy-variation';
import { dayIndexFor } from '@/lib/variation-bag';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { Touch } from '@/lib/haptics';
import { Type } from '@/constants/typography';

const COMPANION_MESSAGE_COUNTER_THRESHOLD = 3500;
const MAX_APP_FONT_SCALE = 1.8;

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
  actionVisual: {
    width: Size.small,
    height: Size.small,
    borderRadius: Radius.full,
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
  /** The side rail stands at this bar's edge, so the field keeps clear of it. */
  besideRail?: boolean;
}

// Memoized: the companion screen re-renders on every streaming token flush —
// the input bar's props (stable callbacks + isStreaming/fontScale) only change
// at stream or text-size boundaries, so the memo skips token-flush rerenders.
export const CompanionInput = memo(function CompanionInput({ onSend, onStop, isStreaming, fontScale = 1, conversationId, passageReference, onWritingChange, onOpenActions, prompt, putBack, besideRail = false }: Props) {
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

  // One placeholder per local day from the bag. The day moves at midnight
  // and on resume, so a tab left mounted overnight shows the next day's.
  const calendarNow = useCalendarNow();
  const placeholderDay = dayIndexFor(calendarNow);
  const dailyPlaceholder = useMemo(
    () => companionInputPlaceholder({ seed: copySeed(), dayIndex: placeholderDay }),
    [placeholderDay],
  );
  const placeholder = prompt ?? (passageReference ? `Ask about ${passageReference}` : dailyPlaceholder);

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

  return (
    <View
      style={{
        backgroundColor: colors.background,
        borderTopWidth: Stroke.hair,
        borderTopColor: colors.border,
        paddingHorizontal: besideRail ? Spacing['4'] : Spacing['2'],
        paddingVertical: Spacing['2'],
      }}
    >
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
        style={{
          display: isVoiceMode && isRecording ? 'none' : 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.inputBackground,
          borderWidth: Stroke.line,
          borderColor: colors.border,
          // A pill at one line. Fixed, so taller text stays inside the corners.
          borderRadius: Corner.fieldRound,
          paddingLeft: onOpenActions ? Spacing['0'] : Spacing['4'],
          paddingRight: Spacing['0.5'],
          minHeight: Size.touch,
        }}
      >
        {onOpenActions && (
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
        )}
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
            ...Type.line.text.base,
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
              ...Type.line.text.xs,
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

        {/* The mic stays beside send, so a reader can add to what is written. */}
        {isStreaming ? null : (
          <PressScale
            activeOpacity={PressOpacity.default}
            onPress={handleMicPress}
            accessibilityLabel="Voice input"
            accessibilityRole="button"
            style={styles.actionFrame}
          >
            <View style={[styles.actionVisual, { backgroundColor: colors.buttonBackground }]}>
              <MicrophoneIcon size={IconSize.lg} color={colors.textMuted} weight={IconWeight.base} />
            </View>
          </PressScale>
        )}
        {isStreaming ? (
          <PressScale
            activeOpacity={PressOpacity.default}
            onPress={handleStop}
            accessibilityLabel="Stop generating"
            accessibilityRole="button"
            style={styles.actionFrame}
          >
            <View style={[styles.actionVisual, { backgroundColor: colors.text }]}>
              <StopIcon size={IconSize.sm} color={colors.background} weight={IconWeight.on} />
            </View>
          </PressScale>
        ) : canSend ? (
          <PressScale
            activeOpacity={PressOpacity.default}
            onPress={handleSend}
            testID="companion-send"
            accessibilityLabel="Send message"
            accessibilityRole="button"
            style={styles.actionFrame}
          >
            <View style={[styles.actionVisual, { backgroundColor: colors.accent }]}>
              <ArrowUpIcon
                size={IconSize.lg}
                color={accentFillInk(colors.accent, colors.contrastText ?? colors.background)}
                weight={IconWeight.small}
              />
            </View>
          </PressScale>
        ) : null}
      </View>
    </View>
  );
});
