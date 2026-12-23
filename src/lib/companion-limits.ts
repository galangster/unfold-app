/**
 * Companion message limits, kept dependency-free so UI components can import
 * them without pulling the streaming chat stack (expo/fetch) into their
 * module graph.
 *
 * The backend accepts 50k characters in total; the request keeps itself under
 * that (see companion-chat-request.ts), so this only limits one message.
 */
export const COMPANION_MESSAGE_MAX_CHARS = 4000;
