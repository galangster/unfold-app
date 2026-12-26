import type { BibleTranslation } from './bible-db';

interface HeartVerse {
  reference: string;
  BSB: string;
  KJV: string;
}

/**
 * The verses of the widget "By heart", in the order it teaches them. Every one
 * is a whole verse, short enough for the smallest widget. A reader's place is
 * kept by number, so new verses go at the end. They live here and not in the
 * Bible's database because a widget is often shown before that is ready.
 */
const HEART_VERSES: readonly HeartVerse[] = [
  { reference: 'Psalm 23:1', BSB: 'The LORD is my shepherd; I shall not want.', KJV: 'The LORD is my shepherd; I shall not want.' },
  { reference: 'Psalm 56:3', BSB: 'When I am afraid, I put my trust in You.', KJV: 'What time I am afraid, I will trust in thee.' },
  { reference: 'Psalm 119:105', BSB: 'Your word is a lamp to my feet and a light to my path.', KJV: 'Thy word is a lamp unto my feet, and a light unto my path.' },
  { reference: '1 John 4:19', BSB: 'We love because He first loved us.', KJV: 'We love him, because he first loved us.' },
  { reference: 'Philippians 4:13', BSB: 'I can do all things through Christ who gives me strength.', KJV: 'I can do all things through Christ which strengtheneth me.' },
  { reference: 'Psalm 121:2', BSB: 'My help comes from the LORD, the Maker of heaven and earth.', KJV: 'My help cometh from the LORD, which made heaven and earth.' },
  { reference: 'Lamentations 3:23', BSB: 'They are new every morning; great is Your faithfulness!', KJV: 'They are new every morning: great is thy faithfulness.' },
  { reference: '1 Peter 5:7', BSB: 'Cast all your anxiety on Him, because He cares for you.', KJV: 'Casting all your care upon him; for he careth for you.' },
  { reference: 'Matthew 5:8', BSB: 'Blessed are the pure in heart, for they will see God.', KJV: 'Blessed are the pure in heart: for they shall see God.' },
  { reference: 'Psalm 46:1', BSB: 'God is our refuge and strength, an ever-present help in times of trouble.', KJV: 'God is our refuge and strength, a very present help in trouble.' },
  { reference: 'Psalm 51:10', BSB: 'Create in me a clean heart, O God, and renew a right spirit within me.', KJV: 'Create in me a clean heart, O God; and renew a right spirit within me.' },
  { reference: 'John 1:5', BSB: 'The Light shines in the darkness, and the darkness has not overcome it.', KJV: 'And the light shineth in darkness; and the darkness comprehended it not.' },
  { reference: 'Psalm 147:3', BSB: 'He heals the brokenhearted and binds up their wounds.', KJV: 'He healeth the broken in heart, and bindeth up their wounds.' },
  { reference: 'Matthew 11:28', BSB: 'Come to Me, all you who are weary and burdened, and I will give you rest.', KJV: 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.' },
  { reference: 'Hebrews 13:8', BSB: 'Jesus Christ is the same yesterday and today and forever.', KJV: 'Jesus Christ the same yesterday, and to day, and for ever.' },
  { reference: 'Psalm 118:24', BSB: 'This is the day that the LORD has made; we will rejoice and be glad in it.', KJV: 'This is the day which the LORD hath made; we will rejoice and be glad in it.' },
  { reference: 'Philippians 4:4', BSB: 'Rejoice in the Lord always. I will say it again: Rejoice!', KJV: 'Rejoice in the Lord alway: and again I say, Rejoice.' },
  { reference: 'John 10:11', BSB: 'I am the good shepherd. The good shepherd lays down His life for the sheep.', KJV: 'I am the good shepherd: the good shepherd giveth his life for the sheep.' },
  { reference: 'Genesis 1:1', BSB: 'In the beginning God created the heavens and the earth.', KJV: 'In the beginning God created the heaven and the earth.' },
  { reference: 'Psalm 62:1', BSB: 'In God alone my soul finds rest; my salvation comes from Him.', KJV: 'Truly my soul waiteth upon God: from him cometh my salvation.' },
  { reference: 'Matthew 5:14', BSB: 'You are the light of the world. A city on a hill cannot be hidden.', KJV: 'Ye are the light of the world. A city that is set on an hill cannot be hid.' },
  { reference: 'Proverbs 18:10', BSB: 'The name of the LORD is a strong tower; the righteous run to it and are safe.', KJV: 'The name of the LORD is a strong tower: the righteous runneth into it, and is safe.' },
  { reference: 'Colossians 3:2', BSB: 'Set your minds on things above, not on earthly things.', KJV: 'Set your affection on things above, not on things on the earth.' },
  { reference: 'Psalm 119:114', BSB: 'You are my hiding place and my shield; I put my hope in Your word.', KJV: 'Thou art my hiding place and my shield: I hope in thy word.' },
  { reference: 'Psalm 119:11', BSB: 'I have hidden Your word in my heart that I might not sin against You.', KJV: 'Thy word have I hid in mine heart, that I might not sin against thee.' },
  { reference: 'Psalm 90:12', BSB: 'So teach us to number our days, that we may present a heart of wisdom.', KJV: 'So teach us to number our days, that we may apply our hearts unto wisdom.' },
  { reference: 'Proverbs 16:3', BSB: 'Commit your works to the LORD and your plans will be achieved.', KJV: 'Commit thy works unto the LORD, and thy thoughts shall be established.' },
];

/** What a tap on the widget changes. The widget keeps it by itself, and the app hands it back. */
export type HeartProgress = {
  /** How many verses came before this one. */
  place?: number;
  /** 1, with the whole verse, to 7, with every word gone. */
  step?: number;
  /** The day on which the hidden words were looked at. They hide again on the next. */
  shownOn?: string;
};

export type HeartProps = HeartProgress & { verses: [reference: string, verse: string][] };

/**
 * What the widget is sent: every verse in the reader's translation, and how far
 * the widget had come. A phone may still hold a translation the app no longer
 * has, and then reads the BSB.
 */
export function heartProps(translation: BibleTranslation, before: Partial<HeartProps> | undefined): HeartProps {
  const verses = HEART_VERSES.map((verse): HeartProps['verses'][number] => [verse.reference, verse[translation] ?? verse.BSB]);
  // iOS stores the props as a property list, which has no null, so what was never tapped has no key.
  return {
    verses,
    ...(typeof before?.place === 'number' && { place: before.place }),
    ...(typeof before?.step === 'number' && { step: before.step }),
    ...(typeof before?.shownOn === 'string' && { shownOn: before.shownOn }),
  };
}
