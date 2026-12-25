import { useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { alpha } from '@/components/ui/utils';
import { Corner, Radius } from '@/constants/radius';
import { Layer, Measure, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { Drawing, Glow, usePen } from '../kit/Drawing';
import { own, presetFor, quote } from '../kit/fit';
import { MethodFrame, StepSurface } from '../kit/MethodFrame';
import { Stack, StackPages, useFitted } from '../kit/Stack';
import { centered, useRoom } from '../kit/useRoom';
import { useSteps } from '../kit/useSteps';
import type { Face } from '../kit/Words';
import { counted } from '../method-words';
import type { ShapedScreenProps } from '../ShapedScreen';

const REACH = 170;
const PAD = Spacing['5'];
const HEAD = Type.block.medium.base;
const REF = Type.block.text.sm;
/** What a card is drawn at while it waits in the hand. */
const WAITING = 0.82;
const RINGS = [1, 0.7, 0.4] as const;

/**
 * Topical study. Several people from all over the Bible on one subject, held
 * like a hand of cards. The reader pulls one up at a time, and what each of
 * them says stays on the page, until it can be seen that they agree.
 */
export function TopicalScreen({ experience, reference, ...screen }: ShapedScreenProps<'topical'>) {
  const { still } = screen;
  const { topic, voices, together, translation } = experience;
  const room = useRoom({ stacked: true });
  const pen = usePen(useFlow(still));
  // The hand, each card, and then all that they said.
  const steps = useSteps({ count: voices.length + 2, way: 'up', reach: REACH, still });
  const { at, step } = steps;
  const page = centered(room.all, Measure.page);
  const card = { width: Math.min(280, page.width * 0.76), height: Math.min(320, page.height * 0.54) };
  const list = { ...page, height: page.height - card.height - Spacing['5'] };
  const row = Math.min(Spacing['12'], list.height / voices.length);
  const middle = { x: room.width / 2 - card.width / 2, up: list.y + list.height + Spacing['5'], hand: Math.min(room.height - card.height * 0.62, list.y + list.height + Spacing['5'] + card.height * 0.42) };
  const words = useFitted(useMemo(() => voices.map((voice) => [quote(voice.line.text)]), [voices]), { width: card.width - PAD * 2, height: card.height - PAD * 2 - HEAD.lineHeight - REF.lineHeight - Spacing['3'] * 2 });
  const gives = useFitted(useMemo(() => voices.map((voice) => [quote(voice.gives)]), [voices]), { width: list.width, height: row });
  const named = useMemo(() => [[quote(topic.charAt(0).toUpperCase() + topic.slice(1))], []], [topic]);
  const cited = citedIn(reference, translation);
  const last = [own(together)];
  const here = voices[step - 1];
  const spoken = here ? `${here.who}. ${here.line.text} ${cited.at(here.line.ref)}. ${here.gives}` : step === 0 ? `${counted(voices.length)} people on ${topic}` : `${voices.map((voice) => voice.gives).join(' ')} ${together}`;
  const cue = steps.done ? 'All of them together.' : step === 0 ? `${counted(voices.length)} people on ${topic}. Pull a card up.` : 'Pull up the next one.';

  return (
    <MethodFrame screen={screen} cue={cue} says={spoken} done={steps.done} onAgain={steps.again} testID="topical-screen">
      <Drawing width={room.width} height={room.height}><Glow x={room.width / 2} y={room.height} r={room.height * 0.62} pen={pen} strength={pen.isDark ? 0.4 : 0.8} /></Drawing>
      <StackPages pages={named} at={at} step={Math.min(step, 1)} rect={list} axis="y" />
      {voices.map((voice, index) => <Given key={index} index={index} of={voices.length} at={at} text={voice.gives} face={presetFor('quote', gives.quote, gives.own)} left={list.x} width={list.width} top={list.y + Math.max(0, (list.height - row * voices.length) / 2) + row * index} tall={row} down={card.height * 0.3} />)}
      {voices.map((voice, index) => (
        <Card key={index} index={index} of={voices.length} at={at} card={card} middle={middle} off={room.height} on={step === index + 1}>
          <Text maxFontSizeMultiplier={TextCap.label} style={[HEAD, { color: pen.line }]}>{voice.who}</Text>
          <Text maxFontSizeMultiplier={TextCap.display} style={[presetFor('quote', words.quote, words.own), styles.line, { color: pen.text }]}>{voice.line.text}</Text>
          <Cited text={cited.at(voice.line.ref)} />
        </Card>
      ))}
      <Stack lines={steps.done && step === voices.length + 1 ? last : null} all={[last]} name="together" rect={{ ...page, y: page.y + page.height - card.height * 0.42, height: card.height * 0.42 }} still={still} />
      <StepSurface steps={steps} label={topic} value={spoken} />
    </MethodFrame>
  );
}

function Cited({ text }: { text: string }) {
  const { colors } = useTheme();
  return <Text maxFontSizeMultiplier={TextCap.label} style={[REF, { color: colors.textMuted }]}>{text}</Text>;
}

/** What one of them gives, which stays once their card has been put back. At the end the list comes down to the middle. */
function Given({ index, of, at, text, face, left, width, top, tall, down }: { index: number; of: number; at: SharedValue<number>; text: string; face: Face; left: number; width: number; top: number; tall: number; down: number }) {
  const { colors } = useTheme();
  const seen = useAnimatedStyle(() => {
    const share = interpolate(at.value, [index + 1.45, index + 1.95], [0, 1], 'clamp');
    return { opacity: share, transform: [{ translateY: (1 - share) * Spacing['4'] + down * interpolate(at.value, [of, of + 1], [0, 1], 'clamp') }] };
  }, [down, index, of]);
  return (
    <Animated.View pointerEvents="none" style={[styles.given, { left, width, top, height: tall }, seen]}>
      <Text maxFontSizeMultiplier={TextCap.display} style={[face, styles.center, { color: colors.text }]}>{text}</Text>
    </Animated.View>
  );
}

function Card({ index, of, at, card, middle, off, on, children }: { index: number; of: number; at: SharedValue<number>; card: { width: number; height: number }; middle: { x: number; up: number; hand: number }; off: number; on: boolean; children: ReactNode }) {
  const { colors } = useTheme();
  const slot = index - (of - 1) / 2;
  const place = useAnimatedStyle(() => {
    const away = at.value - (index + 1);
    const up = Math.max(0, 1 - Math.abs(away));
    // Read, it goes down past the hand and out of the way.
    const gone = Math.min(1, Math.max(0, away));
    const wait = middle.hand + Math.abs(slot) * 7;
    return {
      zIndex: up > 0.02 ? of + Layer.above : index,
      transform: [
        { translateX: middle.x + slot * 26 * (1 - up) },
        { translateY: wait + (middle.up - wait) * up + (off - wait) * gone * (1 - up) },
        { rotate: `${slot * 5.4 * (1 - up)}deg` },
        { scale: WAITING + (1 - WAITING) * up },
      ],
    };
  }, [index, middle.hand, middle.up, middle.x, of, off, slot]);
  const read = useAnimatedStyle(() => ({ opacity: interpolate(Math.abs(at.value - (index + 1)), [0.2, 0.7], [1, 0], 'clamp') }), [index]);
  const shut = useAnimatedStyle(() => ({ opacity: interpolate(Math.abs(at.value - (index + 1)), [0.3, 0.8], [0, 1], 'clamp') }), [index]);
  const size = card.width * 0.5;
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden={!on} importantForAccessibility={on ? 'auto' : 'no-hide-descendants'} style={[styles.card, { width: card.width, height: card.height, backgroundColor: colors.backgroundElevated, borderColor: alpha(colors.accent, Tint.heavy) }, place]}>
      <Animated.View style={[styles.back, { borderColor: alpha(colors.accent, Tint.ring) }, shut]}>
        {RINGS.map((share) => <View key={share} style={[styles.ring, { width: size * share, height: size * share, marginTop: -(size * share) / 2, marginLeft: -(size * share) / 2, borderColor: alpha(colors.accent, Tint.heavy) }]} />)}
      </Animated.View>
      <Animated.View style={[styles.face, read]}>{children}</Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  given: { position: 'absolute', justifyContent: 'center' },
  center: { textAlign: 'center' },
  card: { position: 'absolute', left: 0, top: 0, borderRadius: Corner.cardLead, borderWidth: Stroke.line },
  back: { position: 'absolute', left: Spacing['2'], right: Spacing['2'], top: Spacing['2'], bottom: Spacing['2'], borderRadius: Radius.md, borderWidth: Stroke.line },
  ring: { position: 'absolute', left: '50%', top: '34%', borderRadius: Radius.full, borderWidth: Stroke.line },
  face: { flex: 1, padding: PAD, gap: Spacing['3'] },
  line: { flex: 1 },
});
