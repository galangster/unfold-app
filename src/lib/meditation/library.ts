import type { Line, Meditation, PartKind } from './model';

/**
 * STAND-INS. Every title, line and pairing here holds a place until the reviewed
 * content is in, and there are no recordings yet. Passages are only named: their
 * words always come from the reader's own Bible.
 */

const say = (id: string, ...texts: readonly string[]): readonly Line[] =>
  // The first line of a part says what it is for. Every third after it can be left out.
  texts.map((text, index) => ({ id: `${id}-${index + 1}`, text, ...(index > 0 && index % 3 === 2 ? { extra: true as const } : null) }));

const PASSAGE: Line = { id: 'passage', text: '', passage: 'whole' };
const PASSAGE_AGAIN: Line = { id: 'passage-again', text: '', passage: 'whole' };
const OPENING: Line = { id: 'passage-opening', text: '', passage: 'opening' };

/** Lines any meditation can use for a part. */
export const SHARED: Record<PartKind, readonly Line[]> = {
  arrive: say('arrive', 'You’re here. That’s enough for now.', 'Let your shoulders come down.', 'God is already in this room.'),
  breath: say('breath', 'Breathe in, slowly.', 'And let it go.', 'Again, at your own pace.', 'Longer out than in.'),
  body: say('body', 'Notice where you are holding on.', 'Let the chair take your weight.', 'Soften your jaw, and your hands.', 'You don’t have to hold yourself up.'),
  word: say('word', 'Listen for one word in this passage.', 'Say it quietly, if you like.'),
  dwell: [...say('dwell', 'Hear the passage once, all the way through.'), PASSAGE, ...say('dwell-again', 'And again. Let one phrase stay with you.'), PASSAGE_AGAIN],
  imagine: say('imagine', 'You are standing there. Look around.', 'What do you hear?', 'Who is near you?', 'He turns to you. What does He say?'),
  review: say('review', 'Walk back through your day, from the start.', 'Where was there a gift in it?', 'Where did it hurt?', 'Where was God, even if you missed Him?'),
  speak: say('speak', 'Tell Him what is on your mind.', 'Use your own words. They are enough.'),
  listen: say('listen', 'Now say nothing for a while.', 'If your mind wanders, come back.'),
  declare: [...say('declare', 'This is true, whether or not you feel it.'), OPENING],
  sendOff: say('send-off', 'Take one phrase with you.', 'Go gently. God goes with you.'),
};

const TOO_MUCH: Meditation['says'] = {
  breath: [
    say('too-much-breath', 'Let’s slow your body down together.', 'Breathe in through your nose, and then a second, smaller breath on top of it.', 'Now let it all out, slowly, through your mouth.'),
    say('too-much-prayer', 'Breathe in: “You are with me.”', 'Breathe out: “I am held.”', 'One more time, at your own pace.'),
  ],
  body: [say('too-much-body', 'Feel your feet. Press them gently into the floor.', 'The ground is holding you up.', 'Notice something you can touch.')],
  declare: [[...say('too-much-declare', 'Hear what God says to you, right in the middle of this.'), PASSAGE, ...say('too-much-held', 'You are not alone in this.')]],
  sendOff: [say('too-much-go', 'You can come back to this as often as you need.', 'Go gently. God goes with you.')],
};

export const MEDITATIONS: readonly Meditation[] = [
  { id: 'too-much', title: 'When it’s all too much', line: 'Slow your body down. You are held.', practice: 'now', reference: 'Isaiah 41:10', topics: ['overwhelmed'], says: TOO_MUCH },
  { id: 'panic', title: 'When panic comes', line: 'One breath, then the next one.', practice: 'now', reference: 'Psalm 94:19', topics: ['anxious'] },
  { id: 'alone', title: 'When you feel alone', line: 'There is nowhere He is not.', practice: 'now', reference: 'Psalm 139:7–10', topics: ['lonely'] },
  { id: 'anger', title: 'When anger rises', line: 'Make room before you answer.', practice: 'now', reference: 'James 1:19', topics: ['angry'] },
  { id: 'bad-news', title: 'When bad news comes', line: 'A place to stand while the ground moves.', practice: 'now', reference: 'Psalm 46:1–2', topics: ['overwhelmed', 'grieving'] },
  { id: 'just-arrive', title: 'Just arrive', line: 'A place to start. Nothing to get right.', practice: 'listening', reference: 'Psalm 46:10', topics: ['starting', 'restless'] },
  { id: 'breath-prayer', title: 'Pray with your breath', line: 'A few words in, a few words out.', practice: 'listening', reference: 'Psalm 145:18', topics: ['starting', 'anxious'] },
  { id: 'one-verse', title: 'Sit with one verse', line: 'Hear it slowly until it is yours.', practice: 'dwelling', reference: 'Psalm 1:2', topics: ['starting', 'hopeful'] },
  { id: 'worry', title: 'Lay the worry down', line: 'Name it, hold it, hand it over.', practice: 'dwelling', reference: '1 Peter 5:7', topics: ['anxious'] },
  { id: 'weary', title: 'Rest for the weary', line: 'Put down what you have been carrying.', practice: 'body', reference: 'Matthew 11:28', topics: ['weary', 'evening'] },
  { id: 'grief', title: 'Bring the grief', line: 'Honest words for a broken heart.', practice: 'psalm', reference: 'Psalm 34:18', topics: ['grieving'] },
  { id: 'count-good', title: 'Count what is good', line: 'Five gifts, held up one by one.', practice: 'blessing', reference: 'Psalm 103:1–5', topics: ['grateful', 'morning'] },
  { id: 'waiting', title: 'While you wait', line: 'Hope that keeps watch for morning.', practice: 'psalm', reference: 'Psalm 130:5', topics: ['unsure', 'morning', 'waiting'] },
  { id: 'decision', title: 'A hard decision', line: 'Ask, and leave room for an answer.', practice: 'listening', reference: 'James 1:5', topics: ['unsure', 'decisions'] },
  { id: 'forgiving', title: 'Forgiving someone', line: 'Bless them, slowly, and mean it a little more.', practice: 'blessing', reference: 'Colossians 3:13', topics: ['angry', 'forgiveness'] },
  { id: 'starting-again', title: 'Starting again', line: 'Mercy that is new this morning.', practice: 'dwelling', reference: 'Lamentations 3:22–23', topics: ['hopeful', 'morning', 'starting-again'] },
  { id: 'trust', title: 'Learning to trust', line: 'Loosen your grip on the plan.', practice: 'dwelling', reference: 'Proverbs 3:5–6', topics: ['faith', 'unsure', 'morning', 'trust'] },
  { id: 'vine', title: 'Vine and branches', line: 'Stay. That is the whole of it.', practice: 'dwelling', reference: 'John 15:5', topics: ['faith', 'restless'] },
  { id: 'storm', title: 'Asleep in the storm', line: 'Step into the boat beside Him.', practice: 'story', reference: 'Mark 4:35–41', topics: ['faith', 'overwhelmed'] },
  { id: 'father-ran', title: 'The father who ran', line: 'Walk the road home and be met on it.', practice: 'story', reference: 'Luke 15:11–24', topics: ['lonely', 'god'] },
  { id: 'garden', title: 'The garden at night', line: 'Keep watch with Him for one hour.', practice: 'story', reference: 'Mark 14:32–42', topics: ['grieving', 'evening'] },
  { id: 'shepherd', title: 'The Lord is my shepherd', line: 'Green pastures, still waters, a table.', practice: 'psalm', reference: 'Psalm 23', topics: ['god', 'weary', 'evening'] },
  { id: 'steadfast-love', title: 'Love that won’t let go', line: 'The Hebrew word hesed, a line at a time.', practice: 'dwelling', reference: 'Psalm 136', topics: ['god', 'lonely'] },
  { id: 'first-light', title: 'First light', line: 'Give Him the day before it starts.', practice: 'dwelling', reference: 'Psalm 143:8', topics: ['morning', 'grateful'] },
  { id: 'before-day', title: 'Before the day asks', line: 'A quiet place while it is still dark.', practice: 'listening', reference: 'Mark 1:35', topics: ['morning'] },
  { id: 'look-back', title: 'Look back on today', line: 'Walk through the day with God.', practice: 'review', reference: 'Psalm 139:23–24', topics: ['evening', 'restless'] },
  { id: 'set-down', title: 'Set it down', line: 'Close the day and leave it with Him.', practice: 'review', reference: 'Psalm 55:22', topics: ['evening', 'weary'] },
  { id: 'lie-down', title: 'In peace I will lie down', line: 'A slow body scan into sleep.', practice: 'sleep', reference: 'Psalm 4:8', topics: ['sleep'] },
  { id: 'wings', title: 'Under His wings', line: 'Covered, and nothing left to watch for.', practice: 'sleep', reference: 'Psalm 91:4', topics: ['sleep', 'weary'] },
  { id: 'keeps-watch', title: 'He will not sleep', line: 'So you can.', practice: 'sleep', reference: 'Psalm 121:3–4', topics: ['sleep', 'anxious'] },
];

const BY_ID = new Map(MEDITATIONS.map((one) => [one.id, one]));
export const findMeditation = (id: string | undefined): Meditation | undefined => (id === undefined ? undefined : BY_ID.get(id));

export interface Topic {
  id: string;
  name: string;
}

export const TOPICS: readonly Topic[] = [
  { id: 'overwhelmed', name: 'Overwhelmed' },
  { id: 'angry', name: 'Angry' },
  { id: 'anxious', name: 'Anxious' },
  { id: 'restless', name: 'Restless' },
  { id: 'grieving', name: 'Grieving' },
  { id: 'lonely', name: 'Lonely' },
  { id: 'unsure', name: 'Unsure' },
  { id: 'weary', name: 'Weary' },
  { id: 'hopeful', name: 'Hopeful' },
  { id: 'grateful', name: 'Grateful' },
  { id: 'waiting', name: 'Waiting' },
  { id: 'decisions', name: 'A hard decision' },
  { id: 'forgiveness', name: 'Forgiving someone' },
  { id: 'starting-again', name: 'Starting again' },
  { id: 'starting', name: 'New to this' },
  { id: 'trust', name: 'Trust' },
  { id: 'faith', name: 'Staying close to God' },
  { id: 'god', name: 'Who God is' },
  { id: 'morning', name: 'Morning' },
  { id: 'evening', name: 'Evening' },
  { id: 'sleep', name: 'Sleep' },
];

const RIGHT_NOW = MEDITATIONS.filter((one) => one.practice === 'now');
export const helpNow = (): readonly Meditation[] => RIGHT_NOW;

export const withTopic = (topic: string): readonly Meditation[] => MEDITATIONS.filter((one) => one.topics.includes(topic));

export type Hour = 'morning' | 'evening' | 'sleep';
/** The shelf that fits the time of day, or none in the middle of it. */
export const hourShelf = (hour: number): Hour | null => {
  if (hour >= 4 && hour < 11) return 'morning';
  if (hour >= 17 && hour < 21) return 'evening';
  return hour >= 21 || hour < 4 ? 'sleep' : null;
};
