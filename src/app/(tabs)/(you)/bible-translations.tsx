import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getSettingsCardStyle } from '@/components/settings/SettingsSectionHeader';
import { AppText as Text } from '@/components/ui/AppText';
import { GesturePressFade } from '@/components/ui/GesturePressFade';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Page, Size, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import { STUDY_NOTICES, TRANSLATION_NOTICES, type SourceNotice } from '@/lib/bible-translations';
import { useTheme } from '@/lib/theme';

function Notice({ name, notice, link }: SourceNotice) {
  const { colors } = useTheme();
  return (
    <View style={[getSettingsCardStyle(colors), styles.card]}>
      <Text accessibilityRole="header" style={[styles.name, { color: colors.text }]}>{name}</Text>
      <Text selectable style={[styles.notice, { color: colors.textMuted }]}>{notice}</Text>
      {link ? (
        <GesturePressFade
          onPress={() => { void Linking.openURL(link.url); }}
          accessibilityRole="link"
          accessibilityLabel={link.label}
          // Around the touchable itself, or the whole width of the card opens the link.
          containerStyle={styles.linkArea}
          style={styles.link}
        >
          <Text style={[styles.linkLabel, { color: colors.accent }]}>{link.label}</Text>
        </GesturePressFade>
      ) : null}
    </View>
  );
}

/** The Bibles Unfold shows, and what its Study pages are made from, each with its publisher's notice. */
export default function BibleTranslationsScreen() {
  const { colors } = useTheme();
  const goBack = useGuardedBack();

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]} testID="bible-translations-screen">
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
        <ScreenHeader title="Bible translations" onBack={goBack} />
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={[PAGE_FRAME, styles.page]}>
            <Text style={[styles.intro, { color: colors.textMuted }]}>
              The letters after a reference say which Bible the words come from.
            </Text>
            {TRANSLATION_NOTICES.map(({ id, name, notice, link }) => <Notice key={id} name={`${name} (${id})`} notice={notice} link={link} />)}
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>Study</Text>
            {STUDY_NOTICES.map((source) => <Notice key={source.name} {...source} />)}
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingHorizontal: Page.gutter },
  content: { paddingTop: Spacing['3'], paddingBottom: Spacing['24'] },
  intro: { ...Typography.bodyMd, marginBottom: Spacing['6'] },
  heading: { ...Typography.sectionHeader, marginTop: Spacing['6'], marginBottom: Spacing['3'] },
  card: { padding: Spacing['5'], paddingBottom: Spacing['4'] },
  name: { ...Type.block.title.xl },
  notice: { ...Type.read.text.subhead, marginTop: Spacing['2'] },
  link: { minHeight: Size.touch, justifyContent: 'center' },
  linkArea: { alignSelf: 'flex-start' },
  linkLabel: { ...Type.line.medium.subhead },
});
