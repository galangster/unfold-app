import { ANSWER_VERSES, TOUCHED_VERSES, verseAt, versesFor } from '../answer-verses';
import { VERSE_COUNT } from '@/components/light/verse-lights';
import { OWN_LIGHTS } from '@/components/light/verse-lights-shader';

jest.mock('@shopify/react-native-skia', () => ({ Skia: { RuntimeEffect: { Make: () => ({}) } } }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));

describe('the verses that answer', () => {
  it('quotes each one word for word', () => {
    for (const { n, says } of ANSWER_VERSES) expect(verseAt(n)?.text).toContain(says);
  });

  it('holds only whole verses of the Bible', () => {
    for (const n of TOUCHED_VERSES) {
      const verse = verseAt(n);
      expect(n).toBeLessThan(VERSE_COUNT);
      expect(verse?.reference).toMatch(/^[1-3]? ?[A-Z][A-Za-z ]+ \d+:\d+$/);
      expect((verse?.text.match(/“/g) ?? []).length).toBe((verse?.text.match(/”/g) ?? []).length);
    }
  });

  it('lights one verse for each answer and never more than the field can hold', () => {
    const all = versesFor({
      name: 'Sam', aboutMe: 'A dad', faithBackground: 'growing', lifeStage: 'midlife', aspiration: 'Less worry',
      obstacles: ['busy', 'distracted', 'alone', 'doubt', 'guilt'],
    });
    expect(all).toHaveLength(OWN_LIGHTS);
    expect(all.filter(({ step }) => step === 'obstacles').map(({ verse }) => verse.n)).toEqual([24212, 24558, 28102]);
    expect(new Set(all.map(({ verse }) => verse.n)).size).toBe(OWN_LIGHTS);
  });

  it('lights nothing before there is an answer', () => {
    expect(versesFor({ name: ' ', obstacles: [] })).toEqual([]);
  });
});
