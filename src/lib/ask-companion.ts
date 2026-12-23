/**
 * Takes a passage from the Bible or a reading into a new chat. The message is
 * begun for the reader ("About Psalm 13:1: ") and left for them to finish, so
 * nothing is sent that they did not write.
 */
import { companionDraftKey, readCompanionDraft, writeCompanionDraft } from './companion-drafts';
import { useCompanionChatStore } from './companion-chat-store';

let focusWanted = false;
/** The last beginning written here, dropped if the reader never added to it. */
let lastOpening = '';

export function beginQuestionAbout(reference: string): void {
  const opening = `About ${reference.trim()}: `;
  // Unsent words in an empty new chat move into the chat this starts.
  useCompanionChatStore.getState().startNewConversation();
  const draftKey = companionDraftKey(useCompanionChatStore.getState().activeConversationId);
  const unsent = readCompanionDraft(draftKey);
  const kept = lastOpening && unsent.startsWith(lastOpening) ? unsent.slice(lastOpening.length) : unsent;
  writeCompanionDraft(draftKey, opening + kept);
  lastOpening = opening;
  focusWanted = true;
}

/** True once after a question was begun, so the composer opens ready to type. */
export function takeComposerFocusRequest(): boolean {
  const wanted = focusWanted;
  focusWanted = false;
  return wanted;
}
