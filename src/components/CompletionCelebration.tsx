import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, View, Modal, ScrollView, useWindowDimensions } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import { useTheme } from '@/lib/theme';
import { Tracking } from '@/constants/fonts';
import { Type } from '@/constants/typography';
import { Spacing, PressOpacity } from '@/constants/spacing';
import { Ease, Narrative, Spring, beat, Move } from '@/constants/animations';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { SkyFinish, type FinishSky } from '@/components/SkyFinish';
import { RisingSun } from '@/components/light/RisingSun';
import { Unfolding } from '@/components/light/Unfolding';
import { LightMove } from '@/constants/light';
import { completionCopy, completionVariation } from '@/constants/daily-copy';
import { copySeed } from '@/lib/copy-variation';
import { Touch } from '@/lib/haptics';

// ─── Main component ─────────────────────────────────────────────────────────
export interface CompletionCelebrationProps {
  visible: boolean;
  onDismiss: () => void;
  type: 'day' | 'series';
  /** Says plainly what was finished. The week moment still comes first. */
  title?: string;
  message?: string;
  detail?: string;
  /**
   * This completion's place: the readings finished before it, across every
   * series, and past the last overlay this device opened
   * (takeCompletionOrdinal). The reader and the onboarding overlay both take
   * it there. The title and line step once per completion, so two
   * completions in a row never share them, on one day, across midnight, or
   * with a series deleted between them.
   */
  ordinal?: number;
  seriesReflectionSummary?: string;
  /**
   * The restrained week-complete moment of a chaptered series (spec r2
   * section 7). It replaces the drawn day title and line, and keeps every
   * other part of Day Complete, its motion and its Reduce Motion path.
   */
  week?: { title: string; line: string; spokenLine: string } | null;
  /** The series' sky. With it, the day ends by becoming a star in it. */
  sky?: FinishSky;
  nextStep?: {
    title?: string;
    primaryLabel: string;
    onPrimary: () => void;
    secondaryLabel: string;
    onSecondary: () => void;
  };
}

/** How high the sun rests, as a share of the page, and the room it keeps above the title. */
const SUN_REST = 0.24;
const SUN_CLEARANCE = Spacing['20'];
/** The strands begin to light up this long before the sun has come to rest (ms). */
const SUN_LEADS = 700;

export function CompletionCelebration(props: CompletionCelebrationProps) {
  if (props.sky) return props.visible ? <SkyFinish {...props} sky={props.sky} /> : null;
  return <SunFinish {...props} />;
}

/** The end of a reading that has no series yet: the first one, in onboarding. The sun comes up and stays. */
function SunFinish({
  visible, onDismiss, type, message, detail, ordinal = 0,
}: Pick<CompletionCelebrationProps, 'visible' | 'onDismiss' | 'type' | 'message' | 'detail' | 'ordinal'>) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { reducedMotion } = useAccessibleAnimation();
  const { height } = useWindowDimensions();
  const topPadding = Math.max(insets.top, Spacing['8']);
  // The sun rests above the title, however long the words under it are.
  const [titleTop, setTitleTop] = useState<number | null>(null);
  const sunRest = {
    x: 0.5,
    y: titleTop === null ? SUN_REST : Math.max(0, Math.min(SUN_REST, (titleTop - SUN_CLEARANCE) / height)),
  };
  const handledAction = useRef(false);
  useEffect(() => { handledAction.current = false; }, [visible]);
  const runAction = (action: () => void) => {
    if (handledAction.current) return;
    handledAction.current = true;
    action();
  };

  // Drawn for this completion, so every render of one overlay shows the same words.
  const copy = useMemo(() => completionCopy(type, completionVariation(copySeed(), ordinal)), [type, ordinal]);

  // Overlay + content animation values
  const overlayOpacity = useSharedValue(0);
  const titleOpacity = useSharedValue(0);
  const titleTranslateY = useSharedValue(18);
  const subtitleOpacity = useSharedValue(0);
  const subtitleTranslateY = useSharedValue(14);

  useEffect(() => {
    if (!visible || AppState.currentState !== 'active') return;
    void Touch.soft();
    const secondTap = setTimeout(() => {
      if (AppState.currentState === 'active') {
        void Touch.tap();
      }
    }, 100);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') clearTimeout(secondTap);
    });
    return () => {
      clearTimeout(secondTap);
      subscription.remove();
    };
  }, [visible]);

  useEffect(() => {
    if (visible) {
      if (reducedMotion) {
        overlayOpacity.value = 1;
        titleOpacity.value = 1;
        titleTranslateY.value = 0;
        subtitleOpacity.value = 1;
        subtitleTranslateY.value = 0;
        return;
      }

      // Background overlay fade in
      overlayOpacity.value = withTiming(1, { duration: Narrative.settle, easing: Ease.drift });

      // Title rises into view
      titleOpacity.value = withDelay(beat(3), withTiming(1, { duration: Narrative.settle, easing: Ease.drift }));
      titleTranslateY.value = withDelay(beat(3), withSpring(0, Spring.gentle));

      // Subtitle follows
      subtitleOpacity.value = withDelay(beat(4), withTiming(1, { duration: Narrative.settle, easing: Ease.drift }));
      subtitleTranslateY.value = withDelay(beat(4), withSpring(0, Spring.gentle));

    } else {
      overlayOpacity.value = withTiming(0, Move.settle);
      titleOpacity.value = withTiming(0, Move.arrive);
      subtitleOpacity.value = withTiming(0, Move.arrive);
      titleTranslateY.value = 18;
      subtitleTranslateY.value = 14;
    }
  }, [visible, overlayOpacity, titleOpacity, titleTranslateY, subtitleOpacity, subtitleTranslateY, reducedMotion]);

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
    backgroundColor: colors.background,
  }));

  const titleStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: titleTranslateY.value }],
  }));

  const subtitleStyle = useAnimatedStyle(() => ({
    opacity: subtitleOpacity.value,
    transform: [{ translateY: subtitleTranslateY.value }],
  }));

  if (!visible) return null;

  const subtitle = message || copy.message;

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={() => runAction(onDismiss)}>
      <Animated.View style={[{ flex: 1 }, overlayStyle]} accessibilityViewIsModal onAccessibilityEscape={() => runAction(onDismiss)}>
        {/* Its light opens as the sun comes to its place. */}
        <Unfolding foot={height * (1 - sunRest.y)} after={LightMove.rise.duration - SUN_LEADS} halo={false} />
        <RisingSun at={sunRest} />
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{
          flexGrow: 1,
          paddingTop: topPadding,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingBottom: Math.max(insets.bottom, Spacing['8']),
        }}>
      <PressFade
        surface
        activeOpacity={PressOpacity.none}
        style={{ flexGrow: 1 }}
        onPress={() => runAction(onDismiss)}
        accessibilityRole="button"
        accessibilityLabel={[copy.title, subtitle, detail, 'Continue'].filter(Boolean).join('. ')}
        accessibilityHint="Tap anywhere to continue"
      >
          {/* Left aligned, in a page that stays under the sun on a wide window. */}
          <View
            style={{
              ...PAGE_FRAME,
              flexGrow: 1,
              justifyContent: 'center',
              alignItems: 'flex-start',
              paddingHorizontal: Spacing['8'],
            }}
          >
            {/* Title */}
            <Animated.View
              style={titleStyle}
              onLayout={(event) => setTitleTop(topPadding + event.nativeEvent.layout.y)}
            >
              <Text
                style={{
                  ...Type.block.title.display,
                  color: colors.text,
                  textAlign: 'left',
                  letterSpacing: Tracking.display,
                }}
              >
                {copy.title}
              </Text>
            </Animated.View>

            {/* Subtitle */}
            <Animated.View style={[{ marginTop: Spacing['5'] }, subtitleStyle]}>
              <Text
                style={{
                  ...Type.read.text.body,
                  color: colors.textMuted,
                  textAlign: 'left',
                }}
              >
                {subtitle}
              </Text>
            </Animated.View>

            {detail ? (
              <Animated.View style={[{ marginTop: Spacing['4'], alignSelf: 'stretch' }, subtitleStyle]}>
                <Text
                  style={{
                    ...Type.read.text.body,
                    color: colors.textMuted,
                    textAlign: 'left',
                  }}
                >
                  {detail}
                </Text>
              </Animated.View>
            ) : null}
          </View>
      </PressFade>
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}
