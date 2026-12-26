import sample from '../sample.json';
import { AHEAD, hopFrom, lastBegun, loudAt, phrasesOf, sentenceAt, sentencesOf, textOf, wordsOf, type Narration } from '../model';

const narration = sample as Narration;
const sentences = sentencesOf(narration);
const words = wordsOf(narration);

describe('the sample reading', () => {
  it('has every word in order, inside its sentence and inside the sound', () => {
    words.forEach((word, i) => {
      expect(word.to).toBeGreaterThanOrEqual(word.from);
      if (i) expect(word.from).toBeGreaterThanOrEqual(words[i - 1]!.from);
    });
    sentences.forEach(({ from, to, words: said }) => {
      expect(from).toBeLessThanOrEqual(said[0]!.from);
      expect(to).toBeGreaterThanOrEqual(said.at(-1)!.to - 0.01);
    });
    expect(words.at(-1)!.to).toBeLessThanOrEqual(narration.seconds);
  });

  it('tells how loud the voice is for as long as it lasts', () => {
    expect(narration.loudness).toMatch(/^[0-l]+$/);
    expect(Math.abs(narration.loudness.length / 50 - narration.seconds)).toBeLessThan(0.1);
  });
});

describe('sentencesOf', () => {
  it('counts each sentence’s first word through the whole reading', () => {
    sentences.forEach(({ first, words: said }) => expect(words[first]).toEqual(said[0]));
    expect(sentences[0]!.kind).toBe('title');
  });
});

describe('lastBegun', () => {
  it.each([[-1, -1], [0, 0], [1.9, 0], [2, 1], [99, 2]])('at %s is %s', (now, at) => expect(lastBegun([0, 2, 5], now)).toBe(at));
  it('is nothing in an empty list', () => expect(lastBegun([], 3)).toBe(-1));
});

describe('loudAt', () => {
  // `0` is silence, `N` half as loud as it gets, and `l` the loudest.
  it('goes evenly from one look to the next', () => {
    expect(loudAt('0Nl', 0)).toBe(0);
    expect(loudAt('0Nl', 0.02)).toBeCloseTo(0.5);
    expect(loudAt('0Nl', 0.03)).toBeCloseTo(0.75);
  });
  it('is silent outside the reading', () => {
    expect(loudAt('ll', -1)).toBe(0);
    expect(loudAt('ll', 9)).toBe(0);
  });
});

describe('going back and on by a sentence', () => {
  const [one, two, three] = [sentences[2]!, sentences[3]!, sentences[4]!];
  it('goes back to the start of the sentence once it is well under way', () => expect(hopFrom(sentences, two.from + 2, -1)).toBe(two.from));
  it('goes to the one before when it has only just begun', () => expect(hopFrom(sentences, two.from + 0.5, -1)).toBe(one.from));
  it('goes on to the next', () => expect(hopFrom(sentences, two.from + 2, 1)).toBe(three.from));
  it('stays inside the reading', () => {
    expect(hopFrom(sentences, 0, -1)).toBe(sentences[0]!.from);
    expect(hopFrom(sentences, narration.seconds, 1)).toBe(sentences.at(-1)!.from);
  });
  it('takes a sentence to have begun just before its first sound', () => expect(sentenceAt(sentences, two.from - AHEAD + 0.01)).toBe(3));
});

describe('phrasesOf', () => {
  it.each([40, 70, 120])('says every word once, with at most %s letters where that can be', (most) => {
    const phrases = phrasesOf(sentences, most);
    expect(phrases.flatMap((phrase) => phrase.words)).toEqual(words);
    phrases.filter((phrase) => phrase.words.length > 3).forEach((phrase) => expect(textOf(phrase).length).toBeLessThanOrEqual(most));
  });
  it('would rather cut where the voice breathes', () => {
    const said = 'one two three four, five six seven eight nine ten'.split(' ').map((text, i) => ({ text, from: i, to: i + 1 }));
    const phrases = phrasesOf([{ kind: 'paragraph', part: 0, first: 0, from: 0, to: 10, words: said }], 40);
    expect(phrases.map(textOf)).toEqual(['one two three four,', 'five six seven eight nine ten']);
  });
});
