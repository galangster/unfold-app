import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Corner } from '@/constants/radius';
import { Page, Size, Spacing } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { Type } from '@/constants/typography';
import { alpha } from '@/components/ui/utils';
import { Touch } from '@/lib/haptics';
import { isQaToolsEnabled } from '@/lib/qa-tools';
import { useTheme } from '@/lib/theme';
import { unfoldTouch } from '@/lib/unfold-touch';

const KIT: readonly { title: string; touches: readonly (readonly [name: string, when: string, play: () => void])[] }[] = [
  {
    title: 'A finger',
    touches: [
      ['Tap', 'A button or a row', Touch.tap],
      ['Select', 'From one choice to the next', Touch.select],
      ['Press', 'Something with weight begins', Touch.press],
      ['Soft', 'A finger on the land or the water', Touch.soft],
      ['Heavy', 'The one big moment on a screen', Touch.heavy],
    ],
  },
  {
    title: 'What came of it',
    touches: [
      ['Kept', 'Saved, copied, highlighted', Touch.kept],
      ['Gone', 'Taken off or deleted', Touch.gone],
      ['Success', 'A long task is done', Touch.success],
      ['Warning', 'A limit was met', Touch.warning],
      ['Error', 'It didn’t work', Touch.error],
    ],
  },
  {
    title: 'The light',
    touches: [
      ['Lit', 'A mark fills with light', Touch.lit],
      ['Opens', 'The lamp opens from the finger', Touch.opens],
      ['Arrives', 'The chosen place is there', Touch.arrives],
      ['Blooms', 'A day opens wide', Touch.blooms],
      ['Amen', 'A series finished, Premium begun', Touch.amen],
    ],
  },
  {
    title: 'The voice and the breath',
    touches: [
      ['Listens', 'Before the microphone opens', Touch.listens],
      ['Heard', 'After it closes', Touch.heard],
      ['Breathe in', 'Four seconds', Touch.breathIn],
      ['Breathe out', 'Four seconds', Touch.breathOut],
    ],
  },
  {
    title: 'The end of a day',
    touches: [
      ['Sunrise', 'About eight seconds', () => Touch.sunrise(false)],
      ['Last sunrise', 'The whole picture lights up, about twelve seconds', () => Touch.sunrise(true)],
    ],
  },
];
const NOTCHES = 8;

/** Every vibration on one page, to judge on an iPhone. */
export default function TouchKit() {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [far, setFar] = useState(0);
  useEffect(() => Touch.still, []);
  if (!isQaToolsEnabled()) return <Redirect href="/" />;

  const at = (x: number) => Math.min(1, Math.max(0, x / Math.max(1, width)));
  const hold = (x: number) => { setFar(at(x)); Touch.hold(at(x)); };
  const step = (x: number) => {
    const next = Math.round(at(x) * NOTCHES) / NOTCHES;
    if (next === far) return;
    setFar(next);
    Touch.notch(next);
  };
  const drag = (moved: (x: number) => void) => Gesture.Pan()
    .activeOffsetX([-4, 4])
    .onUpdate(({ x }) => { runOnJS(moved)(x); })
    .onFinalize(() => { runOnJS(Touch.letGo)(); });
  const bar = [styles.bar, { backgroundColor: alpha(colors.accent, Tint.soft) }];

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.page}>
        <Text style={[styles.words, { color: colors.textMuted }]}>
          {unfoldTouch ? 'These are Unfold’s own touches.' : 'This build doesn’t have Unfold’s own touches, so the phone’s stand in.'}
        </Text>
        {KIT.map(({ title, touches }) => (
          <View key={title} style={styles.group}>
            <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            {touches.map(([name, when, play]) => (
              <View key={name} style={styles.row}>
                <Text style={[styles.words, styles.when, { color: colors.textMuted }]}>{when}</Text>
                <Button variant="soft" haptic={false} label={name} onPress={() => { Touch.still(); play(); }} />
              </View>
            ))}
          </View>
        ))}
        <View style={styles.group} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
          <Text style={[styles.title, { color: colors.text }]}>Under a finger that moves</Text>
          <Text style={[styles.words, { color: colors.textMuted }]}>Drag across: a hum that grows</Text>
          <GestureDetector gesture={drag(hold)}><View testID="touch-kit-hold" style={bar} /></GestureDetector>
          <Text style={[styles.words, { color: colors.textMuted }]}>Drag across: notches</Text>
          <GestureDetector gesture={drag(step)}><View testID="touch-kit-notch" style={bar} /></GestureDetector>
        </View>
        <Button variant="secondary" haptic={false} label="Stop" onPress={Touch.still} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { padding: Page.gutter, gap: Spacing['8'] },
  group: { gap: Spacing['3'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing['3'] },
  title: { ...Type.line.medium.base },
  words: { ...Type.block.text.footnote },
  when: { flex: 1 },
  bar: { height: Size.action, borderRadius: Corner.card },
});
