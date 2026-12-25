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
import { savedHref } from '@/lib/saved-link';
import { useUnfoldStore } from '@/lib/store';
import { resolveCompanionDisplayName } from '@/lib/support-clarity';
import type { AskedAction, AskedByReply } from './asked';
import { hearCue } from './cue';
import { asksToUndo, hearAction, hearAnswer } from './intent';
import { ASKABLE_ACTION_IDS, companionAction, MEMBER_ACTION_IDS } from './registry';
import type { ActionCall, ActionContext, ActionOutcome, CompanionActionRecord } from './types';

export { ASKABLE_ACTION_IDS };

/** Long enough to see the companion take it in, too short to wait for. */
const LISTEN_MS = 420;
/** The answer is read before the page changes. */
const LEAVE_MS = 900;
/** A reply of its own is longer to read than an action's few words. */
const LEAVE_AFTER_REPLY_MS = 1800;
/** A screen reader needs longer to say it. */
const LEAVE_AFTER_SPEECH_MS = 3200;
const HOLD_FORM_MS = 4200;
/** How far back "undo that" can reach. */
const RECENT_TURNS = 12;
/** These leave the chat they are asked in, so no turn is written there. */
const SILENT = new Set(['chat.new']);
/** A new try at a reply puts these in new words, and must not save or forget them again. */
const NOT_TWICE = new Set(['journal.add', 'prayer.add', 'note.add', 'folder.add', 'memory.keep', 'memory.forget']);
/** Of a card's detail, what is read out. The card itself holds the rest. */
const SPOKEN_CHARS = 120;

const NEW_ACTION = 'action:';
const PHONE_SETTINGS = 'settings:';
const ERASE_PAGE = { pathname: '/(tabs)/(you)/settings', params: { section: 'data' } };

const activeMessages = () => selectActiveMessages(useCompanionChatStore.getState());

/** The reply that led to an action, and whether its card goes under it. */
interface FromReply {
  replyId: string;
  attach: boolean;
  /** It takes back what the card under the reply says. */
  undoes?: boolean;
}

/** The card of an action, as it is kept with a message. */
function cardOf({ text: _text, go: _go, form: _form, mood: _mood, reaction: _reaction, wordsMatter: _wordsMatter, ...card }: ActionOutcome, call: ActionCall): CompanionActionRecord {
  return { ...card, id: call.id, ...(call.args ? { args: call.args } : {}) };
}

/** Its card says it all, so a reply that already spoke of it needs no second one. */
const isPlainlyDone = ({ state, go, wordsMatter }: ActionOutcome) => !wordsMatter && (state === 'done' || (state === 'opened' && Boolean(go)));

/** What is read out of a card whose detail may be a whole journal entry. */
const spoken = (detail: string | undefined) => (detail && detail.length > SPOKEN_CHARS ? `${detail.slice(0, SPOKEN_CHARS).trimEnd()}…` : detail);

/** It asks the reader something, and what they say next is the answer. */
const isWaiting = ({ state }: { state: CompanionActionRecord['state'] }) => state === 'offered' || state === 'asking';

/** Said after the reply that is being read out, not over it. */
const announceNext = (words: string) => AccessibilityInfo.announceForAccessibilityWithOptions(words, { queue: true });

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
  const premium = usePremiumAccessPolicy();
  const isPremium = premium === 'granted';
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

  const latest = useRef({ gate, newChat, stopReply, openChatHistory, startNewSeries, isPremium, premium, isOffering: showExclusiveOffer });
  latest.current = { gate, newChat, stopReply, openChatHistory, startNewSeries, isPremium, premium, isOffering: showExclusiveOffer };

  const say = useCallback((outcome: ActionOutcome, call: ActionCall, messageId?: string, afterReplyIsRead = false) => {
    const { text, form, mood, reaction } = outcome;
    if (form || mood || reaction) signalCompanion({ form, mood, reaction, holdMs: HOLD_FORM_MS });
    if (!text) return;
    const action = cardOf(outcome, call);
    const store = useCompanionChatStore.getState();
    if (messageId) store.updateMessage(messageId, { content: text, action });
    else {
      store.addMessage({ id: uuidv4(), role: 'companion', content: text, timestamp: Date.now(), status: 'complete', suggestions: [], action });
    }
    const words = [text, spoken(action.detail)].filter(Boolean).join(' ');
    if (afterReplyIsRead) announceNext(words);
    else AccessibilityInfo.announceForAccessibility(words);
  }, []);

  const go = useCallback((href: { pathname: string; params?: Record<string, string> }) => {
    router.navigate(href as Href);
  }, [router]);

  /** Leaves the card under a reply that keeps its own words. */
  const attach = useCallback((outcome: ActionOutcome, call: ActionCall, { replyId, undoes }: FromReply) => {
    const { form, mood, reaction } = outcome;
    if (form || mood || reaction) signalCompanion({ form, mood, reaction, holdMs: HOLD_FORM_MS });
    useCompanionChatStore.getState().updateMessage(replyId, { action: { ...cardOf(outcome, call), follows: true } });
    announceNext([outcome.title, spoken(outcome.detail), outcome.state === 'done' ? (undoes ? 'Undone' : 'Done') : null].filter(Boolean).join(', '));
  }, []);

  /** `tappedId` is the card that was tapped. `from` is the reply that said it would do this. */
  const perform = useCallback(async (call: ActionCall, conversationId: string | null, tappedId?: string, from?: FromReply): Promise<ActionOutcome | null> => {
    const definition = companionAction(call.id);
    // Waited its turn, and they have left the chat they asked in.
    if (!definition || useCompanionChatStore.getState().activeConversationId !== conversationId) return null;
    const tapped = tappedId ? activeMessages().find(({ id }) => id === tappedId) : undefined;
    // A card under a reply of its own goes, and the reply keeps its words. What was done is said after it.
    const messageId = tapped?.action?.follows ? undefined : tappedId;
    const answer = (outcome: ActionOutcome) => {
      // A reader who moved to another chat gets no words there. What was done stays done.
      if (useCompanionChatStore.getState().activeConversationId !== conversationId) return;
      if (from?.attach && isPlainlyDone(outcome)) {
        attach(outcome, call, from);
        return;
      }
      if (tapped?.action?.follows && !from?.attach) useCompanionChatStore.getState().updateMessage(tapped.id, { action: undefined });
      say(outcome, call, messageId, Boolean(from));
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
      if (outcome.go && href) later(() => { if (isCurrent() && !latest.current.isOffering) go(href); }, screenReaderOn ? LEAVE_AFTER_SPEECH_MS : from ? LEAVE_AFTER_REPLY_MS : LEAVE_MS);
      return outcome;
    } catch (error) {
      logger.warn('[companion-actions] failed', call.id, error instanceof Error ? error.message : error);
      const outcome: ActionOutcome = { state: 'failed', text: 'That didn’t work. Try again in a moment.', title: definition.title, options: [{ label: 'Try again', call }] };
      answer(outcome);
      return outcome;
    } finally {
      setWorkingId(null);
    }
  }, [attach, go, later, say, screenReaderOn]);

  /** Null when it was not tried: a second tap, or a reader who left the chat it was asked in. */
  const run = useCallback((call: ActionCall, messageId?: string, from?: FromReply, chatId?: string | null): Promise<ActionOutcome | null> => {
    // A second tap on the same card, not a second wish.
    if (messageId && working.current.has(messageId)) return Promise.resolve(null);
    if (messageId) working.current.add(messageId);
    const asked = chatId === undefined ? useCompanionChatStore.getState().activeConversationId : chatId;
    const result = line.current.then(() => perform(call, asked, messageId, from)).finally(() => {
      if (messageId) working.current.delete(messageId);
    });
    // One that breaks must not hold up what is asked for after it.
    line.current = result.catch(() => null);
    return result;
  }, [perform]);

  /**
   * Goes on with what else was asked for. It stops at a page that opens and
   * at a question, and then the rest waits on the card that asks.
   */
  const goOn = useCallback(async (outcome: ActionOutcome | null, call: ActionCall, rest: readonly ActionCall[], chatId: string | null, from?: FromReply): Promise<void> => {
    const [next, ...others] = rest;
    if (!outcome || outcome.go || !next || useCompanionChatStore.getState().activeConversationId !== chatId) return;
    if (isWaiting(outcome)) {
      const card = activeMessages().filter(({ action }) => action?.id === call.id && isWaiting(action)).at(-1);
      if (card?.action) useCompanionChatStore.getState().updateMessage(card.id, { action: { ...card.action, then: [...rest] } });
      return;
    }
    await goOn(await run(next, undefined, from, chatId), next, others, chatId, from);
  }, [run]);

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

  /** Its question was answered with a yes, so it no longer counts as one that was turned down. */
  const taken = useCallback(({ id, action }: CompanionMessage) => {
    if (action) useCompanionChatStore.getState().updateMessage(id, { action: { ...action, state: 'dismissed', options: undefined, then: undefined } });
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
    const { follows } = action;
    void run(undoCall, messageId, follows ? { replyId: messageId, attach: true, undoes: true } : undefined).then((outcome) => {
      if (outcome?.state !== 'done') return;
      const after = activeMessages().find(({ id }) => id === messageId);
      // The way back worked, so the card says that and offers nothing more.
      if (after?.action?.state === 'done') {
        useCompanionChatStore.getState().updateMessage(messageId, {
          action: { id: action.id, ...(action.args ? { args: action.args } : {}), title: action.title, detail: after.action.detail, state: 'undone', open: after.action.open, ...(follows ? { follows } : {}) },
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
    const { then = [] } = action;
    const { activeConversationId: asked } = useCompanionChatStore.getState();
    const carryOut = () => run(call, messageId, undefined, asked).then((outcome) => goOn(outcome, call, then, asked));
    if (!action.follows || !replying.current) {
      void carryOut();
      return;
    }
    // This one answers below everything else, so a reply that is coming in finishes first.
    setWorkingId(messageId);
    afterReply.current = () => {
      if (useCompanionChatStore.getState().activeConversationId === asked) void carryOut();
      else setWorkingId(null);
    };
  }, [goOn, run]);

  const open = useCallback((messageId: string) => {
    const action = activeMessages().find(({ id }) => id === messageId)?.action;
    // Cards from before each group had its own page still point at Support, where nothing can be erased.
    const href = action?.id === 'account.reset' ? ERASE_PAGE : action?.id === 'saved.open' ? savedHref() : action?.open?.href;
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
    /** The answer to a card, and then what waited on it. */
    const carryOut = (call: ActionCall, rest: readonly ActionCall[] = []) => {
      const { activeConversationId: chatId } = useCompanionChatStore.getState();
      return run(call, undefined, undefined, chatId).then((outcome) => goOn(outcome, call, rest, chatId));
    };
    const { user, companionName } = useUnfoldStore.getState();
    const name = resolveCompanionDisplayName(user?.companionName, companionName);
    const asked = hearAction(text, name);
    const heard = asked && companionAction(asked.id)?.hears?.(asked.args ?? {}) === false ? null : asked;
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
          taken(waiting);
          return carryOut(call, card.then);
        });
        return true;
      }
      // It asked for words. A new request or a question back is not the answer.
      if (!heard && !text.trim().endsWith('?')) {
        turn(text, () => {
          taken(waiting);
          const direct = card.options?.[0]?.call;
          const next = direct ?? { id: card.id, args: card.args };
          return carryOut({ id: next.id, args: { ...next.args, [card.ask!]: text.trim() } }, card.then);
        });
        return true;
      }
    }

    // Said later in the talk, "undo that" means the last thing that was done.
    if (asksToUndo(text)) {
      const done = messages.slice(-RECENT_TURNS).reverse().find(({ action }) => action?.state === 'done');
      // The last thing has no way back. An older one is not what they mean.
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
      if (waiting?.action && isWaiting(waiting.action)) settle(waiting);
      if (!heard.offer) return run(call);
      return say({
        state: 'offered', text: 'I can do that right here.', title: definition.title, options: [{ label: 'Do it', call }], keep: 'Not now', mood: 'joyful',
      }, call);
    });
    return true;
  }, [goOn, run, say, settle, takeBack, taken, turn]);

  /** Puts a reply in today's journal, and says so. */
  const keepReply = useCallback((text: string) => {
    turn('Keep that in my journal', () => run({ id: 'journal.add', args: { text: buildCompanionJournalBlock({ question: '', reply: text }) } }));
  }, [run, turn]);

  /**
   * After a reply that named what to do. It is done only in front of the
   * reader. If they have left, it waits as a button under the reply.
   */
  const doAsked = useCallback(({ replyId, actions = [] }: AskedByReply) => {
    const store = useCompanionChatStore.getState();
    const home = store.conversations.find(({ messages }) => messages.some(({ id }) => id === replyId));
    const reply = home?.messages.find(({ id }) => id === replyId);
    if (!home || reply?.status !== 'complete' || namesCrisis(conversationCrisis(home.messages))) return;
    const before = reply.action;
    // A second try at the reply does nothing twice, and nothing they took back.
    const isAgain = ({ id, args }: AskedAction) => before?.id === id && (before.state === 'done' || before.state === 'undone')
      && (NOT_TWICE.has(id) || JSON.stringify(before.args ?? {}) === JSON.stringify(args ?? {}));
    const known = actions.filter((action) => ASKABLE_ACTION_IDS.includes(action.id) && !isAgain(action)
      // Nobody is offered what they would have to pay for.
      && (action.wanted || latest.current.premium === 'granted' || !MEMBER_ACTION_IDS.has(action.id)));
    const callOf = ({ id, args }: AskedAction): ActionCall => ({ id, ...(args ? { args } : {}) });
    const wanted = known.filter((action) => action.wanted).map(callOf);
    const isHere = inFront.current && home.id === store.activeConversationId && home.messages.at(-1)?.id === replyId;
    if (wanted.length > 0 && isHere) {
      const [first, ...rest] = wanted;
      // A yes in words to a card that offered this. Its button must not do it a second time.
      home.messages
        .filter(({ id, action }) => id !== replyId && action?.follows && action.state === 'offered' && wanted.some((call) => call.id === action.id))
        .forEach(taken);
      void run(first, undefined, { replyId, attach: !before }, home.id).then((outcome) => goOn(outcome, first, rest, home.id, { replyId, attach: false }));
      return;
    }
    const [call, ...then] = wanted.length > 0 ? wanted : known.slice(0, 1).map(callOf);
    const definition = call && companionAction(call.id);
    if (!definition || before) return;
    const detail = [call.args?.text, call.args?.topic, call.args?.reference].find((value) => typeof value === 'string') as string | undefined;
    store.updateMessage(replyId, {
      action: {
        id: call.id, follows: true, state: 'offered', title: definition.title, ...(detail ? { detail } : {}),
        options: [{ label: 'Do it', call }], keep: 'Not now', ...(then.length > 0 ? { then } : {}),
      },
    }, home.id);
    if (isHere) announceNext(`${definition.title}?`);
  }, [goOn, run, taken]);

  /**
   * After a reply: does what it says it will, or leaves an action under it
   * when the reader's words made room for one. The companion decides. From a
   * server that leaves this to the phone, the reader's words alone do.
   */
  const follow = useCallback((text: string, asked?: AskedByReply | null) => {
    if (asked?.actions) {
      doAsked(asked);
      return;
    }
    const messages = activeMessages();
    const last = messages[messages.length - 1];
    if (last?.role !== 'companion' || last.status !== 'complete' || last.action) return;
    if (asked && asked.replyId !== last.id) return;
    // They may have opened another chat while the reply came in. The card belongs under the answer to these words.
    const question = messages[messages.length - 2];
    if (question?.role !== 'user' || question.content !== text) return;
    if (namesCrisis(conversationCrisis(messages))) return;
    const cue = hearCue(text);
    if (!cue) return;
    useCompanionChatStore.getState().updateMessage(last.id, {
      action: { id: cue.call.id, follows: true, state: 'offered', title: cue.title, detail: cue.detail, options: [{ label: cue.label, call: cue.call }], keep: 'Not now' },
    });
    announceNext(`${cue.label}?`);
  }, [doAsked]);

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
