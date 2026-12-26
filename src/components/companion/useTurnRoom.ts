/**
 * Puts a message the reader sends at the top of the page and keeps room below
 * it for the reply. See `companion-turn-room.ts` for the measures.
 *
 * The room follows the keyboard in the same step as the page does, on the
 * keyboard's own curve, so the words under the header stay where they are.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Keyboard, Platform, useWindowDimensions, type KeyboardEvent, type LayoutChangeEvent } from 'react-native';
import type { CompanionMessage } from '@/lib/companion-chat-store';
import { roomForReply } from '@/lib/companion-turn-room';

interface Options {
  messages: readonly CompanionMessage[];
  conversationId: string | null;
  /** What the page already keeps clear at its foot, which the keyboard covers first. It grows while a reading is heard. */
  foot: number;
  /** The field grows while the reader writes. The room waits until they send. */
  writing: boolean;
}

/** When and where the reader last said something on this page. */
interface Said {
  conversationId: string | null;
  since: number;
  /** The first message of an empty chat gives that chat its id. */
  inEmptyChat: boolean;
}

export function useTurnRoom({ messages, conversationId, foot, writing }: Options) {
  // A chat opened from the history, or come back to, stays at its end. Only
  // what is said here moves up, never what arrives from another device.
  const [said, setSaid] = useState<Said | null>(null);
  const sentAt = said ? messages.findIndex(({ role, timestamp }) => role === 'user' && timestamp >= said.since) : -1;
  if (said && said.conversationId !== conversationId) {
    const isItsFirst = said.inEmptyChat && (messages.length === 0 || sentAt === 0);
    setSaid(isItsFirst ? { ...said, conversationId, inEmptyChat: messages.length === 0 } : null);
  }
  const markSaid = useCallback((since: number) => {
    setSaid({ conversationId, since, inEmptyChat: messages.length === 0 });
  }, [conversationId, messages.length]);

  const sent = sentAt >= 0 ? messages[sentAt] : null;
  const turn = sent ? messages.slice(sentAt) : [];
  const reply = turn.length > 1 ? turn[turn.length - 1] : null;

  const { width, height: windowHeight } = useWindowDimensions();
  // Measured with the foot, so when the foot changes the room follows in the same step, also while the reader writes.
  const [page, setPage] = useState({ height: 0, width: 0, windowHeight: 0 });
  const [keyboard, setKeyboard] = useState(0);
  const keyboardRef = useRef(0);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const cover = (height: number) => {
      keyboardRef.current = Math.max(0, height);
      setKeyboard(keyboardRef.current);
    };
    // The same two events as KeyboardAvoidingView, so a floating keyboard, which moves no page, takes no room.
    // With "Prefer Cross-Fade Transitions" iOS reports a keyboard at 0 that isn't there.
    const show = Keyboard.addListener('keyboardWillShow', ({ endCoordinates: { screenY } }: KeyboardEvent) => {
      cover(screenY === 0 ? 0 : windowHeight - foot - screenY);
    });
    const hide = Keyboard.addListener('keyboardWillHide', () => cover(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [foot, windowHeight]);

  // Android resizes the page for its keyboard, which looks no different here from a field that grew.
  const waits = writing && Platform.OS === 'ios';
  const onPageLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    const height = layout.height + keyboardRef.current + foot;
    setPage((now) => {
      const turned = now.width !== width || now.windowHeight !== windowHeight;
      if (!turned && (waits || Math.abs(now.height - height) < 1)) return now;
      return { height, width, windowHeight };
    });
  };

  const [heights, setHeights] = useState<Readonly<Record<string, number>>>({});
  const turnIdsRef = useRef<ReadonlySet<string>>(new Set());
  useLayoutEffect(() => {
    turnIdsRef.current = new Set(turn.map(({ id }) => id));
  });
  const onRowHeight = useCallback((id: string, height: number) => {
    if (!turnIdsRef.current.has(id)) return;
    setHeights((now) => {
      if (now[id] === height) return now;
      const kept = Object.entries(now).filter(([known]) => turnIdsRef.current.has(known));
      return { ...Object.fromEntries(kept), [id]: height };
    });
  }, []);

  const heightOf = ({ id }: CompanionMessage) => heights[id] ?? 0;
  const replyHeight = reply ? heightOf(reply) : 0;
  const room = sent
    ? roomForReply({
      page: page.height - foot,
      keyboard,
      // Until something answers, the message has the page to itself.
      message: reply ? heightOf(sent) : 0,
      between: turn.slice(1, -1).reduce((sum, row) => sum + heightOf(row), 0),
    })
    : 0;

  return {
    /** The reader said something here at this time. */
    markSaid,
    /** The message at the top of the page, if one was sent here. */
    sentId: sent?.id ?? null,
    /** The least height of the newest row. */
    room,
    /** The message and what answers it have their heights, so only the page itself can still change the room. */
    isLaidOut: sent !== null && heightOf(sent) > 0 && replyHeight > 0,
    /** How far the newest row goes past its room. */
    overflow: Math.max(0, replyHeight - room),
    onPageLayout,
    onRowHeight,
  };
}
