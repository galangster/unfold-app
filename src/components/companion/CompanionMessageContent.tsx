/**
 * CompanionMessageContent — a reply, set as open text on the page.
 * Only the reader's own turns sit in a bubble, so who is speaking is clear
 * from the shape alone and a long reply reads like a page, not a card.
 * A pending reply shows a static ellipsis, or says what it is looking up,
 * while the toolbar owns presence.
 * Rich text (verse pills, quotes, bold, lists) renders the same way while a
 * reply streams and after it completes, so nothing reflows at the end.
 *
 * ANIMATION: Fade in on mount (200ms, ease-out).
 */
import { useMemo, useRef } from 'react';
import { View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ArrowClockwiseIcon } from '@/components/icons';
import type { TextStyle, ViewStyle } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { Duration, Ease } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { Spacing, IconWeight } from '@/constants/spacing';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Typography } from '@/constants/typography';
import { RichMessageText } from './RichMessageText';
import { DevotionalCard } from './DevotionalCard';
import { CrisisLineButtons } from './CrisisLineButtons';
import { EarlierChatLinks } from './EarlierChatLinks';
import type { CompanionMessage } from '@/lib/companion-chat-store';
import type { EarlierChat } from '@/lib/companion-earlier-chats';
import { companionFacingError, companionInterruptedFacingError } from '@/lib/companion-error-copy';
import { settleStreamingText, splitStreamingParagraphs } from '@/lib/streaming-paragraphs';

/** Verse taps land before a message completes; opening the sheet is fine
 * mid-stream, but the handler is optional in props — fall back to a no-op. */
const noopVersePress = () => {};

interface Props {
  message: CompanionMessage;
  isStreaming: boolean;
  /** The reply is waiting on a lookup in the reader's own history or a passage. */
  isLookingUp?: boolean;
  fontScale?: number;
  motionActive?: boolean;
  reduceMotion?: boolean;
  onVersePress?: (reference: string) => void;
  onRetry?: () => void;
  onOpenEarlierChat?: (chat: EarlierChat) => void;
  /** Another reply is on its way, so this one has to wait. */
  retryDisabled?: boolean;
}

/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD — Companion Message Entrance
 *
 *   0ms   message container: opacity 0→1 (200ms, ease-out)
 *         first response text fades in once, without delaying its layout
 * ───────────────────────────────────────────────────────── */

const ENTERING = FadeIn.duration(Duration.normal).easing(Ease.out);
const TEXT_ENTERING = FadeIn.duration(Duration.fast).easing(Ease.out);

/** Replies, their actions and the suggestions below them share this left edge. */
export const COMPANION_TEXT_INDENT = Spacing['5'];

export function CompanionMessageContent({
  message,
  isStreaming,
  isLookingUp = false,
  fontScale = 1,
  motionActive = true,
  reduceMotion,
  onVersePress,
  onRetry,
  onOpenEarlierChat,
  retryDisabled = false,
}: Props) {
  const { colors } = useTheme();
  const initialReducedMotion = useReducedMotion();
  const reducedMotion = reduceMotion ?? initialReducedMotion;

  const isComplete = message.status === 'complete';
  const isError = message.status === 'error';
  // Unfinished markers and link data are held back until they are whole. A
  // reply cut off part way keeps the same treatment.
  const shownContent = useMemo(
    () => (isComplete ? message.content : settleStreamingText(message.content)),
    [isComplete, message.content],
  );
  const hasMessageBody = isError || shownContent.length > 0;

  // Build deep link segments for completed messages with deep links
  const deepLinkCards = useMemo(() => {
    if (!message.deepLinks?.length) return null;
    return message.deepLinks;
  }, [message.deepLinks]);

  // WR-18: completed paragraphs render through the real block renderer while
  // streaming, so the end-of-stream swap only reflows the trailing partial
  // paragraph instead of the whole message. `stable` only changes when a new
  // paragraph boundary arrives, so RichMessageText's parse memo stays warm
  // between boundaries.
  const { stable: stableStreamText, tail: streamTail } = useMemo(
    () => splitStreamingParagraphs(shownContent),
    [shownContent],
  );

  // WR-18 soften: when THIS mount streamed the message, keep rendering the
  // completed text through the same stable/tail split so the end-of-stream
  // swap reuses the warm stable block list and only the trailing paragraph
  // reflows. History mounts (never streamed here) render in one block.
  const wasStreamingRef = useRef(isStreaming);
  if (isStreaming) wasStreamingRef.current = true;

  // Error rows: an interrupted reply keeps its partial text in `content`
  // (rendered below as normal reply text, with a short error line beneath
  // when a cause was stored). User-stop and unknown causes have no line —
  // do not invent a connection error; "Try again" alone says what to do next.
  // Every other error row stores the error string itself in `content`.
  const isInterrupted = isError && Boolean(message.interrupted);
  const interruptedReply = isInterrupted ? shownContent : '';
  const errorText = isInterrupted
    ? companionInterruptedFacingError(message.errorCopy)
    : companionFacingError(message.content);
  const errorBoxStyle: ViewStyle = {
    marginTop: interruptedReply ? Spacing['3'] : undefined,
  };
  const retryButtonStyle: ViewStyle = {
    alignSelf: 'flex-start',
    marginTop: interruptedReply || errorText ? Spacing['3'] : undefined,
  };
  const errorTextStyle: TextStyle = {
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    color: colors.textMuted,
    lineHeight: Leading[20],
  };

  return (
    <Animated.View
      entering={reducedMotion || !motionActive ? undefined : ENTERING}
      testID="companion-message"
      style={{ paddingHorizontal: COMPANION_TEXT_INDENT }}
    >
      {hasMessageBody && (
      <Animated.View
        key="message-body"
        entering={reducedMotion || !motionActive ? undefined : TEXT_ENTERING}
        style={{ minWidth: 0, flexShrink: 1 }}
      >
      {isError ? (
        <>
          {interruptedReply.length > 0 && (
            <RichMessageText
              text={interruptedReply}
              layoutFontScale={fontScale}
              onVersePress={onVersePress ?? noopVersePress}
            />
          )}
          <CrisisLineButtons text={interruptedReply} />
          {errorText.length > 0 && (
            <View accessibilityRole="alert" style={errorBoxStyle}>
              <Text key={`error-font-scale-${fontScale}`} style={errorTextStyle}>{errorText}</Text>
            </View>
          )}
          {onRetry && (
            <Button
              variant="secondary"
              shape="pill"
              label="Try again"
              accessibilityHint="Asks for this reply again"
              icon={<ArrowClockwiseIcon weight={IconWeight.firm} />}
              onPress={onRetry}
              disabled={retryDisabled}
              style={retryButtonStyle}
            />
          )}
        </>
      ) : (
        <>
          {isComplete && !wasStreamingRef.current ? (
            <RichMessageText
              text={shownContent}
              layoutFontScale={fontScale}
              onVersePress={onVersePress ?? noopVersePress}
            />
          ) : (
            <>
              {stableStreamText.length > 0 && (
                <RichMessageText
                  text={stableStreamText}
                  layoutFontScale={fontScale}
                  onVersePress={onVersePress ?? noopVersePress}
                />
              )}
              {streamTail.length > 0 && (
                // The gap matches the block renderer's paragraph spacing.
                <View style={stableStreamText.length > 0 ? { marginTop: Spacing['4'] } : undefined}>
                  <RichMessageText
                    text={streamTail}
                    layoutFontScale={fontScale}
                    onVersePress={onVersePress ?? noopVersePress}
                  />
                </View>
              )}
            </>
          )}
          {isComplete && <CrisisLineButtons text={shownContent} />}
          {isComplete && onOpenEarlierChat && message.earlierChats && (
            <EarlierChatLinks chats={message.earlierChats} onOpen={onOpenEarlierChat} />
          )}
          {isComplete && deepLinkCards?.map((dl, i) => (
            <DevotionalCard key={`dl-${i}-font-${fontScale}`} data={dl} />
          ))}
        </>
      )}
      </Animated.View>
      )}

      {isStreaming && (isLookingUp || !hasMessageBody) && (
        isLookingUp ? (
          <Animated.View
            key="looking-up"
            entering={reducedMotion || !motionActive ? undefined : TEXT_ENTERING}
            style={hasMessageBody ? { marginTop: Spacing['3'] } : undefined}
          >
            <Text
              key={`looking-up-font-scale-${fontScale}`}
              testID="companion-looking-up"
              accessibilityLiveRegion="polite"
              style={{ ...Typography.bodyRelaxed, color: colors.textMuted }}
            >
              Looking something up…
            </Text>
          </Animated.View>
        ) : (
          <Text
            key={`pending-font-scale-${fontScale}`}
            testID="companion-pending-ellipsis"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ ...Typography.bodyRelaxed, color: colors.textMuted }}
          >
            …
          </Text>
        )
      )}
    </Animated.View>
  );
}
