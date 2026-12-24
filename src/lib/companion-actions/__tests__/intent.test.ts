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
    ['change the font to Lora', 'look.font', { value: 'lora' }],
    ['change the accent color to blue', 'look.accent', { value: 'ocean' }],
    ['turn off sounds', 'look.sound', { on: false }],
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
    ['see my stars', 'sky.open'],
    ['open settings', 'settings.open'],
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
