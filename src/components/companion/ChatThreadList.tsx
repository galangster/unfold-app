import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ChatThread, type ThreadTouch } from '@/components/light/ChatThread';
import { alpha } from '@/components/ui/utils/alpha';
import { Spacing } from '@/constants/spacing';
import { TextCap } from '@/constants/typography';
import { planChatThread, threadPiecesNear, type ThreadItem, type ThreadRow } from '@/lib/chat-thread';
import { useTheme } from '@/lib/theme';
import { MessageListFade } from './MessageListFade';

/** Without it a FlatList wraps renderItem anew on every render and draws all rows again. React Native's types leave it out. */
const KEEP_ROWS = { strictMode: true };

/** The chats on their thread of light. What scrolling changes is kept here, so the rows are not worked out again on the way. */
export function ChatThreadList({ items, currentId, lit, glides, touch, renderRow, empty, footer }: {
  items: readonly ThreadItem[];
  currentId: string | null;
  /** The thread is drawn. False while the list is out of sight. */
  lit: boolean;
  /** Goes up each time rows glide to new places. */
  glides: number;
  touch: ThreadTouch;
  renderRow: (item: ThreadItem, place: ThreadRow) => ReactElement;
  /** In place of the rows when there are none. */
  empty: ReactElement;
  footer: ReactElement | null;
}) {
  const { colors } = useTheme();
  const { width: windowWidth, height: windowHeight, fontScale } = useWindowDimensions();
  const [page, setPage] = useState({ width: windowWidth, room: windowHeight });
  const plan = useMemo(
    () => planChatThread(items, page.width, Math.min(fontScale, TextCap.app)),
    [fontScale, items, page.width],
  );
  const at = useRef(0);
  const [near, setNear] = useState(() => threadPiecesNear(0, page.room, plan.height));
  const showNear = useCallback(() => {
    const next = threadPiecesNear(at.current, page.room, plan.height);
    setNear((now) => (now[0] === next[0] && now[1] === next[1] ? now : next));
  }, [page.room, plan.height]);
  useEffect(showNear, [showNear]);
  const renderItem = useCallback(
    ({ item, index }: { item: ThreadItem; index: number }) => renderRow(item, plan.rows[index]),
    [plan, renderRow],
  );

  return (
    <View
      style={styles.fill}
      onLayout={({ nativeEvent: { layout } }) => {
        const width = Math.round(layout.width);
        const room = Math.round(layout.height);
        setPage((now) => (now.width === width && now.room === room ? now : { width, room }));
      }}
    >
      <FlatList
        testID="chat-thread"
        {...KEEP_ROWS}
        data={items}
        extraData={plan}
        renderItem={renderItem}
        keyExtractor={(item) => (item.type === 'new' ? 'new' : item.type === 'header' ? `h-${item.label}` : `c-${item.conversation.id}`)}
        getItemLayout={(_, index) => ({ index, offset: plan.rows[index]?.top ?? plan.height, length: plan.rows[index]?.height ?? 0 })}
        // No height of its own, so the first row still starts at the top. The rows lie over it.
        ListHeaderComponent={<View style={styles.thread}>{lit ? <ChatThread plan={plan} currentId={currentId} near={near} glides={glides} touch={touch} /> : null}</View>}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        contentContainerStyle={styles.content}
        // Android would leave out the thread once its place at the top is scrolled away.
        removeClippedSubviews={false}
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => {
          at.current = nativeEvent.contentOffset.y;
          showNear();
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none"
      />
      <MessageListFade edge="top" />
      <LinearGradient pointerEvents="none" colors={[alpha(colors.background, 0), colors.background]} style={styles.foot} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  thread: { height: 0 },
  content: { flexGrow: 1, paddingBottom: Spacing['6'] },
  foot: { position: 'absolute', bottom: 0, left: 0, right: 0, height: Spacing['6'] },
});
