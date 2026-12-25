import { Fragment, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ReaderText as Text } from '@/components/reading/ReaderText';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Gap, Measure, Page, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { labelReference } from '@/lib/bible-translations';
import { chapterOf, verseList, type MethodExperience, type Verse } from '@/lib/method-experience';
import { useReadingFont } from '@/lib/useReadingFont';
import { useTheme } from '@/lib/theme';
import { plainLines } from './plain-lines';

/**
 * The same method with nothing to move: every word it holds, in order, on a
 * page that scrolls and grows with the reader's text size. It is where
 * VoiceOver and very large text start.
 */
export function PlainMethodPage({ experience, reference, verses, title, onClose, onTouch }: {
  experience: MethodExperience;
  reference: string;
  verses: readonly Verse[];
  title: string;
  onClose: () => void;
  /** Back to the one you move, where the words fit it. */
  onTouch?: () => void;
}) {
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  const insets = useSafeAreaInsets();
  const { translation } = experience;
  const chapter = chapterOf(reference);

  const quoted = (text: string) => <Text style={[styles.quoted, { color: colors.text }]}>{text}</Text>;
  const said = (text: string) => <Text style={[styles.said, { fontFamily: readingFont.body, color: colors.text }]}>{text}</Text>;
  const from = (label: string) => <Text style={[styles.from, { color: colors.textMuted }]}>{label}</Text>;
  const verse = (number: number) => from(labelReference(verseList(chapter, [number]), translation));
  const group = (key: string | number, children: ReactNode) => <View key={key} style={styles.group}>{children}</View>;

  const page = () => {
    switch (experience.method) {
      case 'lectio_divina':
        return (
          <>
            {group('lead', <>{said('Read it slowly. Stay with the words that catch you, then rest.')}{from(labelReference(reference, translation))}</>)}
            {experience.phrases.map((phrase, index) => group(index, <>{quoted(phrase.text)}{said(phrase.thought)}</>))}
          </>
        );
      case 'poetry_psalms':
        return (
          <>
            {group('lead', said('The lines come in pairs. The second answers the first.'))}
            {experience.pairs.map((pair, index) => group(index, <>{quoted(pair.night)}{quoted(pair.morning)}{verse(pair.verse)}</>))}
            {group('after', said(experience.after))}
          </>
        );
      case 'narrative_study':
        return (
          <>
            {group('lead', said('Watch the story tighten, then turn.'))}
            {[...experience.beats, experience.turn].map((step, index) => group(index, <>{quoted(step.text)}{verse(step.verse)}</>))}
            {group('after', <>{said(experience.meaning)}{quoted(experience.question)}</>)}
          </>
        );
      default:
        return plainLines(experience, reference, verses).map((lines, index) => group(index, lines.map((line, i) => (
          <Fragment key={i}>{line.kind === 'quote' ? quoted(line.text) : line.kind === 'own' ? said(line.text) : from(line.text)}</Fragment>
        ))));
    }
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.background, paddingTop: insets.top }]} testID="method-plain-page">
      <ScreenHeader
        title={title}
        onBack={onClose}
        backLabel="Back to the reading"
        right={onTouch ? <Button variant="ghost" quiet label="By touch" accessibilityHint="Shows the version you move with a finger" haptic={false} onPress={onTouch} testID="method-touch" /> : undefined}
      />
      <ScrollView contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + Spacing['10'] }]}>
        {page()}
        <Button size="hero" haptic={false} label="Go on" accessibilityHint="Returns to the reading" onPress={onClose} style={styles.action} testID="method-go-on" />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { alignSelf: 'center', width: '100%', maxWidth: Measure.page, paddingHorizontal: Page.gutter, paddingTop: Spacing['4'], gap: Gap.between },
  group: { gap: Gap.inside },
  quoted: Type.block.title['2xl'],
  said: Type.read.text.body,
  from: Type.block.text.sm,
  action: { alignSelf: 'center', width: '100%', maxWidth: Measure.action },
});
