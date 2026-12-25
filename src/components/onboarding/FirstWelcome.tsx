import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LightWords } from '@/components/light/LightWords';
import { VerseLights, type WordsArea } from '@/components/light/VerseLights';
import { Button } from '@/components/ui/Button';
import { beat } from '@/constants/animations';
import { Measure, Page, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { ringOutFirstRun, soundPage } from '@/lib/first-run-sound';
import { useTheme } from '@/lib/theme';
import { AppearsWhen } from './AppearsWhen';
import { DARK_SIGHT, WELCOME_SIGHT } from './first-run-sights';

const TAGLINE = 'The Bible, opened\nto where you\u00A0are';
/** The light comes up first, then the name, then the line under it. */
const NAME_AFTER = beat(5);
const TAGLINE_AFTER = beat(8);

/**
 * The first screen anyone sees: one light in the dark, and the name under it.
 * The story goes on from the same light, so nothing is cut when it opens.
 */
export function FirstWelcome({ onBegin }: { onBegin: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const [words, setWords] = useState<WordsArea[]>([]);
  const [named, setNamed] = useState(false);
  const block = useRef<View>(null);
  // The first page of the story takes this sound over. Anywhere else, such as Today for a reader who came back, it goes.
  const begun = useRef(false);
  useEffect(() => {
    soundPage('welcome');
    return () => { if (!begun.current) ringOutFirstRun(); };
  }, []);
  const place = useCallback(() => {
    block.current?.measureInWindow((x, y, width, tall) => {
      if (Number.isFinite(y) && width > 0) setWords([{ x, y, width, height: tall }]);
    });
  }, []);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {/* Dark in the light theme too. */}
      <StatusBar style="light" />
      <VerseLights page="welcome" sight={WELCOME_SIGHT} first={DARK_SIGHT} lasts={2600} words={words} />
      <View style={[styles.words, { paddingTop: height * WELCOME_SIGHT.y + Spacing['24'] }]}>
        <View ref={block} onLayout={place} collapsable={false}>
          {/* Measured again when the text size changes. */}
          <LightWords key={fontScale} header text="Unfold" color={colors.accent} delay={NAME_AFTER} style={styles.name} />
          <LightWords text={TAGLINE} delay={TAGLINE_AFTER} onArrive={() => setNamed(true)} style={styles.tagline} />
        </View>
      </View>
      <View style={[styles.action, { paddingBottom: Math.max(insets.bottom, Spacing['4']) }]} pointerEvents={named ? 'auto' : 'none'}>
        <AppearsWhen ready={named}>
          <Button size="lg" fullWidth label="Begin" onPress={() => { begun.current = true; onBegin(); }} />
        </AppearsWhen>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  words: { flex: 1, alignItems: 'center', paddingHorizontal: Page.gutter },
  name: { ...Typography.wordmark, textAlign: 'center' },
  tagline: { ...Typography.displayMd, textAlign: 'center', marginTop: Spacing['3'] },
  action: { alignSelf: 'center', width: '100%', maxWidth: Measure.dialog, paddingHorizontal: Page.gutter },
});
