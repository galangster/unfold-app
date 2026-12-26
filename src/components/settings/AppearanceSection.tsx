import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AccentRow } from '@/components/appearance/AccentRow';
import { FontTiles } from '@/components/appearance/FontTiles';
import { PagePreview } from '@/components/appearance/PagePreview';
import { ThemePages } from '@/components/appearance/ThemePages';
import { TextSizeStepper } from '@/components/reader/TextSizeStepper';
import { AppText as Text } from '@/components/ui/AppText';
import { Gap, Spacing, Size, Stroke } from '@/constants/spacing';
import { useWidePageExtra } from '@/hooks/useWidePageExtra';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { resolveEffectiveAccentThemeId } from '@/lib/accent-theme-policy';
import { Touch } from '@/lib/haptics';
import { DEFAULT_READING_FONT_ID } from '@/lib/reading-font-availability';
import { loadReadingFont } from '@/lib/reading-fonts-loader';
import { FONT_SIZE_VALUES, READING_BODY_SIZES, fontSizeForBody } from '@/lib/reading-size';
import { ACCENT_THEMES, useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';
import { SettingsSectionHeader, getSettingsCardStyle } from './SettingsSectionHeader';
import { SETTINGS_TITLES } from './settings-sections';
import { Type } from '@/constants/typography';

interface AppearanceSectionProps {
  onPremiumFeature: (feature: 'theme' | 'font') => void;
  /** Rows for the card under the look, such as sound. */
  children?: ReactNode;
}

/** The reader's page, and under it everything that changes how it looks. */
export function AppearanceSection({ onPremiumFeature, children }: AppearanceSectionProps) {
  const { colors } = useTheme();
  const user = useUnfoldStore((s) => s.user);
  const updateUser = useUnfoldStore((s) => s.updateUser);
  const policy = usePremiumAccessPolicy();
  const isPremium = policy === 'granted';
  const face = useReadingFont().body;
  const bodyExtra = useWidePageExtra();
  // What the app is showing, which is the free choice once Premium has ended.
  const accent = resolveEffectiveAccentThemeId(user?.accentTheme, policy);

  const needsPremium = (feature: 'theme' | 'font') => {
    Touch.warning();
    onPremiumFeature(feature);
  };

  return (
    <>
      <SettingsSectionHeader label={SETTINGS_TITLES.appearance} />
      <View testID="appearance-preference-card" style={[getSettingsCardStyle(colors), styles.card]}>
        <PagePreview />
        <View style={[styles.controls, { borderTopColor: colors.border }]}>
          <View style={styles.sizeRow}>
            <Text style={[styles.label, { color: colors.text }]}>Text size</Text>
            <TextSizeStepper
              sizes={READING_BODY_SIZES.map((body) => body + bodyExtra)}
              value={FONT_SIZE_VALUES[user?.fontSize ?? 'medium'].body + bodyExtra}
              onChange={(body) => {
                Touch.tap();
                updateUser({ fontSize: fontSizeForBody(body - bodyExtra) });
              }}
            />
          </View>

          <View style={styles.group}>
            <Text style={[styles.label, { color: colors.text }]}>Theme</Text>
            <ThemePages
              value={user?.themeMode ?? 'dark'}
              face={face}
              onChange={(themeMode) => {
                Touch.tap();
                updateUser({ themeMode });
              }}
            />
          </View>

          <View style={styles.group}>
            <Text style={[styles.label, { color: colors.text }]}>Reading font</Text>
            <FontTiles
              value={user?.readingFont ?? DEFAULT_READING_FONT_ID}
              isPremium={isPremium}
              onLockedPress={() => needsPremium('font')}
              onChange={(readingFont) => {
                Touch.tap();
                // Asked for again here in case loading them all has failed.
                void loadReadingFont(readingFont);
                updateUser({ readingFont });
              }}
            />
          </View>

          <View style={styles.accent}>
            <View style={styles.accentLine}>
              <Text style={[styles.label, { color: colors.text }]}>Accent</Text>
              <Text style={[styles.detail, { color: colors.textMuted }]}>
                {ACCENT_THEMES.find((theme) => theme.id === accent)?.name}
              </Text>
            </View>
            <AccentRow
              value={accent}
              isPremium={isPremium}
              onLockedPress={() => needsPremium('theme')}
              onChange={(accentTheme) => {
                Touch.tap();
                updateUser({ accentTheme });
              }}
            />
          </View>
        </View>
      </View>
      {children ? <View style={getSettingsCardStyle(colors)}>{children}</View> : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', marginBottom: Spacing['3'] },
  controls: { gap: Spacing['6'], padding: Spacing['4'], borderTopWidth: Stroke.line },
  // At large text the buttons drop under the words by themselves.
  sizeRow: { minHeight: Size.touch, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: Gap.inside, rowGap: Spacing['2'] },
  group: { gap: Gap.inside },
  accent: { gap: Spacing['1'] },
  accentLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: Spacing['2'] },
  label: { ...Type.block.text.subhead },
  detail: { ...Type.block.text.footnote },
});
