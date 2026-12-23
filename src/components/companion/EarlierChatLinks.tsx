/**
 * Names the earlier chats a reply looked at, and opens them. A private thing
 * said weeks ago should never come back with no sign of where it came from.
 * A chat the reader has deleted is not named.
 */
import { StyleSheet, View } from 'react-native';
import { ClockCounterClockwiseIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { IconSize, Spacing, IconWeight, Size } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useCompanionChatStore } from '@/lib/companion-chat-store';
import { earlierChatLabel, type EarlierChat } from '@/lib/companion-earlier-chats';
import { useTheme } from '@/lib/theme';

interface EarlierChatLinksProps {
  chats: EarlierChat[];
  onOpen: (chat: EarlierChat) => void;
}

export function EarlierChatLinks({ chats, onOpen }: EarlierChatLinksProps) {
  const { colors } = useTheme();
  // A string, so the row re-renders only when one of these chats comes or goes.
  const present = useCompanionChatStore((state) =>
    chats
      .filter((chat) => state.conversations.some((conversation) => conversation.id === chat.conversationId))
      .map((chat) => chat.conversationId)
      .join('\n'),
  ).split('\n');
  const shown = chats.filter((chat) => present.includes(chat.conversationId));
  if (shown.length === 0) return null;

  return (
    <View testID="companion-earlier-chats" style={styles.links}>
      {shown.map((chat) => (
        <PressScale
          key={chat.conversationId}
          onPress={() => onOpen(chat)}
          accessibilityRole="button"
          accessibilityHint="Opens that chat"
          style={styles.link}
        >
          <ClockCounterClockwiseIcon size={IconSize.sm} color={colors.textMuted} weight={IconWeight.firm} />
          <Text style={[styles.label, { color: colors.textMuted }]}>{earlierChatLabel(chat.at, Date.now())}</Text>
        </PressScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  links: { marginTop: Spacing['2'] },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing['2'],
    minHeight: Size.touch,
  },
  label: { ...Typography.cardMeta, flexShrink: 1, textDecorationLine: 'underline' },
});
