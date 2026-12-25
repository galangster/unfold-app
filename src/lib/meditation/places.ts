import type { DoorName, SkyName } from '@/components/meditation/scenes/scenes';
import { findMeditation, helpNow, hourShelf, withTopic } from './library';
import type { Meditation } from './model';

/**
 * The two ways into the meditations. A sky is a way someone feels, and a door is
 * a place out of the Bible that leads to everything else.
 */

interface Entry {
  id: string;
  name: string;
  /** Said under its name, with the passage it comes from. */
  line: string;
  reference: string;
}

export interface SkyPlace extends Entry {
  kind: 'sky';
  scene: SkyName;
  /** How far down the sky its tile looks, in the sky's own points. */
  shows: number;
}

export interface DoorPlace extends Entry {
  kind: 'door';
  scene: DoorName;
  topics: readonly string[];
  /** The sky on the other side. */
  beyond: SkyName;
  /** Where its light stands in the drawing, which is where someone walks in. */
  light: readonly [number, number];
}

export type Place = SkyPlace | DoorPlace;

const sky = (id: string, name: string, scene: SkyName, line: string, reference: string, shows: number): SkyPlace => ({ kind: 'sky', id, name, scene, line, reference, shows });

/** STAND-IN words, as in the library. */
export const SKY_PLACES: readonly SkyPlace[] = [
  sky('overwhelmed', 'Overwhelmed', 'flood', 'Stronger than the waves.', 'Psalm 93:4', 196),
  sky('angry', 'Angry', 'thunder', 'His voice is over the thunder.', 'Psalm 29:3', 96),
  sky('anxious', 'Anxious', 'wind', 'Even the wind does what He says.', 'Mark 4:41', 196),
  sky('restless', 'Restless', 'whirlwind', 'He was not in the wind.', '1 Kings 19:11', 176),
  sky('grieving', 'Grieving', 'rain', 'He keeps every tear.', 'Psalm 56:8', 226),
  sky('lonely', 'Lonely', 'snow', 'The dark is not dark to Him.', 'Psalm 139:12', 290),
  sky('unsure', 'Unsure', 'fog', 'Enough light for the next step.', 'Psalm 119:105', 334),
  sky('weary', 'Weary', 'heat', 'Shade from the heat.', 'Isaiah 25:4', 210),
  sky('hopeful', 'Hopeful', 'rainbow', 'He has set His bow in the cloud.', 'Genesis 9:13', 224),
  sky('grateful', 'Grateful', 'morning', 'This is the day He made.', 'Psalm 118:24', 178),
];

const door = (id: string, name: string, scene: DoorName, line: string, reference: string, topics: readonly string[], beyond: SkyName, light: readonly [number, number]): DoorPlace =>
  ({ kind: 'door', id, name, scene, line, reference, topics, beyond, light });

export const HELP_DOOR = 'help';

export const DOOR_PLACES: readonly DoorPlace[] = [
  door('mornings', 'Mornings', 'stair', 'A stair, and the gate of heaven at the top.', 'Genesis 28:17', ['morning'], 'morning', [0, -51]),
  door('new', 'New to this', 'house', 'Someone is at the door.', 'Revelation 3:20', ['starting'], 'morning', [-14, 17]),
  door('evenings', 'Evenings', 'tent', 'Shade, water, and time to sit down.', 'Genesis 18:1–4', ['evening'], 'heat', [0, 30]),
  door('facing', 'What I’m facing', 'sea', 'There is a way through.', 'Exodus 14:22', ['waiting', 'decisions', 'forgiveness', 'starting-again'], 'rainbow', [0, -27]),
  door('story', 'Into the story', 'tomb', 'The stone is already moved.', 'Mark 16:4', [], 'morning', [0, 22]),
  door('faith', 'Growing in faith', 'garden', 'Come into the garden.', 'Song of Songs 4:16', ['faith', 'trust'], 'morning', [0, 24]),
  door('god', 'Who God is', 'gates', 'Lift up your heads, you gates.', 'Psalm 24:7', ['god'], 'morning', [0, 16]),
  door('sleep', 'Sleep', 'sheepfold', 'The shepherd is awake.', 'John 10:9', ['sleep'], 'snow', [0, 39]),
  door(HELP_DOOR, 'Need help now', 'cleft', 'Room enough to hide in.', 'Exodus 33:22', [], 'rain', [5, 8]),
];

export const placeOf = (id: string | undefined): Place | undefined =>
  id === undefined ? undefined : SKY_PLACES.find((one) => one.id === id) ?? DOOR_PLACES.find((one) => one.id === id);

const once = (list: readonly Meditation[]): readonly Meditation[] => [...new Set(list)];

/** What is found there, the one it offers first at the front. */
export function meditationsIn(place: Place): readonly Meditation[] {
  if (place.id === HELP_DOOR) return helpNow();
  if (place.kind === 'sky') return withTopic(place.id);
  if (place.id === 'story') return ['father-ran', 'storm', 'garden'].flatMap((id) => findMeditation(id) ?? []);
  return once(place.topics.flatMap(withTopic));
}

/** The place a meditation found by its name is shown in. */
export const homeOf = (one: Meditation): Place =>
  SKY_PLACES.find((place) => one.topics.includes(place.id)) ??
  DOOR_PLACES.find((place) => meditationsIn(place).includes(one)) ??
  DOOR_PLACES[0]!;

/** The door that stands ajar at this hour, or none in the middle of the day. */
export const doorAjar = (hour: number): string | null => {
  const shelf = hourShelf(hour);
  return shelf === 'morning' ? 'mornings' : shelf === 'evening' ? 'evenings' : shelf;
};
