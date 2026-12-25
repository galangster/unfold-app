import type { BibleTranslation } from './bible-db';

interface HourVerse {
  reference: string;
  BSB: string;
  KJV: string;
}

/**
 * The verses of the widget "The hours": six parts of a day, each with one for
 * Sunday to Saturday. Every one is a whole verse, short enough to stand on the
 * Lock Screen uncut, and free of anything personal. They live here and not in
 * the Bible's database because a widget is often shown before that is ready.
 */
const HOUR_VERSES: readonly HourVerse[] = [
  // Night, from midnight
  { reference: 'Psalm 63:6', BSB: 'When I remember You on my bed, I think of You through the watches of the night.', KJV: 'When I remember thee upon my bed, and meditate on thee in the night watches.' },
  { reference: 'Psalm 121:4', BSB: 'Behold, the Protector of Israel will neither slumber nor sleep.', KJV: 'Behold, he that keepeth Israel shall neither slumber nor sleep.' },
  { reference: 'Psalm 74:16', BSB: 'The day is Yours, and also the night; You established the moon and the sun.', KJV: 'The day is thine, the night also is thine: thou hast prepared the light and the sun.' },
  { reference: 'Psalm 119:55', BSB: 'In the night, O LORD, I remember Your name, that I may keep Your law.', KJV: 'I have remembered thy name, O LORD, in the night, and have kept thy law.' },
  { reference: 'Psalm 56:3', BSB: 'When I am afraid, I put my trust in You.', KJV: 'What time I am afraid, I will trust in thee.' },
  { reference: 'Psalm 18:28', BSB: 'For You, O LORD, light my lamp; my God lights up my darkness.', KJV: 'For thou wilt light my candle: the LORD my God will enlighten my darkness.' },
  { reference: 'Psalm 119:148', BSB: 'My eyes anticipate the watches of night, that I may meditate on Your word.', KJV: 'Mine eyes prevent the night watches, that I might meditate in thy word.' },
  // Morning, from 5
  { reference: 'Psalm 118:24', BSB: 'This is the day that the LORD has made; we will rejoice and be glad in it.', KJV: 'This is the day which the LORD hath made; we will rejoice and be glad in it.' },
  { reference: 'Lamentations 3:23', BSB: 'They are new every morning; great is Your faithfulness!', KJV: 'They are new every morning: great is thy faithfulness.' },
  { reference: 'Psalm 57:8', BSB: 'Awake, my glory! Awake, O harp and lyre! I will awaken the dawn.', KJV: 'Awake up, my glory; awake, psaltery and harp: I myself will awake early.' },
  { reference: 'Psalm 119:147', BSB: 'I rise before dawn and cry for help; in Your word I have put my hope.', KJV: 'I prevented the dawning of the morning, and cried: I hoped in thy word.' },
  { reference: 'Isaiah 60:1', BSB: 'Arise, shine, for your light has come, and the glory of the LORD rises upon you.', KJV: 'Arise, shine; for thy light is come, and the glory of the LORD is risen upon thee.' },
  { reference: 'Psalm 97:11', BSB: 'Light shines on the righteous, gladness on the upright in heart.', KJV: 'Light is sown for the righteous, and gladness for the upright in heart.' },
  { reference: 'Psalm 19:1', BSB: 'The heavens declare the glory of God; the skies proclaim the work of His hands.', KJV: 'The heavens declare the glory of God; and the firmament sheweth his handywork.' },
  // Midday, from 11
  { reference: 'Psalm 121:5', BSB: 'The LORD is your keeper; the LORD is the shade on your right hand.', KJV: 'The LORD is thy keeper: the LORD is thy shade upon thy right hand.' },
  { reference: 'Psalm 37:5', BSB: 'Commit your way to the LORD; trust in Him, and He will do it.', KJV: 'Commit thy way unto the LORD; trust also in him; and he shall bring it to pass.' },
  { reference: 'Philippians 4:13', BSB: 'I can do all things through Christ who gives me strength.', KJV: 'I can do all things through Christ which strengtheneth me.' },
  { reference: 'Psalm 46:1', BSB: 'God is our refuge and strength, an ever-present help in times of trouble.', KJV: 'God is our refuge and strength, a very present help in trouble.' },
  { reference: 'Psalm 118:14', BSB: 'The LORD is my strength and my song, and He has become my salvation.', KJV: 'The LORD is my strength and song, and is become my salvation.' },
  { reference: 'Psalm 121:2', BSB: 'My help comes from the LORD, the Maker of heaven and earth.', KJV: 'My help cometh from the LORD, which made heaven and earth.' },
  { reference: 'Psalm 37:6', BSB: 'He will bring forth your righteousness like the dawn, your justice like the noonday sun.', KJV: 'And he shall bring forth thy righteousness as the light, and thy judgment as the noonday.' },
  // Afternoon, from 2
  { reference: 'Psalm 23:2', BSB: 'He makes me lie down in green pastures; He leads me beside quiet waters.', KJV: 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.' },
  { reference: '1 Peter 5:7', BSB: 'Cast all your anxiety on Him, because He cares for you.', KJV: 'Casting all your care upon him; for he careth for you.' },
  { reference: 'Psalm 119:105', BSB: 'Your word is a lamp to my feet and a light to my path.', KJV: 'Thy word is a lamp unto my feet, and a light unto my path.' },
  { reference: 'Psalm 33:22', BSB: 'May Your loving devotion rest on us, O LORD, as we put our hope in You.', KJV: 'Let thy mercy, O LORD, be upon us, according as we hope in thee.' },
  { reference: 'Psalm 29:11', BSB: 'The LORD gives His people strength; the LORD blesses His people with peace.', KJV: 'The LORD will give strength unto his people; the LORD will bless his people with peace.' },
  { reference: 'Matthew 11:28', BSB: 'Come to Me, all you who are weary and burdened, and I will give you rest.', KJV: 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.' },
  { reference: 'Psalm 116:7', BSB: 'Return to your rest, O my soul, for the LORD has been good to you.', KJV: 'Return unto thy rest, O my soul; for the LORD hath dealt bountifully with thee.' },
  // Sunset, from 5
  { reference: 'Psalm 107:1', BSB: 'Give thanks to the LORD, for He is good; His loving devotion endures forever.', KJV: 'O give thanks unto the LORD, for he is good: for his mercy endureth for ever.' },
  { reference: 'Psalm 104:19', BSB: 'He made the moon to mark the seasons; the sun knows when to set.', KJV: 'He appointed the moon for seasons: the sun knoweth his going down.' },
  { reference: 'Psalm 36:5', BSB: 'Your loving devotion, O LORD, reaches to the heavens, Your faithfulness to the clouds.', KJV: 'Thy mercy, O LORD, is in the heavens; and thy faithfulness reacheth unto the clouds.' },
  { reference: 'Psalm 103:8', BSB: 'The LORD is compassionate and gracious, slow to anger, abounding in loving devotion.', KJV: 'The LORD is merciful and gracious, slow to anger, and plenteous in mercy.' },
  { reference: 'Psalm 118:28', BSB: 'You are my God, and I will give You thanks. You are my God, and I will exalt You.', KJV: 'Thou art my God, and I will praise thee: thou art my God, I will exalt thee.' },
  { reference: 'Psalm 113:3', BSB: 'From where the sun rises to where it sets, the name of the LORD is praised.', KJV: 'From the rising of the sun unto the going down of the same the LORD’s name is to be praised.' },
  { reference: 'Psalm 104:33', BSB: 'I will sing to the LORD all my life; I will sing praise to my God while I have my being.', KJV: 'I will sing unto the LORD as long as I live: I will sing praise to my God while I have my being.' },
  // Evening, from 8
  { reference: 'Psalm 23:1', BSB: 'The LORD is my shepherd; I shall not want.', KJV: 'The LORD is my shepherd; I shall not want.' },
  { reference: 'Psalm 3:5', BSB: 'I lie down and sleep; I wake again, for the LORD sustains me.', KJV: 'I laid me down and slept; I awaked; for the LORD sustained me.' },
  { reference: 'Psalm 62:5', BSB: 'Rest in God alone, O my soul, for my hope comes from Him.', KJV: 'My soul, wait thou only upon God; for my expectation is from him.' },
  { reference: 'Psalm 34:8', BSB: 'Taste and see that the LORD is good; blessed is the man who takes refuge in Him!', KJV: 'O taste and see that the LORD is good: blessed is the man that trusteth in him.' },
  { reference: 'Psalm 121:3', BSB: 'He will not allow your foot to slip; your Protector will not slumber.', KJV: 'He will not suffer thy foot to be moved: he that keepeth thee will not slumber.' },
  { reference: 'Psalm 4:8', BSB: 'I will lie down and sleep in peace, for You alone, O LORD, make me dwell in safety.', KJV: 'I will both lay me down in peace, and sleep: for thou, LORD, only makest me dwell in safety.' },
  { reference: 'Psalm 73:26', BSB: 'My flesh and my heart may fail, but God is the strength of my heart and my portion forever.', KJV: 'My flesh and my heart faileth: but God is the strength of my heart, and my portion for ever.' },
];

/**
 * What the layout is sent: reference and verse, at part of the day times seven
 * plus weekday. A phone may still hold a translation the app no longer has, and
 * then reads the BSB.
 */
export function hourVerses(translation: BibleTranslation): [reference: string, verse: string][] {
  return HOUR_VERSES.map((verse) => [verse.reference, verse[translation] ?? verse.BSB]);
}
