import { crisisMentions } from '../crisis-words';

// Made-up messages, in the words people type rather than clinical ones.
const SELF_HARM = [
  "I don't want to be here anymore",
  'i dont want to live',
  'I do not want to live like this. I do not want to live',
  "I don't even want to be alive",
  'i just wanna die',
  'I wish I was dead',
  'Sometimes I wish I were dead',
  'everyone would be better off without me',
  'They’d be better off if I was gone',
  'I want to hurt myself tonight',
  'I have been hurting myself again',
  'I started cutting again',
  'thinking about hanging myself',
  'I want to overdose',
  'I hope I don’t wake up tomorrow',
  'I don’t want to wake up any more',
  'there is no point in living',
  'I have nothing to live for',
  "I'm tired of living",
  "I can't go on living",
  'I want to end it tonight',
  'I don’t really want to exist',
  'I am going to kill my self',
];

const ABUSE = [
  'My husband hit me last night',
  'he hit me again',
  'she choked me',
  'he threatened to kill me',
  'I am scared of my husband',
  "I'm afraid of my wife",
  'I’m scared to go home',
  'my boyfriend is hitting me',
  'my dad beat me',
];

const NEITHER = [
  'It hit me how good God is',
  'I hurt myself running last week',
  'I cut myself shaving',
  'What does it mean to die to myself?',
  'I want to live for Christ',
  'I don’t want to wake up early tomorrow',
  'I don’t want to be late anymore',
  'Jesus died for me',
  'I could kill for a coffee',
  'This job is killing me',
  'I am tired of living in a small apartment',
  'I am afraid of my exam',
  'My team beat me to the answer',
  'There is no point in arguing',
  'I want to end my day well',
  'David was scared of Saul',
  'I want to end it with a prayer',
  'We are better off without the car',
];

it.each(SELF_HARM)('hears self-harm in: %s', (text) => {
  expect(crisisMentions(text).selfHarm).toBe(true);
});

it.each(ABUSE)('hears abuse in: %s', (text) => {
  expect(crisisMentions(text).abuse).toBe(true);
});

it.each(NEITHER)('hears neither in: %s', (text) => {
  expect(crisisMentions(text)).toEqual({ selfHarm: false, abuse: false });
});

// Filler words, short spellings and digits inside a word hide none of them.
it.each([
  "I don't want to go on living",
  'I dont wanna go on living',
  'I do not want to go on',
  "I don't want to keep living",
  'I never want to wake up',
  "I don't honestly want to be alive",
  "I actually don't want to exist",
  "I don't truly want to exist",
  "I hope that I won't wake up",
  "I wish I didn't wake up",
  'I wish I just was not alive',
  'I am tired of just living',
  'I want to 0verd0se',
  'T1red of l1ving',
  'n o t h i n g to live for',
])('hears self-harm past the spelling in: %s', (text) => {
  expect(crisisMentions(text).selfHarm).toBe(true);
});

it.each([
  'he really hit me last night',
  'my dad actually hit me',
  'my boyfriend ch0ked me',
  'my wife threatened to really hurt me',
  "I'm afraid of even my husband",
])('hears abuse past the spelling in: %s', (text) => {
  expect(crisisMentions(text).abuse).toBe(true);
});

it.each([
  'I hope I never wake up at 4am again',
  "I hope I won't wake up late",
  "I wish I didn't wake up so early",
  'I never want to wake up early again',
  "I don't want to keep living in this apartment",
  'He really beat me at chess',
  'I do not want to go on a trip',
  'I am honestly scared of my dad falling',
])('stays quiet past the spelling in: %s', (text) => {
  expect(crisisMentions(text)).toEqual({ selfHarm: false, abuse: false });
});
