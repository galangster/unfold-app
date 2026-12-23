import { useEffect, useState, type ReactNode } from 'react';
import { View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { TouchableOpacity } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import {
  SunIcon,
  MoonIcon,
  MonitorIcon,
  CheckIcon,
  PaletteIcon,
  TextAaIcon,
  TextTIcon,
  LockIcon,
} from '@/components/icons';
import { FontFamily, FontSize } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { useTheme } from '@/lib/theme';
import {
  useUnfoldStore,
  ThemeMode,
  ACCENT_THEMES,
  READING_FONTS,
} from '@/lib/store';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { loadAllReadingFonts, loadReadingFont } from '@/lib/reading-fonts-loader';
import { FONT_SIZE_VALUES, READING_BODY_SIZES, fontSizeForBody } from '@/lib/reading-size';
import { TextSizeStepper } from '@/components/reader/TextSizeStepper';
import { SettingsControlRow, SettingsReveal, SettingsRow } from './SettingsRow';
import { SettingsSectionHeader, getSettingsCardStyle } from './SettingsSectionHeader';
import { shouldStackSettingsPreferenceRow } from './preference-row-layout';
import { DISABLED_OPACITY } from '@/components/ui/utils';
import { PressScale } from '@/components/ui/PressScale';

const THEME_OPTIONS: { value: ThemeMode; label: string; icon: typeof SunIcon }[] = [
  { value: 'light', label: 'Light', icon: SunIcon },
  { value: 'dark', label: 'Dark', icon: MoonIcon },
  { value: 'system', label: 'System', icon: MonitorIcon },
];

interface AppearanceSectionProps {
  onPremiumFeature: (feature: 'theme' | 'font') => void;
  /** Further rows for the same card. */
  children?: ReactNode;
}

export function AppearanceSection({ onPremiumFeature, children }: AppearanceSectionProps) {
  const { colors, isDark } = useTheme();
  const { fontScale } = useWindowDimensions();
  const user = useUnfoldStore((s) => s.user);
  const updateUser = useUnfoldStore((s) => s.updateUser);
  const isPremium = usePremiumAccessPolicy() === 'granted';
  const [measuredCardWidth, setMeasuredCardWidth] = useState(0);
  const stackPreferenceRows = shouldStackSettingsPreferenceRow(measuredCardWidth, fontScale);
  const handlePreferenceCardLayout = (event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width;
    setMeasuredCardWidth((prev) => (prev === nextWidth ? prev : nextWidth));
  };

  const [expandedPremium, setExpandedPremium] = useState<'colors' | 'fonts' | null>(null);

  // PERF (cold start): only the default reading family ships in the
  // splash-blocking font load. Pull the rest in as soon as this section
  // mounts — the picker is the one screen that must render every family — so
  // the previews below are in their real faces by the time the row is opened.
  useEffect(() => {
    void loadAllReadingFonts();
  }, []);

  const currentTheme = THEME_OPTIONS.find(({ value }) => value === (user?.themeMode ?? 'dark')) ?? THEME_OPTIONS[1];

  return (
    <>
      <SettingsSectionHeader label="Preferences" />

      {/* Theme + Accent Colors + Reading Font card */}
      <View
        testID="appearance-preference-card"
        style={getSettingsCardStyle(colors)}
        onLayout={handlePreferenceCardLayout}
      >
        <SettingsControlRow
          icon={currentTheme.icon}
          label="Theme"
          detail={currentTheme.label}
          stack={stackPreferenceRows}
        >
          {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
            const isSelected = value === currentTheme.value;
            return (
              <PressScale
                activeOpacity={PressOpacity.default}
                key={value}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  updateUser({ themeMode: value });
                }}
                accessibilityRole="button"
                accessibilityLabel={`${label} theme`}
                accessibilityState={{ selected: isSelected }}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: Radius.full,
                  backgroundColor: isSelected ? colors.text : colors.fillSelected,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon size={IconSize.md} color={isSelected ? colors.background : colors.text} weight="light" />
              </PressScale>
            );
          })}
        </SettingsControlRow>

        <SettingsRow
          icon={PaletteIcon}
          label="Accent colors"
          detail={ACCENT_THEMES.find((theme) => theme.id === (user?.accentTheme ?? 'gold'))?.name}
          locked={!isPremium}
          expanded={expandedPremium === 'colors'}
          last={expandedPremium === 'colors'}
          onPress={() => {
            if (!isPremium) {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              onPremiumFeature('theme');
              return;
            }
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setExpandedPremium(expandedPremium === 'colors' ? null : 'colors');
          }}
        />
          {expandedPremium === 'colors' && (
            <SettingsReveal>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['3'], paddingHorizontal: Spacing['4'], paddingBottom: Spacing['4'] }}>
                {ACCENT_THEMES.map((theme) => {
                  const isSelected = (user?.accentTheme ?? 'gold') === theme.id;
                  const swatchColor = isDark ? theme.dark : theme.light;
                  const isLocked = !isPremium && theme.id !== 'gold';
                  return (
                    <TouchableOpacity activeOpacity={PressOpacity.default}
                      key={theme.id}
                      onPress={() => {
                        if (isLocked) {
                          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                          onPremiumFeature('theme');
                          return;
                        }
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        updateUser({ accentTheme: theme.id });
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: isSelected }}
                      accessibilityLabel={isLocked ? `${theme.name} accent theme, premium only` : `${theme.name} accent theme`}
                      style={{ alignItems: 'center', minWidth: 56 }}
                    >
                      <View
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: Radius.full,
                          backgroundColor: swatchColor,
                          borderWidth: isSelected ? 3 : 1,
                          borderColor: isSelected ? colors.text : colors.border,
                          justifyContent: 'center',
                          alignItems: 'center',
                          opacity: isLocked ? DISABLED_OPACITY : 1,
                        }}
                      >
                        {isSelected && (
                          <CheckIcon size={IconSize.md} color={colors.background} weight="bold" />
                        )}
                        {isLocked && !isSelected && (
                          <LockIcon size={IconSize.sm} color={colors.background} weight="fill" />
                        )}
                      </View>
                      <Text
                        style={{
                          fontFamily: FontFamily.ui,
                          fontSize: FontSize.xs,
                          color: isSelected ? colors.text : (isLocked ? colors.textMuted : colors.textMuted),
                          marginTop: Spacing['1.5'],
                        }}
                      >
                        {theme.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </SettingsReveal>
          )}

        <SettingsRow
          icon={TextTIcon}
          label="Reading font"
          detail={READING_FONTS.find((font) => font.id === (user?.readingFont ?? 'source-serif'))?.name}
          expanded={expandedPremium === 'fonts'}
          last={expandedPremium === 'fonts'}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setExpandedPremium(expandedPremium === 'fonts' ? null : 'fonts');
          }}
        />
          {expandedPremium === 'fonts' && (
            <SettingsReveal>
              {READING_FONTS.map((font, index) => {
                const isSelected = (user?.readingFont ?? 'source-serif') === font.id;
                return (
                  <TouchableOpacity activeOpacity={PressOpacity.default}
                    key={font.id}
                    onPress={() => {
                      if (!isPremium) {
                        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                        onPremiumFeature('font');
                        return;
                      }
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      // Belt-and-braces with the mount-time preload: guarantees
                      // the newly chosen family is requested even if the
                      // preload failed or is still in flight.
                      void loadReadingFont(font.id);
                      updateUser({ readingFont: font.id });
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isSelected }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingVertical: Spacing['3.5'],
                      paddingHorizontal: Spacing['4'],
                      borderBottomWidth: index < READING_FONTS.length - 1 ? 1 : 0,
                      borderBottomColor: colors.border,
                      backgroundColor: isSelected ? colors.buttonBackgroundPressed : 'transparent',
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontFamily: font.regular,
                          fontSize: FontSize.body,
                          color: colors.text,
                          marginBottom: Spacing['0.5'],
                        }}
                      >
                        {font.name}
                      </Text>
                      <Text
                        style={{
                          fontFamily: FontFamily.ui,
                          fontSize: FontSize.xs,
                          color: colors.textMuted,
                        }}
                      >
                        {font.preview}
                      </Text>
                    </View>
                    {isSelected && (
                      <CheckIcon size={IconSize.lg} color={colors.accent} weight="bold" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </SettingsReveal>
          )}

        <SettingsControlRow icon={TextAaIcon} label="Text size" stack={stackPreferenceRows} last={!children}>
          <TextSizeStepper
            sizes={READING_BODY_SIZES}
            value={FONT_SIZE_VALUES[user?.fontSize ?? 'medium'].body}
            onChange={(body) => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              updateUser({ fontSize: fontSizeForBody(body) });
            }}
          />
        </SettingsControlRow>
        {children}
      </View>
    </>
  );
}
