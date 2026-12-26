/**
 * Companion Chat Store
 * Persists conversation messages via Zustand + MMKV.
 * Separate from the main store to keep concerns isolated.
 *
 * v2: Multi-conversation model — conversations[], auto-archive, summaries.
 * v3: Add updatedAt for cloud sync.
 * v4: Rename summary to title, add updateConversation/setActiveConversation.
 * v5: Add deepLinks to CompanionMessage.
 */
import { AppState } from 'react-native';
import type { EarlierChat } from './companion-earlier-chats';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mmkvStorage } from './mmkv-storage';
import {
  COMPANION_CHAT_STORAGE_KEY,
  createCompanionChatPersistStorage,
} from './companion-chat-persist-storage';
import { shouldFlushAutosaveOnAppState } from './autosave-controller';
import { claimNewChatDraft, forgetCompanionDraft, releaseCompanionDraft } from './companion-drafts';

import { getAuthHeaders, PRIMARY_BACKEND_URL } from '@/lib/api-config';
import { authenticatedFetch } from './device-credential';
import type { DeepLinkData } from './parse-deep-links';
import { BOOK_NAME_TO_ID } from './bible-constants';
import {
  companionConversationSyncData,
  companionMessageSyncData,
  enqueuePersonalDataSyncChange,
} from './personal-data-sync-records';
import {
  nearestPrecedingUserMessage,
  shouldEnqueueCompanionMessage,
} from './companion-chat-request';
import { SONNET_REQUEST_MODEL } from './ai-model';
import { crisisFailure, forgetCheckedChats } from './crisis-words';
import type { CompanionActionRecord } from './companion-actions/types';

// ── Types ──────────────────────────────────────────────────────────────────

export interface Citation {
  book: string;
  chapter: number;
  verseStart: number;
  verseEnd?: number;
  displayText: string;
  translation: string;
}

export type MessageStatus = 'sending' | 'sent' | 'streaming' | 'complete' | 'error';

export interface CompanionMessage {
  id: string;
  role: 'user' | 'companion';
  content: string;
  timestamp: number;
  status: MessageStatus;
  citations?: Citation[];
  suggestions?: string[];
  feedback?: 'positive' | 'negative' | null;
  /** Thumbs-down reason chip id (companion-regenerate.ts FEEDBACK_REASONS); null until picked. */
  feedbackReason?: string | null;
  deepLinks?: DeepLinkData[];
  /** Earlier chats the reply looked at. Kept on this device; not synced. */
  earlierChats?: EarlierChat[];
  /** The notes about the reader that this reply kept, by id. Kept on this device; not synced. */
  remembered?: string[];
  /** What this reply did or offers to do in the app. Kept on this device; not synced. */
  action?: CompanionActionRecord;
  updatedAt?: string; // ISO timestamp for sync
  /**
   * A reply that was cut off mid-stream and reconciled to `status: 'error'`
   * with its partial text left in `content`. Every other error row stores an
   * app-authored error string in `content`, so the renderer needs this flag
   * to show the partial as reply text instead of as the error message.
   * Travels with the sync record so another device renders it the same way.
   */
  interrupted?: boolean;
  /**
   * Facing copy for an interrupted partial. Empty/omitted when the user
   * stopped the stream or the cause was never known — the bubble must not
   * invent a connection error in those cases.
   */
  errorCopy?: string;
}

export interface Conversation {
  id: string;
  messages: CompanionMessage[];
  createdAt: number;
  lastMessageAt: number;
  title: string | null;
  topicTags: string[];
  archived: boolean;
  pinned?: boolean;
  updatedAt?: string; // ISO timestamp for sync
}

// ── Constants ─────────────────────────────────────────────────────────────

const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const INACTIVITY_THRESHOLD_MS = 24 * 60 * 60 * 1000; // 24 hours

let pendingCompanionHydrationCorrections: { conversationId: string; message: CompanionMessage }[] = [];

export function reconcileUnfinishedCompanionReplies(
  conversations: Conversation[],
): { conversations: Conversation[]; corrections: { conversationId: string; message: CompanionMessage }[] } {
  const corrections: { conversationId: string; message: CompanionMessage }[] = [];
  const nextConversations = conversations.map((conversation) => {
    const messages = conversation.messages ?? [];
    if (!messages.some((message) => message.status === 'streaming')) return conversation;
    return {
      ...conversation,
      messages: messages.map((message) => {
        if (message.status !== 'streaming') return message;
        // A crisis conversation gets the crisis lines or reply here too: the
        // hook never sees this reply as streaming after a cold start.
        const corrected: CompanionMessage = {
          ...message,
          ...crisisFailure(messages, { status: 'error', interrupted: true }, message.content).patch,
        };
        corrections.push({ conversationId: conversation.id, message: corrected });
        return corrected;
      }),
    };
  });
  return { conversations: nextConversations, corrections };
}

/** What the companion could do in versions that counted streaks. */
const GONE_ACTIONS = new Set(['streak.open', 'streak.weekends']);

/** A card for something the app no longer does goes, and the reply it was under keeps its words. */
function withoutGoneActions(conversations: Conversation[]): Conversation[] {
  const isGone = ({ action }: CompanionMessage) => Boolean(action && GONE_ACTIONS.has(action.id));
  return conversations.map((conversation) => (conversation.messages?.some(isGone)
    ? { ...conversation, messages: conversation.messages.map((message) => (isGone(message) ? { ...message, action: undefined } : message)) }
    : conversation));
}

export function enqueueCompanionHydrationCorrections(
  corrections: { conversationId: string; message: CompanionMessage }[],
): void {
  const now = new Date().toISOString();
  for (const { conversationId, message } of corrections) {
    enqueuePersonalDataSyncChange(
      'companion_messages',
      message.id,
      companionMessageSyncData(message, conversationId),
      now,
    );
  }
}

// ── Title helper ──────────────────────────────────────────────────────────

const TITLE_FILLER_PREFIXES = [
  /^can you\s+/i,
  /^could you\s+/i,
  /^would you\s+/i,
  /^will you\s+/i,
  /^please\s+/i,
  /^help me\s+(?:understand|with|figure out|talk through)?\s*/i,
  /^i need\s+(?:help\s+with\s+)?/i,
  /^let'?s\s+talk\s+about\s+/i,
  /^i want to\s+(?:talk about|understand|process)\s+/i,
  /^what does\s+/i,
  /^why does\s+/i,
  /^how do i\s+/i,
  /^how can i\s+/i,
];

function toSentenceCase(words: string[]): string {
  // Preserve the user's own casing — the words come from their typed message,
  // so proper nouns survive as typed. Only ensure the first char is capitalized.
  const joined = words.join(' ');
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}

/** How a chat opened from a verse begins: "About Psalm 27:13-14: Was he afraid?" */
const VERSE_OPENING = /^About (.{2,40}? \d[\d:,\s\u2013-]*): (?=\S)/;

export function deriveConversationTitleFromText(text: string): string | null {
  // The reference leads the title and does not use up the question's words.
  const opening = text.match(VERSE_OPENING);
  if (opening) {
    const question = titleFromWords(text.slice(opening[0].length), 8);
    return question ? `${opening[1]}: ${question}` : opening[1];
  }
  return titleFromWords(text, 6);
}

function titleFromWords(text: string, maxWords: number): string | null {
  const normalized = text
    .replace(/[\n\r\t]+/g, ' ')
    .replace(/[“”"'`]/g, '')
    .replace(/[?!]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return null;

  let stripped = normalized;
  for (const pattern of TITLE_FILLER_PREFIXES) {
    stripped = stripped.replace(pattern, '').trim();
  }

  const source = stripped || normalized;
  const words = source
    .split(/\s+/)
    .map((word) => word.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9:/-]+$/g, ''))
    .filter(Boolean);

  if (words.length === 0) return null;

  const selected = words.slice(0, maxWords);
  const title = toSentenceCase(selected);
  return title.length > 0 ? title : null;
}

// Words that stay capitalized mid-title (faith proper nouns + first person).
const TITLE_KEEP_WORDS = new Set([
  'i', "i'm", "i'll", "i've", "i'd",
  'god', "god's", 'jesus', "jesus'", 'christ', "christ's", 'lord', "lord's",
  'holy', 'spirit', 'bible', 'scripture', 'scriptures', 'christian', 'christians',
  'solomon', 'songs', 'sabbath', 'advent', 'christmas', 'lent', 'easter', 'pentecost', 'thanksgiving',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'january', 'february', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
]);

// A capital on one of these mid-title is the mark of machine Title Case.
const TITLE_SMALL_WORDS = new Set([
  'a', 'about', 'after', 'and', 'as', 'at', 'before', 'by', 'for', 'from', 'how', 'in', 'is', 'my',
  'of', 'on', 'or', 'our', 'the', 'through', 'to', 'when', 'with', 'without', 'your',
]);

// Everyday words that are never a name, so a lone one can still be lowered.
const TITLE_PLAIN_WORDS = new Set(['daily', 'today', 'together', 'tonight', 'tomorrow']);

/**
 * Display-side de-slop for stored/AI conversation titles (machine Title Case
 * is a model fingerprint): lowercase Title-Cased words after the first,
 * keeping likely proper nouns — Bible book names (via BOOK_NAME_TO_ID), faith
 * terms, "I" — plus acronyms (NIV), mixed-case words, anything with digits
 * (Psalm 23, 3:16), and the word after a numbered-book digit (1 Corinthians).
 * A title that is not Title Case keeps its capitals, and so does any word the
 * reader wrote as a name.
 */
export function sentenceCaseTitle(title: string, writtenByReader = ''): string {
  const words = title.split(' ');
  const bareWord = (word: string) => word.toLowerCase().replace(/’/g, "'").replace(/[^a-z']/g, '');
  const canLower = (word: string, index: number): boolean => {
    // The word after a colon starts a sentence too.
    if (index === 0 || words[index - 1].endsWith(':') || /\d/.test(word)) return false;
    // Only simple Title Case words (Xxxx…) are candidates; ALL-CAPS (NIV)
    // and mixed-case (McRae) pass through untouched.
    const letters = word.replace(/[^A-Za-z'’]+$/g, '');
    if (!/^[A-Z][a-z'’]*$/.test(letters)) return false;
    const bare = bareWord(word);
    if (TITLE_KEEP_WORDS.has(bare)) return false;
    if (BOOK_NAME_TO_ID[bare] !== undefined) return false;
    // Numbered books: "1 Corinthians", "2 Timothy" — keyed with the digit
    const prev = words[index - 1] ?? '';
    if (/^[1-3]$/.test(prev) && BOOK_NAME_TO_ID[`${prev} ${bare}`] !== undefined) return false;
    return !readerCapitalizes(letters, writtenByReader);
  };

  const candidates = words.filter(canLower).map(bareWord);
  // One stray capital is more likely a name ("Praying for Sarah") than Title Case.
  const isTitleCase = candidates.length > 1 || candidates.some((word) => TITLE_SMALL_WORDS.has(word));
  return words
    .map((word, index) =>
      canLower(word, index) && (isTitleCase || TITLE_PLAIN_WORDS.has(bareWord(word))) ? word.toLowerCase() : word)
    .join(' ');
}

/** The reader wrote it with a capital in the middle of a sentence, so it is a name. */
function readerCapitalizes(word: string, text: string): boolean {
  const name = word.replace(/['’]s$/, '');
  return text.includes(name) && new RegExp(`[a-z,;] ${name}\\b`).test(text);
}

export function generateTitle(conversation: Conversation): string {
  // Primary: use topic tags if available
  const tags = conversation.topicTags ?? [];
  if (tags.length > 0) {
    const topics = tags.slice(0, 3).join(', ');
    return topics.charAt(0).toUpperCase() + topics.slice(1);
  }

  // Fallback: derive from first user message
  const msgs = conversation.messages ?? [];
  const firstUserMsg = msgs.find(m => m.role === 'user');
  const derived = firstUserMsg ? deriveConversationTitleFromText(firstUserMsg.content) : null;
  if (derived) return derived;

  return 'New chat';
}

// ── External selectors (proper Zustand subscription tracking) ─────────────

export const selectActiveConversation = (s: CompanionChatState): Conversation | null =>
  (s.conversations ?? []).find(c => c.id === s.activeConversationId) ?? null;

const EMPTY_MESSAGES: CompanionMessage[] = [];
export const selectActiveMessages = (s: CompanionChatState): CompanionMessage[] =>
  (s.conversations ?? []).find(c => c.id === s.activeConversationId)?.messages ?? EMPTY_MESSAGES;

export const selectArchivedConversations = (s: CompanionChatState): Conversation[] =>
  (s.conversations ?? []).filter(c => c.archived && (c.messages ?? []).length > 0);

// ── Store ──────────────────────────────────────────────────────────────────

interface CompanionChatState {
  conversations: Conversation[];
  activeConversationId: string | null;

  // Actions
  addMessage: (msg: CompanionMessage) => void;
  updateMessage: (id: string, updates: Partial<CompanionMessage>, conversationId?: string) => void;
  setFeedback: (id: string, feedback: 'positive' | 'negative', reason?: string) => void;
  startNewConversation: () => void;
  archiveActiveConversation: (title?: string, topicTags?: string[]) => void;
  checkAndArchiveStale: () => void;
  deleteConversation: (id: string) => void;
  /** Undoes a delete: puts back the conversation as it was just before it. */
  restoreConversation: (conversation: Conversation) => void;
  clearAllConversations: () => void;
  updateConversation: (id: string, updates: Partial<Pick<Conversation, 'title' | 'topicTags' | 'pinned'>>) => void;
  setActiveConversation: (id: string) => void;
}

export type PersistedCompanionChatState = Pick<
  CompanionChatState,
  'conversations' | 'activeConversationId'
>;

// Conversation shards keep streaming persistence proportional to the active
// conversation. The manifest stores only order and the active ID.
const companionPersistStorage = createCompanionChatPersistStorage<Conversation>(mmkvStorage);

export const useCompanionChatStore = create<CompanionChatState>()(
  persist<CompanionChatState, [], [], PersistedCompanionChatState>(
    (set, get) => ({
      conversations: [],
      activeConversationId: null,

      addMessage: (msg) => {
        const before = get().activeConversationId;
        set((s) => {
          const now = new Date().toISOString();
          const timestampedMsg = { ...msg, updatedAt: now };
          const activeConversation = s.conversations.find((c) => c.id === s.activeConversationId);

          const enqueueMessageIfDurable = (conversationId: string) => {
            if (!shouldEnqueueCompanionMessage(timestampedMsg)) return;
            enqueuePersonalDataSyncChange('companion_messages', timestampedMsg.id, companionMessageSyncData(timestampedMsg, conversationId), now);
          };

          // Auto-create when none is active, or when pull left a stale id.
          if (!activeConversation) {
            const seededTitle = timestampedMsg.role === 'user'
              ? deriveConversationTitleFromText(timestampedMsg.content)
              : null;
            const newConv: Conversation = {
              id: makeId(),
              messages: [timestampedMsg],
              createdAt: Date.now(),
              lastMessageAt: Date.now(),
              title: seededTitle,
              topicTags: [],
              archived: false,
              updatedAt: now,
            };
            enqueuePersonalDataSyncChange('companion_conversations', newConv.id, companionConversationSyncData(newConv), now);
            enqueueMessageIfDurable(newConv.id);
            return {
              conversations: [...s.conversations, newConv],
              activeConversationId: newConv.id,
            };
          }

          return {
            conversations: s.conversations.map(c => {
              if (c.id !== activeConversation.id) return c;
              const updated = [...(c.messages ?? []), timestampedMsg];
              const nextTitle = c.title ?? (timestampedMsg.role === 'user'
                ? deriveConversationTitleFromText(timestampedMsg.content)
                : null);
              const nextConv: Conversation = {
                ...c,
                messages: updated,
                lastMessageAt: Date.now(),
                title: nextTitle,
                updatedAt: now,
              };
              enqueuePersonalDataSyncChange('companion_conversations', nextConv.id, companionConversationSyncData(nextConv), now);
              enqueueMessageIfDurable(nextConv.id);
              return nextConv;
            }),
          };
        });
        // A message with no conversation creates one, and it takes the new-chat text.
        const after = get().activeConversationId;
        if (after && after !== before) claimNewChatDraft(after);
      },

      updateMessage: (id, updates, conversationId) =>
        set((s) => {
          const now = new Date().toISOString();
          // Scope to one conversation for performance. WR-09: streams pass
          // their own conversationId so a mid-stream switch can't orphan
          // tokens; UI callers omit it and keep active-conversation behavior.
          const activeId = conversationId ?? s.activeConversationId;
          return {
            conversations: s.conversations.map(c => {
              if (c.id !== activeId) return c;
              let changedMessage: CompanionMessage | null = null;
              const nextConv: Conversation = {
                ...c,
                updatedAt: now,
                messages: (c.messages ?? []).map(m => {
                  if (m.id !== id) return m;
                  const nextInterrupted = updates.status === 'complete' && updates.interrupted === undefined
                    ? false
                    : updates.interrupted !== undefined
                      ? updates.interrupted
                      : m.interrupted;
                  const nextErrorCopy = updates.status === 'complete' && !('errorCopy' in updates)
                    ? undefined
                    : 'errorCopy' in updates
                      ? updates.errorCopy
                      : m.errorCopy;
                  changedMessage = {
                    ...m,
                    ...updates,
                    interrupted: nextInterrupted,
                    errorCopy: nextErrorCopy,
                    updatedAt: now,
                  };
                  return changedMessage;
                }),
              };
              const changedSyncMessage = changedMessage as CompanionMessage | null;
              // Content-only streaming updates land ~30×/sec — skip the outbox
              // round-trips while the message is still streaming; the full
              // content is enqueued once when status flips to complete/error.
              const isStreamingContentUpdate = changedSyncMessage?.status === 'streaming';
              if (!isStreamingContentUpdate) {
                enqueuePersonalDataSyncChange('companion_conversations', nextConv.id, companionConversationSyncData(nextConv), now);
                if (changedSyncMessage) enqueuePersonalDataSyncChange('companion_messages', changedSyncMessage.id, companionMessageSyncData(changedSyncMessage, nextConv.id), now);
              }
              return nextConv;
            }),
          };
        }),

      setFeedback: (id, feedback, reason) =>
        set((s) => {
          const now = new Date().toISOString();
          const activeId = s.activeConversationId;

          // Fire backend log (async, best-effort)
          const activeConv = s.conversations.find(c => c.id === activeId);
          const activeConvMessages = activeConv?.messages ?? [];
          const msg = activeConvMessages.find(m => m.id === id);
          if (msg) {
            const prevMsg = nearestPrecedingUserMessage(activeConvMessages, id);

            getAuthHeaders().then(headers => {
              authenticatedFetch(`${PRIMARY_BACKEND_URL}/api/companion-feedback`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                  messageId: id,
                  feedback,
                  messageContent: msg.content?.slice(0, 5000),
                  userMessage: prevMsg?.content?.slice(0, 5000),
                  model: SONNET_REQUEST_MODEL,
                  companionName: null,
                  contextSummary: activeConv?.topicTags?.join(', '),
                  reason: feedback === 'negative' ? reason ?? null : null,
                }),
              }).catch(() => { /* silent */ });
            });
          }

          return {
            conversations: s.conversations.map(c => {
              if (c.id !== activeId) return c;
              let changedMessage: CompanionMessage | null = null;
              const nextConv: Conversation = {
                ...c,
                updatedAt: now,
                messages: (c.messages ?? []).map(m => {
                  if (m.id !== id) return m;
                  changedMessage = {
                    ...m,
                    feedback,
                    // A bare thumbs-down keeps any earlier reason; a chip sets it; thumbs-up clears it.
                    feedbackReason: feedback === 'negative' ? reason ?? m.feedbackReason ?? null : null,
                    updatedAt: now,
                  };
                  return changedMessage;
                }),
              };
              enqueuePersonalDataSyncChange('companion_conversations', nextConv.id, companionConversationSyncData(nextConv), now);
              const changedSyncMessage = changedMessage as CompanionMessage | null;
              if (changedSyncMessage) enqueuePersonalDataSyncChange('companion_messages', changedSyncMessage.id, companionMessageSyncData(changedSyncMessage, nextConv.id), now);
              return nextConv;
            }),
          };
        }),

      startNewConversation: () => {
        const previousId = get().activeConversationId;
        set((s) => {
          const now = new Date().toISOString();
          const active = s.conversations.find(c => c.id === s.activeConversationId);
          let conversations = s.conversations;

          // Archive current if it has messages
          const activeMessages = active?.messages ?? [];
          if (active && activeMessages.length > 0) {
            const tags: string[] = []; // Topic tags now handled server-side
            conversations = conversations.map(c => {
              if (c.id !== active.id) return c;
              const nextConv = { ...c, archived: true, topicTags: tags, title: c.title ?? generateTitle({ ...c, topicTags: tags }), updatedAt: now };
              enqueuePersonalDataSyncChange('companion_conversations', nextConv.id, companionConversationSyncData(nextConv), now);
              return nextConv;
            });
          } else if (active && activeMessages.length === 0) {
            // Remove empty conversation instead of archiving
            conversations = conversations.filter(c => c.id !== active.id);
          }

          const newConv: Conversation = {
            id: makeId(),
            messages: [],
            createdAt: Date.now(),
            lastMessageAt: Date.now(),
            title: null,
            topicTags: [],
            archived: false,
            updatedAt: now,
          };

          return {
            conversations: [...conversations, newConv],
            activeConversationId: newConv.id,
          };
        });
        // A dropped new chat hands its text to the new one; then the new one claims it.
        if (previousId && !get().conversations.some((c) => c.id === previousId)) releaseCompanionDraft(previousId);
        claimNewChatDraft(get().activeConversationId!);
      },

      archiveActiveConversation: (title, topicTags) =>
        set((s) => {
          const now = new Date().toISOString();
          return {
            conversations: s.conversations.map(c => {
              if (c.id !== s.activeConversationId) return c;
              const nextConv = {
                ...c,
                archived: true,
                title: title ?? generateTitle(c),
                topicTags: topicTags ?? c.topicTags,
                updatedAt: now,
              };
              enqueuePersonalDataSyncChange('companion_conversations', nextConv.id, companionConversationSyncData(nextConv), now);
              return nextConv;
            }),
            activeConversationId: null,
          };
        }),

      checkAndArchiveStale: () => {
        const active = selectActiveConversation(get());
        if (!active || (active.messages ?? []).length === 0) return;

        const elapsed = Date.now() - active.lastMessageAt;
        if (elapsed > INACTIVITY_THRESHOLD_MS) {
          // Archive stale and create new
          get().startNewConversation();
        }
      },

      deleteConversation: (id) => {
        // A deleted conversation takes its unsent text with it.
        forgetCompanionDraft(id);
        forgetCheckedChats();
        set((s) => {
          const now = new Date().toISOString();
          const existing = s.conversations.find(c => c.id === id);
          if (existing) {
            enqueuePersonalDataSyncChange('companion_conversations', id, companionConversationSyncData(existing), now, true);
            (existing.messages ?? []).forEach((message) => {
              enqueuePersonalDataSyncChange('companion_messages', message.id, companionMessageSyncData(message, id), now, true);
            });
          }
          return {
            conversations: s.conversations.filter(c => c.id !== id),
            activeConversationId: s.activeConversationId === id ? null : s.activeConversationId,
          };
        });
      },

      restoreConversation: (conversation) =>
        set((s) => {
          if (s.conversations.some((c) => c.id === conversation.id)) return s;
          // Newer than the delete, so the restore wins on every device. A
          // reply the delete cut off is settled the way a cold start does it.
          const now = new Date().toISOString();
          const [settled] = reconcileUnfinishedCompanionReplies([conversation]).conversations;
          const restored: Conversation = {
            ...settled,
            messages: (settled.messages ?? []).map((message) => ({ ...message, updatedAt: now })),
            updatedAt: now,
          };
          enqueuePersonalDataSyncChange('companion_conversations', restored.id, companionConversationSyncData(restored), now);
          restored.messages.filter(shouldEnqueueCompanionMessage).forEach((message) => {
            enqueuePersonalDataSyncChange('companion_messages', message.id, companionMessageSyncData(message, restored.id), now);
          });
          return { conversations: [restored, ...s.conversations] };
        }),

      clearAllConversations: () => {
        forgetCheckedChats();
        set((s) => {
          const now = new Date().toISOString();
          s.conversations.forEach((conversation) => {
            enqueuePersonalDataSyncChange('companion_conversations', conversation.id, companionConversationSyncData(conversation), now, true);
            (conversation.messages ?? []).forEach((message) => {
              enqueuePersonalDataSyncChange('companion_messages', message.id, companionMessageSyncData(message, conversation.id), now, true);
            });
          });
          return { conversations: [], activeConversationId: null };
        });
        // This action also backs full reset. Remove the manifest and every
        // known shard now so the later direct key sweep cannot leave shards.
        companionPersistStorage.removeItem(COMPANION_CHAT_STORAGE_KEY);
      },

      updateConversation: (id, updates) =>
        set((s) => {
          const now = new Date().toISOString();
          return {
            conversations: s.conversations.map(c => {
              if (c.id !== id) return c;
              const nextConv = { ...c, ...updates, updatedAt: now };
              enqueuePersonalDataSyncChange('companion_conversations', nextConv.id, companionConversationSyncData(nextConv), now);
              return nextConv;
            }),
          };
        }),

      setActiveConversation: (id) => {
        const previousId = get().activeConversationId;
        set((s) => {
          const now = new Date().toISOString();
          const target = s.conversations.find(c => c.id === id);
          if (!target) return s;

          // Archive current active conversation if it has messages
          const active = s.conversations.find(c => c.id === s.activeConversationId);
          let conversations = s.conversations;

          if (active && active.id !== id && (active.messages ?? []).length > 0) {
            conversations = conversations.map(c => {
              if (c.id !== active.id) return c;
              const nextConv = { ...c, archived: true, title: c.title ?? generateTitle(c), updatedAt: now };
              enqueuePersonalDataSyncChange('companion_conversations', nextConv.id, companionConversationSyncData(nextConv), now);
              return nextConv;
            });
          } else if (active && active.id !== id && (active.messages ?? []).length === 0) {
            conversations = conversations.filter(c => c.id !== active.id);
          }

          // Un-archive the target and set it active
          conversations = conversations.map(c => {
            if (c.id !== id) return c;
            const nextConv = { ...c, archived: false, updatedAt: now };
            enqueuePersonalDataSyncChange('companion_conversations', nextConv.id, companionConversationSyncData(nextConv), now);
            return nextConv;
          });

          return {
            conversations,
            activeConversationId: id,
          };
        });
        // An empty conversation the store just dropped releases its unsent text.
        if (previousId && !get().conversations.some((c) => c.id === previousId)) releaseCompanionDraft(previousId);
      },
    }),
    {
      name: COMPANION_CHAT_STORAGE_KEY,
      storage: companionPersistStorage,
      version: 5, // v5: Add deepLinks to CompanionMessage
      partialize: (state): PersistedCompanionChatState => ({
        conversations: state.conversations,
        activeConversationId: state.activeConversationId,
      }),
      migrate: (persistedState: unknown, version: number) => {
        const state = persistedState as Partial<CompanionChatState>;

        if (version === 1) {
          // v1 → v2: wrap flat messages[] into a single Conversation
          const persisted = persistedState as any;
          const oldMessages = persisted.messages || [];
          const oldConvId = persisted.conversationId || makeId();
          const conversation: Conversation = {
            id: oldConvId,
            messages: oldMessages,
            createdAt: oldMessages[0]?.timestamp ?? Date.now(),
            lastMessageAt: oldMessages[oldMessages.length - 1]?.timestamp ?? Date.now(),
            title: null,
            topicTags: [],
            archived: false,
          };
          (state as any).conversations = oldMessages.length > 0 ? [conversation] : [];
          (state as any).activeConversationId = oldMessages.length > 0 ? oldConvId : null;
        }

        // v2 → v3: Backfill updatedAt for cloud sync
        if (version < 3) {
          const conversations = (state as any).conversations ?? [];
          for (const conv of conversations) {
            if (!conv) continue;
            if (!conv.updatedAt) conv.updatedAt = new Date(conv.lastMessageAt || Date.now()).toISOString();
            for (const msg of conv.messages ?? []) {
              if (!msg) continue;
              if (!msg.updatedAt) msg.updatedAt = new Date(msg.timestamp || Date.now()).toISOString();
            }
          }
        }

        // v3 → v4: Rename summary to title
        // v4 → v5: Add deepLinks (optional field, no data migration needed)
        if (version < 4) {
          const conversations = (state as any).conversations ?? [];
          for (const conv of conversations) {
            if (!conv) continue;
            if (conv.summary !== undefined && conv.title === undefined) {
              conv.title = conv.summary;
              delete conv.summary;
            }
          }
        }

        return state as CompanionChatState;
      },
      merge: (persistedState, currentState) => {
        const merged: CompanionChatState = {
          ...currentState,
          ...(persistedState as Partial<CompanionChatState>),
        };
        const conversations = merged.conversations ?? [];
        const reconciled = reconcileUnfinishedCompanionReplies(withoutGoneActions(conversations));
        merged.conversations = reconciled.conversations;
        pendingCompanionHydrationCorrections = reconciled.corrections;
        return merged;
      },
      onRehydrateStorage: () => (state) => {
        if (!state) {
          pendingCompanionHydrationCorrections = [];
          return;
        }
        enqueueCompanionHydrationCorrections(pendingCompanionHydrationCorrections);
        pendingCompanionHydrationCorrections = [];
      },
    }
  )
);

// WR-23: a coalesced persist write can be pending for up to its debounce
// window — land it before iOS suspends the app. Covers the app switcher on
// the way to a force-kill; only a hard crash can lose the window.
AppState.addEventListener('change', (status) => {
  if (shouldFlushAutosaveOnAppState(status)) {
    companionPersistStorage.flushPendingWrites();
  }
});

/** Test/maintenance hook: force any pending coalesced persist write to disk. */
export const flushCompanionChatPersist = () => companionPersistStorage.flushPendingWrites();

/** Await the pending write; rejects when it fails. */
export const flushCompanionChatPersistAsync = () => companionPersistStorage.flushPendingWritesAsync();
