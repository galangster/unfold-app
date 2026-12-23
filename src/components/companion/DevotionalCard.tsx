/**
 * DevotionalCard — inline tappable card in companion messages.
 * Shows day number, date, title, and scripture.
 * Tapping navigates to the referenced devotional day or journal.
 */
import { View, StyleSheet } from "react-native";
import { AppText as Text } from '@/components/ui/AppText';
import { useRouter } from "expo-router";
import { useTheme } from "@/lib/theme";
import { alpha } from "@/components/ui";
import { PressScale } from "@/components/ui/PressScale";
import { Radius } from "@/constants/radius";
import { PressOpacity, Spacing } from "@/constants/spacing";
import { FontFamily, FontSize } from "@/constants/fonts";
import type { DeepLinkData } from "@/lib/parse-deep-links";
import { smartQuotes } from '@/lib/smart-quotes';
import { Tint } from '@/constants/tint';
import { Size, Stroke } from '@/constants/spacing';

interface Props {
  data: DeepLinkData;
}

export function DevotionalCard({ data }: Props) {
  const router = useRouter();
  const { colors } = useTheme();

  const handlePress = () => {
    if (data.type === "journal") {
      router.push({
        pathname: "/(tabs)/(today)/journal",
        params: { devotionalId: data.devotionalId, dayNumber: data.dayNumber },
      });
    } else {
      router.push({
        pathname: "/(tabs)/(today)/reading",
        params: { devotionalId: data.devotionalId, dayNumber: data.dayNumber },
      });
    }
  };

  const dateLabel = data.preview.date !== "unknown"
    ? new Date(data.preview.date + "T12:00:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })
    : "";

  return (
    <PressScale
      activeOpacity={PressOpacity.default}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`Open Day ${data.dayNumber} ${data.type === "journal" ? "journal entry" : "reading"}, ${data.preview.title}`}
      style={{
        backgroundColor: alpha(colors.accent, Tint.faint),
        borderRadius: Radius.md,
        paddingHorizontal: Spacing['3'],
        paddingVertical: Spacing['2'],
        marginTop: Spacing['3'],
        minHeight: Size.touch,
        borderWidth: Stroke.hair,
        borderColor: alpha(colors.accent, Tint.lineStrong),
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing['1.5'] }}>
        <Text
          style={{
            fontFamily: FontFamily.bodyMedium,
            fontSize: FontSize.xs,
            color: colors.textMuted,
          }}
        >
          Day {data.dayNumber}
          {dateLabel ? ` \u00B7 ${dateLabel}` : ""}
        </Text>
      </View>

      <Text
        style={{
          fontFamily: FontFamily.uiSemiBold,
          fontSize: FontSize.sm,
          color: colors.text,
          marginTop: Spacing['0.5'],
        }}
        numberOfLines={1}
      >
        {smartQuotes(data.preview.title)}
      </Text>

      {data.preview.scripture && (
        <Text
          style={{
            fontFamily: FontFamily.body,
            fontSize: FontSize.xs,
            color: colors.textMuted,
            marginTop: Spacing.px,
          }}
          numberOfLines={1}
        >
          {data.preview.scripture}
        </Text>
      )}
    </PressScale>
  );
}
