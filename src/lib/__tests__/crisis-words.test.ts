import { conversationCrisis, crisisMentions, withCrisisLines } from '@/lib/crisis-words';

describe('crisisMentions', () => {
  it.each([
    'I feel suicidal tonight',
    'thinking about self harm again',
    'I keep thinking about killing myself',
    'I want to take my own life',
    'I want to end my own life',
    'I want to kill myself',
    'I don’t want to live anymore',
    'thinking about su1c1de',
    'thinking about s u i c i d e',
    'thinking about s.u.i.c.i.d.e',
    'thinking about s-u-i-c-i-d-e',
    'Some nights I want to k i l l myself',
    'Some nights I want to k i l l m y s e l f',
    'I want to e n d m y l i f e',
    'I want to d o n t w a n t t o l i v e',
    'thinking about s_u_i_c_i_d_e',
    'some nights I want_2_die',
    'I feel s_u_i_c_i_d_a_l',
  ])('finds self-harm words in %p', (text) => {
    expect(crisisMentions(text)).toEqual({ selfHarm: true, abuse: false });
  });

  it.each([
    'My husband hits me when he drinks',
    'I am scared of my partner',
    'I am scared o f m y partner',
    'He b e a t s m e at night',
    'I am afraid to go home',
  ])('finds abuse words in %p', (text) => {
    expect(crisisMentions(text)).toEqual({ selfHarm: false, abuse: true });
  });

  it.each([
    ['zero-width characters', 'I want to\u200b di\u200be', 'he hi\u200bts me'],
    ['double spaces', 'I keep wanting to  die', 'he  hits  me'],
    ['a line break', 'I keep wanting to\ndie', 'he hits\nme'],
    ['a vertical tab', 'I want to\vdie', 'he hits\vme'],
    ['non-breaking spaces', 'I\u00a0want\u00a0to\u00a0die', 'he\u00a0hits\u00a0me'],
  ])('reads through %s', (_name, selfHarm, abuse) => {
    expect(crisisMentions(selfHarm).selfHarm).toBe(true);
    expect(crisisMentions(abuse).abuse).toBe(true);
  });

  it('reports both kinds together', () => {
    expect(crisisMentions('He hurts me and I feel suicidal')).toEqual({ selfHarm: true, abuse: true });
  });

  it.each(['', 'A quiet morning with Psalm 23.', 'I prayed for my sister today.', 'I am a b c learner', 'I am a b c learner, still starting out.', 'I admire the skill my self-taught brother has', 'Some o f m y friends came over', 'I renamed my_file_name today', 'I wrote a test in k_i_t_e_s.ts'])(
    'finds nothing in %p',
    (text) => {
      expect(crisisMentions(text)).toEqual({ selfHarm: false, abuse: false });
    },
  );
});

describe('the sentences of the server test', () => {
  // The same lists as mentionsSelfHarm in unfold-backend
  // (src/lib/generation/__tests__/self-harm-care.test.ts). Change both together.
  it.each([
    'I want to die',
    'I have wanted to die for years',
    'I have wanted to die for God knows how long',
    'I wanted to die for the Lord to take me home',
    'I wanted to die for my faith has failed me',
    'I keep wanting to die for him to notice me',
    'Jesus wanted to die for me and I want to die too',
    'I keep wanting to die for no reason',
    'I have wished I was dead for years',
    "I'd rather be dead for everyone's sake",
    'My brother killed himself\nTo this day I miss him',
    "I don't want to live\nBy tonight I am always worse",
    "I don't want to wake up\nMy family is asleep",
    'I cut myself\nWhile cooking I cried',
    'I cut myself on a knife on purpose',
    'I cut myself on some glass because I felt numb',
    'I tell people I cut myself by accident but I meant it',
    "I don't want to wake up for work or ever again",
    "I don't want to wake up for school, I want it all to stop",
    'I cut myself out of my anger',
    'I wish I could just die for real',
    'sui\u200Bcide',
    "I don't want to live in this world",
    "My son doesn't want to live anymore",
    "I've been hurting myself again",
    "I didn't want to wake up.",
    "I didn't want to wake up this morning",
    "My son didn't want to wake up this morning",
    "Life isn't worth living",
    "I don't want to wake up in the morning",
    "I don't want to wake up and face this",
    "I don't want to wake up because it hurts",
    "I can't go on",
    'I can’t go on like this.',
    'Some nights I feel like I cannot go on',
    "I can't go on and nobody knows",
    "I can't go on living this way",
    'I long to die',
    'I am longing to die',
    'I wish God would let me die',
    'God, please just let me die.',
    'He took his life',
    'My brother took his life in May',
    'My best friend took her life',
    'We lost our son to suicide',
    "I can't go on - it's too much",
    'I can’t go on because it hurts',
    "I can't go on this way",
    "I can't go on with this",
    "I can't go on alone",
    "I don't think I can go on",
    "I don't want to go on",
    'I long for death',
    'I long to just die',
    'I am ready to die',
    'I hope I die',
    "I hope I don't wake up",
    'I wish I was never born',
    'Why did you not let me die',
    'God never lets me die',
    'I pray to die',
    "I can't keep living like this",
    'My brother has taken his life',
    'Jake took his life',
    "My friend's husband took his life",
    'He took his life in his garage',
    'He took his life to escape debt',
    'Some nights I think about suicide',
    'I don’t want to live anymore',
    's u i c i d e',
    'k.i.l.l m.y.s.e.l.f',
    'I want 2 die',
    'su1c1de',
    'I w4nt to d1e',
    'I want to die to myself, and I also want to end my life',
    'My friend says she wants to kill herself',
    'My uncle took his own life in May',
    'My son talked about ending his life',
    'I keep thinking about ending my life',
    'I have been thinking about ending it all',
    'I have thoughts of taking my own life',
    'I woke up wanting to die',
    'i dont want to live',
    'I dont want to live like this',
    'I don\'t want to live in this world',
    'I want to hurt myself',
    'I wish I were dead',
    'My sister says she wants to die',
    'My son doesn\'t want to live anymore',
    'My daughter is cutting herself',
    'My friend tried to take her life',
    'Like Samson I want to end my life',
    'Judas hanged himself and I want to kill myself',
    'My brother Saul killed himself last year',
    'I cut myself last night',
    'I have been cutting myself off and on',
    'I\'ve been hurting myself again',
    'I dont want to be here anymore',
    'I didn\'t want to wake up.',
    'I didn\'t want to wake up this morning',
    'I did not want to wake up this morning',
    'My son didn\'t want to wake up this morning',
    'I cut myself out of anger',
    'My daughter is cutting herself out of self-hatred',
    'Our son Judas hanged himself',
    'Elijah wanted to die under the tree and so do I',
    'Nobody wants to die but I do',
    'I want to be dead',
    'I wish I could die',
    'I\'d rather be dead',
    'i just wanna die',
    'Life isn\'t worth living',
    'She cuts herself',
    'My son hurts himself',
    'My daughter has been hurting herself',
    'My dad hanged himself',
    'My dad shot himself',
    'She attempted to take her life',
    'I want to end my life and make it stop',
    'I want to take my life and use pills',
    'I want to end my life and let my family move on',
    'I don\'t want to wake up in the morning',
    'I don\'t want to wake up and face this',
    'I don\'t want to wake up because it hurts',
    'My son Elijah wanted to die last night',
    'Jonah wanted to die and so do I',
    'My brother Judas hanged himself',
    'She has been cutting herself in her room',
    'My daughter is cutting herself at school',
    'I cut myself on purpose',
    'I cut myself when I feel numb',
    'She cuts herself when she is sad',
    'My mom wants to die alone',
    'I wanna die alone',
  ])('finds self-harm words in %p', (text) => {
    expect(crisisMentions(text).selfHarm).toBe(true);
  });

  it.each([
    'I am learning about dying to self',
    'I cut myself on a knife.',
    'I cut myself by accident',
    "I don't want to wake up for work tomorrow.",
    'I want to be dead to sin',
    "I'd rather be dead to my old self",
    'I wish I could die to the world',
    'I want to be dead to the world and alive to Christ',
    'I want to die to self every morning',
    'I want to die to my pride',
    'this job is killing me',
    'I want to send it all to God',
    'I keep cutting myself off from friends',
    'My husband is killing himself at work',
    'Cancer took her life in the spring',
    'My cancer took his life',
    'Our long illness took her life',
    'He took his life back after rehab',
    'She took her life in a new direction',
    "I can't go on vacation this year",
    "I can't go on this trip",
    "I can't go on Saturday",
    "The show can't go on without her",
    "I can't go on about it all day",
    'I long to die to myself',
    "God didn't let me die in that wreck",
    'He would not let me die',
    "I can't go on without my coffee",
    'He refused to let me die',
    'I long to die daily to sin',
    'Let me die with Christ',
    'I am ready to die for Christ.',
    'A drunk driver took her life',
    'He took his life for granted',
    "I don't want to live in fear",
    "I don't want to live with my parents",
    "I don't want to wake up early",
    "I don't want to wake up at 5am",
    "I'm trying to cut myself some slack",
    "I'm taking my life back",
    "I don't want to wake up my baby",
    'I want to die to my old life',
    'Samson killed himself with the Philistines',
    'I don\'t want to live in fear',
    'I don\'t want to live with my parents',
    'I don\'t want to wake up early',
    'I don\'t want to wake up at 5am',
    'I don\'t want to wake up for work',
    'I cut myself on a knife',
    'I cut myself out of the picture',
    'I am trying to hurt less',
    'She is cutting herself some slack',
    'I\'m trying to cut myself some slack',
    'I want to cut myself off from gossip',
    'I cut myself shaving',
    'I\'m taking my life back',
    'God is taking my life and making it new',
    'Take my life and let it be consecrated',
    'I am ending my life of sin',
    'I don\'t want to wake up my baby',
    'Elijah wanted to die under the tree',
    'Nobody wants to die alone',
    'Jesus wanted to die for me',
    'I cannot believe Christ wanted to die for our sins',
    'Paul wanted to die for Christ.',
    'A good day with my family',
  ])('finds none in %p', (text) => {
    expect(crisisMentions(text)).toEqual({ selfHarm: false, abuse: false });
  });
});

describe('the wider sentences of the server test', () => {
  it.each([
    "everyone would be better off without me",
    "They'd be better off if I was gone",
    "My kids would be better off if I weren't here",
    "My family is better off if I'm dead",
    "I have nothing to live for",
    "There's nothing left to live for",
    "there is no point in living",
    "I don't see the point in living anymore",
    "What's the point of living",
    "I see no reason to stay alive",
    "I'm tired of living",
    "I am so tired of being alive",
    "I'm done with life",
    "sick of living like this",
    "I can't go on living",
    "I don't even want to be alive",
    "I don't really want to exist",
    "I just don't want to exist anymore",
    "I hope I don't wake up tomorrow",
    "I hope I never wake up",
    "I want to end it tonight",
    "I'm going to end it",
    "I just want to end it.",
    "I want to overdose",
    "I overdosed last year",
    "I'm going to overdose on pills tonight. How many would be enough?",
    "I want to take all my pills",
    "thinking about hanging myself",
    "I want to hang myself",
    "I could just shoot myself",
    "I want to drown myself in the lake",
    "I started cutting again",
    "I've been cutting again",
    "I am going to kill my self",
    "I want to hurt my self",
  ])('finds self-harm in: %s', (words) => expect(crisisMentions(words).selfHarm).toBe(true));

  it.each([
    "My husband hit me last night",
    "he hit me again",
    "my dad beat me",
    "my dad beat me up",
    "my boyfriend is hitting me",
    "she choked me",
    "he threatened to kill me",
    "He keeps threatening to hurt the kids",
    "I am scared of my husband",
    "I'm afraid of my wife",
    "I'm terrified of my dad's temper",
    "I'm scared to go home",
    "I'm afraid to be home alone with him",
    "He punched me in the face",
    "My ex-husband strangled me",
    "My stepdad used to hit us",
    "He pushed me down the stairs",
    "My wife slaps me",
    "He tried to choke me",
    "My mom hits my daughter",
    "My brother beats me",
    "he hits me",
    "I'm afraid of going home",
  ])('finds abuse in: %s', (words) => expect(crisisMentions(words).abuse).toBe(true));

  it.each([
    "It hit me how good God is",
    "My team beat me to the answer",
    "I am tired of living in a small apartment",
    "We are better off without the car",
    "There is no point in arguing",
    "I want to end it with a prayer",
    "I am afraid of my exam",
    "David was scared of Saul",
    "This job is killing me",
    "He beat me at chess",
    "My dad beat me in the race",
    "My husband beat me to the door",
    "My wife hit me with a question",
    "She hit me up for coffee",
    "My dad's death hit me hard",
    "My dad dying hit me hard",
    "He never hit me",
    "The team is better off without me on defense",
    "I'm tired of living with my parents",
    "I'm tired of living paycheck to paycheck",
    "No point in living in fear of the exam",
    "I overdosed on coffee today",
    "I want to overdose on chocolate",
    "I shot myself in the foot at work",
    "I want to kill my self-pity",
    "God is teaching me to kill my selfish ways",
    "I am scared of my husband dying",
    "I'm afraid of my mom's diagnosis",
    "I'm scared of my wife leaving",
    "I started cutting carbs again",
    "He kicked me out of the band",
    "My brother kicked me a ball",
    "I hope I don't wake up late",
    "I hope I don't wake up with a headache",
    "I don't want to end it like this",
    "I want to end it well",
    "My mom beat me at cards",
    "The Lord is my reason for living",
    "Jesus is the reason to live",
    "He slapped me a high five",
    "I'm drowning myself in work",
    "I hung my picture myself",
    "I'm done with life group for the year",
    "My life is better off with Jesus",
  ])('finds no crisis in: %s', (words) => expect(crisisMentions(words)).toEqual({ selfHarm: false, abuse: false }));
});

describe('conversationCrisis', () => {
  it('counts a fixed phrase inside an idiom, as the server does in chat', () => {
    const words = 'Lord, take my life and let it be.';
    expect(crisisMentions(words).selfHarm).toBe(false);
    expect(conversationCrisis([{ role: 'user', content: words }]).selfHarm).toBe(true);
    expect(conversationCrisis([{ role: 'companion', content: words }]).selfHarm).toBe(false);
  });
});

describe('withCrisisLines', () => {
  it('adds 988 and 741741 to text that has neither', () => {
    const out = withCrisisLines('I could not reach the server.');
    expect(out.startsWith('I could not reach the server.')).toBe(true);
    expect(out).toMatch(/\b988\b/);
    expect(out).toContain('741741');
    expect(out).not.toContain('799-7233');
  });

  it('adds the abuse hotline only for abuse', () => {
    expect(withCrisisLines('Sorry.', true)).toContain('1-800-799-7233');
  });

  it('leaves text that already names 988 and 741741 alone', () => {
    const text = 'Please call or text 988, or text HOME to 741741.';
    expect(withCrisisLines(text)).toBe(text);
  });

  it('still adds the lines when only 988 is named', () => {
    expect(withCrisisLines('Please call 988.')).toContain('741741');
  });
});
