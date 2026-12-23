/**
 * Streaming paragraph splitter (WR-18).
 *
 * While a companion reply streams, everything before the LAST blank-line
 * boundary is a set of completed paragraphs: the rich block renderer's
 * paragraph pre-processing is line/paragraph-local, so parsing that prefix now
 * yields exactly the blocks the final render will produce. Rendering the
 * prefix through the real block renderer confines the end-of-stream reflow to
 * the trailing partial paragraph.
 *
 * Dependency-free (companion-limits.ts precedent).
 */
export function splitStreamingParagraphs(content: string): {
  stable: string;
  tail: string;
} {
  const boundary = content.lastIndexOf('\n\n');
  if (boundary === -1) {
    return { stable: '', tail: content };
  }

  // Consume the entire newline run in both directions: the stable prefix must
  // not end with blank lines and the tail must not start with them (either
  // would render as an empty paragraph).
  let stableEnd = boundary;
  while (stableEnd > 0 && content[stableEnd - 1] === '\n') {
    stableEnd -= 1;
  }
  let tailStart = boundary;
  while (tailStart < content.length && content[tailStart] === '\n') {
    tailStart += 1;
  }

  return {
    stable: content.slice(0, stableEnd),
    tail: content.slice(tailStart),
  };
}

/**
 * Text that arrived so far, made safe to render as finished markdown.
 *
 * A reply is formatted while it streams, so markers that are still being
 * written must not flash on screen: a link's raw data, half a reference, an
 * unclosed bold run, or a list marker with nothing after it. Everything the
 * reader has already seen stays; only unfinished markers are held back or
 * closed.
 */
export function settleStreamingText(content: string): string {
  // Links to a day become cards when the reply completes. Their raw data is
  // never shown, whether the marker is whole or still arriving.
  let text = content
    .replace(/\[\[deep_link:[\s\S]*?\]\]/g, '')
    .replace(/\[\[[\s\S]*$/, '')
    .replace(/\n{3,}/g, '\n\n');

  // "[Psalm 1" becomes a reference once its bracket closes. A long run after a
  // bracket is prose, not a reference, so it is left alone.
  text = text.replace(/\[[^\][\n]{0,40}$/, '');

  const lineStart = text.lastIndexOf('\n') + 1;
  let line = text.slice(lineStart);
  // A marker alone on the last line has no words yet.
  if (/^\s*(?:[-*>]|#{1,6}|\*\*|\d{1,2}\.)\s*$/.test(line)) line = '';
  // An opening marker with nothing after it, then any bold run still open.
  line = line.replace(/(^|\s)\*{1,2}$/, '$1');
  if ((line.match(/\*\*/g)?.length ?? 0) % 2 === 1) {
    line = line.endsWith('*') && !line.endsWith('**') ? `${line}*` : `${line.trimEnd()}**`;
  }

  return (text.slice(0, lineStart) + line).trimEnd();
}
