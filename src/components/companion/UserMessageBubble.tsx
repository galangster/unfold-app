/**
 * UserMessageBubble — right-aligned accent-tinted bubble.
 * Tail is drawn as part of the same SVG path as the bubble body so it cannot
 * render as a separate square/diamond artifact.
 *
 * ANIMATION: Fade + slide up on entrance (200ms, ease-out).
 */
import { useState } from 'react';
import { View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Svg, { Path } from 'react-native-svg';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { Duration, Ease } from '@/constants/animations';
import { useTheme } from '@/lib/theme';
import { Corner } from '@/constants/radius';
import { Spacing, IconWeight } from '@/constants/spacing';
import { alpha } from '@/components/ui';
import { Button } from '@/components/ui/Button';
import { ArrowClockwiseIcon } from '@/components/icons';
import { Typography } from '@/constants/typography';
import { buildBubblePath } from '@/lib/bubble-path';
import type { CompanionMessage } from '@/lib/companion-chat-store';
import { Tint } from '@/constants/tint';

/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD — User Message Send
 *
 *   0ms   user bubble: opacity 0→1, translateY 6→0
 *         duration 200ms, ease-out cubic
 * ───────────────────────────────────────────────────────── */

const ENTERING = FadeInDown.duration(Duration.normal).easing(Ease.out);
const USER_BUBBLE_TAIL_WIDTH = Spacing['2.5'];
const USER_BUBBLE_TAIL_HEIGHT = 20;
const USER_BUBBLE_RADIUS = {
  topLeft: Corner.bubble,
  topRight: Corner.bubble,
  bottomRight: Corner.bubbleTail,
  bottomLeft: Corner.bubble,
};

/** From the row's right edge to the bubble's, past the tail. */
export const USER_BUBBLE_INSET = Spacing['4'] + USER_BUBBLE_TAIL_WIDTH;

/** From here up the reader has chosen large text. */
const LARGE_TEXT_SCALE = 1.3;

interface Props {
  message: CompanionMessage;
  fontScale: number;
  /** Set while nothing answers this message, the newest one. */
  onSendAgain?: () => void;
}

export function UserMessageBubble({ message, fontScale, onSendAgain }: Props) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const [bubbleSize, setBubbleSize] = useState<{ width: number; height: number } | null>(null);
  const bubbleFill = alpha(colors.accent, Tint.wash);
  const bubblePath = bubbleSize
    ? buildBubblePath({
        width: bubbleSize.width,
        height: bubbleSize.height,
        radius: USER_BUBBLE_RADIUS,
        tail: {
          edge: 'bottomRight',
          width: USER_BUBBLE_TAIL_WIDTH,
          height: USER_BUBBLE_TAIL_HEIGHT,
        },
        strokeWidth: 0,
      })
    : null;

  return (
    <Animated.View
      entering={reducedMotion ? undefined : ENTERING}
      style={{ alignItems: 'flex-end', paddingRight: Spacing['4'], paddingLeft: Spacing[16] }}
    >
      <View
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          if (!bubbleSize || Math.abs(width - bubbleSize.width) > 1 || Math.abs(height - bubbleSize.height) > 1) {
            setBubbleSize({ width, height });
          }
        }}
        style={{
          // Large text needs the whole row, or a few words fill each line.
          maxWidth: fontScale >= LARGE_TEXT_SCALE ? '100%' : '78%',
          marginRight: USER_BUBBLE_TAIL_WIDTH,
          paddingHorizontal: Spacing['3.5'],
          paddingVertical: Spacing['2.5'],
          overflow: 'visible',
          // Plain-color fallback so the text always sits on a bubble, even
          // during the one frame before onLayout reports a size and the
          // exact tailed SVG shape can be drawn on top of this same fill.
          backgroundColor: bubblePath ? 'transparent' : bubbleFill,
          borderRadius: USER_BUBBLE_RADIUS.topLeft,
        }}
      >
        {bubbleSize && bubblePath && (
          <Svg
            width={bubbleSize.width + USER_BUBBLE_TAIL_WIDTH}
            height={bubbleSize.height}
            viewBox={`0 0 ${bubbleSize.width + USER_BUBBLE_TAIL_WIDTH} ${bubbleSize.height}`}
            style={{ position: 'absolute', top: 0, left: 0, overflow: 'visible' }}
            pointerEvents="none"
          >
            <Path d={bubblePath} fill={bubbleFill} />
          </Svg>
        )}
        <Text
          key={`font-scale-${fontScale}`}
          // Sight tells the speakers apart by side and bubble. This is the same
          // cue for a screen reader; everything without it is the companion.
          accessibilityLabel={`You said: ${message.content}`}
          style={{
            ...Typography.bodyRelaxed,
            color: colors.text,
          }}
        >
          {message.content}
        </Text>
      </View>
      {onSendAgain && (
        <Button
          variant="secondary"
          shape="pill"
          label="Send again"
          accessibilityHint="Asks for a reply to this message"
          icon={<ArrowClockwiseIcon weight={IconWeight.firm} />}
          onPress={onSendAgain}
          style={{ marginTop: Spacing['3'], marginRight: USER_BUBBLE_TAIL_WIDTH }}
        />
      )}
    </Animated.View>
  );
}
