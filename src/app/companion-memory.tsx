/**
 * What the companion remembers about the reader, in the words it kept. Each
 * line can be forgotten, all of them at once, or the whole thing switched off.
 */
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChatCircleIcon, HeartIcon, UserIcon } from '@/components/icons';
import { PageLight } from '@/components/light/PageLight';
import { getSettingsCardStyle } from '@/components/settings/SettingsSectionHeader';
import { SettingsRow } from '@/components/settings/SettingsRow';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { CloseButton } from '@/components/ui/CloseButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Toast } from '@/components/ui/Toast';
import { Toggle } from '@/components/ui/Toggle';
import { Duration, Ease, stagger } from '@/constants/animations';
import { Page, Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import { Arrive, Leave } from '@/lib/arrive';
import { forgetEverything, forgetNotes, restoreNote, setReadsNotes, setRemembering } from '@/lib/companion-memory';
import { resolveCompanionMemory, type CompanionNote } from '@/lib/companion-notes';
import { DEVICE_WORD } from '@/lib/device-word';
import { showDialog } from '@/lib/dialog';
import { formatRelativeDate } from '@/lib/format-relative-date';
import { Touch } from '@/lib/haptics';
import { smartQuotes } from '@/lib/smart-quotes';
import { useUnfoldStore } from '@/lib/store';
import { resolveCompanionDisplayName } from '@/lib/support-clarity';
import { useTheme } from '@/lib/theme';

/** Everything below closes the gap together when a note goes. */
const CLOSES = LinearTransition.duration(Duration.normal).easing(Ease.out);

export default function CompanionMemoryScreen() {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const router = useRouter();
  const guardedBack = useGuardedBack();
  const stored = useUnfoldStore((state) => state.user?.companionMemory);
  const name = useUnfoldStore((state) => resolveCompanionDisplayName(state.user?.companionName, state.companionName)) ?? 'Your companion';
  const { on, readsNotes, notes } = useMemo(() => resolveCompanionMemory(stored), [stored]);
  const [forgotten, setForgotten] = useState<CompanionNote | null>(null);

  const closes = reducedMotion ? undefined : CLOSES;

  const forget = (note: CompanionNote) => {
    Touch.tap();
    forgetNotes([note.id]);
    setForgotten(note);
  };

  const askToForgetAll = () => {
    Touch.warning();
    showDialog('Forget everything?', `${name} will no longer know any of this. Your chats stay as they are.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Forget everything',
        style: 'destructive',
        onPress: () => {
          setForgotten(null);
          forgetEverything();
        },
      },
    ]);
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <PageLight rises />
      <SafeAreaView style={styles.fill} edges={['top', 'left', 'right']}>
        <ScreenHeader
          title="Memory"
          onBack={() => {
            Touch.tap();
            guardedBack();
          }}
        />
        <ScrollView style={styles.fill} contentContainerStyle={[PAGE_FRAME, styles.content]} showsVerticalScrollIndicator={false}>
          <Text style={[styles.lead, { color: colors.textMuted }]}>
            {`${name} keeps a few things you say in your chats, so you don’t have to say them twice. Take out anything you like.`}
          </Text>

          <Animated.View layout={closes} style={[getSettingsCardStyle(colors), styles.card]}>
            <View style={styles.row}>
              <View style={styles.words}>
                <Text style={[styles.label, { color: colors.text }]}>Remember things about me</Text>
                <Text style={[styles.detail, { color: colors.textMuted }]}>
                  {on ? 'You see it under a reply when something is kept.' : notes.length > 0 ? 'Nothing new is kept, and these notes are not used.' : 'Nothing new is kept.'}
                </Text>
              </View>
              <Toggle
                testID="companion-memory-toggle"
                value={on}
                onValueChange={setRemembering}
                accessibilityLabel="Remember things about me"
                accessibilityState={{ checked: on }}
              />
            </View>
            <View style={[styles.row, { borderTopWidth: Stroke.hair, borderTopColor: colors.border }]}>
              <View style={styles.words}>
                <Text style={[styles.label, { color: colors.text }]}>Look at my Bible highlights and notes</Text>
                <Text style={[styles.detail, { color: colors.textMuted }]}>
                  {readsNotes ? 'Ask what you’ve marked in Psalms, or what you wrote about grace.' : `From this ${DEVICE_WORD}, ${name} can’t see what you’ve marked in your Bible or written in your notebook. What you mark in readings is still seen, and so is your journal unless it’s locked.`}
                </Text>
              </View>
              <Toggle
                testID="companion-reads-notes-toggle"
                value={readsNotes}
                onValueChange={setReadsNotes}
                accessibilityLabel="Look at my Bible highlights and notes"
                accessibilityState={{ checked: readsNotes }}
              />
            </View>
          </Animated.View>

          {notes.length === 0 ? (
            <Animated.View key="empty" entering={reducedMotion ? undefined : Arrive.soft()} layout={closes}>
              <EmptyState
                icon={HeartIcon}
                title={on ? 'Nothing yet' : 'Nothing kept'}
                message={on ? 'Talk about the people you love, or what you’re praying through. It’s kept here.' : undefined}
                style={styles.empty}
              >
                {on ? (
                  <Button
                    variant="soft"
                    label="Start a chat"
                    icon={<ChatCircleIcon />}
                    onPress={() => router.dismissTo('/(tabs)/(ask)')}
                    style={styles.start}
                  />
                ) : null}
              </EmptyState>
            </Animated.View>
          ) : (
            <>
              <Animated.View layout={closes} style={[getSettingsCardStyle(colors), styles.card]}>
                {[...notes].reverse().map((note, index) => {
                  const text = smartQuotes(note.text);
                  return (
                    <Animated.View
                      key={note.id}
                      entering={reducedMotion ? undefined : Arrive.soft(stagger(index))}
                      exiting={reducedMotion ? undefined : Leave.quick()}
                      layout={closes}
                      style={[styles.row, index > 0 && { borderTopWidth: Stroke.hair, borderTopColor: colors.border }]}
                    >
                      <View accessible style={styles.words}>
                        <Text style={[styles.note, { color: on ? colors.text : colors.textMuted }]}>{text}</Text>
                        <Text style={[styles.detail, { color: colors.textMuted }]}>{formatRelativeDate(new Date(note.at).toISOString())}</Text>
                      </View>
                      <CloseButton on="card" accessibilityLabel={`Forget: ${text}`} onPress={() => forget(note)} />
                    </Animated.View>
                  );
                })}
              </Animated.View>
              <Animated.View layout={closes} style={styles.all}>
                <Button variant="destructive" destructiveStyle="ghost" haptic={false} label="Forget everything" onPress={askToForgetAll} />
              </Animated.View>
            </>
          )}

          <Animated.View layout={closes} style={[getSettingsCardStyle(colors), styles.card, styles.told]}>
            <SettingsRow
              last
              icon={UserIcon}
              label="What you shared"
              detail={`${name} knows this too. Change it in Settings.`}
              onPress={() => {
                Touch.tap();
                // Pushing would open a second set of tabs.
                router.dismissTo({ pathname: '/(tabs)/(you)/settings', params: { section: 'readings' } });
              }}
            />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
      <Toast
        testID="companion-memory-forgotten"
        message={forgotten ? 'Forgotten' : null}
        offer={forgotten?.id}
        action={{
          label: 'Undo',
          accessibilityLabel: 'Undo, remember it again',
          onPress: () => {
            if (forgotten) restoreNote(forgotten);
            Touch.kept();
            setForgotten(null);
          },
        }}
        onHide={() => setForgotten(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: Page.gutter, paddingTop: Spacing['2'], paddingBottom: Spacing[24] },
  lead: { ...Type.read.text.subhead, marginBottom: Spacing['6'] },
  card: { overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing['3'], paddingVertical: Spacing['4'], paddingHorizontal: Spacing['4'] },
  words: { flex: 1, minWidth: 0 },
  label: { ...Type.line.text.subhead },
  note: { ...Type.read.text.subhead },
  detail: { ...Type.read.text.footnote, marginTop: Spacing['1'] },
  empty: { paddingTop: Spacing['8'] },
  start: { marginTop: Spacing['5'] },
  all: { alignSelf: 'center' },
  told: { marginTop: Spacing['8'] },
});
