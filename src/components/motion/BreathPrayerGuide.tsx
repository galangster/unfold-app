import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useCallback, useEffect, useRef, useState } from 'react';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { BreathRing } from '@/components/light/BreathRing';
import { useBreath } from '@/components/light/useBreath';
import { pointerStyle } from '@/components/ui/utils/pointer';
import { Swap } from '@/components/motion/Swap';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAppForegrounded } from '@/hooks/useAppForegrounded';
import { useIdleKeepAwake } from '@/hooks/useIdleKeepAwake';
import { Touch } from '@/lib/haptics';
import { BREATH_BUTTON_CLEARANCE, BREATH_RESERVED_SIZE, type BreathCue } from '@/lib/meaningful-motion';
import { PressOpacity, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';

/** The screen would sleep after a few breaths, and the guide with it. */
const AWAKE = { tag: 'unfold-breath', forMs: 15 * 60 * 1000 };

interface BreathPrayerGuideProps {
  phrase?: string;
  visible?: boolean;
  colors: {
    text: string;
    textMuted: string;
  };
}

/** A ring of light to breathe with. It opens and fills as a breath comes in and closes as it goes out, with a soft touch at each turn for eyes that are shut. */
export function BreathPrayerGuide({
  phrase = '',
  visible = true,
  colors,
}: BreathPrayerGuideProps) {
  const { reducedMotion } = useAccessibleAnimation();
  const appActive = useAppForegrounded();
  const [userStarted, setUserStarted] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [cue, setCue] = useState<BreathCue>('in');
  const active = userStarted && appActive && visible;
  const trimmedPhrase = phrase.trim();

  useEffect(() => {
    if (!visible || !appActive) {
      setPressed(false);
      setUserStarted(false);
    }
  }, [appActive, visible]);

  // A turn can still be on its way when someone pauses.
  const breathing = useRef(active);
  useEffect(() => { breathing.current = active; }, [active]);
  const turn = useCallback((next: BreathCue, first: boolean) => {
    if (!breathing.current) return;
    setCue(next);
    if (!first) void Touch.soft();
  }, []);
  const { breath, on, seconds, words } = useBreath(active, reducedMotion, turn);
  useIdleKeepAwake({ ...AWAKE, active });
  const wordsStyle = useAnimatedStyle(() => ({ opacity: words.value }));

  const cueLabel = !active
    ? 'Begin'
    : reducedMotion
      ? 'At your own pace'
      : cue === 'in'
        ? 'Breathe in'
        : 'Breathe out';
  const toggleLabel = active
    ? `Pause the optional breath guide${trimmedPhrase ? `. ${trimmedPhrase}` : ''}`
    : `Begin the optional breath guide${trimmedPhrase ? `. ${trimmedPhrase}` : ''}`;

  return (
    <View
      testID="breath-prayer-guide"
      accessible={false}
      style={styles.root}
    >
      <Pressable
        testID="breath-prayer-toggle"
        accessibilityRole="button"
        accessibilityState={{ disabled: false, selected: active }}
        accessibilityLabel={toggleLabel}
        accessibilityValue={{ text: cueLabel }}
        accessibilityHint={
          active
            ? 'Pauses the guide. You can still continue the practice.'
            : 'Starts an optional breathing pace. You can pause at any time.'
        }
        disabled={false}
        onPress={() => {
          if (!active) setCue('in');
          setUserStarted((current) => !current);
        }}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={[styles.control, pointerStyle(), { opacity: pressed ? PressOpacity.default : 1 }]}
      >
        <View
          testID="breath-prayer-frame"
          pointerEvents="none"
          style={styles.frame}
        >
          <BreathRing size={BREATH_RESERVED_SIZE} breath={breath} on={on} seconds={seconds} />
          <View pointerEvents="none" style={styles.cueBlock}>
            <Swap id={active ? 'following' : 'waiting'} style={styles.words}>
              <Animated.View style={active ? wordsStyle : null}>
                <Text
                  testID="breath-prayer-cue"
                  accessible={false}
                  style={[styles.cue, { color: colors.text }]}
                >
                  {cueLabel}
                </Text>
              </Animated.View>
              {active ? (
                <Text
                  testID="breath-prayer-hint"
                  accessible={false}
                  style={[styles.hint, { color: colors.textMuted }]}
                >
                  Tap to pause
                </Text>
              ) : null}
            </Swap>
          </View>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
  },
  control: {
    width: BREATH_RESERVED_SIZE,
    height: BREATH_RESERVED_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: BREATH_BUTTON_CLEARANCE,
  },
  frame: {
    width: BREATH_RESERVED_SIZE,
    height: BREATH_RESERVED_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cueBlock: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing[5],
    width: '100%',
  },
  words: {
    alignSelf: 'stretch',
  },
  cue: {
    ...Type.block.text.footnote,
    textAlign: 'center',
  },
  hint: {
    ...Type.block.text.xs,
    textAlign: 'center',
    // Under the cue, which keeps the very middle.
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    marginTop: Spacing['0.5'],
  },
});
