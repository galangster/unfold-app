import { preventOrphan } from '../cn';
import { readingWrapCSS, wrapEnding } from '../good-rag';

it('keeps original whitespace and manual line breaks when binding a paragraph end', () => {
  const original = ' The  way is open.\r\n\r\nA moment of peace.  ';
  const once = preventOrphan(original);
  expect(once).toBe(' The  way is\u00a0open.\r\n\r\nA moment of\u00a0peace.  ');
  expect(preventOrphan(once)).toBe(once);
  expect(once.replace(/\u00a0/g, ' ')).toBe(original);
});

it('keeps escaped copy and inline references searchable at the same offsets', () => {
  const ref = '<span data-ref="Psalm 23:2">Psalm 23:2</span>';
  const html = ref + ' says &ldquo;green pastures.&rdquo;';
  const wrapped = wrapEnding(html);
  expect(wrapped).toBe(ref + ' says <span class="word-pair">&ldquo;green pastures.&rdquo;</span>');
  expect(wrapped.replace(/<[^>]*>/g, '')).toBe(html.replace(/<[^>]*>/g, ''));
  expect(wrapEnding('Read ' + ref)).toBe('Read ' + ref);
  const punctuation = 'Read <strong>this</strong>. Listen.';
  expect(wrapEnding(punctuation)).toBe(punctuation);
  expect(wrapEnding(ref + ', quietly.')).toBe(ref + ', quietly.');
});

it('keeps iOS from enlarging a wide page around the words that are held together', () => {
  // The phone enlarges long lines but passes over inline blocks, such as the last two words.
  expect(readingWrapCSS).toContain('.word-pair { display: inline-block;');
  expect(readingWrapCSS).toContain('-webkit-text-size-adjust: 100%');
});
