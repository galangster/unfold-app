/**
 * What each study method's page holds, said once: how it is read, how long its
 * lines may be, and which of them are the Bible's own words. The server keeps
 * the same file, byte for byte, and asks its writer for exactly these shapes, so
 * nothing is written that the app would turn away.
 *
 * Nothing in here trusts what it is given. A part that is missing, too long or
 * the wrong kind makes the whole page null, and the reader keeps the ordinary
 * reading. Every line read as a quote is also noted in `Said`, to be looked up in
 * the Bible text before the page is shown.
 */

export interface Verse { verse: number; text: string }

/** Words of the day's passage, in one verse of it. */
export interface Quote { verse: number; text: string }
/** Words from anywhere in the Bible, with where they stand. */
export interface Cite { ref: string; text: string }

/** What a page says and in whose words, for looking up, and what was wrong with it. */
export interface Said {
  day: Quote[];
  cites: Cite[];
  /** The day's verses in the other translation the app holds. */
  other: Quote[];
  /** The writer's own lines. */
  own: string[];
  /** Why the page can't be shown, in words a writer can act on. */
  faults: string[];
}
const nothing = (): Said => ({ day: [], cites: [], other: [], own: [], faults: [] });

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value);

/** One part of a page: the JSON it is asked for in, and how it is read. */
export interface Shape<T> {
  schema: Raw;
  read: (raw: unknown, said: Said) => T | null;
}
type Of<S> = S extends Shape<infer T> ? T : never;

const LETTER = /\p{L}/u;
const UNQUOTED = /["\u201C\u201D\u00AB\u00BB]/;
const wrong = (said: Said, why: string) => { said.faults.push(why); return null; };

/** One run of text. A line break or a hidden character inside it would push the page apart. */
const run = (value: unknown, most: number, said: Said): string | null => {
  const text = typeof value === 'string' ? value.replace(/[\s\p{C}]+/gu, ' ').trim() : '';
  if (!LETTER.test(text)) return wrong(said, 'A line is empty.');
  return text.length <= most ? text : wrong(said, `"${text}" has ${text.length} characters, and ${most} is the most.`);
};

/** Words that stand in another line of the page. A rule checks where. */
const words = (most: number): Shape<string> => ({
  schema: { type: 'string', description: `At most ${most} characters` },
  read: (raw, said) => run(raw, most, said),
});

/** The writer's own words. Nothing in them may look quoted, since a quote there is never looked up. */
const own = (most: number): Shape<string> => ({
  schema: words(most).schema,
  read: (raw, said) => {
    const text = run(raw, most, said);
    if (text === null) return null;
    said.own.push(text);
    return UNQUOTED.test(text) ? wrong(said, `"${text}" has a quotation in it.`) : text;
  },
});

const whole = (least: number, most: number): Shape<number> => ({
  schema: { type: 'integer', description: `${least} to ${most}` },
  read: (raw, said) => (typeof raw === 'number' && Number.isInteger(raw) && raw >= least && raw <= most ? raw : wrong(said, `${String(raw)} is not a whole number from ${least} to ${most}.`)),
});

const oneOf = <const V extends readonly string[]>(values: V): Shape<V[number]> => ({
  schema: { type: 'string', enum: values },
  read: (raw, said) => values.find((value) => value === raw) ?? wrong(said, `"${String(raw)}" is not one of: ${values.join(', ')}.`),
});

const list = <T>(least: number, most: number, of: Shape<T>): Shape<T[]> => ({
  schema: { type: 'array', description: least === most ? `Exactly ${least}` : `${least} to ${most} of them`, items: of.schema },
  read: (raw, said) => {
    const held: unknown[] = Array.isArray(raw) ? raw : [];
    if (held.length < least || held.length > most) return wrong(said, `A list has ${held.length} items, and it takes ${least === most ? least : `${least} to ${most}`}.`);
    const items = held.map((one) => of.read(one, said)).filter((item) => item !== null);
    return items.length === held.length ? items : null;
  },
});

const fields = <S extends Record<string, Shape<unknown>>>(parts: S): Shape<{ [K in keyof S]: Of<S[K]> }> => ({
  schema: {
    type: 'object',
    properties: Object.fromEntries(Object.entries(parts).map(([name, part]) => [name, part.schema])),
    required: Object.keys(parts),
    additionalProperties: false,
  },
  read: (raw, said) => {
    if (!isObject(raw)) return wrong(said, 'A part is missing.');
    // Every part is read, also after one that is wrong, so that a writer hears of all of it at once.
    const read = Object.fromEntries(Object.entries(parts).map(([name, part]) => [name, part.read(raw[name], said)]));
    return Object.values(read).includes(null) ? null : read as { [K in keyof S]: Of<S[K]> };
  },
});

const noted = <T>(of: Shape<T>, note: (value: T, said: Said) => void): Shape<T> => ({
  schema: of.schema,
  read: (raw, said) => {
    const value = of.read(raw, said);
    if (value !== null) note(value, said);
    return value;
  },
});

const VERSE = whole(1, 176);
/** Words of the day's passage. */
const quote = (most: number) => noted(fields({ verse: VERSE, text: words(most) }), (value, said) => said.day.push(value));
/** The same verses in the other translation. */
const other = (most: number) => noted(fields({ verse: VERSE, text: words(most) }), (value, said) => said.other.push(value));

/** "John 3:14" or "Romans 5:3-5": one book, in one chapter. */
const REFERENCE = /^(?:[123] )?[A-Z][A-Za-z ]{2,18} \d{1,3}:\d{1,3}(?:-\d{1,3})?$/;
const reference: Shape<string> = {
  schema: { type: 'string', description: 'Such as "John 3:14" or "Romans 5:3-5"' },
  read: (raw, said) => {
    const text = typeof raw === 'string' ? raw.replace(/[\u2013\u2014]/g, '-').trim() : '';
    return REFERENCE.test(text) ? text : wrong(said, `"${text}" is not a reference like John 3:14.`);
  },
};
/** Words from anywhere in the Bible. */
const cite = (most: number) => noted(fields({ ref: reference, text: words(most) }), (value, said) => said.cites.push(value));

const BOOKS = 'Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|1 Samuel|2 Samuel|1 Kings|2 Kings|1 Chronicles|2 Chronicles|Ezra|Nehemiah|Esther|Job|Psalm|Proverbs|Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|1 Corinthians|2 Corinthians|Galatians|Ephesians|Philippians|Colossians|1 Thessalonians|2 Thessalonians|1 Timothy|2 Timothy|Titus|Philemon|Hebrews|James|1 Peter|2 Peter|1 John|2 John|3 John|Jude|Revelation'.split('|');

/** Where a verse stands in the whole Bible: its book from 0, and its chapter. Null for a book there isn't. */
export function placeInBible(ref: string): { book: number; chapter: number; verse: number } | null {
  const parts = /^(.+) (\d+):(\d+)/.exec(ref);
  const book = parts ? BOOKS.indexOf(parts[1] === 'Psalms' ? 'Psalm' : parts[1]) : -1;
  return parts && book >= 0 ? { book, chapter: Number(parts[2]), verse: Number(parts[3]) } : null;
}
const inBibleOrder = (refs: readonly string[]): boolean => {
  const places = refs.map(placeInBible);
  return places.every((at, i) => {
    const before = i > 0 ? places[i - 1] : null;
    if (!at || (i > 0 && !before)) return false;
    return !before || at.book > before.book || (at.book === before.book && (at.chapter - before.chapter || at.verse - before.verse) > 0);
  });
};

/** Curly and straight marks are the same mark, and a line break is a space. */
export const plain = (text: string) =>
  text.replace(/[\u2018\u2019\u02BC]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\s+/g, ' ').trim();

/** Where `quoted` stands in `passage` as whole words, so "rest" is not found in "restore", nor "man" in "man's". Below zero when it doesn't. */
export const placeOf = (quoted: string, passage: string, from = 0): number => {
  const letter = /[\p{L}\p{N}]/u;
  for (let at = passage.indexOf(quoted, from); at >= 0; at = passage.indexOf(quoted, at + 1)) {
    const end = at + quoted.length;
    const joins = (near: string | undefined, next: string | undefined) => letter.test(near ?? ' ') || (near === "'" && letter.test(next ?? ' '));
    const cutsStart = letter.test(quoted[0]) && joins(passage[at - 1], passage[at - 2]);
    const cutsEnd = letter.test(quoted[quoted.length - 1]) && joins(passage[end], passage[end + 1]);
    if (!cutsStart && !cutsEnd) return at;
  }
  return -1;
};

/** Each is found after the one before it, so none is told twice or out of turn. */
export const follow = (quotes: readonly string[], passage: string): boolean => {
  let from = 0;
  return quotes.every((text) => {
    const quoted = plain(text);
    const at = placeOf(quoted, passage, from);
    from = at + quoted.length;
    return at >= 0;
  });
};

const verseText = (verses: readonly Verse[], verse: number) => plain(verses.find((held) => held.verse === verse)?.text ?? '');

/** Quotes of the day in the passage's own order, each after the last. */
const inOrder = (quotes: readonly Quote[], verses: readonly Verse[]): boolean =>
  quotes.every((one, i) => i === 0 || one.verse >= quotes[i - 1].verse)
  && [...new Set(quotes.map((one) => one.verse))].every((verse) =>
    follow(quotes.filter((one) => one.verse === verse).map((one) => one.text), verseText(verses, verse)));

/** How often a word stands in a text, however it is capitalized. */
export const timesIn = (word: string, text: string): number => {
  const found = plain(word).toLowerCase();
  const held = plain(text).toLowerCase();
  let times = 0;
  for (let at = placeOf(found, held); at >= 0; at = placeOf(found, held, at + found.length)) times += 1;
  return times;
};

const ENDINGS = ['', 's', 'es', 'd', 'ed', 'ing', 'eth', "'s"];
/** Whether a piece of a line, with its marks, is this word or the same word with an ending. */
export const isWord = (piece: string, word: string): boolean => {
  const bare = plain(piece).toLowerCase().replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
  return ENDINGS.some((ending) => bare === plain(word).toLowerCase() + ending);
};
/** A line in its pieces, as a reader would touch them. */
export const pieces = (text: string): string[] => text.split(' ').filter(Boolean);

/** A few words lifted out of a line, without the marks around them. */
export const bare = (words: string) => words.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
/** Which pieces of a line each run of words is, in order. None for words that share a piece with others, such as "love" in "love—the". */
export const runsIn = (line: readonly string[], runs: readonly string[]): number[][] => {
  let next = 0;
  return runs.map((run) => {
    const wanted = pieces(plain(run)).map((word) => bare(word).toLowerCase());
    for (let i = next; i <= line.length - wanted.length; i += 1) {
      if (wanted.every((word, k) => bare(plain(line[i + k])).toLowerCase() === word)) {
        next = i + wanted.length;
        return wanted.map((_, k) => i + k);
      }
    }
    return [];
  });
};
/** Whether these words can be lit in the line, each after the one before. */
const canLight = (line: string, runs: readonly string[]) => runsIn(pieces(line), runs).every((run) => run.length > 0);

const unlike = (values: readonly unknown[]) => new Set(values).size === values.length;

/** The scenes a reader can look around in, and the places in each where something can be found. */
export const SCENES = {
  boat: ['stern', 'bow', 'mast', 'water', 'deck'],
  house: ['door', 'table', 'window', 'corner', 'floor'],
  road: ['ahead', 'roadside', 'crowd', 'tree', 'ground'],
  hillside: ['summit', 'slope', 'crowd', 'sky', 'grass'],
  shore: ['water', 'boat', 'fire', 'sand', 'horizon'],
  garden: ['tree', 'gate', 'path', 'shadow', 'ground'],
  tomb: ['stone', 'entrance', 'inside', 'garden', 'sky'],
  temple: ['steps', 'gate', 'altar', 'pillars', 'crowd'],
} as const;
export type SceneName = keyof typeof SCENES;
const SCENE_NAMES = Object.keys(SCENES) as SceneName[];
const SCENE_SPOTS = [...new Set(Object.values(SCENES).flat())];

/** The buildings a reader can open, and what can be pointed at in each. */
export const BUILDINGS = {
  house: ['mats', 'lamp', 'door', 'outside', 'roof'],
  tent: ['poles', 'hearth', 'curtain', 'outside', 'rugs'],
  boat: ['hold', 'mast', 'oars', 'stern', 'water'],
  temple: ['courtyard', 'altar', 'steps', 'inner room', 'gate'],
  palace: ['throne', 'pillars', 'steps', 'door', 'table'],
  prison: ['chains', 'door', 'window', 'guard', 'floor'],
} as const;
export type BuildingName = keyof typeof BUILDINGS;
const BUILDING_NAMES = Object.keys(BUILDINGS) as BuildingName[];
const BUILDING_SPOTS = [...new Set(Object.values(BUILDINGS).flat())];

/** What a lamp can throw on the wall, and what its shadow turns into. */
export const TYPES = ['serpent', 'lamb', 'door', 'ladder', 'rock', 'bread', 'ark', 'curtain', 'lamp', 'fish', 'throne', 'seed'] as const;
export const FULFILLED = ['cross', 'open tomb', 'table', 'crown', 'door', 'vine'] as const;

/** The four parts of the Bible's one story, in the order they come. */
export const STORY = ['creation', 'fall', 'rescue', 'all things new'] as const;

const step = fields({ line: quote(90), thought: own(110) });
const spotted = <V extends readonly string[]>(places: V) => fields({ at: oneOf(places), from: oneOf(['text', 'imagined']), verse: whole(0, 176), text: words(90) });

const SHAPES = {
  breath_prayer: { inhale: quote(40), exhale: quote(40) },
  scripture_meditation: { lines: list(1, 2, quote(110)), carry: own(100) },
  praying_psalms: {
    line: quote(140),
    swaps: list(1, 2, fields({ words: words(24), ask: own(48), ideas: list(3, 3, own(24)) })),
  },
  lament_study: { dark: list(2, 4, step), light: list(0, 2, step) },
  examen_with_scripture: { asks: list(5, 5, own(64)), close: quote(100) },
  covenant_study: { line: quote(100), meaning: own(130) },
  soap_journal: { lines: list(3, 4, quote(64)), see: own(56), change: own(56), pray: own(56) },
  swedish_method: { lines: list(3, 5, quote(62)), shines: own(100), puzzles: own(100), act: own(100) },
  ignatian_contemplation: { scene: oneOf(SCENE_NAMES), spots: list(4, 5, spotted(SCENE_SPOTS)), stay: quote(90) },
  storytelling_renarration: {
    lines: list(5, 8, fields({ from: oneOf(['quoted', 'retold', 'imagined']), verse: whole(0, 176), text: words(110) })),
    ask: own(70),
  },
  character_study: {
    name: own(20),
    scenes: list(4, 6, fields({ title: own(34), line: cite(100), height: whole(1, 9) })),
    steady: oneOf(['God', 'Jesus']),
    meaning: own(120),
  },
  parable_study: {
    figures: list(3, 5, fields({ name: own(18), did: own(34), line: quote(90) })),
    twist: quote(110),
    question: own(70),
  },
  historical_cultural: {
    place: oneOf(BUILDING_NAMES),
    line: quote(100),
    spots: list(3, 4, fields({ at: oneOf(BUILDING_SPOTS), title: own(26), text: own(130) })),
  },
  expository: { lines: list(4, 7, fields({ line: quote(60), means: own(120) })) },
  inductive_oia: { word: words(16), lines: list(2, 4, quote(120)), see: own(80), ask: own(80), act: own(80) },
  word_study: {
    /** As it is said, such as "shalom", and as it is written. */
    word: own(20),
    script: words(24),
    strong: words(6),
    senses: list(3, 4, fields({ english: words(22), line: cite(100) })),
    meaning: own(120),
  },
  rhetorical_analysis: { pairs: list(2, 3, fields({ first: quote(54), last: quote(54) })), point: own(130) },
  manuscript: { first: VERSE, last: VERSE, question: own(110) },
  verse_mapping: { line: quote(170), roots: list(3, 4, fields({ words: words(20), means: own(64) })) },
  comparative_translation: {
    line: quote(150),
    other: other(170),
    notes: list(1, 4, fields({ here: words(26), there: words(26), note: own(120) })),
  },
  epistle_study: {
    sender: own(20),
    to: own(24),
    folds: list(3, 3, quote(130)),
    steps: list(4, 8, fields({ fold: whole(1, 3), words: words(24), note: own(80) })),
  },
  typological: { shape: oneOf(TYPES), before: quote(100), becomes: oneOf(FULFILLED), after: cite(100), meaning: own(120) },
  cross_reference: { thread: own(28), stops: list(4, 6, cite(90)), meaning: own(100) },
  topical: { topic: own(20), voices: list(4, 5, fields({ who: own(16), line: cite(110), gives: own(38) })), together: own(70) },
  thematic_thread: { thread: own(20), beads: list(5, 5, cite(64)), meaning: own(90) },
  redemptive_historical: { line: quote(48), part: oneOf(STORY), why: own(130) },
  prophetic_study: { near: quote(110), nearNote: own(60), met: cite(110), metNote: own(60), ahead: cite(110), aheadNote: own(60) },
  wisdom_study: {
    left: cite(76),
    right: cite(76),
    cases: list(3, 3, fields({ when: own(44), heavier: oneOf(['left', 'right']), by: whole(1, 3), why: own(84) })),
  },
  discovery_bible_study: { retell: own(90), god: own(90), people: own(90), act: own(90) },
} satisfies Record<string, Record<string, Shape<unknown>>>;

export type ShapedMethod = keyof typeof SHAPES;
export const SHAPED_METHODS = Object.keys(SHAPES) as ShapedMethod[];
export const isShaped = (method: unknown): method is ShapedMethod => typeof method === 'string' && Object.hasOwn(SHAPES, method);

type Parts<M extends ShapedMethod> = { [K in keyof (typeof SHAPES)[M]]: Of<(typeof SHAPES)[M][K]> };
export type Shaped<M extends ShapedMethod> = { [N in M]: { method: N; translation: string } & Parts<N> }[M];
export type AnyShaped = Shaped<ShapedMethod>;

const shapeOf = (method: ShapedMethod) => fields(SHAPES[method] as Record<string, Shape<unknown>>);

/** What a writer is asked for, as a JSON schema's `properties`. */
export const schemaOf = (method: ShapedMethod): Raw => shapeOf(method).schema.properties as Raw;

/** Lines that are the Bible's own words only when they say so: a story's, and what is found in a scene. */
const mixed = (lines: readonly { from: string; verse: number; text: string }[], said: Said, quoted: string) => {
  for (const { from, verse, text } of lines) {
    if (from === quoted) said.day.push({ verse, text });
    else said.own.push(text);
  }
};

/** A page as it was sent, or null if any part is missing, too long or the wrong kind. `said` holds what could be read either way. */
export function readShaped(method: ShapedMethod, raw: unknown): { page: AnyShaped | null; said: Said } {
  const said = nothing();
  const translation = run(isObject(raw) ? raw.translation : undefined, 8, said);
  const parts = shapeOf(method).read(raw, said);
  if (!translation || !parts) return { page: null, said };
  const page = { method, translation, ...parts } as AnyShaped;
  if (page.method === 'ignatian_contemplation') mixed(page.spots, said, 'text');
  if (page.method === 'storytelling_renarration') mixed(page.lines, said, 'quoted');
  return { page, said };
}

/** All the lines of an inductive page stand on one sheet, so together they may be no longer than this. */
export const INDUCTIVE_LETTERS = 256;

/**
 * What a page must hold beyond its shape: its lines in the passage's own order,
 * the words it points at really there. Null when it does, or why it doesn't.
 * `verses` are the day's passage in the page's translation.
 */
export function shapedFault(page: AnyShaped, verses: readonly Verse[]): string | null {
  const order = (quotes: readonly Quote[]) => (inOrder(quotes, verses) ? null : 'The words of the passage are not in its own order, or some are used twice.');
  switch (page.method) {
    case 'breath_prayer': return order([page.inhale, page.exhale]);
    case 'scripture_meditation': return order(page.lines);
    case 'praying_psalms':
      return follow(page.swaps.map((swap) => swap.words), plain(page.line.text)) ? null : 'The words to swap do not stand in "line", in order.';
    case 'lament_study': return order([...page.dark, ...page.light].map((one) => one.line));
    case 'soap_journal': return order(page.lines);
    case 'swedish_method': return order(page.lines);
    case 'ignatian_contemplation': {
      const places: readonly string[] = SCENES[page.scene];
      if (!page.spots.every((spot) => places.includes(spot.at)) || !unlike(page.spots.map((spot) => spot.at))) return `Each spot must be a different one of: ${places.join(', ')}.`;
      if (!page.spots.some((spot) => spot.from === 'text')) return 'At least one spot must come from the text.';
      return page.spots.some((spot) => spot.from === 'imagined' && UNQUOTED.test(spot.text)) ? 'What is imagined may not be quoted.' : null;
    }
    case 'storytelling_renarration': {
      const known = page.lines.filter((line) => line.from !== 'imagined');
      if (!known.every((line, i) => verses.some((held) => held.verse === line.verse) && (i === 0 || line.verse >= known[i - 1].verse))) return 'The lines do not follow the verses of the passage.';
      return page.lines.some((line) => line.from !== 'quoted' && UNQUOTED.test(line.text)) ? 'Only a quoted line may hold quotation marks.' : null;
    }
    case 'parable_study': return order(page.figures.map((figure) => figure.line));
    case 'historical_cultural': {
      const places: readonly string[] = BUILDINGS[page.place];
      return page.spots.every((spot) => places.includes(spot.at)) && unlike(page.spots.map((spot) => spot.at)) ? null : `Each spot must be a different one of: ${places.join(', ')}.`;
    }
    case 'expository': return order(page.lines.map((one) => one.line));
    case 'inductive_oia':
      if (page.lines.reduce((sum, line) => sum + pieces(line.text).filter((piece) => isWord(piece, page.word)).length, 0) < 3) return `"${page.word}" does not come back three times in the lines.`;
      if (page.lines.reduce((sum, line) => sum + line.text.length, 0) > INDUCTIVE_LETTERS) return `The lines together have more than ${INDUCTIVE_LETTERS} characters.`;
      return order(page.lines);
    case 'word_study':
      if (!/^[HG]\d{1,4}$/.test(page.strong)) return 'The Strong number is missing.';
      return page.senses.every((sense) => timesIn(sense.english, sense.line.text) > 0) ? null : 'An English word does not stand in its own line.';
    case 'rhetorical_analysis': return order([...page.pairs.map((pair) => pair.first), ...page.pairs.map((pair) => pair.last).reverse()]);
    case 'manuscript': {
      const held = verses.filter((verse) => verse.verse >= page.first && verse.verse <= page.last);
      const letters = held.reduce((sum, verse) => sum + verse.text.length, 0);
      return held.length >= 3 && held.length === page.last - page.first + 1 && letters <= 900 ? null : 'It needs at least 3 whole verses, and at most 900 letters.';
    }
    case 'verse_mapping': return canLight(page.line.text, page.roots.map((root) => root.words)) ? null : 'The words to map do not stand in "line" as whole words, in order.';
    case 'comparative_translation':
      if (page.line.verse !== page.other.verse) return 'Both lines must be the same verse.';
      return page.notes.every((note) => canLight(page.line.text, [note.here]) && canLight(page.other.text, [note.there]) && plain(note.here) !== plain(note.there))
        ? null : 'A note names words that do not stand in the lines as whole words, or that are the same in both.';
    case 'epistle_study': {
      const fault = order(page.folds);
      if (fault) return fault;
      if (!page.steps.every((one, i) => i === 0 || one.fold >= page.steps[i - 1].fold)) return 'The steps do not follow the letter.';
      return page.folds.every((fold, i) => follow(page.steps.filter((one) => one.fold === i + 1).map((one) => one.words), plain(fold.text))) ? null : 'The words of a step do not stand in its fold, in order.';
    }
    case 'cross_reference': return inBibleOrder(page.stops.map((stop) => stop.ref)) ? null : 'The verses are not in the order of the Bible.';
    case 'thematic_thread': return inBibleOrder(page.beads.map((bead) => bead.ref)) ? null : 'The verses are not in the order of the Bible.';
    default: return null;
  }
}

/** Whether words said to be from the passage stand in the verse they name. */
export const standsIn = ({ verse, text }: Quote, verses: readonly Verse[]): boolean => placeOf(plain(text), verseText(verses, verse)) >= 0;
/** Whether words said to be from somewhere stand in the verses found there. */
export const standsAt = ({ text }: Cite, verses: readonly Verse[]): boolean => placeOf(plain(text), plain(verses.map((held) => held.text).join(' '))) >= 0;
