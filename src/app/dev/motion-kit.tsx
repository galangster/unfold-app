import { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedRef, useAnimatedStyle } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { PressScale } from '@/components/ui/PressScale';
import { GrowInto, type Frame } from '@/components/motion/GrowInto';
import { Glass } from '@/components/motion/Glass';
import { PlaceChange } from '@/components/motion/PlaceChange';
import { Presence } from '@/components/motion/Presence';
import { Swap } from '@/components/motion/Swap';
import { InTurn, dawnLength, type DawnKind } from '@/components/motion/InTurn';
import { ZoomLink } from '@/components/motion/ZoomLink';
import { useGlide } from '@/components/motion/useGlide';
import { ceremonyPart, useCeremony } from '@/components/motion/useCeremony';
import { useChoice } from '@/components/motion/useChoice';
import { useFollow } from '@/components/motion/useFollow';
import { Ceremony } from '@/constants/animations';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Corner, Radius } from '@/constants/radius';
import { Gap, Page, Size, Spacing, Stroke } from '@/constants/spacing';
import { Tint } from '@/constants/tint';
import { alpha } from '@/components/ui/utils';
import { isQaToolsEnabled } from '@/lib/qa-tools';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';

/** Every shared movement on one page, to judge on a phone. Nothing in the app uses these yet. */
export default function MotionKit() {
  const { colors } = useTheme();
  const scroller = useAnimatedRef<ScrollView>();
  const { glideTo, release } = useGlide(scroller);
  const size = useRef({ page: 0, view: 0 });
  if (!isQaToolsEnabled()) return <Redirect href="/" />;
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        ref={scroller}
        contentContainerStyle={styles.page}
        onScrollBeginDrag={release}
        onLayout={(event) => { size.current.view = event.nativeEvent.layout.height; }}
        onContentSizeChange={(_, height) => { size.current.page = height; }}
      >
        <Dawning />
        <Piece title="Glide" note="One slow scroll down the page. Touch the page and it stops.">
          <Button label="Go down the page" onPress={() => glideTo(0, Math.max(0, size.current.page - size.current.view))} testID="kit-glide" />
        </Piece>
        <ComeAndGo />
        <Become />
        <Choose />
        <Places />
        <Throw />
        <Material />
        <Moment />
      </ScrollView>
      <Grow />
    </SafeAreaView>
  );
}

function Piece({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.piece}>
      <View>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.note, { color: colors.textMuted }]}>{note}</Text>
      </View>
      {children}
    </View>
  );
}

function Tile({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: colors.backgroundElevated, borderColor: colors.border }]}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
    </View>
  );
}

const LINES = ['Wednesday', 'A Quiet Yes', 'Day 3, with Psalm 27'];

function Dawning() {
  const { colors } = useTheme();
  const [kind, setKind] = useState<DawnKind>('first');
  const [playing, setPlaying] = useState(true);
  const { clock, complete } = useCeremony(playing, [], dawnLength(kind, LINES.length));
  const play = (next: DawnKind) => {
    setPlaying(false);
    setKind(next);
    requestAnimationFrame(() => setPlaying(true));
  };
  return (
    <Piece title="Arrive" note="The parts of a page rise in turn. Tap them to complete it at once.">
      <View style={styles.row}>
        <Button size="md" variant="secondary" label="First time today" onPress={() => play('first')} testID="kit-first" />
        <Button size="md" variant="secondary" label="Any other time" onPress={() => play('usual')} testID="kit-usual" />
      </View>
      <PressScale onPress={complete} accessibilityRole="button" accessibilityLabel="Complete it now">
        {LINES.map((line, turn) => (
          <InTurn key={line} clock={clock} turn={turn} kind={kind}>
            <Text style={[turn === 1 ? styles.title : styles.note, { color: colors.text }]}>{line}</Text>
          </InTurn>
        ))}
      </PressScale>
    </Piece>
  );
}

function ComeAndGo() {
  const [visible, setVisible] = useState(true);
  return (
    <Piece title="Come and go" note="Tap twice, quickly. It turns around halfway.">
      <Button label={visible ? 'Send it away' : 'Bring it back'} onPress={() => setVisible(!visible)} testID="kit-presence" />
      <View style={styles.stage}><Presence visible={visible} testID="kit-presence-tile"><Tile label="Be still" /></Presence></View>
    </Piece>
  );
}

function Become() {
  const states = ['Read Day 3', 'Writing your day', 'Ready'];
  const [at, setAt] = useState(0);
  return (
    <Piece title="Become" note="One thing turns into the next in the same place.">
      <Button label="Next" onPress={() => setAt((at + 1) % states.length)} testID="kit-swap" />
      <Swap id={states[at]}><Tile label={states[at]} /></Swap>
    </Piece>
  );
}

function Choose() {
  const [chosen, setChosen] = useState('Morning');
  return (
    <Piece title="Choose" note="The fill and the mark take hold together.">
      {['Morning', 'Evening'].map((label) => (
        <Option key={label} label={label} selected={chosen === label} onPress={() => setChosen(label)} />
      ))}
    </Piece>
  );
}

function Option({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const { surfaceStyle, markStyle } = useChoice(selected, {
    background: [colors.inputBackground, alpha(colors.accent, Tint.fill)],
    border: [colors.border, colors.accent],
  });
  return (
    <PressScale onPress={() => { Touch.select(); onPress(); }} accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={label}>
      <Animated.View style={[styles.option, surfaceStyle]}>
        <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
        <Animated.View style={[styles.mark, { backgroundColor: colors.accent }, markStyle]} />
      </Animated.View>
    </PressScale>
  );
}

function Places() {
  const names = ['Today', 'Bible', 'Journal'];
  const [current, setCurrent] = useState(0);
  return (
    <Piece title="Change place" note="A place settles in from the way it lies in the menu.">
      <View style={styles.row}>
        {names.map((name, index) => <Button key={name} size="md" variant="secondary" label={name} onPress={() => setCurrent(index)} />)}
      </View>
      <View style={styles.stage}>
        {names.map((name, index) => (
          <View key={name} style={[StyleSheet.absoluteFill, index === current ? null : styles.hidden]} accessibilityElementsHidden={index !== current}>
            <PlaceChange index={index} current={current}><Tile label={name} /></PlaceChange>
          </View>
        ))}
      </View>
    </Piece>
  );
}

const STOPS = [0, 110, 220] as const;

function Throw() {
  const { colors } = useTheme();
  const { position, gesture } = useFollow({ axis: 'x', stops: STOPS, onSettle: Touch.select });
  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: position.value }] }));
  return (
    <Piece title="Follow a finger" note="Drag, throw, and catch it while it moves. It rests in one of three places.">
      <GestureDetector gesture={gesture}>
        <Animated.View style={[styles.stone, { backgroundColor: colors.accent }, moving]} accessible accessibilityLabel="Drag me" />
      </GestureDetector>
    </Piece>
  );
}

function Material() {
  const { colors } = useTheme();
  return (
    <Piece title="Glass" note="iOS 26 glass, or the frosted surface where there is none.">
      <Glass interactive style={styles.glass}><Text style={[styles.label, { color: colors.text }]}>Listen</Text></Glass>
      <ZoomLink href="/streak-settings">
        <PressScale accessibilityRole="link" accessibilityLabel="Open your streak"><Tile label="Grow into a page, drawn by iOS" /></PressScale>
      </ZoomLink>
    </Piece>
  );
}

const LIGHT = 180;

function Moment() {
  const { colors } = useTheme();
  const [round, setRound] = useState(0);
  const beats = useMemo(() => [{ at: 0, play: () => void Touch.soft() }, { at: Ceremony.peak, play: () => void Touch.soft() }], []);
  const { clock, complete } = useCeremony(round % 2 === 1, beats);
  const light = useAnimatedStyle(() => {
    const lit = ceremonyPart(clock.value, Ceremony.peak, Ceremony.light);
    return { opacity: 0.15 + lit * 0.85, transform: [{ scale: 0.6 + lit * 0.4 }] };
  });
  return (
    <Piece title="A long moment" note="Two soft beats, the second as the light comes. Tap the light to complete it at once.">
      <Button label={round % 2 ? 'Put it out' : 'Finish the day'} onPress={() => setRound(round + 1)} testID="kit-moment" />
      <PressScale onPress={complete} accessibilityRole="button" accessibilityLabel="Complete it now" style={styles.center}>
        <Animated.View style={[styles.light, { backgroundColor: colors.accent }, light]} />
      </PressScale>
    </Piece>
  );
}

function Grow() {
  const { colors } = useTheme();
  const card = useRef<View>(null);
  const [from, setFrom] = useState<Frame | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <View ref={card} collapsable={false} style={styles.dock}>
        <Button
          fullWidth
          label="Grow into a page"
          testID="kit-grow"
          onPress={() => card.current?.measureInWindow((x, y, width, height) => { setFrom({ x, y, width, height }); setOpen(true); })}
        />
      </View>
      <GrowInto open={open} from={from} fromRadius={Corner.button} backgroundColor={colors.backgroundElevated}>
        <SafeAreaView style={styles.grown}>
          <Text style={[styles.title, { color: colors.text }]}>A Quiet Yes</Text>
          <Text style={[styles.note, { color: colors.textMuted }]}>Close it before it has finished opening. It goes back from where it is.</Text>
          <Button label="Close" onPress={() => setOpen(false)} testID="kit-grow-close" />
        </SafeAreaView>
      </GrowInto>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { paddingHorizontal: Page.gutter, paddingVertical: Spacing['6'], gap: Gap.between },
  piece: { gap: Gap.inside },
  title: { fontFamily: FontFamily.display, fontSize: FontSize.headline },
  note: { fontFamily: FontFamily.ui, fontSize: FontSize.sm, lineHeight: Leading[22] },
  label: { fontFamily: FontFamily.uiMedium, fontSize: FontSize.body },
  tile: { minHeight: Size.action, justifyContent: 'center', padding: Spacing['4'], borderRadius: Corner.card, borderWidth: Stroke.line },
  stage: { height: 64 },
  hidden: { opacity: 0 },
  row: { flexDirection: 'row', gap: Spacing['2'] },
  option: { minHeight: Size.action, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing['4'], borderRadius: Corner.card, borderWidth: Stroke.strong },
  mark: { width: Spacing['3'], height: Spacing['3'], borderRadius: Radius.full },
  stone: { width: 64, height: 64, borderRadius: Radius.full },
  glass: { minHeight: Size.action, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center' },
  light: { width: LIGHT, height: LIGHT, borderRadius: Radius.full },
  dock: { marginHorizontal: Page.gutter, marginBottom: Spacing['2'] },
  grown: { flex: 1, padding: Page.gutter, gap: Gap.inside },
});
