/**
 * Takes a passage from the Bible or a reading into a new chat. The chat opens
 * with the words themselves and questions to ask about them. Nothing is sent
 * until the reader asks, and what they send begins with the reference, so the
 * companion and the chat history both know what it was about.
 *
 * In memory only, like the unsent words it sits beside.
 */
import { create } from 'zustand';
import { useCompanionChatStore } from './companion-chat-store';

export interface AskedPassage {
  reference: string;
  text: string;
  translation: string;
}

/** The tab the reader came from, which still holds their place. */
export type AskedFrom = '(today)' | '(study)' | '(bible)';

interface AskedAbout extends AskedPassage {
  conversationId: string;
  from: AskedFrom;
}

const useAskedAbout = create<{ asked: AskedAbout | null }>(() => ({ asked: null }));

export function beginQuestionAbout(passage: AskedPassage, from: AskedFrom): void {
  // Unsent words in an empty new chat move into the chat this starts.
  useCompanionChatStore.getState().startNewConversation();
  const conversationId = useCompanionChatStore.getState().activeConversationId;
  if (!conversationId) return;
  useAskedAbout.setState({
    asked: {
      reference: passage.reference.trim(),
      text: passage.text.trim(),
      translation: passage.translation.trim().toUpperCase(),
      conversationId,
      from,
    },
  });
}

/** The passage a chat was opened about. Another chat has none. */
export function usePassageAskedAbout(conversationId: string | null): AskedAbout | null {
  return useAskedAbout(({ asked }) => (asked && asked.conversationId === conversationId ? asked : null));
}

/** Goes back to an ordinary new chat. Unsent words stay. */
export function forgetPassageAskedAbout(): void {
  useAskedAbout.setState({ asked: null });
}

/** What a question about a passage begins with when it is sent. */
export function passageOpening(reference: string): string {
  return `About ${reference}: `;
}

/** The explanation already says what the passage means. These go further. */
export const PASSAGE_QUESTIONS = [
  'What was happening when this was written?',
  'How does this fit with the rest of the chapter?',
  'Help me turn this into a prayer',
] as const;
