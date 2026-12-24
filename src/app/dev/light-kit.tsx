import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { SKY_FIGURES } from '@/lib/sky-figures';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BookOpenIcon, SparkleIcon } from '@/components/icons';
import { DaysOfLight } from '@/components/light/DaysOfLight';
import { DaySky } from '@/components/light/DaySky';
import { SkyPicture } from '@/components/light/SkyPicture';
import { HourSky } from '@/components/light/HourSky';
import { Kindled } from '@/components/light/Kindled';
import { LinesToCome } from '@/components/light/LinesToCome';
import { PageLight } from '@/components/light/PageLight';
import { RisingSun } from '@/components/light/RisingSun';
import { RollingNumber } from '@/components/light/RollingNumber';
import { StreakSky } from '@/components/light/StreakSky';
import { SunMark } from '@/components/light/SunMark';
import { Unveil } from '@/components/light/Unveil';
import { useLight } from '@/components/light/useLight';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { OptionCard } from '@/components/ui/OptionCard';
import { OptionRow } from '@/components/ui/OptionRow';
import { SegmentTabs } from '@/components/ui/SegmentTabs';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { IconSize, Page, Spacing } from '@/constants/spacing';
import { isQaToolsEnabled } from '@/lib/qa-tools';
import { useTheme } from '@/lib/theme';

const TABS = [{ id: 'today', label: 'Today' }, { id: 'week', label: 'This week' }, { id: 'all', label: 'All' }] as const;

function Piece({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.piece}>
      <Text style={[styles.name, { color: colors.textMuted }]}>{title}</Text>
      {children}
    </View>
  );
}

/** Every piece of light on one page, to judge on a phone and to film. */
export default function LightKit() {
  const { colors } = useTheme();
  const { light, mode } = useLight();
  const [take, setTake] = useState(0);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [chosen, setChosen] = useState<string[]>(['Peace']);
  const [option, setOption] = useState('short');
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('today');
  const [streak, setStreak] = useState(6);
  const [hour, setHour] = useState(7 * 60);
  const [lit, setLit] = useState(false);
  const [text, setText] = useState('');
  const [sun, setSun] = useState<{ x: number; y: number } | null>(null);
  if (!isQaToolsEnabled()) return <Redirect href="/" />;
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageLight />
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <Piece title="A title arrives">
          <Unveil playKey={`${take}`} text="Be still, and know that I am God" style={[styles.title, { color: colors.text }]} />
          <Button testID="kit-again" variant="ghost" label="Again" onPress={() => setTake(take + 1)} />
        </Piece>
        <Piece title="Buttons">
          <Button testID="kit-lit" lit size="hero" fullWidth label="Begin today’s reading" onPress={() => undefined} />
          <Button testID="kit-ready" size="lg" fullWidth disabled={!ready} loading={busy} label="Continue" onPress={() => { setBusy(true); setTimeout(() => setBusy(false), 2400); }} />
          <View style={styles.row}>
            <Button testID="kit-make-ready" variant="soft" label={ready ? 'Take it back' : 'Make it ready'} onPress={() => setReady(!ready)} />
            <Button variant="secondary" label="Secondary" onPress={() => undefined} />
            <Button variant="icon" accessibilityLabel="Icon" icon={<BookOpenIcon />} onPress={() => undefined} />
          </View>
        </Piece>
        <Piece title="Choices">
          <View style={styles.row}>
            {['Peace', 'Courage', 'Rest', 'Forgiveness'].map((label) => (
              <Chip key={label} testID={`kit-chip-${label}`} variant={label === 'Rest' || label === 'Peace' ? 'filter' : 'answer'} size="touch" label={label} selected={chosen.includes(label)} onPress={() => setChosen(chosen.includes(label) ? chosen.filter((one) => one !== label) : [...chosen, label])} />
            ))}
          </View>
          <OptionCard label="A short reading" description="About three minutes" selected={option === 'short'} onPress={() => setOption('short')} />
          <OptionCard label="A longer reading" description="About ten minutes, with more to think about" selected={option === 'long'} onPress={() => setOption('long')} />
          <View>
            <OptionRow label="Morning" detail="7:00 AM" inset={false} selected={option === 'short'} onPress={() => setOption('short')} />
            <OptionRow label="Evening" detail="9:00 PM" inset={false} last selected={option === 'long'} onPress={() => setOption('long')} />
          </View>
          <SegmentTabs tabs={TABS} value={tab} onChange={setTab} inset={false} />
        </Piece>
        <Piece title="Writing">
          <Input value={text} onChangeText={setText} placeholder="What’s on your heart?" />
        </Piece>
        <Piece title="Progress and streak">
          <View style={styles.row}>
            <SunMark size={IconSize['3xl']} color={colors.accent} light={light} mode={mode} lit={lit} breathes />
            <RollingNumber value={streak} style={[styles.title, { color: colors.text }]} />
            <Kindled visible={lit} />
            <Button testID="kit-light" variant="soft" label={lit ? 'Put out' : 'Light it'} onPress={() => { setLit(!lit); if (!lit) setStreak(streak + 1); }} />
          </View>
        </Piece>
        <Piece title="Kept days">
          <View style={styles.row}>
            <StreakSky key={`week-${take}`} days={7} />
            <StreakSky key={`month-${take}`} days={30} />
            <StreakSky key={`year-${take}`} days={365} />
            <StreakSky key={`toward-${take}`} days={12} toward={30} waits />
          </View>
          <View style={styles.row}>
            <DaysOfLight key={`days-${take}`} days={48} size={200} />
            <DaysOfLight key={`years-${take}`} days={600} size={200} />
          </View>
          <DaySky width={300} height={260} figure={SKY_FIGURES[0]} kept={Array.from({ length: 10 }, (_, i) => i < 6)} next={6} dawn="waits" />
          <SkyPicture key={`picture-${take}`} figure={SKY_FIGURES[5]} width={240} />
        </Piece>
        <Piece title="An hour of the day">
          <HourSky minutes={hour} label="Hour" valueText={`${Math.floor(hour / 60)}:${String(hour % 60).padStart(2, '0')}`} onChange={() => undefined} onCommit={setHour} />
        </Piece>
        <Piece title="Words on their way">
          <View testID="kit-lines">
            <LinesToCome
              lines={[
                { width: '86%', height: 30, gap: Spacing['3'] },
                { width: '58%', height: 30, gap: Spacing['7'] },
                { width: 132, height: 16, gap: Spacing['4'], accent: true },
                { width: '100%', height: 15, gap: Spacing['3'] },
                { width: '94%', height: 15, gap: Spacing['3'] },
                { width: '70%', height: 15 },
              ]}
            />
          </View>
        </Piece>
        <Piece title="Nothing here yet">
          <EmptyState compact icon={SparkleIcon} title="Your first note will live here" message="Write something as you read." />
        </Piece>
        <Piece title="A finished day">
          <Button testID="kit-amen" size="hero" fullWidth lit label="Amen" onPress={(event) => setSun({ x: event.nativeEvent.pageX, y: event.nativeEvent.pageY })} />
        </Piece>
      </ScrollView>
      {sun ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}>
          <RisingSun from={sun} />
          <View style={styles.close}><Button testID="kit-close" variant="ghost" label="Close" onPress={() => setSun(null)} /></View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { padding: Page.gutter, gap: Spacing['10'] },
  piece: { gap: Spacing['4'] },
  name: { fontFamily: FontFamily.ui, fontSize: FontSize.footnote, lineHeight: Leading[18] },
  title: { fontFamily: FontFamily.display, fontSize: FontSize['4xl'], lineHeight: Leading[40] },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing['3'] },
  close: { flex: 1, justifyContent: 'flex-end', padding: Page.gutter },
});
