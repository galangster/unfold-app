/**
 * Chapter swipe in the Bible reader has no visible affordance. A one-time
 * hint (the next page looking in on its own) should play the first time ever
 * a chapter loads, persisted so it never replays, and it should respect
 * reduced motion.
 *
 * reader.tsx pulls in the full reader dependency graph (bible-db, gesture
 * handler, etc.), which is impractical to mock just to call one function —
 * so, matching this repo's existing convention for screen-embedded logic
 * (see reading-swipe-navigation-source.test.ts), this checks the decision
 * function and its wiring by reading the source.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const source = readFileSync(join(__dirname, '../../app/(tabs)/(bible)/reader.tsx'), 'utf8');

describe('the one-time look at the next page', () => {
  it('plays for a reader who has not seen it, unless motion is reduced', () => {
    expect(source).toContain('return !hasSeenHint && !reducedMotion;');
  });

  it('is over for good as soon as it has played, also when another chapter is opened', () => {
    const start = source.indexOf('const handlePeeked = useCallback(');
    const block = source.slice(start, source.indexOf('}, []);', start));
    expect(start).toBeGreaterThan(-1);
    expect(block).toContain('bibleReaderHints.set(HAS_SEEN_SWIPE_HINT_KEY, true)');
    expect(block).toContain('setPeeks(false)');
    expect(source).toContain('onPeeked={handlePeeked}');
  });
});
