import { ABOUT_ME_OPENERS, NO_PICKS, hopeOf, toggleOpener, togglePick, wholeAnswer } from '../onboarding-answers';

const answers = (over = {}) => ({ aspiration: '', spiritualSeeking: '', picks: NO_PICKS, ...over });

describe('what a reader taps and writes', () => {
  it('counts a tapped answer on its own, written words on their own, and both together', () => {
    const picks = { ...NO_PICKS, aspiration: ['Less anxiety', 'Trusting more'] };
    expect(wholeAnswer(answers({ picks }), 'aspiration')).toBe('Less anxiety, Trusting more');
    expect(wholeAnswer(answers({ aspiration: ' To sleep again. ' }), 'aspiration')).toBe('To sleep again.');
    expect(wholeAnswer(answers({ picks, aspiration: 'To sleep again.' }), 'aspiration')).toBe('Less anxiety, Trusting more — To sleep again.');
    expect(wholeAnswer(answers(), 'aspiration')).toBe('');
  });

  it('turns a pick on and off without touching the other question', () => {
    const on = togglePick(NO_PICKS, 'aspiration', 'Less anxiety');
    expect(on).toEqual({ aspiration: ['Less anxiety'], spiritualSeeking: [] });
    expect(togglePick(on, 'aspiration', 'Less anxiety')).toEqual(NO_PICKS);
  });

  it('takes the hope from the new series first, then from the first run', () => {
    const picks = { ...NO_PICKS, aspiration: ['Less anxiety'] };
    expect(hopeOf(answers({ picks }))).toBe('Less anxiety');
    expect(hopeOf(answers({ picks, spiritualSeeking: 'Patience.' }))).toBe('Patience.');
  });
});

describe('openers for "Tell me about yourself"', () => {
  it('adds a sentence after the reader’s words and takes only that sentence back out', () => {
    const one = toggleOpener('', 'I’m a parent.', 2000);
    expect(one).toBe('I’m a parent. ');
    const two = toggleOpener(`${one}Two boys.`, 'I’m married.', 2000);
    expect(two).toBe('I’m a parent. Two boys. I’m married. ');
    expect(toggleOpener(two, 'I’m a parent.', 2000)).toBe('Two boys. I’m married. ');
    expect(toggleOpener('I’m a parent. ', 'I’m a parent.', 2000)).toBe('');
  });

  it('leaves the text alone when the sentence does not fit', () => {
    expect(toggleOpener('Two boys.', 'I’m a parent.', 20)).toBe('Two boys.');
  });

  it('has no opener inside another, so one never lights two', () => {
    for (const a of ABOUT_ME_OPENERS) {
      expect(ABOUT_ME_OPENERS.filter((b) => b.sentence.includes(a.sentence))).toEqual([a]);
    }
  });
});
