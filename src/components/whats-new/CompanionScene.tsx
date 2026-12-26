import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { CompanionAvatar } from '@/components/companion/CompanionAvatar';
import { CompanionShaper } from '@/components/companion/CompanionShaper';
import { AppearsWhen } from '@/components/onboarding/AppearsWhen';
import { Chip } from '@/components/ui/Chip';
import { Narrative } from '@/constants/animations';
import { Measure, Page, Size, Spacing } from '@/constants/spacing';
import { TextCap } from '@/constants/typography';
import { COMPANION_SHAPES } from '@/lib/companion-look';
import { Touch } from '@/lib/haptics';
import { COMPANION_ASKS } from '@/lib/whats-new';
import { GoesOut } from './GoesOut';
import { useSceneSound, type SceneProps } from './scene';

const MOST = 200;
const LEAST = 68;
/** From this width on its shapes stand in one row. */
const ONE_ROW = COMPANION_SHAPES.length * Size.touch - Spacing['2'] * 2;
/** What stands under the companion, whichever is taller: its shape's name, the shapes and the colors, or what it can be asked. */
const under = (width: number, fontScale: number) => {
  const grows = Math.min(fontScale, TextCap.app);
  const isOneRow = Math.min(width, Measure.card) - Page.gutter * 2 >= ONE_ROW;
  const choices = Spacing['3'] * 3 + Spacing['8'] * grows + Size.touch * 2 + (isOneRow ? 0 : Size.touch + Spacing['1']);
  const ask = Math.max(Size.touch, Spacing['3'] * 2 + Spacing['5'] * grows);
  const asks = Spacing['6'] + ask * COMPANION_ASKS.length + Spacing['2'] * (COMPANION_ASKS.length - 1);
  return Spacing['4'] + Math.max(choices, asks);
};
/** The least height all of it needs, so the words leave that much. */
export const companionNeeds = (width: number, fontScale: number) => LEAST + under(width, fontScale);
/** How long an answer stays, before the companion is itself again (ms). */
const STAYS = 7000;
/** The choices go out over what can be asked (ms). */
const LEAVES = Narrative.linger;
/** It looks in this many steps from one side to the other, so a finger doesn't redraw it more often than can be seen. */
const STEPS = 10;
const step = (share: number) => Math.round(Math.min(1, Math.max(-1, share)) * STEPS) / STEPS;

/** `shape` lets the reader choose what it looks like, and `ask` shows what it can be asked. */
export type CompanionBeat = 'shape' | 'ask';

/**
 * The reader's companion, which they can give another shape. Then it looks
 * after a finger, and shows what it can be asked. It stands in one place all
 * along, and only what is under it changes.
 */
export function CompanionScene({ area, beat, onSay }: SceneProps & { beat: CompanionBeat }) {
  useSceneSound('featureSummary');
  const { width, height } = area;
  const { fontScale } = useWindowDimensions();
  const below = under(width, fontScale);
  const size = Math.min(MOST, Math.max(LEAST, height - below));
  const top = Math.max(0, (height - size - below) / 2);
  // It begins with the choosing, or without it, and never goes back to it.
  const [began] = useState(beat);
  const isAsked = beat === 'ask';

  return (
    <View style={[styles.area, { left: area.x, top: area.y, width, height }]}>
      {isAsked ? <Asks area={area} size={size} top={top} greets={began === 'ask'} onSay={onSay} /> : null}
      {began === 'shape' ? (
        <GoesOut gone={isAsked} lasts={LEAVES} style={[styles.shaper, { top }]}>
          <CompanionShaper size={size} expression="welcome" active={!isAsked} />
        </GoesOut>
      ) : null}
    </View>
  );
}

/** The companion looks after a finger, and becomes what it is asked for, for a while. */
function Asks({ area, size, top, greets, onSay }: SceneProps & { size: number; top: number; greets: boolean }) {
  const [asked, setAsked] = useState<(typeof COMPANION_ASKS)[number] | null>(null);
  const [gaze, setGaze] = useState<{ x: number; y: number } | null>(null);
  const [isThere, setThere] = useState(false);
  useEffect(() => { onSay(asked && { title: asked.title, line: asked.line }); }, [asked, onSay]);
  useEffect(() => {
    if (!asked) return;
    const itself = setTimeout(() => setAsked(null), STAYS);
    return () => clearTimeout(itself);
  }, [asked]);
  useEffect(() => setThere(true), []);

  const look = useCallback((x: number, y: number) => {
    setGaze((was) => (was && was.x === x && was.y === y ? was : { x, y }));
  }, []);
  const away = useCallback(() => setGaze(null), []);
  const { width, height } = area;
  const face = top + Spacing['4'] + size / 2;
  // It only listens, so a press on something it can be asked goes on as ever.
  const follow = ({ nativeEvent }: GestureResponderEvent) => {
    const { pageX, pageY } = nativeEvent.touches[0] ?? nativeEvent;
    look(step((pageX - area.x - width / 2) / (width / 2)), step((pageY - area.y - face) / (height / 2)));
  };

  return (
    <View style={[styles.asking, { paddingTop: top + Spacing['4'] }]} onTouchStart={follow} onTouchMove={follow} onTouchEnd={away} onTouchCancel={away}>
      <CompanionAvatar size={size} form={asked?.form} gaze={gaze} mood={asked ? 'encouraging' : 'welcome'} idleStyle="joyful" greets={greets} responds />
      <AppearsWhen ready={isThere} after={greets ? 0 : LEAVES} style={styles.asks}>
        {COMPANION_ASKS.map((one) => (
          <Chip
            key={one.ask}
            variant="suggestion"
            size="touch"
            label={one.ask}
            haptic={false}
            accessibilityHint="Shows what your companion would do"
            onPress={() => {
              Touch.kept();
              setAsked(one);
            }}
          />
        ))}
      </AppearsWhen>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { position: 'absolute' },
  shaper: { position: 'absolute', left: 0, right: 0, width: '100%', maxWidth: Measure.card, marginHorizontal: 'auto', paddingHorizontal: Page.gutter },
  asking: { ...StyleSheet.absoluteFill, alignItems: 'center', gap: Spacing['6'], paddingHorizontal: Page.gutter },
  asks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing['2'], maxWidth: Measure.panel },
});
