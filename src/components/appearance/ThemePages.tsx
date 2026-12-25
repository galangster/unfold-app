import { StyleSheet, View } from 'react-native';
import { LightPool } from '@/components/light/LightPool';
import { AppText as Text } from '@/components/ui/AppText';
import { DarkColors, LightColors } from '@/constants/colors';
import { TextCap, Type } from '@/constants/typography';
import { Glowing } from '@/constants/light';
import { useLight } from '@/components/light/useLight';
import type { ThemeMode } from '@/lib/store';
import { PictureChoice, PictureChoices } from './PictureChoice';

/** What each choice is called, here and where Settings says what is chosen. */
export const THEME_PAGES: { value: ThemeMode; label: string; papers: ('light' | 'dark')[] }[] = [
  { value: 'light', label: 'Light', papers: ['light'] },
  { value: 'dark', label: 'Dark', papers: ['dark'] },
  { value: 'system', label: 'System', papers: ['light', 'dark'] },
];

const PAGE_HEIGHT = 64;
const POOL = 150;

interface ThemePagesProps {
  value: ThemeMode;
  onChange: (value: ThemeMode) => void;
  /** The reader's own face, so each page is a small version of theirs. */
  face: string;
}

/** Light, dark and system, each drawn as the page it gives. */
export function ThemePages({ value, onChange, face }: ThemePagesProps) {
  const { light } = useLight();

  return (
    <PictureChoices>
      {THEME_PAGES.map((page) => (
        <PictureChoice
          key={page.value}
          label={page.label}
          spokenLabel={`${page.label} theme`}
          chosen={page.value === value}
          onPress={() => onChange(page.value)}
          frame={styles.page}
        >
          {page.papers.map((paper) => {
            const ink = paper === 'dark' ? DarkColors : LightColors;
            return (
              <View key={paper} style={[styles.paper, { backgroundColor: ink.background }]}>
                <View style={styles.light}>
                  <LightPool width={POOL} height={PAGE_HEIGHT} color={light} strength={Glowing.mark[paper]} />
                </View>
                <Text maxFontSizeMultiplier={TextCap.fixed} style={[styles.letters, { color: ink.text, fontFamily: face }]}>Aa</Text>
              </View>
            );
          })}
        </PictureChoice>
      ))}
    </PictureChoices>
  );
}

const styles = StyleSheet.create({
  page: { height: PAGE_HEIGHT, flexDirection: 'row' },
  paper: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  // The light comes over the top edge, as it does on a real page.
  light: { position: 'absolute', top: -PAGE_HEIGHT / 2, left: '50%', marginLeft: -POOL / 2 },
  letters: Type.block.text['2xl'],
});
