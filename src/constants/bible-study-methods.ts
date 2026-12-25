/**
 * The 32 ways a day can be studied, in words for the person reading. The
 * server picks a day's method and holds the writing instructions; the app only
 * names the method, above the reading and on the page you go through by touch,
 * and explains it when the name above the reading is tapped.
 */
export interface BibleStudyMethod {
  /** The server's id, stored on the day as `studyMethod`. */
  id: string;
  /** What it is called, wherever the app names it. Short enough for the top of its page on a small phone. */
  name: string;
  /** What it is, in a sentence or two. */
  about: string;
  /** What to do with the passage, in order. */
  steps: readonly [string, string, string];
  /** The parts of the Bible it suits, to follow "Good for". */
  goodFor: string;
  level: 'easy' | 'deeper' | 'deepest';
}

const METHODS: readonly BibleStudyMethod[] = [
  {
    id: 'expository',
    name: 'Verse by verse',
    about: 'Go through the passage in order, one line at a time, and see what each line adds.',
    steps: [
      'Read one line and say what it does: tells, asks, warns, promises.',
      'Think about what it meant to the people who heard it first.',
      'Find the line that carries the most, and keep it with you.',
    ],
    goodFor: 'letters, laws and prophecy',
    level: 'deeper',
  },
  {
    id: 'inductive_oia',
    name: 'Inductive study',
    about: 'Look first and decide later. You find the meaning yourself, one question at a time.',
    steps: [
      'Look. What is on the page that is easy to rush past?',
      'Ask. What do those details show you about the meaning?',
      'Live it. Where does it touch your day?',
    ],
    goodFor: 'letters, stories and prophecy',
    level: 'deeper',
  },
  {
    id: 'word_study',
    name: 'Word study',
    about: 'Stay with one word until it opens up the whole passage.',
    steps: [
      'Pick the word that keeps catching your eye.',
      'See how the words around it shape what it means.',
      'Read the passage again with that word in mind.',
    ],
    goodFor: 'poems, letters and prophecy',
    level: 'deeper',
  },
  {
    id: 'rhetorical_analysis',
    name: 'How it is built',
    about: 'Bible writers planned their words. Notice how the passage is built, and what that helps you hear.',
    steps: [
      'Look for lines that repeat, mirror each other or suddenly turn.',
      'Find what sits in the middle, or what the end brings back from the start.',
      'Ask what the writer wanted you to notice by writing it that way.',
    ],
    goodFor: 'poems, stories and letters',
    level: 'deepest',
  },
  {
    id: 'manuscript',
    name: 'Manuscript',
    about: 'Read the passage without verse numbers or headings, the way it was first written.',
    steps: [
      'Read it straight through, as one piece.',
      'Notice where it changes direction, and where you would start a new paragraph.',
      'Choose the one sentence you would keep.',
    ],
    goodFor: 'letters, stories and the Gospels',
    level: 'deepest',
  },
  {
    id: 'typological',
    name: 'Foreshadowing',
    about: 'Some people and events in the Old Testament are early shadows of Jesus. See one, then see Him.',
    steps: [
      'Stay with the old story first, as it is told.',
      'Look for the person, act or object that points to something larger.',
      'See how Jesus is like it, and how He is greater.',
    ],
    goodFor: 'Old Testament stories, laws and prophecy',
    level: 'deeper',
  },
  {
    id: 'cross_reference',
    name: 'Cross-references',
    about: 'The Bible often explains itself. Follow one idea from this passage to others that share it.',
    steps: [
      'Say what today’s passage is about, in a sentence.',
      'Open a related passage and listen for the same idea.',
      'Come back, and see what is clearer now.',
    ],
    goodFor: 'any passage',
    level: 'deeper',
  },
  {
    id: 'historical_cultural',
    name: 'Life back then',
    about: 'Learn what the first hearers already knew about the places, customs and people in the passage.',
    steps: [
      'Notice a place, a custom or an object the passage names.',
      'Learn what it meant to the people who lived there.',
      'Read the passage again, as they would have heard it.',
    ],
    goodFor: 'the Gospels, stories, letters and laws',
    level: 'deeper',
  },
  {
    id: 'lectio_divina',
    name: 'Lectio divina',
    about: 'A very old way to pray with the Bible. You read a little, slowly, and let it speak to you.',
    steps: [
      'Read slowly, and notice the words that stay with you.',
      'Read again. Tell God what those words stir in you.',
      'Then stop, and rest quietly with Him.',
    ],
    goodFor: 'psalms, the Gospels and short passages',
    level: 'easy',
  },
  {
    id: 'ignatian_contemplation',
    name: 'Step inside',
    about: 'Picture yourself inside the story and meet God there. It comes from Ignatius of Loyola, 500 years ago.',
    steps: [
      'Imagine the place: what you see, hear and smell.',
      'Choose where you stand in the scene, and watch what happens.',
      'Talk with Jesus about what you saw, as you would with a friend.',
    ],
    goodFor: 'the Gospels and other stories',
    level: 'easy',
  },
  {
    id: 'scripture_meditation',
    name: 'Learn by heart',
    about: 'Take a verse or two with you through the day until you know them.',
    steps: [
      'Read the verse aloud a few times.',
      'Look away and say what you remember. Gaps are fine.',
      'Come back to it later today, and see how it sounds then.',
    ],
    goodFor: 'psalms, proverbs and short passages',
    level: 'easy',
  },
  {
    id: 'breath_prayer',
    name: 'Breath prayer',
    about: 'Pray a few words of the passage in time with your breathing.',
    steps: [
      'Take a short phrase from the passage.',
      'Pray the first half as you breathe in, the second as you breathe out.',
      'Repeat it gently, and stop whenever you like.',
    ],
    goodFor: 'psalms and short passages',
    level: 'easy',
  },
  {
    id: 'soap_journal',
    name: 'SOAP journal',
    about: 'Write four short parts: Scripture, Observation, Application and Prayer.',
    steps: [
      'Copy the line that stands out.',
      'Write what you see in it, and what it changes today.',
      'End with a short prayer.',
    ],
    goodFor: 'any passage',
    level: 'easy',
  },
  {
    id: 'verse_mapping',
    name: 'Verse mapping',
    about: 'Take a single verse and draw out everything around it.',
    steps: [
      'Mark the words that carry the verse.',
      'Add what surrounds it: who speaks, to whom, and where else the Bible says it.',
      'Write one way to live it.',
    ],
    goodFor: 'any verse',
    level: 'deeper',
  },
  {
    id: 'swedish_method',
    name: 'Swedish method',
    about: 'Mark the passage with three signs: a light, a question and an arrow.',
    steps: [
      'Light: mark what shines out to you.',
      'Question: mark what you don’t understand yet.',
      'Arrow: mark what it asks you to do.',
    ],
    goodFor: 'any passage',
    level: 'easy',
  },
  {
    id: 'discovery_bible_study',
    name: 'Discovery study',
    about: 'A few simple questions that anyone can answer, alone or with friends.',
    steps: [
      'Tell the story in your own words.',
      'Say what it shows about God, and about people.',
      'Choose one thing to do, and one person to tell.',
    ],
    goodFor: 'stories and the Gospels',
    level: 'easy',
  },
  {
    id: 'topical',
    name: 'One subject',
    about: 'Hear what several parts of the Bible say about the same subject.',
    steps: [
      'Read each passage on its own first.',
      'Notice what only that one says.',
      'See where they agree, and where one adds something new.',
    ],
    goodFor: 'subjects found across the Bible',
    level: 'deeper',
  },
  {
    id: 'character_study',
    name: 'One life',
    about: 'Follow one person in the Bible through what they chose, lost and learned.',
    steps: [
      'Watch what they do and say, at their best and at their worst.',
      'Find the moment when they have to choose.',
      'Ask where you face a choice like it.',
    ],
    goodFor: 'stories and the Gospels',
    level: 'easy',
  },
  {
    id: 'thematic_thread',
    name: 'One thread',
    about: 'Follow one idea through the Bible, and through your series, and watch it grow.',
    steps: [
      'Remember where the idea was before today.',
      'Find what today’s passage adds to it.',
      'Put it in one sentence to carry with you.',
    ],
    goodFor: 'ideas that run through several books',
    level: 'deeper',
  },
  {
    id: 'narrative_study',
    name: 'Story study',
    about: 'Follow the passage as a story: how it begins, tightens and turns.',
    steps: [
      'See who is there, and what is at stake.',
      'Stay with the trouble before it is solved.',
      'Find the turn, and ask what it shows about God.',
    ],
    goodFor: 'stories and the Gospels',
    level: 'easy',
  },
  {
    id: 'poetry_psalms',
    name: 'Hebrew poetry',
    about: 'Hebrew poems often speak in pairs of lines. Read slowly and feel where the poem turns.',
    steps: [
      'Read the lines in pairs. The second often echoes, answers or adds to the first.',
      'Let the pictures work before you explain them.',
      'Find where the feeling turns, often at a “but” or a “yet”.',
    ],
    goodFor: 'psalms and other poems',
    level: 'deeper',
  },
  {
    id: 'wisdom_study',
    name: 'Wisdom study',
    about: 'Proverbs, Ecclesiastes and Job think honestly about how life goes. Think along with them.',
    steps: [
      'Ask what the saying notices about life.',
      'Take it as wisdom about how life usually goes, not as a guarantee.',
      'Choose one small wise thing to do.',
    ],
    goodFor: 'Proverbs, Ecclesiastes and Job',
    level: 'deeper',
  },
  {
    id: 'prophetic_study',
    name: 'The prophets',
    about: 'Prophets brought God’s words to people, as warning and as hope. Hear them there first, then here.',
    steps: [
      'Find out who speaks, to whom, and what has gone wrong.',
      'Hear what it meant for them.',
      'See what has come true, what is still ahead, and what it says to you today.',
    ],
    goodFor: 'the prophets',
    level: 'deepest',
  },
  {
    id: 'epistle_study',
    name: 'Letter study',
    about: 'Letters like Paul’s were sent to real people with real problems. Follow what the writer is arguing.',
    steps: [
      'Ask what was going on for the people who opened it.',
      'Look for small words like “therefore” and “because”.',
      'See what God has done first, and what that asks of you.',
    ],
    goodFor: 'the letters of the New Testament',
    level: 'deeper',
  },
  {
    id: 'redemptive_historical',
    name: 'The whole story',
    about: 'The Bible tells one long story, from creation to all things made new. See where this passage stands in it.',
    steps: [
      'Ask what God has already done before this moment.',
      'Find what is still missing or broken.',
      'See how this passage leads toward Jesus, or grows out of what He has done.',
    ],
    goodFor: 'any passage',
    level: 'deepest',
  },
  {
    id: 'covenant_study',
    name: 'God’s promises',
    about: 'God binds Himself to people with promises, called covenants. Look at the one behind this passage.',
    steps: [
      'Find what God promises, and to whom.',
      'Look for a sign that goes with it, like the rainbow for Noah.',
      'See how God keeps His word, even when people don’t.',
    ],
    goodFor: 'Old Testament stories, laws, prophets and letters',
    level: 'deepest',
  },
  {
    id: 'parable_study',
    name: 'Parable study',
    about: 'Jesus told short stories with a surprise in them. Look for the surprise.',
    steps: [
      'See who is listening, and why Jesus tells it to them.',
      'Follow the story and find the turn nobody expected.',
      'Hold on to its main point. Not every detail means something.',
    ],
    goodFor: 'the parables of Jesus',
    level: 'deeper',
  },
  {
    id: 'lament_study',
    name: 'Lament',
    about: 'The Bible has prayers for when it hurts. This one lets you bring yours.',
    steps: [
      'Turn to God and say what is wrong, honestly.',
      'Ask Him for what you need.',
      'If trust or praise comes, say it. If not, stay where you are.',
    ],
    goodFor: 'psalms and Lamentations',
    level: 'easy',
  },
  {
    id: 'comparative_translation',
    name: 'Two translations',
    about: 'Read the same verse in the BSB and the KJV and see what each one brings out.',
    steps: [
      'Read the verse in one, then in the other.',
      'Find a word they translate differently.',
      'Ask what that difference helps you see.',
    ],
    goodFor: 'any verse, especially one you know well',
    level: 'easy',
  },
  {
    id: 'praying_psalms',
    name: 'Pray a psalm',
    about: 'Use a psalm as your own prayer.',
    steps: [
      'Find the lines you can say and mean today.',
      'Pray them as yours, with the people and worries of your own life in them.',
      'Leave out what isn’t yours today, and end quietly.',
    ],
    goodFor: 'the Psalms',
    level: 'easy',
  },
  {
    id: 'storytelling_renarration',
    name: 'The story retold',
    about: 'Hear the passage told again as if you were there.',
    steps: [
      'Listen to the story from start to finish.',
      'Notice what comes from the Bible, and what is only imagined.',
      'Tell it to someone in your own words.',
    ],
    goodFor: 'stories and the Gospels',
    level: 'easy',
  },
  {
    id: 'examen_with_scripture',
    name: 'Looking back',
    about: 'A quiet look back at your day beside a verse, also known as the examen.',
    steps: [
      'Go back through your day with God, from now to this morning.',
      'Thank Him for one good thing, and hand Him one hard thing.',
      'See where the verse met your day, and where you forgot it. Then let the day go.',
    ],
    goodFor: 'any passage, best in the evening',
    level: 'easy',
  },
];

/** By id. A day can carry an id this version doesn't know, so look before use. */
export const BIBLE_STUDY_METHODS: Readonly<Record<string, BibleStudyMethod | undefined>> =
  Object.fromEntries(METHODS.map((method) => [method.id, method]));

export const ALL_METHOD_IDS: readonly string[] = METHODS.map((method) => method.id);
