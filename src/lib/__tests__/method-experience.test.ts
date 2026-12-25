import { chapterOf, parseMethodExperience, quotesStand, verseList, type MethodExperience } from '../method-experience';
import { METHOD_SAMPLES } from '../method-experience-samples';

const sample = (id: string) => METHOD_SAMPLES.find((s) => s.id === id)!;
/** A fresh copy, as it would come from the server. */
const raw = (id: string) => JSON.parse(JSON.stringify(sample(id).experience)) as Record<string, any>;

describe('parseMethodExperience', () => {
  it.each(METHOD_SAMPLES.map((s) => [s.id]))('reads the %s sample back unchanged', (id) => {
    expect(parseMethodExperience(sample(id).experience.method, raw(id))).toEqual(sample(id).experience);
  });

  it('gives nothing for a method that has no screen, or no payload', () => {
    expect(parseMethodExperience('soap', raw('lectio'))).toBeNull();
    expect(parseMethodExperience(undefined, raw('lectio'))).toBeNull();
    for (const payload of [undefined, null, 'text', [], {}]) expect(parseMethodExperience('lectio_divina', payload)).toBeNull();
  });

  it('keeps every line on one line, whatever breaks came with it', () => {
    const payload = raw('lectio');
    payload.phrases[0].text = ' In God\n\n\u200Balone ';
    expect(parseMethodExperience('lectio_divina', payload)).toMatchObject({ phrases: expect.arrayContaining([expect.objectContaining({ text: 'In God alone' })]) });
  });

  it('takes the method from the day, never from the payload', () => {
    expect(parseMethodExperience('narrative_study', raw('lectio'))).toBeNull();
  });

  it.each<[string, string, (r: Record<string, any>) => void]>([
    ['a phrase with no thought', 'lectio', (r) => { delete r.phrases[1].thought; }],
    ['a phrase too long for a line', 'lectio', (r) => { r.phrases[0].text = 'a'.repeat(43); }],
    ['too few phrases', 'lectio', (r) => { r.phrases.length = 2; }],
    ['too many phrases', 'lectio', (r) => { r.phrases.push(r.phrases[0]); }],
    ['no translation', 'lectio', (r) => { delete r.translation; }],
    ['an empty line', 'poetry', (r) => { r.pairs[0].morning = '  '; }],
    ['a verse that is not a number', 'poetry', (r) => { r.pairs[0].verse = '5'; }],
    ['no closing line', 'poetry', (r) => { r.after = null; }],
    ['a phrase of marks alone', 'lectio', (r) => { r.phrases[0].text = '...'; }],
    ['a quote inside a thought', 'lectio', (r) => { r.phrases[0].thought = 'He says, \u201CCome to Me.\u201D'; }],
    ['a quote inside the meaning', 'narrative', (r) => { r.meaning = 'God says, "Wait."'; }],
    ['no turn', 'narrative', (r) => { delete r.turn; }],
    ['no question', 'narrative', (r) => { r.question = ''; }],
  ])('refuses %s', (_name, id, spoil) => {
    const payload = raw(id);
    spoil(payload);
    expect(parseMethodExperience(sample(id).experience.method, payload)).toBeNull();
  });
});

describe('quotesStand', () => {
  it.each(METHOD_SAMPLES.map((s) => [s.id]))('finds every quote of the %s sample in its verses', (id) => {
    expect(quotesStand(sample(id).experience, sample(id).verses)).toBe(true);
  });

  const changed = (id: string, spoil: (r: Record<string, any>) => void) => {
    const payload = raw(id);
    spoil(payload);
    return quotesStand(payload as MethodExperience, sample(id).verses);
  };

  it('refuses words that are not in the passage', () => {
    expect(changed('lectio', (r) => { r.phrases[0].text = 'In God only'; })).toBe(false);
    expect(changed('poetry', (r) => { r.pairs[2].morning = 'into singing;'; })).toBe(false);
    expect(changed('narrative', (r) => { r.turn.text = 'My God shut the mouths of the lions.'; })).toBe(false);
  });

  it('refuses the right words under the wrong verse', () => {
    expect(changed('poetry', (r) => { r.pairs[0].verse = 11; })).toBe(false);
  });

  it('refuses phrases out of the passage’s order', () => {
    expect(changed('lectio', (r) => { r.phrases.reverse(); })).toBe(false);
  });

  it('refuses a story told out of order, or a step told twice', () => {
    expect(changed('narrative', (r) => { r.beats[0].verse = 20; })).toBe(false);
    expect(changed('narrative', (r) => { r.beats.reverse(); })).toBe(false);
    // Both are in verse 20, the wrong way around.
    expect(changed('narrative', (r) => { r.beats.splice(4, 2, r.beats[5], r.beats[4]); })).toBe(false);
    expect(changed('narrative', (r) => { r.turn = r.beats[5]; })).toBe(false);
  });

  it('refuses a morning that is its own night, or comes before it', () => {
    expect(changed('poetry', (r) => { r.pairs[0].morning = r.pairs[0].night; })).toBe(false);
    expect(changed('poetry', (r) => { const { night, morning } = r.pairs[0]; Object.assign(r.pairs[0], { night: morning, morning: night }); })).toBe(false);
  });

  it('refuses a quote that stops at an apostrophe', () => {
    const experience = { ...raw('narrative'), beats: [{ verse: 1, text: 'The man' }], turn: { verse: 2, text: 'He ran.' } } as unknown as MethodExperience;
    expect(quotesStand(experience, [{ verse: 1, text: 'The man\u2019s son was ill.' }, { verse: 2, text: 'He ran.' }])).toBe(false);
    expect(quotesStand(experience, [{ verse: 1, text: 'He said, \u2018The man\u2019 and left.' }, { verse: 2, text: 'He ran.' }])).toBe(true);
  });

  it('refuses a quote that stops inside a word', () => {
    expect(changed('lectio', (r) => { r.phrases[0].text = 'In God al'; })).toBe(false);
  });

  it('reads curly and straight marks as the same', () => {
    expect(changed('narrative', (r) => { r.turn.text = 'I have done no wrong against you, O king."'; })).toBe(true);
  });

  it('refuses everything when the passage could not be found', () => {
    expect(quotesStand(sample('lectio').experience, [])).toBe(false);
  });
});

it('names the verses quoted', () => {
  expect(chapterOf('Psalm 30:1-12')).toBe('Psalm 30');
  expect(chapterOf('1 John 4')).toBe('1 John 4');
  expect(verseList('Psalm 30', [5, 5, 11])).toBe('Psalm 30:5, 11');
});
