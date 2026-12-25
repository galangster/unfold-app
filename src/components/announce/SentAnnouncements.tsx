import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { SettingsSectionHeader, getSettingsCardStyle } from '@/components/settings/SettingsSectionHeader';
import { Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import type { SentAnnouncement } from '@/lib/announcements';
import { formatRelativeDate } from '@/lib/format-relative-date';
import { useTheme } from '@/lib/theme';

/** "Today. Sent to 80 of 214, 134 still waiting". */
export function describeProgress({ createdAt, stoppedAt, recipients, sent, waiting, failed }: SentAnnouncement): string {
  const when = formatRelativeDate(createdAt);
  if (stoppedAt) return `${when}. Stopped after ${sent}`;
  if (waiting > 0) return `${when}. Sent to ${sent} of ${recipients}, ${waiting} still waiting`;
  return `${when}. Sent to ${sent}${failed > 0 ? `, ${failed} didn’t go through` : ''}`;
}

/** What went out before, newest first. What has not left yet can be stopped. */
export function SentAnnouncements({ announcements, stopping, onStop }: {
  announcements: SentAnnouncement[];
  /** The one being stopped now. */
  stopping: string | null;
  onStop: (announcement: SentAnnouncement) => void;
}) {
  const { colors } = useTheme();
  if (!announcements.length) return null;
  return (
    <View>
      <SettingsSectionHeader label="Sent" />
      <View style={getSettingsCardStyle(colors)}>
        {announcements.map((item, index) => (
          <View key={item.id} style={[styles.row, index > 0 && styles.divided, { borderTopColor: colors.border }]}>
            <View style={styles.words}>
              <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text>
              <Text style={[styles.detail, { color: colors.textMuted }]}>{describeProgress(item)}</Text>
            </View>
            {item.waiting > 0 && !item.stoppedAt ? (
              <Button
                variant="destructive"
                destructiveStyle="outline"
                size="sm"
                label="Stop"
                accessibilityLabel={`Stop sending ${item.title}`}
                loading={stopping === item.id}
                disabled={stopping !== null}
                onPress={() => onStop(item)}
              />
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing['3'], padding: Spacing['4'] },
  divided: { borderTopWidth: Stroke.line },
  words: { flex: 1, minWidth: 0 },
  title: { ...Type.block.text.subhead },
  detail: { ...Type.block.text.footnote, marginTop: Spacing['0.5'] },
});
