import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Measure, Page, Size, Spacing } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { Arrive, Leave } from '@/lib/arrive';
import { useTheme } from '@/lib/theme';

const SHORT = 740;

/** The room a method has: the whole screen, and where the header ends and the hand rests. */
export function useStage() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return {
    width,
    height,
    /** Under the header. */
    top: insets.top + Size.action,
    /** Above the home bar. */
    bottom: Math.max(insets.bottom, Spacing['4']) + Spacing['2'],
    /** Words keep to one column on a tablet. */
    column: Math.min(width, Measure.page) - Page.gutter * 2,
    /** A small phone, where large words take a step down. */
    short: height < SHORT,
  };
}

export interface MethodScreenProps {
  title: string;
  /** Leaves for the reading. */
  onClose: () => void;
  /** Reads the same thing as an ordinary page. */
  onPlain: () => void;
  /** Nothing may move: Reduce Motion is on. */
  still: boolean;
}

/** The top of every method: the way back, its name, the plain page, and the one thing to do. */
export function MethodTop({ title, onClose, onPlain, cue, says = cue, still, unseen = false }: MethodScreenProps & {
  cue: string;
  /** What VoiceOver hears when the page changes, when that is more than the cue. */
  says?: string;
  /** The other half of a page drawn twice: it says nothing and answers to no name. */
  unseen?: boolean;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // iOS has no live region, and the button VoiceOver was on may be gone.
  const heard = useRef(says);
  useEffect(() => {
    if (heard.current === says) return;
    heard.current = says;
    if (!unseen && says.trim() && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(says);
  }, [says, unseen]);
  return (
    <View style={[styles.top, { paddingTop: insets.top }]} pointerEvents="box-none">
      <ScreenHeader
        title={title}
        onBack={onClose}
        backLabel="Back to the reading"
        right={<Button variant="ghost" quiet label="Plain page" accessibilityHint="Shows all the words at once, with nothing to move" haptic={false} onPress={onPlain} testID={unseen ? undefined : 'method-plain'} />}
      />
      <Animated.View key={cue} entering={still ? undefined : Arrive.page()} pointerEvents="none">
        <Text accessibilityLiveRegion={unseen ? 'none' : 'polite'} maxFontSizeMultiplier={TextCap.control} testID={unseen ? undefined : 'method-cue'} style={[styles.cue, { color: colors.textMuted }]}>{cue}</Text>
      </Animated.View>
    </View>
  );
}

/** What a method ends with: on with the reading, or once more. */
export function MethodEnd({ onGoOn, onAgain, still }: { onGoOn: () => void; onAgain: () => void; still: boolean }) {
  const { bottom } = useStage();
  return (
    <Animated.View entering={still ? undefined : Arrive.linger()} exiting={still ? undefined : Leave.quick()} style={[styles.end, { paddingBottom: bottom }]} pointerEvents="box-none">
      <Button size="hero" label="Go on" accessibilityHint="Returns to the reading" onPress={onGoOn} style={styles.action} testID="method-go-on" />
      <Button variant="ghost" quiet label="Once more" onPress={onAgain} testID="method-again" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 0, right: 0, top: 0 },
  cue: { ...Type.block.text.base, textAlign: 'center', paddingHorizontal: Page.gutter, paddingTop: Spacing['2'] },
  end: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', gap: Spacing['1'], paddingHorizontal: Page.gutter },
  action: { width: '100%', maxWidth: Measure.action },
});
