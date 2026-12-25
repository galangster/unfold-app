import { MEDITATIONS } from '../library';
import { DOOR_PLACES, doorAjar, HELP_DOOR, homeOf, meditationsIn, placeOf, SKY_PLACES } from '../places';

jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));

const ALL = [...SKY_PLACES, ...DOOR_PLACES];

describe('the skies and doors', () => {
  test.each(ALL.map((place) => [place.name, place] as const))('%s leads to a meditation', (_, place) => {
    const found = meditationsIn(place);
    expect(found.length).toBeGreaterThan(0);
    expect(new Set(found).size).toBe(found.length);
  });

  test('every meditation can be reached without searching', () => {
    const reached = new Set(ALL.flatMap(meditationsIn));
    expect(MEDITATIONS.filter((one) => !reached.has(one)).map(({ id }) => id)).toEqual([]);
  });

  test('one found by its name is shown in a place that has it', () => {
    expect(MEDITATIONS.filter((one) => !meditationsIn(homeOf(one)).includes(one)).map(({ id }) => id)).toEqual([]);
  });

  test('ids and names are not used twice', () => {
    expect(new Set(ALL.map(({ id }) => id)).size).toBe(ALL.length);
    expect(new Set(ALL.map(({ name }) => name)).size).toBe(ALL.length);
    expect(placeOf(HELP_DOOR)?.name).toBe('Need help now');
    expect(placeOf('nowhere')).toBeUndefined();
  });

  test('the door for the hour stands ajar', () => {
    const doors = new Set<string | null>([...DOOR_PLACES.map(({ id }) => id), null]);
    for (let hour = 0; hour < 24; hour++) expect(doors.has(doorAjar(hour))).toBe(true);
    expect(doorAjar(7)).toBe('mornings');
    expect(doorAjar(13)).toBeNull();
    expect(doorAjar(19)).toBe('evenings');
    expect(doorAjar(23)).toBe('sleep');
  });
});
