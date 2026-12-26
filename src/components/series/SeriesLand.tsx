import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';
import { PathLand } from '@/components/light/PathLand';
import { usePathLand } from '@/components/light/usePathLand';
import { Ease, Narrative } from '@/constants/animations';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Touch } from '@/lib/haptics';
import { goalsFor, landFor, lampStart } from '@/lib/path-land';
import { pathSounds } from '@/lib/path-sounds';
import { useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { CrowdsLand, usePathPage } from './land-page';

/** The land steps back this far behind words that need more room than the sky. */
const BEHIND = 0.72;

/** The sound under the wait goes quiet after this long (ms). */
const LISTENS = 45000;

/**
 * The land a series was asked for in, while it is written and when it is
 * ready. It is one land from the first question on, so it stays as it is while
 * what stands over it changes. The light walks the days there and back while
 * they are written, which says nothing of how far along they are; then the sun
 * comes up, and the light waits at Day 1.
 */
export function SeriesLand({ stage, days, children }: {
  /** Being written, ready, or stopped, with the light waiting low on the path, under the words. */
  stage: 'wait' | 'open' | 'still';
  days: number;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const { exiting } = useAccessibleAnimation();
  const page = usePathPage();
  const theme = useUnfoldStore((state) => state.user?.selectedTheme);
  const type = useUnfoldStore((state) => state.user?.selectedType);
  const [crowded, setCrowded] = useState(false);
  const goals = useMemo(() => {
    const goes = goalsFor({ stage: stage === 'still' ? 'tell' : stage, land: landFor({ theme, type }), days, lamp: lampStart(page, 0) });
    if (stage === 'still') return { ...goes, way: 0 };
    return crowded ? { ...goes, quiet: BEHIND } : goes;
  }, [crowded, days, page, stage, theme, type]);
  const scene = usePathLand({ page, goals, days, walks: stage === 'wait' });

  useEffect(() => {
    pathSounds.hold();
    return () => pathSounds.letGo();
  }, []);
  useEffect(() => {
    if (stage === 'open') {
      Touch.blooms();
      pathSounds.open();
      return;
    }
    pathSounds.follow(stage === 'wait' ? 0.6 : 0.1);
    // Nobody has to listen to it for minutes.
    const rests = setTimeout(pathSounds.rest, LISTENS);
    return () => clearTimeout(rests);
  }, [stage]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={StyleSheet.absoluteFill}>
        <PathLand page={page} seconds={scene.seconds} uniforms={scene.uniforms} />
      </View>
      <CrowdsLand.Provider value={setCrowded}>
        <Animated.View key={stage} exiting={exiting(FadeOut.duration(Narrative.reveal).easing(Ease.out))} style={StyleSheet.absoluteFill}>
          {children}
        </Animated.View>
      </CrowdsLand.Provider>
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
