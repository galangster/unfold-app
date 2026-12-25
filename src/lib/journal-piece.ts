/** Between two paragraphs of a journal field. */
const BREAK = '\n\n';
const paragraphs = (text: string) => (text ? text.split(BREAK) : []);

/** Where these paragraphs stand together in a text, the last time they do, or -1. */
const lastPlaceOf = (piece: readonly string[], text: readonly string[]): number => {
  if (piece.length === 0) return -1;
  for (let at = text.length - piece.length; at >= 0; at -= 1) {
    if (piece.every((paragraph, k) => text[at + k] === paragraph)) return at;
  }
  return -1;
};

/**
 * Puts a piece of writing in a journal field in the place of what was put there
 * before (`old`), or under everything else. `old` is only taken out where it
 * stands as whole paragraphs, so nothing that was written elsewhere, or came
 * from another device, is ever cut into. `mine` is what to give as `old` the
 * next time: nothing when the same words were already there.
 */
export function placePiece(field: string, old: string, piece: string): { field: string; mine: string } {
  const text = paragraphs(field);
  const was = paragraphs(old);
  const next = paragraphs(piece);
  const at = lastPlaceOf(was, text);
  const besides = at < 0 ? text : [...text.slice(0, at), ...text.slice(at + was.length)];
  if (next.length === 0 || lastPlaceOf(next, besides) >= 0) return { field: besides.join(BREAK), mine: '' };
  const to = at < 0 ? besides.length : at;
  return { field: [...besides.slice(0, to), ...next, ...besides.slice(to)].join(BREAK), mine: piece };
}
