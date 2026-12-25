import { TOPICS } from './library';
import { PRACTICES, type Meditation } from './model';

/** What people type, and the topics it means. */
const EVERYDAY: Record<string, readonly string[]> = {
  overwhelmed: ['overwhelm', 'stress', 'stressed', 'too much', 'panic', 'burnout', 'burned out', 'crying'],
  angry: ['anger', 'mad', 'furious', 'rage', 'frustrated', 'argument', 'fight'],
  anxious: ['anxiety', 'worry', 'worried', 'nervous', 'fear', 'afraid', 'scared', 'panic', 'peace', 'calm'],
  restless: ['focus', 'distracted', 'busy', 'racing', 'bored', 'quiet'],
  grieving: ['grief', 'loss', 'death', 'died', 'funeral', 'sad', 'sadness', 'heartbroken', 'breakup', 'divorce'],
  lonely: ['alone', 'loneliness', 'lonesome', 'left out', 'friends', 'single'],
  unsure: ['doubt', 'confused', 'lost', 'uncertain', 'direction'],
  weary: ['tired', 'exhausted', 'rest', 'worn out', 'fatigue', 'sabbath'],
  hopeful: ['hope', 'joy', 'new', 'future'],
  grateful: ['gratitude', 'thankful', 'thanks', 'thanksgiving', 'praise', 'happy'],
  waiting: ['wait', 'patience', 'delay', 'results', 'unanswered'],
  decisions: ['decision', 'decide', 'choice', 'choose', 'job', 'move', 'wisdom', 'guidance'],
  forgiveness: ['forgive', 'hurt', 'betrayed', 'enemy', 'bless', 'relationship', 'conflict'],
  'starting-again': ['failure', 'failed', 'shame', 'guilt', 'mercy', 'regret', 'fresh start'],
  starting: ['beginner', 'start', 'learn', 'first', 'how'],
  trust: ['control', 'surrender', 'plan', 'faith'],
  faith: ['grow', 'close', 'prayer', 'abide', 'jesus'],
  god: ['love', 'character', 'father', 'shepherd', 'hesed'],
  morning: ['wake', 'sunrise', 'today', 'breakfast', 'commute'],
  evening: ['night', 'examen', 'review', 'end of day'],
  sleep: ['bed', 'bedtime', 'insomnia', 'awake', 'night', 'dream', 'rest'],
};

/** The way books are shortened, spelled out, so "ps 23" finds Psalm 23. */
const BOOKS: Record<string, string> = { ps: 'psalm', psa: 'psalm', psalms: 'psalm', isa: 'isaiah', matt: 'matthew', mt: 'matthew', mk: 'mark', lk: 'luke', jn: 'john', jas: 'james', lam: 'lamentations', prov: 'proverbs', col: 'colossians', pet: 'peter' };

const plain = (text: string): string =>
  text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[‘’']/g, '').replace(/[–—]/g, '-').replace(/[^a-z0-9:-]+/g, ' ').trim();

/** The word itself, or the start of one while it is still being typed. */
const holds = (text: string, word: string): boolean => text === word || ` ${text}`.includes(word.length > 2 ? ` ${word}` : ` ${word} `) || text.endsWith(` ${word}`);

const scoreWord = (one: Meditation, word: string): number => {
  let best = 0;
  if (holds(plain(one.title), word)) best = 10;
  const [book = '', place = ''] = plain(one.reference).split(/ (?=[^ ]*$)/);
  if (holds(book, word)) best = Math.max(best, 8);
  if (/^\d/.test(word) && (place === word || place.startsWith(`${word}:`) || place.startsWith(`${word}-`))) best = Math.max(best, 9);
  for (const topic of TOPICS) {
    if (!one.topics.includes(topic.id)) continue;
    if (holds(plain(topic.name), word)) best = Math.max(best, 9);
    else if (word.length > 2 && EVERYDAY[topic.id]?.some((said) => holds(plain(said), word))) best = Math.max(best, 6);
  }
  if (holds(plain(PRACTICES[one.practice].name), word)) best = Math.max(best, 5);
  if (word.length > 2 && holds(plain(one.line), word)) best = Math.max(best, 3);
  return best;
};

const SMALL = new Set(['a', 'an', 'and', 'am', 'about', 'for', 'feel', 'feeling', 'i', 'im', 'in', 'is', 'my', 'of', 'on', 'so', 'the', 'to', 'when', 'with']);

/** Every meditation that answers all of what was typed, the closest first. */
export function searchMeditations(typed: string, from: readonly Meditation[]): readonly Meditation[] {
  const all = plain(typed).split(' ').filter(Boolean).map((word) => BOOKS[word] ?? word);
  // "I am so tired" is about being tired, but "my" while typing should not empty the list.
  const words = all.some((word) => !SMALL.has(word)) ? all.filter((word) => !SMALL.has(word)) : [];
  if (!words.length) return [];
  return from
    .map((one, index) => {
      const scores = words.map((word) => scoreWord(one, word));
      return { one, index, score: scores.includes(0) ? 0 : scores.reduce((sum, score) => sum + score, 0) };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ one }) => one);
}
