import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import * as Application from 'expo-application';
import { randomUUID } from 'expo-crypto';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AnnouncementPreview } from '@/components/announce/AnnouncementPreview';
import { SentAnnouncements } from '@/components/announce/SentAnnouncements';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SegmentTabs } from '@/components/ui/SegmentTabs';
import { Gap, Page, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { PAGE_FRAME } from '@/lib/adaptive-layout';
import {
  ANNOUNCEMENT_LIMITS,
  AnnouncementError,
  loadAnnouncements,
  sendAnnouncement,
  stopAnnouncement,
  tryAnnouncement,
  type AnnouncementDesk,
  type AnnouncementKind,
  type AnnouncementText,
  type SentAnnouncement,
} from '@/lib/announcements';
import { useAmbientPlayerScrollPadding } from '@/lib/ambient-sound-chrome';
import { isOlderVersion } from '@/lib/app-version';
import { showDialog } from '@/lib/dialog';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';

const TABS = [{ id: 'app_update', label: 'New version' }, { id: 'news', label: 'News' }] as const;

/** Versions before this page opened Unfold on a tap, so the words themselves say where to update. */
const DRAFTS: Record<AnnouncementKind, AnnouncementText> = {
  app_update: {
    title: 'The new Unfold is here',
    body: 'It’s our biggest update yet: 32 new ways to study the Bible, and a fresh look throughout. Update Unfold in the App Store.',
  },
  news: { title: '', body: '' },
};

const phones = (count: number) => `${count} ${count === 1 ? 'phone' : 'phones'}`;

/** Why this can't be sent now, or null when it can. The server checks all of it again. */
export function findBlocker(kind: AnnouncementKind, desk: AnnouncementDesk, appVersion: string | null): string | null {
  if (kind === 'app_update') {
    const { storeVersion } = desk;
    if (!storeVersion) return 'The App Store didn’t say which version it has. Try again soon.';
    if (!appVersion || isOlderVersion(storeVersion, appVersion)) {
      return `Version ${appVersion ?? 'on this phone'} isn’t in the App Store yet. It still has ${storeVersion}.`;
    }
  }
  // Phones that were told already, or have a notice waiting, are not counted.
  if (desk.audience[kind] === 0) {
    return kind === 'news' ? 'No reader has turned on News from Unfold yet.' : 'Every phone we can reach has this version, or has been told about it.';
  }
  return null;
}

/** The owner writes a notification here, tries it on this phone, and sends it. */
export default function AnnounceScreen() {
  const goBack = useGuardedBack();
  const { colors } = useTheme();
  const paddingBottom = useAmbientPlayerScrollPadding(Spacing['24']);
  const appVersion = Application.nativeApplicationVersion;
  const [kind, setKind] = useState<AnnouncementKind>('app_update');
  const [drafts, setDrafts] = useState(DRAFTS);
  const [desk, setDesk] = useState<AnnouncementDesk | null>(null);
  const [busy, setBusy] = useState<'load' | 'test' | 'send' | null>('load');
  const [stopping, setStopping] = useState<string | null>(null);
  const [answer, setAnswer] = useState<{ words: string; failed: boolean } | null>(null);
  // One id until the server has answered for it, so pressing Send again after a
  // lost answer can't send twice.
  const ids = useRef<Partial<Record<AnnouncementKind, string>>>({});
  /** From the question until it is answered and the answer carried out. */
  const asking = useRef(false);

  const say = useCallback((words: string, failed = false) => {
    setAnswer({ words, failed });
    AccessibilityInfo.announceForAccessibility(words);
    if (failed) Touch.error();
    else Touch.success();
  }, []);

  const load = useCallback(async () => {
    setBusy('load');
    setAnswer(null);
    try {
      const now = await loadAnnouncements();
      setDesk(now);
      return now;
    } catch (error) {
      say((error as AnnouncementError).message, true);
    } finally {
      setBusy(null);
    }
  }, [say]);

  useEffect(() => { void load(); }, [load]);

  // What it finds appears away from the button, so VoiceOver is told.
  const checkAgain = async () => {
    const now = await load();
    if (now) AccessibilityInfo.announceForAccessibility(findBlocker(kind, now, appVersion) ?? `Ready. Reaches ${phones(now.audience[kind])}.`);
  };

  const draft = drafts[kind];
  const text = { title: draft.title.trim(), body: draft.body.trim() };
  const written = Boolean(text.title && text.body);
  const blocker = desk && findBlocker(kind, desk, appVersion);
  const reach = desk?.audience[kind] ?? 0;

  const write = (part: Partial<AnnouncementText>) => {
    setAnswer(null);
    setDrafts((all) => ({ ...all, [kind]: { ...all[kind], ...part } }));
  };

  const tryHere = async () => {
    setBusy('test');
    try {
      await tryAnnouncement(kind, text);
      say('Sent to this phone.');
    } catch (error) {
      say((error as AnnouncementError).message, true);
    } finally {
      setBusy(null);
    }
  };

  const send = async () => {
    setBusy('send');
    const id = ids.current[kind] ??= randomUUID();
    let failure: AnnouncementError | null = null;
    let recipients = 0;
    try {
      ({ recipients } = await sendAnnouncement({ id, kind, ...text, storeVersion: desk?.storeVersion ?? null, appVersion }));
    } catch (error) {
      failure = error as AnnouncementError;
    }
    const now = await loadAnnouncements().catch(() => null);
    if (now) setDesk(now);
    // The answer can be lost though it went out. The list tells.
    const out = now?.announcements.find((item) => item.id === id);
    if (failure?.code !== 'ALREADY_SENT' && (!failure || out)) say(`On its way to ${phones(out?.recipients ?? recipients)}.`);
    else say(failure!.message, true);
    if (!failure || out || failure.code === 'ALREADY_SENT') delete ids.current[kind];
    setBusy(null);
  };

  const confirmSend = () => {
    // A double tap must not ask twice: a second yes could send news again.
    if (asking.current) return;
    asking.current = true;
    Touch.warning();
    showDialog(`Send to ${phones(reach)}?`, `“${text.title}”\n\nWhere it is night now, it arrives at 9 in the morning. You can stop what hasn’t left yet.`, [
      { text: 'Cancel', style: 'cancel', onPress: () => { asking.current = false; } },
      { text: 'Send', onPress: () => { void send().finally(() => { asking.current = false; }); } },
    ]);
  };

  const stop = async (announcement: SentAnnouncement) => {
    setStopping(announcement.id);
    try {
      const { heldBack } = await stopAnnouncement(announcement.id);
      // An update notice skips phones that had one for the version. News goes to everyone again.
      const again = announcement.kind === 'news' && heldBack < announcement.recipients;
      say(`Stopped. ${phones(heldBack)} won’t get it.${again ? ' If you send a corrected one, readers who got this one get both.' : ''}`);
    } catch (error) {
      say((error as AnnouncementError).message, true);
    }
    await loadAnnouncements().then(setDesk, () => undefined);
    setStopping(null);
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <SafeAreaView style={styles.fill} edges={['top', 'left', 'right']}>
        <ScreenHeader title="Send a notification" onBack={goBack} />
        <KeyboardAwareScrollView bottomOffset={Spacing['24']} keyboardShouldPersistTaps="handled" contentContainerStyle={[PAGE_FRAME, styles.page, { paddingBottom }]}>
          <SegmentTabs
            tabs={TABS}
            value={kind}
            inset={false}
            onChange={(next) => {
              setAnswer(null);
              setKind(next);
            }}
          />
          <Text style={[styles.note, { color: colors.textMuted }]}>
            {kind === 'app_update'
              ? 'Goes to phones that don’t have the new version. On older ones a tap only opens Unfold, so say in the message where to update.'
              : 'For readers who turned on News from Unfold in Settings.'}
          </Text>

          <AnnouncementPreview {...text} />

          <View style={styles.fields}>
            <Input
              label="Title"
              value={draft.title}
              onChangeText={(title) => write({ title })}
              maxLength={ANNOUNCEMENT_LIMITS.title}
              showCount
              editable={busy !== 'send'}
              accessibilityLabel="Title"
            />
            <Input
              label="Message"
              value={draft.body}
              onChangeText={(body) => write({ body })}
              maxLength={ANNOUNCEMENT_LIMITS.body}
              showCount
              multiline
              editable={busy !== 'send'}
              accessibilityLabel="Message"
            />
          </View>

          <View style={styles.actions}>
            {desk ? (
              <Text testID="announce-reach" style={[styles.note, { color: colors.text }]}>
                {blocker ?? `Reaches ${phones(reach)}, each between 9 in the morning and 8 in the evening where it is.`}
              </Text>
            ) : null}
            {answer ? (
              <Text testID="announce-answer" style={[styles.note, { color: answer.failed ? colors.error : colors.text }]}>{answer.words}</Text>
            ) : null}
            <Button
              variant="secondary"
              size="lg"
              label="Try it on this phone"
              loading={busy === 'test'}
              disabled={!written || busy !== null}
              onPress={() => { void tryHere(); }}
            />
            {desk && !blocker ? (
              <Button
                size="hero"
                label={`Send to ${phones(reach)}`}
                loading={busy === 'send'}
                disabled={!written || busy !== null}
                haptic={false}
                onPress={confirmSend}
              />
            ) : (
              <Button variant="secondary" size="lg" label="Check again" loading={busy === 'load' || busy === 'send'} disabled={busy !== null} onPress={() => { void checkAgain(); }} />
            )}
          </View>

          <SentAnnouncements announcements={desk?.announcements ?? []} stopping={stopping} onStop={(item) => { void stop(item); }} />
        </KeyboardAwareScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { gap: Spacing['6'], paddingHorizontal: Page.gutter, paddingTop: Spacing['2'] },
  note: { ...Type.block.text.subhead },
  fields: { gap: Spacing['4'] },
  actions: { gap: Gap.inside },
});
