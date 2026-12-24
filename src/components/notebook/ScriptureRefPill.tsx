import { useCallback } from 'react';
import { StyleSheet, ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { BookOpenIcon } from '@/components/icons';
import { useRouter } from 'expo-router';
import { FontSize, FontFamily, Tracking } from '@/constants/fonts';
import { useTheme } from '@/lib/theme';
import { alpha } from '@/components/ui';
import { PressScale } from '@/components/ui/PressScale';
import { referenceToRoute } from '@/lib/bible-constants';

import { ScriptureRef } from '@/lib/store';
import { IconSize, PressOpacity, Spacing, IconWeight } from '@/constants/spacing';
import { Corner } from '@/constants/radius';
import { Touch } from '@/lib/haptics';
import { Tint } from '@/constants/tint';

export type { ScriptureRef };

interface ScriptureRefPillProps {
  reference: ScriptureRef;
  /** Optional override style merged onto the pill container */
  style?: ViewStyle;
  /** Use larger variant (for editor/detail views) vs compact (for card list) */
  size?: 'compact' | 'regular';
}

/**
 * Tappable scripture reference chip/pill.
 * Navigates to the Bible reader on press.
 * Compact size (default) used inside NoteCard list items.
 * Regular size used inside the note editor and detail views.
 */
export function ScriptureRefPill({ reference, style, size = 'compact' }: ScriptureRefPillProps) {
  const { colors } = useTheme();
  const router = useRouter();

  const isRegular = size === 'regular';
  const iconSize = isRegular ? IconSize.sm : IconSize.xs;
  const fontSize = isRegular ? FontSize.footnote : FontSize.micro;
  const paddingH = isRegular ? Spacing['2.5'] : Spacing['2'];
  const paddingV = isRegular ? Spacing['1'] : Spacing['0.5'];

  const handlePress = useCallback(() => {
    Touch.tap();

    // Try to parse the reference string for navigation
    const parsed = referenceToRoute(reference.reference);
    if (parsed) {
      router.push({
        pathname: '/(tabs)/(bible)/reader',
        params: {
          bookId: String(parsed.bookId),
          chapter: String(parsed.chapter),
          ...(parsed.verse != null ? { verse: String(parsed.verse) } : {}),
        },
      });
    }
  }, [reference, router]);

  return (
    <PressScale
      onPress={handlePress}
      activeOpacity={PressOpacity.default}
      accessibilityRole="link"
      accessibilityLabel={`Open ${reference.reference} in Bible reader`}
      style={[
        styles.container,
        {
          backgroundColor: alpha(colors.accent, Tint.whisper), // 5% accent tint
          paddingHorizontal: paddingH,
          paddingVertical: paddingV,
        },
        style,
      ]}
    >
      <BookOpenIcon
        size={iconSize}
        color={colors.accent}
        weight={IconWeight.base}
        style={{ marginRight: Spacing[1] }}
      />
      <Text
        style={[
          styles.text,
          {
            color: colors.accent,
            fontSize,
          },
        ]}
        numberOfLines={1}
      >
        {reference.reference}
      </Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: Corner.badge,
    gap: Spacing[1],
  },
  text: {
    fontFamily: FontFamily.uiMedium,
    letterSpacing: Tracking.wide,
  },
});
