import { BIBLE_BOOKS } from '@/lib/bible-constants';
import { parseScriptureReferences } from '@/lib/scripture-parser';

describe('parseScriptureReferences', () => {
  it('treats Book N-M as one chapter-range reference', () => {
    const refs = parseScriptureReferences('Acts 5-7 is not theoretical.');
    expect(refs.map((ref) => ref.reference)).toEqual(['Acts 5-7']);
    expect(refs[0].startIndex).toBe(0);
    expect(refs[0].endIndex).toBe('Acts 5-7'.length);
  });

  it('still matches chapter-only, verse, and verse-range citations', () => {
    const refs = parseScriptureReferences(
      'Psalm 23, John 3:16, and Romans 8:28-30 still work.',
    );
    expect(refs.map((ref) => ref.reference)).toEqual([
      'Psalm 23',
      'John 3:16',
      'Romans 8:28-30',
    ]);
  });

  it('does not chip Acts 5 when -digit follows the chapter', () => {
    const refs = parseScriptureReferences('Read Acts 5-7 together.');
    expect(refs.map((ref) => ref.reference)).toEqual(['Acts 5-7']);
    expect(refs.some((ref) => ref.reference === 'Acts 5')).toBe(false);
  });

  it('keeps a range that ends in a later chapter whole', () => {
    const refs = parseScriptureReferences('Read Isaiah 52:13-53:12, then rest.');
    expect(refs.map((ref) => ref.reference)).toEqual(['Isaiah 52:13-53:12']);
  });

  it('keeps en-dash chapter ranges intact', () => {
    const refs = parseScriptureReferences('See Acts 5–7.');
    expect(refs.map((ref) => ref.reference)).toEqual(['Acts 5–7']);
  });

  it('finds a reference to every book of the Bible', () => {
    for (const { name } of BIBLE_BOOKS) {
      expect(parseScriptureReferences(`Read ${name} 1:1 today.`).map((ref) => ref.reference)).toEqual([`${name} 1:1`]);
    }
  });

  it('leaves everyday words before a number alone', () => {
    expect(parseScriptureReferences('He lost his job 3 years ago, hit the mark 10 times and acts 5 years old.')).toEqual([]);
    expect(parseScriptureReferences('Nutjob 5:1 is no book.')).toEqual([]);
    expect(parseScriptureReferences('Read Job 3, job 3:1 and psalm 23.').map((ref) => ref.reference)).toEqual(['Job 3', 'job 3:1', 'psalm 23']);
  });
});
