import { Image, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Corner } from '@/constants/radius';
import { Size, Spacing, Stroke } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import type { AnnouncementText } from '@/lib/announcements';
import { useTheme } from '@/lib/theme';

/** The notification as a phone shows it before it is opened: the icon, one bold line, up to four of text. */
export function AnnouncementPreview({ title, body }: AnnouncementText) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`Preview. ${title || 'Title'}. ${body || 'Message'}`}
      style={[styles.banner, { backgroundColor: colors.backgroundElevated, borderColor: colors.border }]}
    >
      <Image source={require('../../../assets/images/icon.png')} style={styles.icon} />
      <View style={styles.words}>
        <View style={styles.top}>
          <Text numberOfLines={1} style={[styles.title, { color: title ? colors.text : colors.textMuted }]}>{title || 'Title'}</Text>
          <Text style={[styles.time, { color: colors.textMuted }]}>now</Text>
        </View>
        <Text numberOfLines={4} style={[styles.body, { color: body ? colors.text : colors.textMuted }]}>{body || 'Message'}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing['3'],
    padding: Spacing['3.5'],
    borderRadius: Corner.cardLead,
    borderWidth: Stroke.line,
  },
  icon: { width: Size.medium, height: Size.medium, borderRadius: Corner.wellSmall },
  words: { flex: 1, minWidth: 0 },
  top: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing['2'] },
  title: { ...Type.line.strong.subhead, flex: 1 },
  time: { ...Type.line.text.footnote },
  body: { ...Type.block.text.subhead },
});
