export const LIFE_CONTEXT_MAX_LENGTH = 6000;
export const LIFE_CONTEXT_QUESTION = "What’s going on?";
export const LIFE_CONTEXT_INVITATION = "Talk about what’s going on, what you’re learning, or what you’d like to explore. It helps shape your devotionals.";

/** The same promise in one line, where the field itself says what to write. */
export const LIFE_CONTEXT_PROMISE = 'What you share here shapes your devotionals.';

/** Enough of the words to know them again. */
export function lifeContextExcerpt(text: string): string {
  const words = text.trim().replace(/\s+/g, ' ');
  const letters = [...words];
  return letters.length <= EXCERPT_LENGTH ? words : `${letters.slice(0, EXCERPT_LENGTH).join('').replace(/[\s,;:.]+\S*$/, '')}…`;
}
const EXCERPT_LENGTH = 140;

export function canSaveLifeContext(text: string): boolean {
  return text.length <= LIFE_CONTEXT_MAX_LENGTH;
}

/** A blank answer is no update: it leaves the saved context as it is. */
export function hasLifeContextAnswer(text: string): boolean {
  return text.trim().length > 0;
}
