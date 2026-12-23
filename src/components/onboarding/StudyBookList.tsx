import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { alpha } from '@/components/ui';
import type { ColorTheme } from '@/constants/colors';
import { BIBLE_BOOKS_FOR_STUDY } from '@/constants/devotional-types';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { PressOpacity, Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';

interface StudyBookListProps {
  selected: string | undefined;
  onSelect: (name: string | undefined) => void;
  colors: ColorTheme;
}

const SECTIONS = [
  { title: 'Old Testament', testament: 'old' },
  { title: 'New Testament', testament: 'new' },
] as const;

/** The books a reader can study, under the same two headings as the people they can study. */
export function StudyBookList({ selected, onSelect, colors }: StudyBookListProps) {
  return (
    <View style={{ gap: Spacing[5], paddingBottom: Spacing[48] }}>
      {SECTIONS.map(({ title, testament }) => (
        <View key={testament} style={{ gap: Spacing['2.5'] }}>
          <Text
            accessibilityRole="header"
            style={{ ...Typography.sectionHeader, color: colors.text, marginBottom: Spacing['0.5'] }}
          >
            {title}
          </Text>
          {BIBLE_BOOKS_FOR_STUDY.filter((book) => book.testament === testament).map((book) => {
            const isSelected = selected === book.name;
            return (
              <PressScale
                key={book.name}
                activeOpacity={PressOpacity.none}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${book.name}, ${book.chapters} chapters. ${book.description}`}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onSelect(isSelected ? undefined : book.name);
                }}
              >
                <View
                  style={{
                    backgroundColor: isSelected ? alpha(colors.accent, 0.1) : colors.inputBackground,
                    paddingHorizontal: Spacing[5],
                    paddingVertical: Spacing['3.5'],
                    borderRadius: Radius.md,
                    borderWidth: 1,
                    borderColor: isSelected ? colors.accent : colors.border,
                  }}
                >
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: Spacing[3] }}>
                    <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.base, color: isSelected ? colors.accent : colors.text }}>{book.name}</Text>
                    <Text style={{ fontFamily: FontFamily.body, fontSize: FontSize.xs, color: colors.textMuted }}>
                      {book.chapters} chapters
                    </Text>
                  </View>
                  <Text style={{ fontFamily: FontFamily.body, fontSize: FontSize.footnote, color: colors.textMuted, marginTop: Spacing[1], lineHeight: Leading[18] }}>
                    {book.description}
                  </Text>
                </View>
              </PressScale>
            );
          })}
        </View>
      ))}
    </View>
  );
}
