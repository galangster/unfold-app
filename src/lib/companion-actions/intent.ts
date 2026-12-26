/**
 * Hears an action in the reader's words, on the phone, before anything is sent.
 *
 * It answers only to what is plainly a request to do one thing. A sentence
 * with more in it, a story or a question about faith, goes to the companion's
 * own reply as always. So each rule reads the whole message, start to end:
 * "delete my last note" is a request, and "I want to delete my past" is not.
 */
import { ACCENT_THEMES, type AccentThemeId } from '@/constants/colors';
import { FEELINGS } from '@/constants/feelings';
import type { CompanionForm } from '@/lib/companion-forms';
import { referenceToRoute } from '@/lib/bible-constants';
import { COMPANION_SHAPES, type CompanionHalo, type CompanionShape, type CompanionTone } from '@/lib/companion-look';
import type { ActionArgs, ActionCall, CompanionActionRecord } from './types';
import { pick, readTime } from './values';

export interface HeardAction extends ActionCall {
  /** They asked how, so it is shown and not done until they say so. */
  offer?: boolean;
}

type Rule = [pattern: RegExp, id: string, args?: (match: RegExpMatchArray, whole: string) => ActionArgs | null];

const GREETING = /^(?:(?:hey|hi|hello|ok|okay|yo|so|and|also|then|now|actually|alright|great|thanks|thank you|yes|yeah|sure|please|just)\b[\s,!.]*)+(?=\S)/i;
const ASK = /^(?:(?:can|could|would|will) (?:you|we)(?: please| kindly)?(?: to)?|(?:i(?:['’]d| would) (?:like|love)|i (?:really )?(?:want|need)) you to|let['’]?s|go ahead and|please|just)\s+(?=\S)/i;
/** "I want to…" can begin a request, and it can begin a confession. */
const WISH = /^(?:(?:i(?:['’]d| would) (?:like|love)|i (?:really )?(?:want|need|wish)|i['’]?m ready)(?: for)?(?: you)?(?: to)?|i wanna|i gotta|let me|help me(?: to)?|it['’]?s time to)\s+(?=\S)/i;
const HOW = /^(?:how (?:do|can|would|should) (?:i|you|we)|where (?:do|can) i|is there (?:a|any) way to|is it possible to|can i|am i able to|what['’]?s the way to)\s+(?=\S)/i;
const TAIL = /[\s,]*(?:\b(?:please|pls|thanks|thank you|for me|right now|now|if you can|real quick|again)\b[\s,]*)*[.!?\s]*$/i;

const MY = '(?:my |the |this |our |a |an )?';
const SERIES = '(?:(?:current |whole |entire )?(?:devotional )?(?:series|devotional|devotionals|devotion|reading plan|plan|study))';
const READING = "(?:today(?:['’]s|s)? )?(?:daily )?(?:reading|devotional|devotion|day|passage)";
const OPEN = '(?:open|show|show me|see|view|go to|take me to|bring up|pull up|find|look at|check|where is|where are|let me see)';
const MAKE = '(?:add|write|write down|create|make|start|begin|new|log|save|put|jot down|jot|record|open|leave)';
const STOP = '(?:cancel|stop|end|quit|pause|drop|leave|abandon|finish early|get rid of)';
const ON = '(?:turn on|switch on|enable|start|activate|set up|give me|unmute|add)';
const OFF = '(?:turn off|switch off|disable|stop|cancel|remove|deactivate|silence|mute|no more|get rid of|don[\'’]?t send me|quit)';
const SET = '(?:change|switch|set|make|update|turn|move|swap|adjust|pick|choose|use|try|put)';
const ABOUT = '(?:\\s+(?:for|about|that|saying|to say|on)\\s+|\\s*[:,-]\\s+|\\s*:\\s*)';
/** Before words to keep as they are. "An entry about today" is a page to open, not an entry that says "today". */
const SAYING = '(?:\\s+(?:that|saying|to say)\\s+|\\s*[:,-]\\s+|\\s*:\\s*)';

const re = (source: string) => new RegExp(`^(?:${source})$`, 'i');
const after = (name: string): Rule[2] => (match) => (match[1]?.trim() ? { [name]: match[1].trim() } : {});
const flag = (on: boolean): Rule[2] => () => ({ on });
const NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

const TONE_WORDS: Record<CompanionTone, readonly string[]> = {
  pearl: ['pearl', 'gold', 'golden', 'white', 'cream', 'original'], honey: ['honey', 'yellow', 'morning', 'lemon'], rose: ['rose', 'peach', 'orange', 'coral', 'dawn', 'pink', 'red', 'blush'],
  sage: ['sage', 'meadow', 'green'], sky: ['sky', 'moonlight', 'blue'], dusk: ['dusk', 'evening', 'purple', 'lavender', 'violet'],
};
const HALO_WORDS: Record<CompanionHalo, readonly string[]> = {
  twin: ['twin', 'two', 'double'], stars: ['star', 'stars', 'starry'], laurel: ['laurel', 'laurels', 'leaf', 'leaves', 'wreath'], ring: ['ring', 'plain', 'normal', 'simple', 'original'],
};
const FORM_WORDS: Record<CompanionForm, readonly string[]> = {
  flame: ['flame', 'fire', 'candle'], heart: ['heart', 'love'], star: ['star'], moon: ['moon'], sun: ['sun', 'sunshine'],
  sprout: ['sprout', 'plant', 'seed', 'seedling', 'flower'], book: ['book', 'bible'], cloud: ['cloud'], bell: ['bell'],
  lamb: ['lamb', 'sheep'], lion: ['lion'], whale: ['whale', 'fish'], crown: ['crown'], boat: ['boat', 'ship', 'ark'], door: ['door'],
  pearl: ['pearl', 'yourself', 'normal', 'you'],
};
const SHAPE_WORDS = Object.fromEntries(COMPANION_SHAPES.map((shape) => [shape, shape === 'pearl' ? ['light', 'pearl'] : FORM_WORDS[shape]])) as Record<CompanionShape, readonly string[]>;
const LASTING = '(?:from now on|for good|every ?day|always|all the time|forever)';
const BECOME = '(?:(?:turn|change|transform|morph)(?: yourself)?(?: in)?(?:to)?|become|be|stay)';
const ACCENT_WORDS = Object.fromEntries(ACCENT_THEMES.map(({ id }) => [id, [id, ...({
  gold: ['yellow', 'golden'], ocean: ['blue'], rose: ['pink'], forest: ['green'], lavender: ['purple'], ember: ['orange'], slate: ['grey', 'gray'],
} as Record<AccentThemeId, string[]>)[id]]])) as Record<AccentThemeId, string[]>;
const FONT_WORDS = {
  'source-serif': ['source', 'default', 'original'], garamond: ['garamond'], lora: ['lora'], inter: ['inter', 'sans'], crimson: ['crimson'], merriweather: ['merriweather'],
} as const;

/** Args for a value named in the words, or nothing, which makes the action ask. */
const named = <T extends string>(choices: Record<T, readonly string[]>, arg = 'value'): Rule[2] => (_match, whole) => {
  const value = pick(whole, choices);
  return value ? { [arg]: value } : {};
};
/** The same, but without a known value it is not this action at all. */
const mustName = <T extends string>(choices: Record<T, readonly string[]>, arg = 'value'): Rule[2] => (_match, whole) => {
  const value = pick(whole, choices);
  return value ? { [arg]: value } : null;
};
const HOLY = /\b(?:god|jesus|christ|lord|holy|spirit|yahweh|jehovah|father|savior|saviour|messiah|satan)\b/i;
/** A name as people write one. "Call me Sam" is an introduction, and "call me a failure" is not. */
const asName = (said: string, never?: RegExp): ActionArgs | null => {
  const name = said.trim();
  return /^\p{Lu}[\p{L}'’.-]*(?: \p{Lu}[\p{L}'’.-]*){0,2}$/u.test(name) && !never?.test(name) ? { name } : null;
};
/** Where only a name is likely, one typed without its capital still counts. */
const NOT_A_NAME = /^(?:not|a|an|the|in|on|out|up|back|later|soon|again|now|today|tonight|tomorrow|when|if|every|once|always|never|often|important|unknown|that|this|it|my|your|ruined|slandered|disgraced|cursed|broken|cleared|tarnished|stained|forgotten|meaningless|hated|blessed|written|known|gone|mud|nothing|everything|everywhere|nobody|love|power|great|wonderful|beautiful|above)$/i;
const asPlainName = (said: string, never?: RegExp): ActionArgs | null => {
  const name = said.trim();
  if (/^\p{L}[\p{L}'’-]{1,20}$/u.test(name) && !NOT_A_NAME.test(name) && !never?.test(name)) return { name: name[0].toUpperCase() + name.slice(1) };
  return asName(name, never);
};
const timed: Rule[2] = (_match, whole): ActionArgs => {
  const time = readTime(whole);
  return time ? { on: true, time } : { on: true };
};
/** "Every morning" says how often. Only a time by the clock changes the one they have. */
const reminderAtTime: Rule[2] = (_match, whole): ActionArgs => {
  const time = /\d|\b(?:noon|mid-?day|midnight)\b/i.test(whole) ? readTime(whole) : null;
  return time ? { time } : {};
};
/** Words that name a subject. "A devotional on grief made me cry" is about one, and doesn't ask for it. */
const asTopic = (name: string): Rule[2] => (match) => {
  const topic = match[1].trim();
  return topic.split(' ').length <= 5 && !/\b(?:is|was|are|were|has|had|have|says?|said|makes?|made|got|helped|scares?|scared|gave|broke|changed|hurts?|hit|spoke|really|me|us)\b/i.test(topic) ? { [name]: topic } : null;
};
const reminderTime: Rule[2] = (_match, whole): ActionArgs => {
  const time = readTime(whole);
  return time ? { time } : {};
};
/** "In the morning" and "at night" name a time of day. "Every morning" doesn't, as above. */
const reminderAsked: Rule[2] = (match, whole) =>
  (/\b(?:in the (?:morning|evening)|at night)\b/i.test(whole) ? reminderTime : reminderAtTime)(match, whole);

/** The groups of Settings, by the words people use for them. */
const SETTINGS_GROUPS: Record<string, string> = {
  reading: 'readings', readings: 'readings', companion: 'companion', reminder: 'reminders', reminders: 'reminders', notification: 'reminders', notifications: 'reminders', appearance: 'appearance',
  display: 'appearance', premium: 'premium', subscription: 'premium', support: 'support', data: 'data', privacy: 'data',
};

// First match wins, so the narrower request stands before the wider one.
const RULES: Rule[] = [
  // The chat itself
  [re(`(?:start |open |begin |make )?${MY}(?:new|fresh|another|blank) (?:chat|conversation)`), 'chat.new'],
  [re(`${OPEN} ${MY}(?:past |old |earlier |previous |other |all )*(?:chats|chat history|conversations|history|conversation history)`), 'chat.history'],
  [re(`(?:rename|name|title|call) (?:this |the |our )?(?:chat|conversation)(?: (?:to |as )?(.+))?`), 'chat.rename', after('name')],
  [re('pin (?:this|the|our) (?:chat|conversation)'), 'chat.pin', flag(true)],
  [re('unpin (?:this|the|our) (?:chat|conversation)'), 'chat.pin', flag(false)],
  [re('(?:delete|erase|remove|clear) (?:this|the|our) (?:whole |entire )?(?:chat|conversation)'), 'chat.delete'],

  // Premium, before "cancel"
  [re(`(?:cancel|stop|end|manage|change|quit) ${MY}(?:subscription|premium|membership|premium subscription|(?:free|premium) trial)|(?:cancel|stop|end|manage) my trial|cancel (?:the )?trial`), 'premium.cancel'],
  [re(`(?:${OPEN}|get|buy|upgrade to|tell me about|what is|what['’]s in|subscribe to|try) ${MY}(?:premium|subscription|membership)|upgrade|subscribe`), 'premium.open'],
  [re(`(?:gift|give) ${MY}?(?:unfold|app|gift|subscription|premium)(?: (?:to|for|as) .+)?|(?:give|send|buy) (?:someone|a friend|my \\w+) (?:unfold|premium)|${OPEN} (?:my )?gifts`), 'gift.open'],

  // Reminders
  [re(`${OFF} ${MY}(?:midday|mid-day|noon|lunch|afternoon)(?: check[- ]?ins?| reminders?| notifications?)+`), 'reminder.midday', flag(false)],
  [re(`(?:${ON}|${SET}|remind me (?:for|about|of)) ${MY}(?:midday|mid-day|noon|lunch|afternoon)(?: check[- ]?ins?| reminders?| notifications?)+(?: (?:to|at|for|on)\\b.*)?`), 'reminder.midday', (_m, whole): ActionArgs => {
    const time = /\b(?:to|at|for) (?:noon|mid-?day)\b/i.test(whole) ? '12:00 PM' : /\d/.test(whole) ? readTime(whole.replace(/mid-?day|noon/gi, ''), 'PM') : null;
    return time ? { on: true, time } : { on: true };
  }],
  [re(`${OFF} ${MY}(?:evening|night|nightly|bedtime|wind[- ]?down)(?: wind[- ]?downs?| check[- ]?ins?| reminders?| notifications?)*`), 'reminder.evening', flag(false)],
  [re(`(?:${ON}|${SET}) ${MY}(?:(?:evening|night|nightly|bedtime)(?: wind[- ]?downs?| check[- ]?ins?| reminders?| notifications?)+|wind[- ]?down(?: reminders?)?)(?: (?:to|at|for|on)\\b.*)?|remind me to wind down(?:\\b.*)?`), 'reminder.evening', (_m, whole): ActionArgs => {
    const time = /\d/.test(whole) ? readTime(whole, 'PM') : null;
    return time ? { on: true, time } : { on: true };
  }],
  [re(`${OFF} ${MY}(?:daily |morning |all |all my )?(?:reminders?|notifications?|alerts?|notifying me|reminding me)`), 'reminder.daily', flag(false)],
  [re(`(?:${ON}) ${MY}(?:daily |morning )?(?:reminders?|notifications?)(?: (?:at|for) .+)?`), 'reminder.daily', timed],
  [re(`(?:${SET}|remind me) ${MY}(?:daily |morning |devotional |reading )?(?:reminders?|reminder time|notifications?|notification time)(?: (?:to|at|for)\\b.*)?`), 'reminder.daily', reminderTime],
  [re("remind me (?:(?:every ?day|daily|each day|every morning|each morning|every night|to read|to pray|to do my devotional|to open unfold|about my (?:reading|devotional)|in the (?:morning|evening)|at|to|read|my|every|day|morning|for|around|about|noon|midnight|night|[ap]\\.?m\\.?|\\d{1,2}(?:[:.]\\d{2})?|[ap]m)[\\s,]*)+"), 'reminder.daily', reminderAsked],

  // Prayer
  [re(`${MAKE} ${MY}(?:new )?prayer requests?${ABOUT}(.+)`), 'prayer.add', after('text')],
  [re('(?:my |new )?prayer requests?\\s*:\\s*(.+)|(?:new )?prayer requests? for ([^.!?]{1,40})'), 'prayer.add', (match) => ({ text: (match[1] ?? match[2]).trim() })],
  [re(`${MAKE} ${MY}(?:new )?prayer requests?|(?:new )?prayer request`), 'prayer.add'],
  [re(`${MAKE} ${MY}prayer(?:${ABOUT}(.+))? (?:to|in|on) my (?:prayers|prayer list|prayer requests|journal|list)`), 'prayer.add', after('text')],
  [re(`(?:add|put|save) (.+) (?:to|on|in) my (?:prayers|prayer list|prayer requests|list of prayers)`), 'prayer.add', after('text')],
  [re('(?:(?:god|he|the lord) (?:has )?answered (?:my|our|a) prayers?|(?:my|our|a) prayers? (?:was|were|got|has been|have been|is|are) (?:finally )?answered|mark (?:a|my|that|this|the) prayer(?: request)?(?: as)? answered)'), 'prayer.answered'],
  [re(`${OPEN} ${MY}(?:(?:answered|open|past|old) )?(?:prayers|prayer requests|prayer list)|${OPEN} (?:the |my )?wall of (?:prayers?|lamps)`), 'prayer.open'],

  // Journal and notes
  [re(`${MAKE} (?:this |that |down )?(?:to |in |into |on )?(?:my |today['’]?s |the |a )?(?:journal|diary)(?: entry)?${SAYING}(.+)`), 'journal.add', after('text')],
  [re('(?:my |the )?(?:journal|diary)(?: entry)?\\s*:\\s*(.+)'), 'journal.add', after('text')],
  [re(`${MAKE} ${MY}(?:new )?(?:journal|diary) entry (?:about|on|for|with) .+`), 'journal.write'],
  [re('(?:add|write|put|save|log|note) (.+) (?:to|in|into) (?:my |today[\'’]?s |the )?(?:journal|diary)'), 'journal.add', (match): ActionArgs | null => {
    const words = match[1].trim();
    if (/^(?:more|less|everything|time|(?:more|some) \w+)$/i.test(words)) return null;
    return /^(?:something|this|that|it|a (?:new )?(?:entry|page|thought|note)|(?:how|what|about) .+)$/i.test(words) ? {} : { text: words };
  }],
  [re(`(?:${MAKE} ${MY}(?:new |fresh |today['’]?s )?(?:journal|diary)(?: entry| page)|journal|(?:start|begin) journaling|write (?:in|to) (?:my |the )?(?:journal|diary)(?: today)?|new (?:journal )?entry|journal (?:about )?(?:today|my day))`), 'journal.write'],
  [re(`(?:(?:unlock|stop locking|remove the (?:lock|passcode) (?:from|on)|take the lock off) ${MY}(?:journal|diary|notes)|(?:${OFF}) (?:the |my )?(?:journal|diary) lock)`), 'journal.lock', flag(false)],
  [re(`(?:(?:lock|password protect|protect|put (?:a lock|a passcode|face id) on|(?:use )?face id (?:for|on)) ${MY}(?:journal|diary|notes)|(?:${ON}) (?:the |my )?(?:journal|diary) lock)`), 'journal.lock', flag(true)],
  [re(`(?:${OPEN} )?${MY}(?:journal|diary|writing|notes?) calendar|${OPEN} ${MY}(?:journal|diary) by (?:day|date|month)|what did i (?:write|journal) (?:on this day|a year ago)`), 'journal.calendar'],
  [re(`(?:(?:export|download|print|back up|backup) |(?:(?:save|get|make|keep|give me|export|download) )?a? ?(?:copy|pdf|backup) of )(?:all )?${MY}(?:whole |entire )?(?:journal|diary|journal entries|entries|notes|everything i(?:['’]ve| have)? (?:wrote|written))(?: and notes)?(?: (?:as|to|in) ${MY}(?:pdf|file|text file|markdown))?`), 'journal.export'],
  [re(`${OPEN} ${MY}(?:past |old )?(?:journal|diary|journals|journal entries|reflections|entries)`), 'journal.open'],
  [re(`(?:delete|remove|erase|trash) (?:my |the |that )?(?:last|latest|newest|most recent) note`), 'note.delete'],
  [re(`${OPEN} ${MY}(?:recently )?deleted(?: notes)?|(?:restore|recover|undelete) (?:a |my |the )?(?:deleted )?notes?`), 'notes.deleted'],
  [re(`(?:${MAKE}|take) ${MY}(?:quick |new )?notes?${ABOUT}(.+)|note to self${ABOUT}(.+)`), 'note.add', (match) => ({ text: (match[1] ?? match[2]).trim() })],
  [re(`(?:${MAKE}|take) ${MY}(?:quick |new |sermon )?notes?`), 'note.add'],
  [re(`(?:add|create|make|start|new) ${MY}(?:new )?folder(?:(?: called| named| for|:)? (.+))?`), 'folder.add', after('name')],
  [re(`${OPEN} ${MY}(?:notes|notebook|folders)`), 'notes.open'],
  [re(`${OPEN} ${MY}(?:saved (?:things|items|verses|lines)|highlights|bookmarks|favorites|favourites|saves|things i saved|saved)|what (?:have i|did i) saved?`), 'saved.open'],

  // Series
  [re(`${STOP} (?:doing |reading )?(?:my |the |this |our |a )?${SERIES}`), 'series.pause'],
  [re(`(?:delete|erase|remove|trash) (?:my |the |this )(?:current )?${SERIES}`), 'series.delete', () => ({ series: 'current' })],
  [re(`(?:delete|erase|remove|trash) (?:a|one of my|an old) (?:old |past )?${SERIES}`), 'series.delete'],
  [re(`(?:resume|restart|continue|pick (?:back )?up|go back to|return to|bring back|unpause|reopen) (?:my |the |a |an )?(?:last|previous|paused|old|other|earlier) ${SERIES}`), 'series.resume'],
  [re(`(?:resume|unpause) (?:(?:my |the )?${SERIES}|(?:my |the )?(?!(?:an?|this|that|our|his|her|their|it|reading|watching)\\b)(.+) (?:series|devotionals?|devotion|reading plan)|(.+))`), 'series.resume', (match): ActionArgs | null => {
    if (match[1]) return { series: match[1].trim() };
    // "Resume Rest for the weary" names one, by its title. "Resume therapy" and "resume our talk" don't.
    if (match[2]) return /^\p{Lu}/u.test(match[2]) ? { series: match[2].trim() } : null;
    return {};
  }],
  [re(`${OPEN} ${MY}(?:past|old|previous|finished|completed|all my|all|paused|other) (?:my )?(?:${SERIES}|readings)|${OPEN} (?:my )?(?:library|bookshelf|devotionals)`), 'series.library'],
  [re(`what (?:should|can|could|shall) i (?:read|study|start) next|(?:suggest|recommend)(?: me)? (?:a |an |some |another |my )?(?:new |next )?${SERIES}|what ${SERIES} (?:do you (?:suggest|recommend)|should i (?:read|do|start)(?: next)?)|${OPEN} (?:my |the |all the |every )doors?`), 'doors.open'],
  [re(`(?:start|begin|create|make|write|give me|get|get me|do|try|generate|build)(?: me| us)? (?:a |an |my |the )?(?:new |next |another |different |fresh |brand new )+${SERIES}(?:\\s+(?:about|on|for|around|through|that(?:['’]s| is) about)\\s+(.+))?`), 'series.new', after('topic')],
  [re(`(?:start|begin|create|make|write|give me|get me|do|generate|build)(?: me| us)? (?:a |an )${SERIES}\\s+(?:about|on|for|around|through)\\s+(.+)`), 'series.new', after('topic')],
  [re(`(?:a )?(?:new|another|different) ${SERIES}(?:\\s+(?:about|on|for)\\s+(.+))?|(?:start|begin) something new`), 'series.new', after('topic')],
  [re(`(?:change|switch|shift|steer|redirect|adjust|update|refocus)(?: up)? (?:(?:the |my |this |our )?(?:direction|${SERIES})(?: (?:of|on|for|in) (?:the |my |this )?${SERIES})?|(?:the |my )?(?:topic|theme|focus|subject) (?:of|on|for|in) (?:the |my |this )?${SERIES})(?:\\s+(?:to(?: be about| something about| focus on)?|toward|towards|about|on|onto)\\s+(.+))?`), 'series.redirect', after('topic')],
  [re(`(?:switch up|change up|mix up|shake up) (?:the |my |this )?(?:${SERIES}|readings)`), 'series.redirect'],
  [re(`(?:make|have) (?:the |my |this )?(?:${SERIES}|readings?)(?: be)?(?: more)? about (.+)`), 'series.redirect', after('topic')],
  [re(`(?:take|turn|move|steer|point) (?:it|this|things|(?:my |the |this )?(?:${SERIES}|readings?)) (?:in )?(?:a |another )?(?:different|new|another)?\\s?(?:direction|way)|(?:choose|pick|go|try|go in) (?:a |in a )?(?:different|new|another) direction`), 'series.redirect'],
  [re(`(?:update|change|share|tell (?:you|it|unfold)) (?:about )?(?:what['’]?s going on(?: (?:in my life|with me))?|my (?:situation|life (?:update|context)|season))|(?:share|give) (?:a |an )?(?:life )?update|life update`), 'life.update'],

  // Reading
  [re(`(?:${OPEN}|read|start|begin|continue|do) (?:me |to |with )?(?:my |the |this |on |today['’]?s )*${READING}(?: for today| today)?|(?:what['’]?s|what is) (?:my |today['’]?s |the )?(?:reading|devotional)(?: for)?(?: today)?|today['’]?s (?:reading|devotional)`), 'reading.open'],
  [re('(?:open|show|read|go to|go back to|reread|take me to|see|back to)(?: me)?(?: to)? day (\\d{1,3}|[a-z]+)'), 'reading.day', (match) => {
    const day = Number(match[1]) || NUMBERS.indexOf(match[1].toLowerCase()) + 1;
    return day > 0 ? { day } : null;
  }],
  [re("(?:yesterday['’]?s|the last|my last) (?:reading|devotional)|(?:open|show|read|see) (?:me )?(?:yesterday['’]?s|the last|my last) (?:reading|devotional)"), 'series.library'],
  [re('(?:sit|be still|stay|pause)(?: with me| with (?:god|the prayer|today[\'’]?s prayer))?(?: in prayer| for a (?:moment|minute)| a (?:moment|while))|stay with (?:the |today[\'’]?s )?(?:prayer|passage)'), 'stay.open', (_m, whole): ActionArgs => (/passage/i.test(whole) ? { focus: 'passage' } : {})],
  [re("(?:wind down|start (?:my |the )?(?:evening )?wind[- ]?down|open (?:my |the )?(?:evening )?wind[- ]?down|end (?:my|the) day|wrap up (?:my|the) day)(?: (?:tonight|for (?:the night|bed|tonight)|for today|with me))*"), 'evening.open'],

  // How the readings are written
  [re(`(?:${SET}|make|write|keep) (?:my |the )?(?:${SERIES}s?|readings?) (?:a bit |a little |much )?(?:shorter|longer|quicker|(?:to )?(?:about )?\\d+ min(?:ute)?s?(?: long)?)|(?:shorter|longer) readings?`), 'reading.length', (_m, whole): ActionArgs => {
    const minutes = Number(whole.match(/\d+/)?.[0]);
    if (minutes) return { value: minutes <= 9 ? '5' : minutes <= 22 ? '15' : '30' };
    return {};
  }],
  [re(`(?:${SET}) (?:how long|the length of|my) (?:my )?(?:${SERIES}s?|readings?)(?: are| length)?`), 'reading.length'],
  [re(`(?:make|take|write) (?:my |the )?(?:${SERIES}s?|readings?) (?:go )?(?:a bit |a little |much |more )*(?:deeper|simpler|simple|easier|theological)|go deeper (?:in|with) (?:my |the )?(?:${SERIES}|readings?)`), 'reading.depth', (_m, whole): ActionArgs => ({ value: /simple|simpler|easier/i.test(whole) ? 'simple' : 'theological' })],
  [re(`(?:make|write) (?:my |the )?(?:${SERIES}s?|readings?) (?:sound )?(?:a bit |a little |more |less )*(?:direct|practical|poetic|beautiful|warm|warmer|friendly|personal)`), 'reading.tone', (_m, whole): ActionArgs => (/less/i.test(whole) ? {} : { value: /direct|practical/i.test(whole) ? 'direct' : /poetic|beaut/i.test(whole) ? 'poetic' : 'warm' })],

  // Look and sound
  [re(`(?:${ON}|${SET}|go|go to|i prefer|back to)? ?(?:it |the app |the |to |into |my )*(?:screen |theme |phone |ipad |app )?(?:to |in |into )?(?:light|dark|night|day|system)(?: mode| theme)|(?:make|turn|go) (?:it |the app |the screen |everything )?(?:dark|light|darker|lighter|bright|brighter)|match my (?:phone|ipad)`), 'look.theme', (_m, whole): ActionArgs => ({ value: /system|(?:phone|ipad)\b/i.test(whole) && !/light|dark|night|day/i.test(whole) ? 'system' : /light|bright|day/i.test(whole) ? 'light' : 'dark' })],
  [re(`(?:${OFF}) (?:the )?dark (?:mode|theme)`), 'look.theme', () => ({ value: 'light' })],
  [re(`(?:${SET}) (?:the |my |app )*(?:theme|appearance|look of the app)`), 'look.theme'],
  [re(`(?:${SET}) (?:the |my |app )*(?:accent|accent color|app color|highlight color|color of the app|colors?)(?: (?:to|in) .+)?`), 'look.accent', named(ACCENT_WORDS)],
  [re(`(?:${SET}) (?:the |my )?(?:reading )?(?:font|typeface)(?: (?:to|in) .+)?`), 'look.font', named(FONT_WORDS)],
  [re('(?:make|set|increase|enlarge|bump up) (?:the |my )?(?:text|font|words|letters|font size|text size|type)(?: size)?(?: a (?:bit|little))?(?: much)? ?(?:bigger|larger|up)?|(?:bigger|larger) (?:text|font|words|letters)|i can[\'’]?t (?:read|see) (?:this|the text|the words)(?: well)?'), 'look.size', (_m, whole): ActionArgs => (/bigger|larger|increase|enlarge|up\b|can/i.test(whole) ? { step: 1 } : {})],
  [re('(?:make|decrease|reduce|shrink) (?:the |my )?(?:text|font|words|letters|font size|text size|type)(?: size)?(?: a (?:bit|little))? ?(?:smaller|down)?|smaller (?:text|font|words|letters)'), 'look.size', () => ({ step: -1 })],
  [re(`(?:${SET}) (?:the |my )?(?:text|font) size`), 'look.size'],
  [re(`(?:(?:${SET}) (?:the |my )?|(?:increase|decrease|reduce|shrink|widen|narrow) (?:the |my (?=page|reading|side|devotional))?)(?:page |reading |side |devotional )?margins(?: (?:in|of) (?:my |the )?(?:readings?|devotionals?))?(?: to)?(?: (?:a (?:bit|little)|much))?(?: (?:bigger|larger|wider|wide|smaller|narrower|narrow|medium))?(?: (?:in|of) (?:my |the )?(?:readings?|devotionals?))?|(?:bigger|larger|wider|wide|smaller|narrower|narrow) margins`), 'look.margins', (_m, whole): ActionArgs => (/bigger|larger|wide|increase/i.test(whole) ? { value: 'wide' } : /small|narrow|decrease|reduce|shrink/i.test(whole) ? { value: 'narrow' } : /medium/i.test(whole) ? { value: 'medium' } : {})],
  [re(`(?:${OFF}) (?:the |all |app )?(?:sounds?|sound effects|audio|noises?)|be quiet`), 'look.sound', flag(false)],
  [re(`(?:${ON}) (?:the |app )?(?:sounds?|sound effects|audio)`), 'look.sound', flag(true)],
  [re(`(?:${OFF}) (?:the |all |app )?(?:vibrations?|vibrating|haptics?|haptic feedback)|(?:do not|don[\'’]?t|stop) vibrat(?:e|ing)`), 'look.touch', flag(false)],
  [re(`(?:${ON}) (?:the |app )?(?:vibrations?|haptics?|haptic feedback)`), 'look.touch', flag(true)],

  // Bible
  [re(`(?:${SET}|read)(?: (?:my |the )?(?:bible|bible translation|translation|bible version|version))?(?: to| in| the| into)* (?:kjv|bsb|king james(?: version| bible)?|berean(?: standard(?: bible)?)?)(?: (?:bible|translation|version))?`), 'bible.translation', (_m, whole): ActionArgs => ({ value: /kjv|king james/i.test(whole) ? 'KJV' : 'BSB' })],
  [re(`(?:${SET}) (?:my |the )?(?:bible )?(?:translation|version)`), 'bible.translation'],
  [re('(?:search|look|look up|find) (?:in |through |for )?(?:the |my )?(?:bible|scripture|scriptures)(?: for)? (.+)'), 'bible.search', after('query')],
  [re('(?:search|find|look up) (?:for )?(?:verses?|scriptures?|passages?) (?:about|on|with|that mention) (.+)'), 'bible.search', after('query')],
  [re('(?:search|look (?:in|through)) (?:the |my )?(?:bible|scripture|scriptures)'), 'bible.search'],
  [re('(?:continue|resume|pick up|go back to)(?: reading)?(?: (?:in )?(?:the |my )?bible)?(?: from)? where i (?:left off|was|stopped)(?: (?:in|reading) (?:the |my )?bible)?|(?:continue|resume)(?: reading)? (?:the |my )?bible'), 'bible.resume'],
  [re(`(?:${OPEN}|read|start) (?:the |my |to )*bible`), 'bible.open'],
  [re('(?:open|read|show|show me|go to|take me to|pull up|turn to|bring up|look up|find|see)(?: me)?(?: to)? (?:the book of )?((?:[123] ?)?[a-z][a-z. ]+?(?: \\d{1,3}(?:\\s*:\\s*\\d{1,3}(?:\\s*[-–]\\s*\\d{1,3})?)?)?)(?: in (?:the |my )?bible)?'), 'bible.open', (match) => {
    const said = match[1].trim();
    // "See Ruth" and "find James" may be about people.
    if (!/\d/.test(said) && /^(?:find|see|show|look up)/i.test(match[0])) return null;
    if (referenceToRoute(said)) return { reference: said };
    return referenceToRoute(`${said} 1`) && !/\d/.test(said) ? { reference: `${said} 1` } : null;
  }],

  // You
  [re(`(?:${SET}|update) my name(?: (?:to|as) (.+))?`), 'you.rename', after('name')],
  [re('(?:you can )?call me (.+)|my name is (.+)'), 'you.rename', (match) => (match[2] ? asPlainName(match[2]) : asName(match[1]))],
  [re(`${OPEN} ${MY}(?:reading )?streak|how(?: long)? is my streak|what['’]?s my streak`), 'streak.open'],
  [re(`(?:${ON}|let) (?:my |the )?(?:streak )?(?:weekend rest|weekends off|rest on weekends|streak rest on weekends|weekends rest)|(?:take|give me) weekends off`), 'streak.weekends', flag(true)],
  [re(`(?:${OFF}) (?:my |the )?(?:streak )?weekend(?:s)? (?:rest|off)|count (?:my )?weekends`), 'streak.weekends', flag(false)],
  [re(`(?:${SET}) how (?:i|we) keep the (?:church |christian |liturgical )?year|(?:${SET}|${ON}) (?:my |the )?(?:church|christian|liturgical) (?:year|calendar)|(?:turn|switch) (?:my |the )?(?:church|christian|liturgical) (?:year|calendar) (?:back )?on`), 'year.keep'],
  [re(`(?:${OFF}|hide|remove) (?:the |my )?(?:church|christian|liturgical) (?:year|calendar)|(?:turn|switch) (?:the |my )?(?:church|christian|liturgical) (?:year|calendar) off`), 'year.keep', () => ({ value: 'none' })],
  [re(`(?:follow|keep|use|${SET}(?: to)?) (?:the |my )?((?:greek |russian )?orthodox|eastern|western|catholic|protestant) (?:easter|church year|calendar|dates)`), 'year.easter', (match): ActionArgs => ({ value: /orthodox|eastern/i.test(match[1]) ? 'eastern' : 'western' })],
  [re(`${OPEN} (?:my |the )?(?:(?:church|christian|liturgical) (?:year|calendar)|year as a circle|circle of the year)|${OPEN} the year|(?:what|which) (?:(?:church|liturgical) season (?:is it|are we in)|season (?:is it|are we in) in the church(?: year)?)`), 'year.open'],
  [re(`${OPEN} (?:my |the )?(?:story|story so far|year|journey|progress|unfolded)`), 'story.open'],
  [re(`${OPEN} my (?:sky|stars|star pictures)`), 'sky.open'],
  [re(`${OPEN} ${MY}(?:profile|account|you tab|you page)`), 'you.open'],
  [re(`(?:delete|erase|reset|wipe|clear) (?:all )?(?:of )?my (?:data|account|everything|information|profile)|(?:delete|erase|reset|wipe) (?:everything|the app|unfold|all data)`), 'account.reset'],
  [re(`(?:check in(?: (?:on|with|about) (?:how )?(?:i feel|i['’]?m feeling|my (?:feelings|mood|heart)))?|log (?:my|a) (?:mood|feeling)|(?:do|start) (?:a |my )?(?:mood |feelings? )?check[- ]?in|tell you how i(?:['’]?m)? feel(?:ing)?)`), 'feeling.open'],
  [re(`(?:${OPEN}|give me|find me|i need) (?:a |some |the )?(?:passage|verse|verses|scripture|scriptures|reading)s? for (?:when i(?:['’]?m| am| feel) |feeling |the |being )?(${FEELINGS.map(({ word }) => word.toLowerCase()).join('|')})(?: people)?`), 'feeling.open', after('feeling')],

  // The companion
  [re('(?:rename you(?: to)?|change your name(?: to)?|give you (?:a|the)(?: new)? name(?: of)?|name you|your (?:new )?name (?:will|should) be)(?: (.+))?'), 'companion.rename', after('name')],
  [re('(?:i(?:[\'’]ll| will| am going to|[\'’]m going to) )?call you (.+)|your (?:new )?name is (.+)'), 'companion.rename', (match) => (match[1] ? asPlainName(match[1], HOLY) : asName(match[2], HOLY))],
  [re(`(?:be|stay) (?:yourself|normal|you) ${LASTING}|(?:from now on|always),? be (?:yourself|normal)`), 'companion.turn', () => ({ form: 'pearl' })],
  [re(`${BECOME} (?:a|an|the) ([a-z]+)(?: shape)? ${LASTING}|(?:from now on|always),? ${BECOME} (?:a|an|the) ([a-z]+)(?: shape)?|stay (?:a|an|the) ([a-z]+)(?: shape)?`), 'companion.shape', mustName(SHAPE_WORDS)],
  [re(`(?:change|set|make) your (?:everyday )?shape (?:(?:in)?to )?(?:a |an |the )?([a-z]+)(?: ${LASTING})?`), 'companion.shape', mustName(SHAPE_WORDS)],
  [re('(?:change|pick|choose) your (?:everyday )?shape'), 'companion.shape'],
  [re('(?:(?:turn|change|transform|morph|shape ?shift)(?: yourself)?(?: back)?(?: in)?(?:to)?|become|be) (?:(?:a |an |the |your )+([a-z]+)|(?:in)?to ([a-z]+)|yourself|normal|you)(?: again)?(?: shape| form)?'), 'companion.turn', mustName(FORM_WORDS, 'form')],
  [re('(?:turn|change|morph|transform)(?: yourself)? into something(?: else| new)?|transform|shape ?shift|(?:do|show me) (?:a|your) (?:tricks?|transformations?)|what can you turn into'), 'companion.turn'],
  [re('(?:turn|wear|change to|change your colou?r to|make yourself|change yourself to) (?:to |into )?(?:the colou?r )?([a-z]+)(?: colou?red)?'), 'companion.tone', mustName(TONE_WORDS)],
  [re('(?:change|pick|choose) your colou?r|change how you look|what colou?rs can you be'), 'companion.tone'],
  [re('(?:change|give|put on|wear|get|try|switch|make|have)(?: yourself| on)?(?: a| an| your| the)?(?: new| different)?(?: [a-z]+)*? halo(?: (?:to|into|of|with|made of)(?: a| an)? .+)?'), 'companion.halo', named(HALO_WORDS)],
  [re(`(?:be|talk|sound|act)(?: to me)?(?: a (?:bit|little))?(?: more)? (gentle|gently|softer|soft|thoughtful|curious|encouraging|uplifting|positive)(?: with me)?`), 'companion.manner', (match) => ({ value: /gent|soft/i.test(match[1]) ? 'gentle' : /thought|curious/i.test(match[1]) ? 'thoughtful' : 'encouraging' })],
  [re('(?:change|set|adjust) (?:how you talk|your (?:personality|tone|voice|manner))(?: (?:to|with) me)?'), 'companion.manner'],

  // What it remembers
  [re('(?:what|how much) do you (?:already )?(?:remember|know)(?: and know)? about me|what do you remember|(?:open|show|show me|see|let me see) (?:everything |all )?(?:what |that |the things )?(?:you|you[\'’]ve) (?:remember|know|kept|remembered)(?: about me)?|(?:open|show|show me|see|let me see) your memor(?:y|ies)(?: of me)?'), 'memory.open'],
  [re('(?:stop|quit) (?:remembering (?:things|anything|stuff)(?: about me)?|keeping (?:things|anything|notes|stuff) about me)|(?:do not|don[\'’]?t) (?:remember|keep) (?:things|anything|notes) about me|(?:turn off|switch off|disable) (?:your )?(?:memory|remembering)|(?:turn|switch) (?:your )?(?:memory|remembering) off'), 'memory.keep', flag(false)],
  [re('(?:start |please )?(?:remember|remembering|keep|keeping) (?:things|notes) about me(?: again)?|(?:turn on|switch on|enable) (?:your )?(?:memory|remembering)|(?:turn|switch) (?:your )?(?:memory|remembering) (?:back )?on'), 'memory.keep', flag(true)],
  [re('(?:stop|quit) (?:reading|looking at|looking through) my (?:bible )?(?:highlights|notes|highlights and notes|notebook)|(?:do not|don[\'’]?t) (?:read|look at|look through) my (?:bible )?(?:highlights|notes|highlights and notes|notebook)'), 'memory.notes', flag(false)],
  [re('forget (?:something|one of the things|a thing) (?:that )?you (?:remember|know)(?: about me)?'), 'memory.forget'],
  [re('forget (?:everything|all)(?: (?:that )?you (?:know|remember))? about me|forget (?:everything|all) (?:that )?you (?:know|remember)|forget what you (?:know|remember) about me|(?:clear|erase|wipe|delete) (?:all (?:of )?)?(?:your memory(?: of me)?|(?:everything|all|what) you (?:know|remember)(?: about me)?)'), 'memory.forget', () => ({ all: true })],
  [re('forget that (my .+|i(?:[\'’]m| am| have| work| live| like| love) .+)|forget what you (?:know|remember) about (my .+)'), 'memory.forget', (match, whole): ActionArgs | null => (/[,;.!?]/.test(whole) ? null : { text: (match[1] ?? match[2]).trim() })],

  // Help
  [re('(?:share|recommend|send|tell (?:a friend|someone|people) about) (?:this |the )?(?:app|unfold)(?: (?:with|to) .+)?'), 'app.share'],
  [re('(?:report|file|send) (?:a |an )?(?:bug|problem|issue|feedback|bug report)|(?:contact|talk to|email) (?:support|the team|help)|give feedback|the app (?:is|keeps) (?:broken|crashing|not working)'), 'support.open'],
  [re('(?:how does (?:unfold|this app|the app|this) work|explain (?:unfold|this app|the app)|how (?:do i use|to use) (?:unfold|this app|the app|this))'), 'how.open'],
  [re('what(?:[\'’]?s| is) new(?: (?:in|with) (?:unfold|this app|the app|this version))?|(?:show me |see )?what (?:has )?changed in (?:unfold|this app|the app)|show me what(?:[\'’]?s| is) new'), 'new.open'],
  [re(`(?:${OPEN}|change|adjust) (?:my |the )?(?:app )?(companion|readings?|reminders?|notifications?|appearance|display|premium|subscription|support|data|privacy) (?:settings|preferences)`), 'settings.open', (match): ActionArgs => ({ section: SETTINGS_GROUPS[match[1].toLowerCase()] })],
  [re(`(?:${OPEN}|change) ${MY}(?:app )?(?:settings|preferences)`), 'settings.open'],
  [re(`(?:${OPEN}|go|take me|back)(?: back)?(?: to)? ?(?:the )?(?:today|home screen|home page|home tab|today tab|today page|today screen)`), 'today.open'],

  // Other ways people ask for the same things
  [re(`(?:i['’]?m |i am )?(?:so )?done with (?:my |the |this )series|i (?:do not|don['’]?t) want (?:to (?:do|read|continue|keep doing) )?(?:my |the |this )(?:series|devotional) any ?more|(?:put|place) (?:my |the |this )${SERIES} on (?:hold|pause)|take a break from (?:my |the |this )${SERIES}|${STOP} (?:my |the |this )${SERIES} early|${STOP} the ${SERIES} (?:i['’]?m|i am) (?:on|in|doing|reading)|(?:pause|stop) my readings|remove (?:my |the |this )${SERIES} from today|unsubscribe (?:me )?from (?:my |the |this )${SERIES}`), 'series.pause'],
  [re(`pick (?:my |the )?(?:last|previous|paused|old|other|earlier) ${SERIES} (?:back )?up|start (?:my |the )?(?:last|previous|paused|old|earlier) ${SERIES}|(?:resume|continue|go back to) the ${SERIES} (?:that )?i (?:paused|stopped)`), 'series.resume'],
  [re(`list (?:all )?(?:of )?my (?:devotionals|series)|(?:what|which) (?:series|devotionals) have i (?:done|read|finished)`), 'series.library'],
  [re(`(?:start|begin|create|make|write|give me|get me|do|generate|build)(?: me| us)? an? (?:\\d+|${NUMBERS.join('|')})[- ]days? ${SERIES}\\s+(?:about|on|for|around|through)\\s+(.+)`), 'series.new', after('topic')],
  [re('(?:i(?:[\'’]d| would) like|i want|i need|give me|can i (?:have|get)|could i (?:have|get)) an? (?:series|devotional|devotion)\\s+(?:about|on)\\s+(.+)'), 'series.new', asTopic('topic')],
  [re('study the book of ((?:[123] )?[a-z]+)'), 'series.new', (match) => (referenceToRoute(`${match[1]} 1`) ? { topic: `the book of ${match[1]}` } : null)],
  [re(`(?:start over with |give me )?something new to read|start over with a new ${SERIES}`), 'series.new'],
  [re(`(?:my |the |this )(?:series|devotionals?|readings?) to (?:be about|focus on|be more about)\\s+(.+)|(?:have|can|could) (?:my |the |this )(?:series|devotionals?|readings?) focus (?:more )?on\\s+(.+)`), 'series.redirect', (match): ActionArgs => ({ topic: (match[1] ?? match[2]).trim() })],
  [re(`change what (?:my |the |this )(?:${SERIES}|readings?) (?:is|are) about|(?:choose|pick|take|find) (?:a )?(?:different|new|another) direction (?:for|with|in) (?:my |the |this )(?:${SERIES}|readings?)`), 'series.redirect'],
  [re('what am i reading today|today[\'’]?s passage'), 'reading.open'],
  [re('what was day (\\d{1,3})'), 'reading.day', (match) => (Number(match[1]) > 0 ? { day: Number(match[1]) } : null)],
  [re(`(?:can |could )?(?:my |the )?(?:${SERIES}|readings?) (?:is |are |to be |be )(?:a bit |a little |much |way )?(?:too )?(?:long|short|shorter|longer)|(?:shorter|longer) (?:${SERIES}s?|readings?)`), 'reading.length'],
  [re(`(?:deeper|simpler) (?:devotionals|readings)|(?:my |the )(?:series|devotionals?|readings?) (?:is |are )too (?:hard|difficult|simple|easy|shallow)(?: to (?:understand|follow))?`), 'reading.depth', (_m, whole): ActionArgs => ({ value: /simpler|hard|difficult/i.test(whole) ? 'simple' : 'theological' })],
  [re(`(?:more )?(practical|direct|poetic|warmer|friendlier|personal) (?:devotionals|readings)`), 'reading.tone', (match): ActionArgs => ({ value: /direct|practical/i.test(match[1]) ? 'direct' : /poetic/i.test(match[1]) ? 'poetic' : 'warm' })],
  [re('(?:sit|be still) with (?:the |today[\'’]?s )?passage'), 'stay.open', () => ({ focus: 'passage' })],
  [re(`(?:log|note) in my (?:journal|diary) (?:that )?(i .+)|journal that (.+)|dear (?:diary|journal)\\s*[,:]\\s*(.+)`), 'journal.add', (match): ActionArgs => ({ text: (match[1] ?? match[2] ?? match[3]).trim() })],
  [re('read my (?:old |past )?(?:prayer list|prayer requests|prayers)|my prayer list'), 'prayer.open'],
  [re('read my (?:old |past )?(?:journal|diary|journal entries)|what (?:did|have) i (?:write|written) in my (?:journal|diary)'), 'journal.open'],
  [re(`(?:i )?have a prayer request|(?:add|new) (?:a )?prayer`), 'prayer.add'],
  [re('(?:write down|add) a prayer for (.+)'), 'prayer.add', after('text')],
  [re('(?:one of my prayers|(?:my|a|our) prayer requests?) (?:was|got|has been|is) (?:finally )?answered'), 'prayer.answered'],
  [re('note\\s*:\\s*(.+)|(?:write|jot|note) (?:this|that) down\\s*[:,]\\s*(.+)'), 'note.add', (match): ActionArgs => ({ text: (match[1] ?? match[2]).trim() })],
  [re('(?:delete|remove|erase|trash) (?:that|the|this) note'), 'note.delete'],
  [re('(?:read )?my (?:notes|notebook|folders)'), 'notes.open'],
  [re('i (?:accidentally )?deleted (?:a|my) note(?: by (?:accident|mistake))?|get (?:my |a )?deleted notes? back|get my notes? back'), 'notes.deleted'],
  [re(`my (?:highlights|bookmarks|favorites|favourites|saved verses|saves)|what (?:did|have) i (?:highlight|highlighted|bookmark|bookmarked)|${OPEN} (?:the |all the )?(?:verses|lines|passages) (?:that )?i(?:['’]ve)? (?:saved|highlighted)`), 'saved.open'],
  [re('(?:search for|look up|look for|find) (?!(?:out|god|him|jesus|myself|peace)\\b)(.+) in (?:the |my )?(?:bible|scripture|scriptures)'), 'bible.search', after('query')],
  [re('bible verses (?:about|on|for) (.+)'), 'bible.search', asTopic('query')],
  [re('(?:the )?king james(?: version| bible)?|(?:the )?kjv(?: bible)?'), 'bible.translation', () => ({ value: 'KJV' })],
  [re('(?:what|which) (?:bible )?translations (?:do you have|are there|can i (?:use|read))'), 'bible.translation'],
  [re('(?:notify|nudge|wake) me (?:up )?(?:(?:every|each) (?:day|morning)|daily)(?: at .+)?|remind me (?:every|each) (?:day|morning|night) to (?:read(?: my (?:bible|devotional))?|pray|do my devotional)(?: at .+)?'), 'reminder.daily', reminderAtTime],
  [re('check in with me (?:at (?:noon|lunch|mid-?day)|in the middle of the day|every afternoon)'), 'reminder.midday', flag(true)],
  [re('(?:use|match|follow) my (?:phone|ipad)[\'’]?s (?:theme|setting|mode)'), 'look.theme', () => ({ value: 'system' })],
  [re('(?:make|turn) (?:the app|everything|the whole app) ([a-z]+)'), 'look.accent', mustName(ACCENT_WORDS)],
  [re('(?:use |try )?(?:a )?(?:different|new|another) (?:reading )?font|i (?:do not|don[\'’]?t) like (?:this|the) font'), 'look.font'],
  [re('(?:the |this )?(?:text|words|font|letters|print) (?:is|are) (?:too|so) (?:small|tiny)'), 'look.size', () => ({ step: 1 })],
  [re('(?:the |this )?(?:text|font|letters|print) (?:is|are) (?:too|so) (?:big|large|huge)'), 'look.size', () => ({ step: -1 })],
  [re('mute(?: (?:the app|yourself|everything))?|no (?:sounds?|sound effects)|turn (?:the )?sounds? off'), 'look.sound', flag(false)],
  [re('unmute(?: the app)?|turn (?:the )?sounds? (?:back )?on'), 'look.sound', flag(true)],
  [re('how many days in a row(?: (?:have i|did i) (?:read|done|do))?|my streak'), 'streak.open'],
  [re('(?:do not|don[\'’]?t) count (?:my )?weekends|(?:pause|rest|protect) my streak (?:on|over) (?:the )?weekends'), 'streak.weekends', flag(true)],
  [re('i go by (.+)'), 'you.rename', (match) => (/\s/.test(match[1]) ? null : asName(match[1], /\b(?:god|jesus|christ|lord|holy|spirit|father|word|scripture|bible|faith|grace)\b/i))],
  [re('my (?:account|profile)'), 'you.open'],
  [re('my (?:story|progress|journey) so far'), 'story.open'],
  [re('(?:app |my )?settings'), 'settings.open'],
  [re(`(?:find|look for) (?:an? |my )?(?:old|earlier|past|previous) (?:chat|conversation)|(?:my |our )?(?:(?:old|past|earlier|previous) (?:chats|conversations)|chat history)|what did we talk about (?:last time|before|yesterday)`), 'chat.history'],
  [re('keep (?:this|our) (?:chat|conversation) (?:at|on) (?:the )?top'), 'chat.pin', flag(true)],
  [re('invite (?:a friend|friends)|invite .+ to (?:the app|this app|unfold)|tell my \\w+ about (?:unfold|this app|the app)'), 'app.share'],
  [re('buy (?:a gift subscription|unfold for .+)'), 'gift.open'],
  [re('(?:how much (?:is|does)|what does) (?:unfold |the )?(?:premium|subscription)(?: cost)?|what do i get with premium|what comes with premium|(?:show me|see|what are) (?:the |your )?(?:plans|prices|pricing)|start (?:my |a |the )?free trial'), 'premium.open'],
  [re('stop charging me|(?:get )?a refund'), 'premium.cancel'],
  [re('help with (?:the|this) app'), 'support.open'],
  [re('what can (?:this app|the app|unfold) do|(?:give me |take )?a tour(?: of (?:the app|unfold))?'), 'how.open'],
  [re('change shape'), 'companion.shape'],
  [re('be (?:green|pink|purple)'), 'companion.tone', named(TONE_WORDS)],
  [re('wear (?:a |the )?(?:laurel (?:crown|wreath)|crown of laurels?)'), 'companion.halo', () => ({ value: 'laurel' })],
  [re('(?:give yourself|wear) two halos'), 'companion.halo', () => ({ value: 'twin' })],
  [re('(?:a )?(?:new|different) halo'), 'companion.halo'],
  [re('be (?:gentler|nicer|kinder) (?:to|with) me'), 'companion.manner', () => ({ value: 'gentle' })],
  [re('ask me more questions'), 'companion.manner', () => ({ value: 'thoughtful' })],
];

/** These hold the reader's own words, so they can run long. */
const KEEPS_WORDS = new Set(['journal.add', 'prayer.add', 'note.add', 'series.redirect', 'series.new']);
const LONGEST_COMMAND = 90;
/** What they write is kept with its own ending: "pray for me" is not "pray". */
const WRITES = new Set(['journal.add', 'prayer.add', 'note.add']);
const COURTESY = /[\s,]*(?:\b(?:please|pls)\b[\s,]*)*[.!?\s]*$/i;

/**
 * What a wish has to name before it is a request. "I want to start over" and
 * "help me be more gentle" are about the reader, and "I want a new series" is about the app.
 */
const APP_WORDS = /\b(?:series|devotionals?|devotion|plan|study|readings?)\b/i;
const BECOMES = new Set(['companion.shape', 'companion.turn']);
const ABOUT_US = /\b(?:i|we|let['’]?s)\b/i;
/** It is spoken to, and not only thanked. */
const TO_YOU = /(?<!\bthank )(?<!\bif )\byou(?:r|rself)?\b/i;
const WISH_NEEDS: Record<string, RegExp> = {
  'series.new': APP_WORDS, 'series.redirect': APP_WORDS,
  'series.resume': APP_WORDS, 'premium.cancel': /\b(?:free|premium|subscription|membership)\b/i,
  'evening.open': /\bwind\b/i, 'stay.open': /\bpray|\bpassage\b/i,
  'look.theme': /\b(?:mode|theme|app|screen|phone|ipad)\b/i, 'look.accent': /\b(?:accent|app)\b/i,
  'look.margins': /\b(?:pages?|readings?|side|devotionals?|bigger|larger|wide[rn]?|smaller|narrow(?:er)?|medium)\b/i,
  'bible.open': /\d|\bbible\b/i,
  'companion.turn': /\byou\b/i, 'companion.shape': /\byour?\b/i, 'companion.tone': /\byour?\b/i, 'companion.manner': /\byour?\b/i, 'companion.rename': /\byour?\b/i,
};

function unwrap(text: string, name: string): { words: string; how: boolean; wished: boolean } {
  let words = text.replace(/\s+/g, ' ').trim();
  let how = false;
  let wished = false;
  for (let again = true; again;) {
    const before = words;
    if (name && words.toLowerCase().startsWith(name)) words = words.slice(name.length).replace(/^[\s,!.:]+/, '');
    words = words.replace(GREETING, '').replace(ASK, '');
    if (WISH.test(words)) {
      wished = true;
      words = words.replace(WISH, '');
    }
    if (HOW.test(words)) {
      how = true;
      words = words.replace(HOW, '');
    }
    again = words !== before;
  }
  return { words, how, wished };
}

export function hearAction(text: string, companionName?: string | null): HeardAction | null {
  const whole = text.replace(/\s+/g, ' ').trim();
  if (!whole) return null;
  const { words, how, wished } = unwrap(whole, companionName?.trim().toLowerCase() ?? '');
  const short = words.replace(TAIL, '');
  // Some requests begin like a wrapper ("how does Unfold work"), so the words as typed are tried too.
  const candidates = [...new Set([whole.replace(TAIL, ''), short])].filter(Boolean);
  const written = [...new Set([whole.replace(COURTESY, ''), words.replace(COURTESY, '')])].filter(Boolean);
  for (const [pattern, id, read] of RULES) {
    for (const candidate of WRITES.has(id) ? [...written, ...candidates] : candidates) {
      if (candidate.length > LONGEST_COMMAND && !KEEPS_WORDS.has(id)) continue;
      const match = candidate.match(pattern);
      if (!match) continue;
      // "Help me forget that my husband left" is a person talking.
      if ((wished || how) && id === 'memory.forget') continue;
      if (wished && WISH_NEEDS[id] && !WISH_NEEDS[id].test(candidate)) continue;
      const args = read ? read(match, candidate) : {};
      if (args === null) continue;
      // "How can I be a light every day?" is about the reader. "Let's change shape" can only be the companion.
      if (BECOMES.has(id) && Object.keys(args).length > 0 && (how || ABOUT_US.test(whole)) && !TO_YOU.test(whole)) continue;
      return { id, ...(Object.keys(args).length > 0 ? { args } : {}), ...(how ? { offer: true } : {}) };
    }
  }
  return null;
}

const YES = /^(?:yes|yeah|yep|yup|sure|ok|okay|do it|go ahead|please do|confirm|absolutely|definitely|of course|y|sounds good|let['’]?s do it|yes please|i['’]?m sure)(?: please| do it)?[.!\s]*$/i;
const NO_WORDS = "(?:no|nope|nah|never ?mind|cancel|stop|don['’]?t(?: do (?:it|that))?|not now|not yet|forget (?:it|that)|leave it|no thanks|no thank you|keep (?:it|going|reading)|n|wait|actually no|actually|skip(?: it)?|nothing|not today|no name|(?:(?:maybe|(?:how|what) about) )?(?:later|tomorrow|another time)|maybe not|how about no|not really)";
const NO = new RegExp(`^${NO_WORDS}(?:[,.!]* +${NO_WORDS})*[.!\\s]*$`, 'i');
const UNDO = /^(?:please )?(?:undo|undo (?:that|it|this)|take (?:that|it) back|put (?:it|that) back|change (?:it|that) back|revert(?: that| it)?|go back|that was a mistake)(?: please)?[.!\s]*$/i;
/** Later in the talk, only words that can mean nothing else. "That was a mistake" may be about last night. */
const UNDO_LATER = /^(?:please )?(?:undo|undo (?:that|it|this|the last (?:one|thing))|take (?:that|it) back)(?: please)?[.!\s]*$/i;

export const asksToUndo = (text: string) => UNDO_LATER.test(text.trim());

/** "Something about courage" names a direction. "My dad is sick" is a person talking. */
const NAMES_SOMETHING = /^(?:(?:(?:maybe|perhaps|how about|what about|let['’]?s (?:do|try)|i(?:['’]d| would) (?:like|love)|i want) )?(?:(?:something|anything) )?(?:more )?(?:about|toward|towards) .+|(?:(?:maybe|perhaps|how about|what about|let['’]?s (?:do|try)) )?(?:something|anything) (?:more|less|with|for|around|on) .+|(?:how|what) about (?!(?:no|that|this|you|it|we|i|if|my|me)\b)\S+(?: \S+){0,4})$/i;
const NEW_ONE = /^(?:(?:let['’]?s (?:do|try|start)|start|i(?:['’]d| would) like|i want|maybe|(?:how|what) about) )?(?:something (?:brand |totally |completely )?new|a (?:brand )?new (?:one|series))(?: please)?[.!]*$/i;

/** What an answer looks like where not every word can be one. Anything else is talk, and gets a reply. */
const ANSWERS: Record<string, RegExp> = {
  name: /^(?!(?:i|i['’]m|my|me|we|he|she|they|it|what|why|how|when|do|does|can|could|is|are)\b)[^.!?\n]{1,40}[.!]?$/i,
  day: /\d/,
};

export type HeardAnswer = { kind: 'choose'; option: number } | { kind: 'keep' } | { kind: 'fill' } | { kind: 'undo' };

/** What the next words mean to the card that is waiting for them. */
export function hearAnswer(text: string, card: CompanionActionRecord | undefined): HeardAnswer | null {
  const said = text.trim();
  if (!card || !said) return null;
  if (card.undo && card.state === 'done' && UNDO.test(said)) return { kind: 'undo' };
  if (card.state === 'offered' && card.options?.length) {
    // Under a reply of the companion's own, yes and no answer what it asked. Only the button's words mean the button.
    if (card.follows && (YES.test(said) || NO.test(said))) return null;
    const fresh = NEW_ONE.test(said) ? card.options.findIndex(({ label }) => /\bnew\b/i.test(label)) : -1;
    if (fresh >= 0) return { kind: 'choose', option: fresh };
    // "Stop it" under "Stop this series" means the button, not no.
    const verb = said.match(/^(?:yes,? )?(?:please )?(\w+) (?:it|this|that|(?:the|this|my) series)[.!]*$/i)?.[1].toLowerCase();
    const byVerb = verb ? card.options.filter(({ label }) => label.toLowerCase().startsWith(verb)) : [];
    if (byVerb.length === 1) return { kind: 'choose', option: card.options.indexOf(byVerb[0]) };
    if (NO.test(said)) return { kind: 'keep' };
    const named = card.options.findIndex(({ label }) => label.toLowerCase() === said.toLowerCase().replace(/[.!]+$/, ''));
    if (named >= 0) return { kind: 'choose', option: named };
    // "Yes" answers a question with one choice. A list needs one of its names.
    if (card.options.length === 1 && YES.test(said)) return { kind: 'choose', option: 0 };
    if (YES.test(said) && card.options[0].destructive) return { kind: 'choose', option: 0 };
    if (card.ask && NAMES_SOMETHING.test(said)) return { kind: 'fill' };
  }
  if (card.state === 'asking') {
    if (NO.test(said)) return { kind: 'keep' };
    return ANSWERS[card.ask ?? '']?.test(said) === false ? null : { kind: 'fill' };
  }
  return null;
}
