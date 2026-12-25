import { pickFromBag } from '@/lib/variation-bag';

/**
 * What a finished day's sun comes up over, each from the passage beside it. The
 * reader is not told which: it is there for whoever knows it. `land-shaders`
 * draws them, with the files in `components/light/lands`, and `land-stone` builds what in them is made of stone.
 */
const FIRST = {
  /** "I lift up my eyes to the hills." */
  hills: 'Psalm 121:1',
  /** "He leads me beside quiet waters." */
  lake: 'Psalm 23:2',
  /** "Its gates will never be shut at the end of the day." */
  city: 'Revelation 21:25',
  /** "With walls of water on their right and on their left." */
  sea: 'Exodus 14:22',
  /** "A ladder that rested on the earth with its top reaching up to heaven." */
  ladder: 'Genesis 28:12',
  /** "In a pillar of fire to give them light by night." */
  pillar: 'Exodus 13:21',
  /** "Now look to the heavens and count the stars, if you are able." */
  stars: 'Genesis 15:5',
  /** "He is like a tree planted by streams of water." */
  tree: 'Psalm 1:3',
  /** "Look at the fields, for they are ripe for harvest." */
  field: 'John 4:35',
  /** "And the wind died down, and it was perfectly calm." */
  storm: 'Mark 4:39',
  /** "They will mount up with wings like eagles." */
  wings: 'Isaiah 40:31',
  /** "A river of the water of life, as clear as crystal." */
  river: 'Revelation 22:1',
  /** "The veil of the temple was torn in two from top to bottom." */
  veil: 'Matthew 27:51',
  /** "Like the first gleam of dawn, shining brighter and brighter until midday." */
  path: 'Proverbs 4:18',
} as const;

const PLACES = {
  /** "He made the moon to mark the seasons." */
  moon: 'Psalm 104:19',
  /** "Consider how the lilies of the field grow." */
  lilies: 'Matthew 6:28',
  /** "I am the vine and you are the branches." */
  vines: 'John 15:5',
  /** "A bruised reed He will not break." */
  reeds: 'Isaiah 42:3',
  /** "While the morning stars sang together." */
  morning: 'Job 38:7',
  /** "So that the birds of the air come and nest in its branches." */
  nest: 'Matthew 13:32',
} as const;
export type PlaceName = keyof typeof PLACES;

const SIGNS = {
  /** "I have set My rainbow in the clouds." */
  bow: 'Genesis 9:13',
  /** "The bush ablaze with fire, but it was not consumed." */
  bush: 'Exodus 3:2',
  /** "Deep calls to deep in the roar of Your waterfalls." */
  falls: 'Psalm 42:7',
  /** "Make seven lamps and set them up on the lampstand." */
  lampstand: 'Exodus 25:37',
  /** "The heavens declare the glory of God." */
  aurora: 'Psalm 19:1',
  /** "Their workmanship looked like a wheel within a wheel." */
  wheels: 'Ezekiel 1:16',
  /** "The star they had seen in the east went ahead of them until it stood over the place." */
  bethlehem: 'Matthew 2:9',
} as const;
export type SignName = keyof typeof SIGNS;

const WONDERS = {
  /** "You anoint my head with oil; my cup overflows." */
  cup: 'Psalm 23:5',
  /** "Jesus went out to them, walking on the sea." */
  steps: 'Matthew 14:25',
  /** "Cast the net on the right side of the boat, and you will find some." */
  net: 'John 21:6',
  /** "An angel of the Lord descended from heaven, rolled away the stone, and sat on it." */
  tomb: 'Matthew 28:2',
  /** "They saw tongues like flames of fire that separated and came to rest on each of them." */
  tongues: 'Acts 2:3',
  /** "Awake, O harp and lyre! I will awaken the dawn." */
  harp: 'Psalm 57:8',
  /** "Rain and snow fall from heaven and do not return without watering the earth." */
  snow: 'Isaiah 55:10',
} as const;
export type WonderName = keyof typeof WONDERS;

const PROMISES = {
  /** "There is a cloud as small as a man's hand rising from the sea." */
  cloud: '1 Kings 18:44',
  /** "The seed sprouts and grows, though he knows not how." */
  seed: 'Mark 4:27',
  /** "So he formed it into another vessel, as it seemed best for him to do." */
  potter: 'Jeremiah 18:4',
  /** "A fount of water springing up to eternal life." */
  spring: 'John 4:14',
  /** "Now the LORD had appointed a great fish to swallow Jonah." */
  fish: 'Jonah 1:17',
  /** "Make a straight highway for our God in the desert." */
  dunes: 'Isaiah 40:3',
} as const;
export type PromiseName = keyof typeof PROMISES;

const LAND_PASSAGES = { ...FIRST, ...PLACES, ...SIGNS, ...WONDERS, ...PROMISES };
export type LandName = keyof typeof LAND_PASSAGES;
export const LANDS = Object.keys(LAND_PASSAGES) as LandName[];

/** The land of one day of a series: every land once before any comes back, in an order of the series' own. */
export const landFor = (seriesId: string, day: number): LandName => pickFromBag(LANDS, `${seriesId}|land`, Math.max(0, day - 1)) ?? LANDS[0];

/** The land on one calendar day once the series is finished: every one but its last, each once before any comes back. */
export const landAfter = (seriesId: string, date: number, last: LandName): LandName => pickFromBag(LANDS.filter((land) => land !== last), `${seriesId}|after`, date) ?? last;

/** The lands that answer a finger once their scene is over. */
const ANSWERING: ReadonlySet<LandName> = new Set(['lake', 'field', 'stars']);
export const answersTouch = (name: LandName): boolean => ANSWERING.has(name);
