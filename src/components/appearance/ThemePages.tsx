import { StyleSheet, View } from 'react-native';
import { LightPool } from '@/components/light/LightPool';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { DarkColors, LightColors } from '@/constants/colors';
import { FontFamily } from '@/constants/fonts';
import { TextCap, Type } from '@/constants/typography';
import { Glowing } from '@/constants/light';
import { Corner, Radius } from '@/constants/radius';
import { Gap, Spacing, Stroke } from '@/constants/spacing';
import { useLight } from '@/components/light/useLight';
import type { ThemeMode } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { ChosenRing } from './ChosenRing';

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
  const { colors } = useTheme();
  const { light } = useLight();

  return (
    <View style={styles.row}>
      {THEME_PAGES.map((page) => {
        const chosen = page.value === value;
        return (
          <PressScale
            key={page.value}
            onPress={() => onChange(page.value)}
            accessibilityRole="button"
            accessibilityLabel={`${page.label} theme`}
            accessibilityState={{ selected: chosen }}
            style={styles.choice}
          >
            <View style={[styles.page, { borderColor: colors.border }]}>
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
              <ChosenRing chosen={chosen} color={colors.accent} style={styles.ring} />
            </View>
            <Text
              style={[
                styles.name,
                { color: chosen ? colors.text : colors.textMuted, fontFamily: chosen ? FontFamily.uiMedium : FontFamily.ui },
              ]}
            >
              {page.label}
            </Text>
          </PressScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Gap.inside },
  choice: { flex: 1, gap: Spacing['1.5'] },
  page: { height: PAGE_HEIGHT, flexDirection: 'row', borderRadius: Corner.cardNested, borderWidth: Stroke.line, overflow: 'hidden' },
  paper: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  // The light comes over the top edge, as it does on a real page.
  light: { position: 'absolute', top: -PAGE_HEIGHT / 2, left: '50%', marginLeft: -POOL / 2 },
  letters: Type.block.text['2xl'],
  ring: { borderRadius: Radius.md - Stroke.line },
  name: { ...Type.block.text.footnote, textAlign: 'center' },
});
