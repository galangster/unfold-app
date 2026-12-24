/**
 * Carries out what a reader asks for in the chat, on this device. A request
 * becomes an ordinary turn: their words, the companion's answer, and a card
 * with what was done and the way back. It costs no daily message.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Linking } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { v4 as uuidv4 } from 'uuid';
import { useCreationGate } from '@/hooks/useCreationGate';
import { useStartNewSeries } from '@/hooks/useStartNewSeries';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { buildCompanionJournalBlock } from '@/lib/companion-journal';
import { signalCompanion } from '@/lib/companion-signal';
import { selectActiveMessages, useCompanionChatStore, type CompanionMessage } from '@/lib/companion-chat-store';
import { conversationCrisis, namesCrisis } from '@/lib/crisis-words';
import { logger } from '@/lib/logger';
import { useUnfoldStore } from '@/lib/store';
import { resolveCompanionDisplayName } from '@/lib/support-clarity';
import { hearCue } from './cue';
import { asksToUndo, hearAction, hearAnswer } from './intent';
import { companionAction } from './registry';
import type { ActionCall, ActionContext, ActionOutcome, CompanionActionRecord } from './types';

/** Long enough to see the companion take it in, too short to wait for. */
const LISTEN_MS = 420;
/** The answer is read before the page changes. */
const LEAVE_MS = 900;
/** A screen reader needs longer to say it. */
const LEAVE_AFTER_SPEECH_MS = 3200;
const HOLD_FORM_MS = 4200;
/** How far back "undo that" can reach. */
const RECENT_TURNS = 12;
/** These leave the chat they are asked in, so no turn is written there. */
const SILENT = new Set(['chat.new']);

const NEW_ACTION = 'action:';
const PHONE_SETTINGS = 'settings:';

const activeMessages = () => selectActiveMessages(useCompanionChatStore.getState());

/** The card that is still waiting, if the newest reply holds one. */
function waitingCard(messages: readonly CompanionMessage[]): CompanionMessage | undefined {
  const last = messages[messages.length - 1];
  return last?.role === 'companion' ? last : undefined;
}

export function useCompanionActions({ newChat, stopReply, openChatHistory, reducedMotion, screenReaderOn, isFocused, isReplying }: {
  newChat: () => void;
  stopReply: () => void;
  openChatHistory: () => void;
  reducedMotion: boolean;
  screenReaderOn: boolean;
  isFocused: boolean;
  /** A reply is coming in. */
  isReplying: boolean;
}) {
  const router = useRouter();
  const isPremium = usePremiumAccessPolicy() === 'granted';
  // Only what is asked for here can meet the gate. Talking never does.
  const { gate, showExclusiveOffer, dismissOffer, handleOfferVerifiedExit } = useCreationGate();
  const startNewSeries = useStartNewSeries(gate);
  const [workingId, setWorkingId] = useState<string | null>(null);
  /** Turns whose words are in the chat and whose answer is still to come. */
  const [answering, setAnswering] = useState(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const inFront = useRef(isFocused);
  inFront.current = isFocused;
  const replying = useRef(isReplying);
  replying.current = isReplying;
  const afterReply = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (isReplying) return;
    afterReply.current?.();
    afterReply.current = null;
  }, [isReplying]);
  // One at a time, in the order they were asked for.
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const working = useRef(new Set<string>());

  const later = useCallback((task: () => void, ms: number) => {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      task();
    }, ms);
    timers.current.add(timer);
  }, []);
  useEffect(() => {
    const waiting = timers.current;
    return () => {
      inFront.current = false;
      waiting.forEach(clearTimeout);
    };
  }, []);

  const latest = useRef({ gate, newChat, stopReply, openChatHistory, startNewSeries, isPremium });
  latest.current = { gate, newChat, stopReply, openChatHistory, startNewSeries, isPremium };

  const say = useCallback((outcome: ActionOutcome, call: ActionCall, messageId?: string) => {
    const { text, go, form, mood, reaction, ...card } = outcome;
    if (form || mood || reaction) signalCompanion({ form, mood, reaction, holdMs: HOLD_FORM_MS });
    if (!text) return;
    const action: CompanionActionRecord = { ...card, id: call.id, ...(call.args ? { args: call.args } : {}) };
    const store = useCompanionChatStore.getState();
    if (messageId) store.updateMessage(messageId, { content: text, action });
    else {
      store.addMessage({ id: uuidv4(), role: 'companion', content: text, timestamp: Date.now(), status: 'complete', suggestions: [], action });
    }
    AccessibilityInfo.announceForAccessibility([text, card.detail].filter(Boolean).join(' '));
  }, []);

  const go = useCallback((href: { pathname: string; params?: Record<string, string> }) => {
    router.navigate(href as Href);
  }, [router]);

  const perform = useCallback(async (call: ActionCall, conversationId: string | null, tappedId?: string): Promise<ActionOutcome | null> => {
    const definition = companionAction(call.id);
    // Waited its turn, and they have left the chat they asked in.
    if (!definition || useCompanionChatStore.getState().activeConversationId !== conversationId) return null;
    const tapped = tappedId ? activeMessages().find(({ id }) => id === tappedId) : undefined;
    // A card under a reply of its own goes, and the reply keeps its words. What was done is said after it.
    const messageId = tapped?.action?.follows ? undefined : tappedId;
    const answer = (outcome: ActionOutcome) => {
      // A reader who moved to another chat gets no words there. What was done stays done.
      if (useCompanionChatStore.getState().activeConversationId !== conversationId) return;
      if (tapped?.action?.follows) useCompanionChatStore.getState().updateMessage(tapped.id, { action: undefined });
      say(outcome, call, messageId);
    };
    if (tappedId) setWorkingId(tappedId);
    const isCurrent = () => inFront.current && useCompanionChatStore.getState().activeConversationId === conversationId;
    const context: ActionContext = {
      now: new Date(),
      isPremium: latest.current.isPremium,
      gate: latest.current.gate,
      startNewSeries: latest.current.startNewSeries,
      stopReply: latest.current.stopReply,
      newChat: latest.current.newChat,
      openChatHistory: latest.current.openChatHistory,
      isCurrent,
    };
    try {
      const outcome = await definition.run(call.args ?? {}, context);
      answer(outcome);
      const href = outcome.open?.href;
      if (outcome.go && href) later(() => { if (isCurrent()) go(href); }, screenReaderOn ? LEAVE_AFTER_SPEECH_MS : LEAVE_MS);
      return outcome;
    } catch (error) {
      logger.warn('[companion-actions] failed', call.id, error instanceof Error ? error.message : error);
      answer({ state: 'failed', text: 'That didn’t work. Try again in a moment.', title: definition.title, options: [{ label: 'Try again', call }] });
      return null;
    } finally {
      setWorkingId(null);
    }
  }, [go, later, say, screenReaderOn]);

  const run = useCallback((call: ActionCall, messageId?: string): Promise<ActionOutcome | null> => {
    // A second tap on the same card, not a second wish.
    if (messageId && working.current.has(messageId)) return Promise.resolve(null);
    if (messageId) working.current.add(messageId);
    const { activeConversationId } = useCompanionChatStore.getState();
    const result = line.current.then(() => perform(call, activeConversationId, messageId)).finally(() => {
      if (messageId) working.current.delete(messageId);
    });
    line.current = result;
    return result;
  }, [perform]);

  /** Writes the reader's words, lets the companion take them in, and answers. */
  const turn = useCallback((text: string, answer: () => unknown) => {
    const store = useCompanionChatStore.getState();
    if (!store.conversations.some(({ id }) => id === store.activeConversationId)) store.startNewConversation();
    useCompanionChatStore.getState().addMessage({ id: uuidv4(), role: 'user', content: text, timestamp: Date.now(), status: 'sent' });
    signalCompanion({ reaction: 'nod' });
    setAnswering((count) => count + 1);
    const { activeConversationId: asked } = useCompanionChatStore.getState();
    later(async () => {
      // Asked in a chat they have left since. It is not done to the one they are in.
      if (useCompanionChatStore.getState().activeConversationId === asked) await answer();
      setAnswering((count) => count - 1);
    }, reducedMotion ? 0 : LISTEN_MS);
  }, [later, reducedMotion]);

  const settle = useCallback((message: CompanionMessage | undefined, state: CompanionActionRecord['state'] = 'dismissed') => {
    if (message?.action) useCompanionChatStore.getState().updateMessage(message.id, { action: { ...message.action, state } });
  }, []);

  const keep = useCallback((messageId: string) => {
    settle(activeMessages().find(({ id }) => id === messageId));
    signalCompanion({ reaction: 'nod' });
    AccessibilityInfo.announceForAccessibility('All right.');
  }, [settle]);

  const undo = useCallback((messageId: string) => {
    const action = activeMessages().find(({ id }) => id === messageId)?.action;
    const definition = action?.undo && companionAction(action.undo.id);
    if (!action?.undo || !definition) return;
    const undoCall = action.undo;
    void run(undoCall, messageId).then((outcome) => {
      if (outcome?.state !== 'done') return;
      const after = activeMessages().find(({ id }) => id === messageId);
      // The way back worked, so the card says that and offers nothing more.
      if (after?.action?.state === 'done') {
        useCompanionChatStore.getState().updateMessage(messageId, {
          action: { id: action.id, title: action.title, detail: after.action.detail, state: 'undone', open: after.action.open },
        });
      }
    });
  }, [run]);

  /** Undo asked for in words. The old card says so only once it is true. */
  const takeBack = useCallback((message: CompanionMessage, call: ActionCall) =>
    run(call).then((outcome) => { if (outcome?.state === 'done') settle(message, 'undone'); }), [run, settle]);

  const choose = useCallback((messageId: string, index: number) => {
    const action = activeMessages().find(({ id }) => id === messageId)?.action;
    const call = action?.options?.[index]?.call;
    if (!call) return;
    if (!action.follows || !replying.current) {
      void run(call, messageId);
      return;
    }
    // This one answers below everything else, so a reply that is coming in finishes first.
    const { activeConversationId: asked } = useCompanionChatStore.getState();
    setWorkingId(messageId);
    afterReply.current = () => {
      if (useCompanionChatStore.getState().activeConversationId === asked) void run(call, messageId);
      else setWorkingId(null);
    };
  }, [run]);

  const open = useCallback((messageId: string) => {
    const href = activeMessages().find(({ id }) => id === messageId)?.action?.open?.href;
    if (!href) return;
    if (href.pathname === PHONE_SETTINGS) void Linking.openSettings();
    else if (href.pathname.startsWith(NEW_ACTION)) void run({ id: href.pathname.slice(NEW_ACTION.length) });
    else go(href);
  }, [go, run]);

  /** Starts an action from the list, as if the reader had asked for it. */
  const start = useCallback((id: string) => {
    const definition = companionAction(id);
    if (!definition) return;
    if (SILENT.has(id)) void run({ id });
    else turn(definition.title, () => run({ id }));
  }, [run, turn]);

  /** True when the words were a request, and are being answered here. */
  const take = useCallback((text: string): boolean => {
    const messages = activeMessages();
    // Words that name a crisis always go to the companion's own reply.
    if (namesCrisis(conversationCrisis([...messages, { role: 'user', content: text }]))) return false;
    const waiting = waitingCard(messages);
    const { user, companionName } = useUnfoldStore.getState();
    const name = resolveCompanionDisplayName(user?.companionName, companionName);
    const heard = hearAction(text, name);
    const answer = hearAnswer(text, waiting?.action);

    if (waiting?.action && answer) {
      const card = waiting.action;
      if (answer.kind === 'undo') {
        turn(text, () => takeBack(waiting, card.undo!));
        return true;
      }
      if (answer.kind === 'keep') {
        turn(text, () => {
          settle(waiting);
          say({ state: 'dismissed', text: 'All right. Nothing changed.', title: card.title }, { id: card.id });
        });
        return true;
      }
      if (answer.kind === 'choose') {
        const { call } = card.options![answer.option];
        turn(text, () => {
          settle(waiting);
          return run(call);
        });
        return true;
      }
      // It asked for words. A new request or a question back is not the answer.
      if (!heard && !text.trim().endsWith('?')) {
        turn(text, () => {
          settle(waiting);
          const direct = card.options?.[0]?.call;
          const next = direct ?? { id: card.id, args: card.args };
          return run({ id: next.id, args: { ...next.args, [card.ask!]: text.trim() } });
        });
        return true;
      }
    }

    // Said later in the talk, "undo that" means the last thing that was done.
    if (asksToUndo(text)) {
      const done = messages.slice(-RECENT_TURNS).reverse().find(({ action }) => action?.state === 'done' && action.undo);
      if (done?.action?.undo) {
        const call = done.action.undo;
        turn(text, () => takeBack(done, call));
        return true;
      }
    }

    if (!heard) {
      if (waiting?.action?.state === 'asking') settle(waiting);
      return false;
    }
    const definition = companionAction(heard.id);
    if (!definition) return false;
    if (SILENT.has(heard.id)) {
      void run(heard);
      return true;
    }
    const call: ActionCall = { id: heard.id, ...(heard.args ? { args: heard.args } : {}) };
    turn(text, () => {
      if (waiting?.action && (waiting.action.state === 'offered' || waiting.action.state === 'asking')) settle(waiting);
      if (!heard.offer) return run(call);
      return say({
        state: 'offered', text: 'I can do that right here.', title: definition.title, options: [{ label: 'Do it', call }], keep: 'Not now', mood: 'joyful',
      }, call);
    });
    return true;
  }, [run, say, settle, takeBack, turn]);

  /** Puts a reply in today's journal, and says so. */
  const keepReply = useCallback((text: string) => {
    turn('Keep that in my journal', () => run({ id: 'journal.add', args: { text: buildCompanionJournalBlock({ question: '', reply: text }) } }));
  }, [run, turn]);

  /** After a reply: leaves an action under it when the reader's words made room for one. */
  const follow = useCallback((text: string) => {
    const messages = activeMessages();
    const last = messages[messages.length - 1];
    if (last?.role !== 'companion' || last.status !== 'complete' || last.action) return;
    // They may have opened another chat while the reply came in. The card belongs under the answer to these words.
    const asked = messages[messages.length - 2];
    if (asked?.role !== 'user' || asked.content !== text) return;
    if (namesCrisis(conversationCrisis(messages))) return;
    const cue = hearCue(text);
    if (!cue) return;
    useCompanionChatStore.getState().updateMessage(last.id, {
      action: { id: cue.call.id, follows: true, state: 'offered', title: cue.title, detail: cue.detail, options: [{ label: cue.label, call: cue.call }], keep: 'Not now' },
    });
    AccessibilityInfo.announceForAccessibility(`${cue.label}?`);
  }, []);

  const offer = useMemo(
    () => ({ visible: showExclusiveOffer, dismissOffer, handleOfferVerifiedExit }),
    [showExclusiveOffer, dismissOffer, handleOfferVerifiedExit],
  );

  return useMemo(
    () => ({ take, follow, start, keepReply, choose, keep, undo, open, workingId, isAnswering: answering > 0, offer }),
    [take, follow, start, keepReply, choose, keep, undo, open, workingId, answering, offer],
  );
}

export type CompanionActionsApi = ReturnType<typeof useCompanionActions>;
