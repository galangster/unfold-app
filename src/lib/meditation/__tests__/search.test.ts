import { SKY_PLACES } from '../places';
import { findMeditation, helpNow, hourShelf, MEDITATIONS, SHARED, TOPICS, withTopic } from '../library';
import { searchMeditations } from '../search';

const found = (typed: string) => searchMeditations(typed, MEDITATIONS).map(({ id }) => id);

describe('finding a meditation in everyday words', () => {
  it.each([
    ['anxious', 'worry'],
    ['I’m so worried', 'worry'],
    ['cant sleep', null],
    ['insomnia', 'lie-down'],
    ['Psalm 23', 'shepherd'],
    ['ps 23', 'shepherd'],
    ['psalm 139:7', 'alone'],
    ['tired', 'weary'],
    ['forgive', 'forgiving'],
    ['luke', 'father-ran'],
    ['hesed', 'steadfast-love'],
    ['grief and loss', 'grief'],
    ['STORM', 'storm'],
  ])('%s', (typed, id) => {
    if (id) expect(found(typed)).toContain(id);
    else expect(found(typed)).toEqual([]);
  });

  it('puts the passage first when a passage is named', () => {
    expect(found('Psalm 23')[0]).toBe('shepherd');
    expect(found('mark 4')).toEqual(['storm']);
    expect(found('psalm 2')).not.toContain('shepherd');
  });

  it.each(['', '   ', 'the', 'i am', '???', 'zzz'])('finds nothing for %j', (typed) => expect(found(typed)).toEqual([]));
});

describe('the library', () => {
  it('has one of each id, and topics that exist', () => {
    expect(new Set(MEDITATIONS.map(({ id }) => id)).size).toBe(MEDITATIONS.length);
    const topics = new Set(TOPICS.map(({ id }) => id));
    for (const one of MEDITATIONS) one.topics.forEach((topic) => expect(topics).toContain(topic));
    for (const { id } of TOPICS) expect(withTopic(id).length).toBeGreaterThan(0);
    for (const { id } of SKY_PLACES) expect(withTopic(id).length).toBeGreaterThanOrEqual(2);
  });

  it('never carries the words of a passage', () => {
    const lines = [...Object.values(SHARED).flat(), ...MEDITATIONS.flatMap(({ says }) => Object.values(says ?? {}).flat(2))];
    expect(lines.filter(({ passage }) => passage).every(({ text }) => text === '')).toBe(true);
  });

  it('has several for right now', () => {
    expect(helpNow().length).toBeGreaterThan(3);
    expect(findMeditation('nothing')).toBeUndefined();
  });

  it('knows the hour', () => {
    expect([3, 4, 10, 11, 16, 17, 20, 21, 23].map(hourShelf)).toEqual(['sleep', 'morning', 'morning', null, null, 'evening', 'evening', 'sleep', 'sleep']);
  });
});
