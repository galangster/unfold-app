import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FixedTheme, useTheme } from '@/lib/theme';
import { MethodEnd, MethodTop, type MethodScreenProps } from '../MethodChrome';
import type { Steps } from './useSteps';

/** What every method's screen shares: the page, the way out, the line that says what to do, and the end. */
export function MethodFrame({ screen, cue, says, done, onAgain, children, testID }: {
  screen: MethodScreenProps;
  cue: string;
  /** What VoiceOver hears when the page changes, when that is more than the cue. */
  says?: string;
  done: boolean;
  onAgain: () => void;
  children: ReactNode;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]} testID={testID}>
      {children}
      <MethodTop {...screen} cue={cue} says={says} />
      {done ? <MethodEnd onGoOn={screen.onClose} onAgain={onAgain} still={screen.still} /> : null}
    </View>
  );
}

/** A method that is always at night: a fire, a lamp, stars. */
export function AtNight({ children }: { children: ReactNode }) {
  return <FixedTheme scheme="dark"><StatusBar style="light" /><Night />{children}</FixedTheme>;
}

/** Night reaches both edges of the screen, also where the page itself stops short of the phone's own strip. */
function Night() {
  const { colors } = useTheme();
  const { left, right } = useSafeAreaInsets();
  return <View pointerEvents="none" style={[styles.night, { left: -left, right: -right, backgroundColor: colors.background }]} />;
}

/**
 * The whole page as one control: drag it, tap it, or turn it up and down with
 * VoiceOver. What is laid over it afterward can still be pressed.
 */
export function StepSurface({ steps, label, value }: { steps: Pick<Steps, 'gesture' | 'next' | 'previous' | 'step' | 'count'>; label: string; value: string }) {
  return (
    <GestureDetector gesture={steps.gesture}>
      <View
        style={StyleSheet.absoluteFill}
        collapsable={false}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
        onAccessibilityAction={(event) => (event.nativeEvent.actionName === 'decrement' ? steps.previous() : steps.next())}
        testID="method-surface"
      />
    </GestureDetector>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 }, night: { position: 'absolute', top: 0, bottom: 0 } });
