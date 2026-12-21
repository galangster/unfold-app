/** Keep the last two words together when they fit. Leave DOM text and offsets intact
 * for Rangy, bookmark lookup, copy and sharing. Input must already be escaped. */
export function wrapEnding(html: string): string {
  const start = html.lastIndexOf('>') + 1;
  // Require an actual space. A suffix just after a tag can start with punctuation.
  const tail = html.slice(start).replace(/ ([^\s<>]+ [^\s<>]+)([ \t]*)$/,
    ' <span class="word-pair">$1</span>$2');
  return html.slice(0, start) + tail;
}

export const readingWrapCSS = `
  p, li, blockquote, .pull-quote { text-wrap: pretty; overflow-wrap: anywhere; widows: 2; orphans: 2; }
  h1, h2, h3, .section-header, .pull-quote { text-wrap: balance; }
  .word-pair { display: inline-block; max-width: 100%; text-wrap: wrap; }
`;
