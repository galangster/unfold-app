/** A reading's words without the marks for bold and italic. */
export const plainWords = (text: string): string => text.replace(/\*{1,2}([^*]+)\*{1,2}/g, '$1');
