import { View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import type { ColorTheme } from '@/constants/colors';
import { BIBLE_BOOKS_FOR_STUDY } from '@/constants/devotional-types';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { OptionCard } from '@/components/ui/OptionCard';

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
              <OptionCard
                key={book.name}
                label={book.name}
                detail={`${book.chapters} chapters`}
                description={book.description}
                selected={isSelected}
                onPress={() => onSelect(isSelected ? undefined : book.name)}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
}
