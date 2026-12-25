import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { LightField } from '@/components/light/LightField';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Input } from '@/components/ui/Input';
import { PressFade } from '@/components/ui/PressFade';
import { Sheet } from '@/components/ui/Sheet';
import { LightMove } from '@/constants/light';
import { Gap, PressOpacity, Spacing } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { Arrive } from '@/lib/arrive';
import { Touch } from '@/lib/haptics';
import { placeOf, plain, type Shaped } from '@/lib/method-shapes';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { presetFor, quote } from '../kit/fit';
import { AtNight, MethodFrame } from '../kit/MethodFrame';
import { useFitted } from '../kit/Stack';
import { centered, useRoom } from '../kit/useRoom';
import type { ShapedScreenProps } from '../ShapedScreen';
import { fieldEffect } from '../method-shaders';

/** The longest thing a reader can put in, so the line still reads as one line. */
const MOST = 32;
const REFERENCE = Spacing['10'];

/** A line cut at the words to be swapped: what stands before each, and what is left. */
export function cutAt(line: string, words: readonly string[]): { before: string[]; rest: string } {
  let at = 0;
  const before = words.map((swap) => {
    const start = placeOf(plain(swap), plain(line), at);
    const cut = line.slice(at, start);
    at = start + swap.length;
    return cut;
  });
  return { before, rest: line.slice(at) };
}

/**
 * Praying a psalm. An army is camped around the words. The reader taps the
 * gold words and names what is around them instead, and the fires draw back.
 */
export function PrayingScreen(props: ShapedScreenProps<'praying_psalms'>) {
  return <AtNight><Praying {...props} /></AtNight>;
}

function Praying({ experience, draft, reference, ...screen }: ShapedScreenProps<'praying_psalms'>) {
  const { still } = screen;
  const { colors } = useTheme();
  const room = useRoom({ stacked: true });
  const seconds = useFlow(still);
  const { line, swaps } = experience;
  const [put, setPut] = useState<(string | null)[]>(() => swaps.map((_, index) => draft?.current?.[index] || null));
  useEffect(() => { if (draft) draft.current = put.map((words) => words ?? ''); }, [draft, put]);
  const [asking, setAsking] = useState<number | null>(null);
  const said = put.filter(Boolean).length;
  const calm = useSharedValue(said / swaps.length);
  const done = said === swaps.length;

  const { before, rest } = useMemo(() => cutAt(line.text, swaps.map((swap) => swap.words)), [line.text, swaps]);
  // The fires need room on every side.
  const box = centered(room.all, Math.min(room.all.width * 0.86, 460), room.all.height * 0.74);
  const longest = useMemo(() => before.map((cut) => `${cut}${'n'.repeat(MOST / 2)} ${'n'.repeat(MOST / 2 - 1)}`).join('') + rest, [before, rest]);
  const sizes = useFitted(useMemo(() => [[quote(longest)]], [longest]), { ...box, height: box.height - REFERENCE });
  const face = presetFor('quote', sizes.quote, sizes.own);

  const uniforms = useDerivedValue(() => ({
    u_mid: [box.x + box.width / 2, box.y + box.height / 2],
    u_half: [box.width / 2 + Spacing['4'], box.height / 2 + Spacing['4']],
    u_calm: calm.value,
  }), [box.height, box.width, box.x, box.y]);

  const ask = (index: number) => {
    Touch.tap();
    setAsking(index);
  };
  const place = (index: number, words: string) => {
    const next = put.map((held, i) => (i === index ? words : held));
    setPut(next);
    setAsking(null);
    const to = next.filter(Boolean).length / swaps.length;
    calm.value = still ? to : withTiming(to, LightMove.turn);
    if (to === 1) Touch.arrives(); else Touch.kept();
  };
  const again = () => {
    setPut(swaps.map(() => null));
    calm.value = still ? 0 : withTiming(0, LightMove.turn);
  };
  const waiting = put.findIndex((held) => held === null);
  const cue = done ? 'Now pray it out loud. It is yours.' : said > 0 ? 'Now the other gold words.' : 'Tap the gold words.';
  const spoken = before.map((cut, i) => cut + (put[i] ?? swaps[i].words)).join('') + rest;

  return (
    <MethodFrame screen={screen} cue={cue} says={done ? `${spoken} ${cue}` : cue} done={done} onAgain={again} testID="praying-screen">
      <LightField effect={fieldEffect('camp')} width={room.width} height={room.height} seconds={seconds} uniforms={uniforms} />
      {done ? null : (
        // The words are small to hit, so anywhere on the page answers for the next ones.
        <PressFade activeOpacity={PressOpacity.none} accessible={false} onPress={() => ask(waiting)} style={StyleSheet.absoluteFill} testID="praying-anywhere" />
      )}
      <View pointerEvents="box-none" style={[styles.box, { left: box.x, top: box.y, width: box.width, height: box.height }]}>
        <Animated.View key={spoken} entering={still ? undefined : Arrive.tell()}>
          <Text maxFontSizeMultiplier={TextCap.display} suppressHighlighting onPress={done ? undefined : () => ask(waiting)} accessibilityRole="text" style={[face, styles.line, { color: colors.text }]}>
            {before.map((cut, index) => (
              <Text key={index} maxFontSizeMultiplier={TextCap.display} style={face}>
                {cut}
                <Text
                  maxFontSizeMultiplier={TextCap.display}
                  accessibilityRole="button"
                  accessibilityHint={swaps[index].ask}
                  onPress={() => ask(index)}
                  style={[face, { color: colors.accent, textDecorationLine: put[index] ? 'none' : 'underline' }]}
                  testID={`praying-words-${index}`}
                >
                  {put[index] ?? swaps[index].words}
                </Text>
              </Text>
            ))}
            {rest}
          </Text>
        </Animated.View>
        <Text style={[Type.block.text.sm, styles.line, { color: colors.textMuted }]}>
          {citedIn(reference, experience.translation).verse(line.verse) + (said > 0 ? '. Your words in gold.' : '')}
        </Text>
      </View>
      <Naming swap={asking === null ? null : swaps[asking]} onClose={() => setAsking(null)} onPut={(words) => { if (asking !== null) place(asking, words); }} />
    </MethodFrame>
  );
}

type Swap = Shaped<'praying_psalms'>['swaps'][number];

/** Where the reader says what it is for them, in their words or one of three. */
function Naming({ swap, onClose, onPut }: { swap: Swap | null; onClose: () => void; onPut: (words: string) => void }) {
  const { colors } = useTheme();
  const [words, setWords] = useState('');
  const put = (text: string) => {
    if (!text.trim()) return;
    onPut(text.trim());
    setWords('');
  };
  return (
    <Sheet visible={swap !== null} onClose={onClose} bottomPadding={Spacing['10']}>
      <View style={styles.naming}>
        <Text style={[Type.block.title.xl, { color: colors.text }]}>{swap?.ask ?? ''}</Text>
        <View style={styles.ideas}>
          {swap?.ideas.map((idea) => <Chip key={idea} variant="suggestion" size="touch" label={idea} haptic={false} onPress={() => put(idea)} />)}
        </View>
        <Input
          value={words}
          onChangeText={setWords}
          maxLength={MOST}
          placeholder="Or say it your own way"
          accessibilityLabel={swap?.ask}
          returnKeyType="done"
          autoCapitalize="none"
          onSubmitEditing={() => put(words)}
          testID="praying-own"
        />
        <Button size="lg" label="Put it in the psalm" haptic={false} disabled={!words.trim()} onPress={() => put(words)} testID="praying-put" />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute', justifyContent: 'center', gap: Gap.inside },
  line: { textAlign: 'center' },
  naming: { gap: Spacing['5'], paddingTop: Spacing['2'] },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['2'] },
});
