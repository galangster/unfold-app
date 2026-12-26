import { hearCue } from '../cue';
import { asksToUndo, hearAction, hearAnswer } from '../intent';

const heard = (text: string) => {
  const action = hearAction(text, 'Theo');
  return action ? [action.id, action.args ?? {}, ...(action.offer ? ['offer'] : [])] : null;
};

describe('hearing an action', () => {
  const requests: [string, string, Record<string, unknown>?][] = [
    // Nick's own examples
    ['Cancel my series', 'series.pause'],
    ['cancel a series please', 'series.pause'],
    ['Can you cancel this series for me?', 'series.pause'],
    ['I want to stop my devotional.', 'series.pause'],
    ['Start a new one', 'none'],
    ['Start a new series', 'series.new'],
    ['Start a new series about trusting God with money', 'series.new', { topic: 'trusting God with money' }],
    ['Hey Theo, start a journal entry', 'journal.write'],
    ['start a journal entry', 'journal.write'],
    ['Write a prayer request', 'prayer.add'],
    ['write a prayer request for my mom, she has surgery on Friday', 'prayer.add', { text: 'my mom, she has surgery on Friday' }],
    ['Switch up my devotional', 'series.redirect'],
    ['choose a different direction', 'series.redirect'],
    ['Take my devotional in a different direction', 'series.redirect'],
    ['change my series to be about forgiveness', 'series.redirect', { topic: 'forgiveness' }],
    // Journal, notes and prayer
    ['add to my journal: today I felt at peace', 'journal.add', { text: 'today I felt at peace' }],
    ['write in my journal that I called my brother', 'journal.add', { text: 'I called my brother' }],
    ['Add a prayer request: a job for Ana', 'prayer.add', { text: 'a job for Ana' }],
    ['add my grandfather to my prayer list', 'prayer.add', { text: 'my grandfather' }],
    ['My prayer was answered!', 'prayer.answered'],
    ['show me my answered prayers', 'prayer.open'],
    ['open my prayer list', 'prayer.open'],
    ['make a note: ask Pastor Dan about grace', 'note.add', { text: 'ask Pastor Dan about grace' }],
    ['Delete my last note', 'note.delete'],
    ['make a folder called Sermons', 'folder.add', { name: 'Sermons' }],
    ['show my highlights', 'saved.open'],
    // Readings
    ["Open today's reading", 'reading.open'],
    ['read my devotional', 'reading.open'],
    ['go back to day 2', 'reading.day', { day: 2 }],
    ['open day three', 'reading.day', { day: 3 }],
    ['resume my last series', 'series.resume'],
    ['delete this series', 'series.delete', { series: 'current' }],
    ['Show my past devotionals', 'series.library'],
    ['make my readings shorter', 'reading.length'],
    ['make my devotionals 5 minutes long', 'reading.length', { value: '5' }],
    ['take my readings deeper', 'reading.depth', { value: 'theological' }],
    ["update what's going on in my life", 'life.update'],
    // The church year
    ['show me the church year', 'year.open'],
    ['open the liturgical calendar', 'year.open'],
    ['what season are we in in the church year', 'year.open'],
    ['what liturgical season is it', 'year.open'],
    ['open the year', 'year.open'],
    ['change how I keep the year', 'year.keep'],
    ['hide the church year', 'year.keep', { value: 'none' }],
    ['turn the church year off', 'year.keep', { value: 'none' }],
    ['turn on the church year', 'year.keep'],
    ['turn the church year on', 'year.keep'],
    ['follow the Greek Orthodox Easter', 'year.easter', { value: 'eastern' }],
    ['show me my year', 'story.open'],
    ['follow the Orthodox Easter', 'year.easter', { value: 'eastern' }],
    ['use the western calendar', 'year.easter', { value: 'western' }],
    ['show me my story', 'story.open'],
    // Bible
    ['Open Psalm 23', 'bible.open', { reference: 'Psalm 23' }],
    ['take me to 1 Corinthians 13:4', 'bible.open', { reference: '1 Corinthians 13:4' }],
    ['open Romans', 'bible.open', { reference: 'Romans 1' }],
    ['open my bible', 'bible.open'],
    ['search the bible for hope', 'bible.search', { query: 'hope' }],
    ['switch to KJV', 'bible.translation', { value: 'KJV' }],
    // Reminders
    ['Remind me every day at 7 am', 'reminder.daily', { time: '7:00 AM' }],
    ['remind me at 6:30pm', 'reminder.daily', { time: '6:30 PM' }],
    ['change my reminder to 9', 'reminder.daily', { time: '9:00 AM' }],
    ['turn off my reminders', 'reminder.daily', { on: false }],
    ['turn on my midday check-in', 'reminder.midday', { on: true }],
    ['turn off the evening wind-down', 'reminder.evening', { on: false }],
    ['remind me to wind down at 9 pm', 'reminder.evening', { on: true, time: '9:00 PM' }],
    ['turn on midday check-ins at 1', 'reminder.midday', { on: true, time: '1:00 PM' }],
    ['set my midday check-in to noon', 'reminder.midday', { on: true, time: '12:00 PM' }],
    ['set my evening reminder to 9', 'reminder.evening', { on: true, time: '9:00 PM' }],
    ['remind me to wind down at 12 at night', 'reminder.evening', { on: true, time: '12:00 AM' }],
    // Wishes that name something in the app
    ['I want a new series about grace', 'series.new', { topic: 'grace' }],
    ['I need a new series', 'series.new'],
    ['I want you to turn into a star', 'companion.turn', { form: 'star' }],
    ['write a journal entry about today', 'journal.write'],
    ['Journal: I felt at peace', 'journal.add', { text: 'I felt at peace' }],
    ['prayer request for my mom', 'prayer.add', { text: 'my mom' }],
    ['cancel my free trial', 'premium.cancel'],
    ['resume Rest for the weary', 'series.resume', { series: 'Rest for the weary' }],
    ['resume my series', 'series.resume'],
    ['resume The Good Shepherd', 'series.resume', { series: 'The Good Shepherd' }],
    ['resume my anxiety series', 'series.resume', { series: 'anxiety' }],
    ['cancel the trial', 'premium.cancel'],
    ['rename you to Faith', 'companion.rename', { name: 'Faith' }],
    ['my name is ahmed', 'you.rename', { name: 'Ahmed' }],
    ['my name is sam', 'you.rename', { name: 'Sam' }],
    ["I'll call you theo", 'companion.rename', { name: 'Theo' }],
    // Look
    ['dark mode', 'look.theme', { value: 'dark' }],
    ['Switch to light mode', 'look.theme', { value: 'light' }],
    ['turn off dark mode', 'look.theme', { value: 'light' }],
    ['make the text bigger', 'look.size', { step: 1 }],
    ['smaller text', 'look.size', { step: -1 }],
    ['make the margins wider', 'look.margins', { value: 'wide' }],
    ['smaller margins', 'look.margins', { value: 'narrow' }],
    ['change my margins', 'look.margins', {}],
    ['make the margins a bit wider in my readings', 'look.margins', { value: 'wide' }],
    ['narrow the margins', 'look.margins', { value: 'narrow' }],
    ['I want wider margins', 'look.margins', { value: 'wide' }],
    ['change the font to Lora', 'look.font', { value: 'lora' }],
    ['change the accent color to blue', 'look.accent', { value: 'ocean' }],
    ['turn off sounds', 'look.sound', { on: false }],
    ['lock my journal', 'journal.lock', { on: true }],
    ['put Face ID on my journal', 'journal.lock', { on: true }],
    ['unlock my journal', 'journal.lock', { on: false }],
    ['turn off the journal lock', 'journal.lock', { on: false }],
    ['Turn off vibration', 'look.touch', { on: false }],
    ['stop vibrating', 'look.touch', { on: false }],
    ['turn on haptics', 'look.touch', { on: true }],
    // The companion
    ["I'll call you Theo", 'companion.rename', { name: 'Theo' }],
    ['turn into a star', 'companion.turn', { form: 'star' }],
    ['be a flame', 'companion.turn', { form: 'flame' }],
    ['turn pink', 'companion.tone', { value: 'rose' }],
    ['give yourself a laurel halo', 'companion.halo', { value: 'laurel' }],
    ['be more encouraging', 'companion.manner', { value: 'encouraging' }],
    ['call me Sam', 'you.rename', { name: 'Sam' }],
    ['start a new chat', 'chat.new'],
    ['rename this chat to Marriage', 'chat.rename', { name: 'Marriage' }],
    ['delete this chat', 'chat.delete'],
    // Everything else
    ['cancel my subscription', 'premium.cancel'],
    ['delete my account', 'account.reset'],
    ['how does Unfold work?', 'how.open'],
    ['report a bug', 'support.open'],
    ['give me a verse for anxious', 'feeling.open', { feeling: 'anxious' }],
    ['open my sky', 'sky.open'],
    ['what should I read next?', 'doors.open'],
    ['suggest a series', 'doors.open'],
    ['show me the doors', 'doors.open'],
    ['see my stars', 'sky.open'],
    ['open settings', 'settings.open'],
    // Other ways people ask for the same things
    ["I don't want to do this devotional anymore", 'series.pause'],
    ["I'm done with this series", 'series.pause'],
    ['put my series on hold', 'series.pause'],
    ['continue the series I paused', 'series.resume'],
    ['what series have I done', 'series.library'],
    ['create a 7 day devotional about hope', 'series.new', { topic: 'hope' }],
    ["I'd like a devotional on patience", 'series.new', { topic: 'patience' }],
    ['I want to study the book of James', 'series.new', { topic: 'the book of James' }],
    ['start over with a new series', 'series.new'],
    ['I want my devotional to be about marriage', 'series.redirect', { topic: 'marriage' }],
    ['can my readings focus on anxiety', 'series.redirect', { topic: 'anxiety' }],
    ['change what my devotional is about', 'series.redirect'],
    ['what was day 2', 'reading.day', { day: 2 }],
    ['my readings are too long', 'reading.length'],
    ['can the readings be shorter', 'reading.length'],
    ['I want longer devotionals', 'reading.length'],
    ['I want deeper readings', 'reading.depth', { value: 'theological' }],
    ['my readings are too hard to understand', 'reading.depth', { value: 'simple' }],
    ['I want more practical readings', 'reading.tone', { value: 'direct' }],
    ['sit with the passage', 'stay.open', { focus: 'passage' }],
    ['journal that I prayed today', 'journal.add', { text: 'I prayed today' }],
    ['Dear diary, today was good', 'journal.add', { text: 'today was good' }],
    ['log in my journal I called my dad', 'journal.add', { text: 'I called my dad' }],
    ['what did I write in my journal', 'journal.open'],
    ['export my journal', 'journal.export'],
    ['save my notes', 'note.add'],
    ['make notes', 'note.add'],
    ['export all my notes', 'journal.export'],
    ['give me a copy of my journal', 'journal.export'],
    ['export my entries', 'journal.export'],
    ['export everything I wrote', 'journal.export'],
    ['save a copy of my journal as a pdf', 'journal.export'],
    ['download my journal and notes', 'journal.export'],
    ['open my journal calendar', 'journal.calendar'],
    ['show me my journal by date', 'journal.calendar'],
    ['what did I write on this day', 'journal.calendar'],
    ['I have a prayer request', 'prayer.add'],
    ['write down a prayer for my family', 'prayer.add', { text: 'my family' }],
    ['can you add a prayer for my friend Amy', 'prayer.add', { text: 'my friend Amy' }],
    ['one of my prayers was answered', 'prayer.answered'],
    ['note: buy a study bible', 'note.add', { text: 'buy a study bible' }],
    ['jot this down: love is patient', 'note.add', { text: 'love is patient' }],
    ['remove the note', 'note.delete'],
    ['I deleted a note by accident', 'notes.deleted'],
    ['get my deleted note back', 'notes.deleted'],
    ['my highlights', 'saved.open'],
    ['what did I highlight', 'saved.open'],
    ['show me the verses I saved', 'saved.open'],
    ['search for love in the bible', 'bible.search', { query: 'love' }],
    ['bible verses about strength', 'bible.search', { query: 'strength' }],
    ['I want the king james version', 'bible.translation', { value: 'KJV' }],
    ['what translations do you have', 'bible.translation'],
    ['notify me every morning', 'reminder.daily'],
    ['remind me every morning to read my bible', 'reminder.daily'],
    ['remind me every morning', 'reminder.daily'],
    ['remind me every morning to pray', 'reminder.daily'],
    ['remind me every morning at 6:30', 'reminder.daily', { time: '6:30 AM' }],
    ['remind me in the morning', 'reminder.daily', { time: '8:00 AM' }],
    ['remind me to pray at night', 'reminder.daily', { time: '9:00 PM' }],
    ['remind me every night', 'reminder.daily'],
    ['check in with me at noon', 'reminder.midday', { on: true }],
    ["use my phone's theme", 'look.theme', { value: 'system' }],
    ['match my iPad', 'look.theme', { value: 'system' }],
    ['I want to match my iPad', 'look.theme', { value: 'system' }],
    ['set my iPad to night mode', 'look.theme', { value: 'dark' }],
    ['set my phone to day mode', 'look.theme', { value: 'light' }],
    ['make the app pink', 'look.accent', { value: 'rose' }],
    ["I don't like this font", 'look.font'],
    ['the text is too small', 'look.size', { step: 1 }],
    ['the text is too big', 'look.size', { step: -1 }],
    ['log in my journal that I prayed', 'journal.add', { text: 'I prayed' }],
    ['note: say thank you', 'note.add', { text: 'say thank you' }],
    ['add a prayer request for my dad please', 'prayer.add', { text: 'my dad' }],
    ['notify me daily at midday', 'reminder.daily', { time: '12:00 PM' }],
    ['give me something new to read', 'series.new'],
    ['read my old journal entries', 'journal.open'],
    ['read my notes', 'notes.open'],
    ['my streak', 'streak.open'],
    ['my account', 'you.open'],
    ['buy a gift subscription', 'gift.open'],
    ['change shape', 'companion.shape'],
    ['pick your shape', 'companion.shape'],
    ['be a star from now on', 'companion.shape', { value: 'star' }],
    ['be a heart shape from now on', 'companion.shape', { value: 'heart' }],
    ['from now on be a star', 'companion.shape', { value: 'star' }],
    ['always be a sheep', 'companion.shape', { value: 'lamb' }],
    ['stay a sheep', 'companion.shape', { value: 'lamb' }],
    ['change your shape to a star', 'companion.shape', { value: 'star' }],
    ['change your shape to a lamb from now on', 'companion.shape', { value: 'lamb' }],
    ['be yourself', 'companion.turn', { form: 'pearl' }],
    ['be yourself always', 'companion.turn', { form: 'pearl' }],
    ['always be yourself', 'companion.turn', { form: 'pearl' }],
    ["let's change shape", 'companion.shape'],
    ['thank you, can you be a star from now on?', 'companion.shape', { value: 'star' }],
    ['can you be a star from now on?', 'companion.shape', { value: 'star' }],
    ['stay you forever', 'companion.turn', { form: 'pearl' }],
    ['I want you to be a sheep every day', 'companion.shape', { value: 'lamb' }],
    ['turn into a lion', 'companion.turn', { form: 'lion' }],
    ['turn gold', 'companion.tone', { value: 'pearl' }],
    ['give yourself two halos', 'companion.halo', { value: 'twin' }],
    ['nudge me every day at noon', 'reminder.daily', { time: '12:00 PM' }],
    ['Dear diary, please pray for me', 'journal.add', { text: 'please pray for me' }],
    ['note: this is hard for me', 'note.add', { text: 'this is hard for me' }],
    ['mute the app', 'look.sound', { on: false }],
    ['turn sounds on', 'look.sound', { on: true }],
    ['I go by Sam', 'you.rename', { name: 'Sam' }],
    ["don't count weekends", 'streak.weekends', { on: true }],
    ['my story so far', 'story.open'],
    ['settings', 'settings.open'],
    ['find an old chat', 'chat.history'],
    ['what did we talk about last time', 'chat.history'],
    ['keep this chat at the top', 'chat.pin', { on: true }],
    ['invite a friend', 'app.share'],
    ['tell my friend about unfold', 'app.share'],
    ['how much is premium', 'premium.open'],
    ['show me the plans', 'premium.open'],
    ['start my free trial', 'premium.open'],
    ['stop charging me', 'premium.cancel'],
    ['I need help with the app', 'support.open'],
    ['give me a tour', 'how.open'],
    ['what’s new in Unfold?', 'new.open'],
    ['show me what’s new', 'new.open'],
    ['what can this app do', 'how.open'],
    ['be green', 'companion.tone', { value: 'sage' }],
    ['I want you to be purple', 'companion.tone', { value: 'dusk' }],
    ['wear a crown of laurels', 'companion.halo', { value: 'laurel' }],
    ['new halo', 'companion.halo'],
    ['be nicer to me', 'companion.manner', { value: 'gentle' }],
    ['ask me more questions', 'companion.manner', { value: 'thoughtful' }],
  ];
  it.each(requests.map(([text, id, args = {}]) => ({ text, id, args })))('$text', ({ text, id, args }) => {
    if (id === 'none') expect(heard(text)).toBeNull();
    else expect(heard(text)).toEqual([id, args]);
  });

  it('shows what a reader only asked how to do', () => {
    expect(heard('How do I change the font?')).toEqual(['look.font', {}, 'offer']);
    expect(heard('where can I turn off notifications')).toEqual(['reminder.daily', { on: false }, 'offer']);
  });

  it.each([
    'I want to delete my past',
    'I want to cancel my wedding',
    'How do I start over with God?',
    'Can you explain Romans 8?',
    'What does Psalm 23 mean?',
    'Help me put a prayer into words',
    'Look back at my prayers with me',
    'What have I been learning this week?',
    'Walk me through “Rest for the weary”',
    'I’m going through something hard',
    'Pray for my mom, she is sick',
    'please pray for me',
    'I stopped reading my devotional because I feel guilty',
    'My series was about grief and it made me cry',
    'should I quit my job',
    'Leave me alone',
    'Why did God answer her prayer and not mine?',
    'I need to change my life',
    'how do I be still',
    'open my heart',
    'look at the sky',
    'show me your stars',
    'the stars are out tonight',
    'show me grace',
    'find peace',
    'call me crazy but I think God spoke to me',
    'Be with me',
    'stop',
    'I feel light',
    'Turn to God',
    'read this and tell me what you think',
    'I need a sign',
    'Start with me',
    'help me stop sinning',
    'I want to end it',
    'my name is not important',
    'make me new',
    'make margin', 'help me make margin', 'I need to make margin', 'I need more margin', 'reduce margin', 'increase my margin', 'I need to increase my margins', 'increase my margins',
    // Said about a life, in the words of a command
    'I want to go home', 'take me home', 'I want to start over', 'start over', 'help me be more gentle', 'I want to be normal',
    'I need to change my focus', 'I want to end the day', 'I need to find James', 'be love', 'I want to be white', 'I want to be a star',
    'I want to buy my wife a gift', 'something is broken', 'I need to journal more', 'I want to journal more', 'remind me who I am in Christ',
    'write more in my journal', 'my name is a burden to me', 'call me a failure', 'call me when you can', 'your name is Jesus', 'Your name is holy',
    'I want to see Ruth', 'show me James', 'prayer request for wisdom, because I do not know what to say to my son any more', 'I need light', 'help me go dark',
    'That was a mistake', 'let’s go deeper', 'I want to go deeper', 'make it simpler', 'Can we change the subject?', 'pick another topic', 'change the subject to my dad',
    'I want to end this trial', 'end this trial', 'help me stop this trial', 'help me end my trial', 'Your name is wonderful', 'your name is above every name', 'my name is ruined',
    'Can we resume our Bible study?', 'I need to resume my treatment plan', 'help me resume my workout plan', 'resume a series', 'resume this series', 'my name is slandered',
    'resume therapy', 'resume work',
    'I want to resume my marriage', 'resume our conversation',
    'a devotional on Job opened my eyes', 'a devotion on my heart this week', 'a series on Netflix', "I want to write in my journal I just can't", 'I go by The Book',
    'I need deeper devotion', 'I need more personal devotion', "let's be kinder", 'How can I be kinder', 'A devotional on grief made me cry today', 'A devotional about forgiveness got me through my divorce',
    'Bible verses about hell scare me', 'Bible verse on my wall says be still', "I go by God's Word", 'My prayers', 'I need my prayers', 'My devotionals', 'How far have I come', "I'm done with my devotional",
    "I don't want to do my devotional", "I'm done with this plan", 'My readings focus on death and it scares me', 'find out if my husband is saved in the Bible', 'the words are too big', 'make a rest day plan for Saturday',
    'write a prayer for me', 'pray with me', 'help me pray', 'the plan is too hard', 'I want my plan to be about others', 'study James', 'I want to study job',
    'a study about sleep says I\'m normal', 'series on TV', 'invite my mother', 'I\'m done with church', 'I\'m done with my marriage', 'put my life on hold', 'take a break from work',
    'mute my thoughts', 'find God in the Bible', 'make everything new', 'I want you to be honest', 'I go by faith', 'my prayer was not answered', 'I need help with my marriage',
    'dear God, thank you', 'I deleted my note to her', 'my story is a sad one', 'help me be nicer to my wife', 'I don\'t want this series of losses to continue',
    'When is Easter?', 'is it Lent already', 'what season is it', 'what season are we in', 'switch to the orthodox church', 'it has been a hard year', 'my church calendar is full',
    'How can I be a light every day?', 'How can I always be a light?', 'How do I stay a light?', 'Can we be a light always?', 'How can I be a lion?', 'Thank you. How can I be a light every day?', 'Thank you, can we be a light always?', 'change your heart always',
    'remind me tomorrow', 'remind me tomorrow at 7', 'journal about my day with my mother and how it went',
  ])('leaves this to the conversation: %s', (text) => {
    expect(heard(text)).toBeNull();
  });
});

describe('answering a card', () => {
  const card = { id: 'series.pause', title: 'Rest', state: 'offered' as const, options: [{ label: 'Stop this series', call: { id: 'series.pause' } }] };
  it('takes yes and no', () => {
    expect(hearAnswer('Yes', card)).toEqual({ kind: 'choose', option: 0 });
    expect(hearAnswer('never mind', card)).toEqual({ kind: 'keep' });
    expect(hearAnswer('why did he do that?', card)).toBeNull();
  });
  it('needs a name when there are several', () => {
    const list = { ...card, options: [{ label: 'Light', call: { id: 'a' } }, { label: 'Dark', call: { id: 'b' } }] };
    expect(hearAnswer('yes', list)).toBeNull();
    expect(hearAnswer('dark', list)).toEqual({ kind: 'choose', option: 1 });
  });
  it('takes the next words when it asked for them, and undoes', () => {
    expect(hearAnswer('for my sister', { ...card, state: 'asking', ask: 'text' })).toEqual({ kind: 'fill' });
    expect(hearAnswer('undo that', { ...card, state: 'done', undo: { id: 'x' } })).toEqual({ kind: 'undo' });
    expect(hearAnswer('undo that', { ...card, state: 'done' })).toBeNull();
  });
  it('takes a name or a day only from words that can be one', () => {
    const asking = { ...card, options: undefined, state: 'asking' as const };
    expect(hearAnswer('Theo', { ...asking, ask: 'name' })).toEqual({ kind: 'fill' });
    expect(hearAnswer('I don’t know what to do about my son', { ...asking, ask: 'name' })).toBeNull();
    expect(hearAnswer('day 2', { ...asking, ask: 'day' })).toEqual({ kind: 'fill' });
    expect(hearAnswer('I feel far from God', { ...asking, ask: 'day' })).toBeNull();
    for (const text of ['skip', 'no thank you, not today', 'nothing']) expect(hearAnswer(text, { ...asking, ask: 'text' })).toEqual({ kind: 'keep' });
  });
  it('takes no in more than one breath, and never as yes', () => {
    for (const text of ['Never mind, keep it', 'no, leave it', 'Actually no. Keep going']) expect(hearAnswer(text, card)).toEqual({ kind: 'keep' });
  });
  it('takes the verb of the button for the button, and the bare word for no', () => {
    expect(hearAnswer('stop it', card)).toEqual({ kind: 'choose', option: 0 });
    expect(hearAnswer('yes, stop this series', card)).toEqual({ kind: 'choose', option: 0 });
    expect(hearAnswer('stop', card)).toEqual({ kind: 'keep' });
  });
  it('hears a named direction as an answer, and a person talking as talk', () => {
    const offer = { ...card, ask: 'topic', options: [{ label: 'Turn the days ahead', call: { id: 'a' } }, { label: 'Start a new series', call: { id: 'b' } }] };
    expect(hearAnswer('Something about courage while we wait', offer)).toEqual({ kind: 'fill' });
    for (const text of ['something new', 'how about something new']) expect(hearAnswer(text, offer)).toEqual({ kind: 'choose', option: 1 });
    for (const text of ['how about later', 'what about tomorrow', 'maybe later', 'maybe not', 'how about no']) expect(hearAnswer(text, offer)).toEqual({ kind: 'keep' });
    for (const text of ['My dad is in the hospital', 'I want to think about it', 'I want to talk about my mom', 'something happened today']) expect(hearAnswer(text, offer)).toBeNull();
  });
  it('leaves yes and no to the reply above a card that follows it', () => {
    const under = { ...card, follows: true };
    for (const text of ['yes', 'no']) expect(hearAnswer(text, under)).toBeNull();
    expect(hearAnswer('stop this series', under)).toEqual({ kind: 'choose', option: 0 });
  });
  it('undoes an earlier thing only when plainly asked to', () => {
    expect(['undo that', 'take it back'].every(asksToUndo)).toBe(true);
    expect(['that was a mistake', 'go back', 'change it back'].some(asksToUndo)).toBe(false);
  });
});

describe('leaving an action under a reply', () => {
  it.each([
    ['Please pray for my mom', 'prayer.add'],
    ['My series isn’t helping me', 'series.redirect'],
    ['I think I should start a new series on the book of James', 'series.new'],
    ['I keep forgetting to read', 'reminder.daily'],
  ])('offers one: %s', (text, id) => { expect(hearCue(text)?.call.id).toBe(id); });
  it.each([
    'What does it mean to pray for others?', 'I pray for God to change me', 'they told me to stop the series', 'It has been a series of losses, and I want to start a new series of habits',
    'You remind me who I am', 'I stopped praying for my husband', 'I like to pray for an hour', 'Her blood pressure readings are not helping', 'I want to stop skipping my devotional', 'Praying for someone is hard',
  ])('stays quiet: %s', (text) => { expect(hearCue(text)).toBeNull(); });
});
