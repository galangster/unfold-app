import { settleStreamingText, splitStreamingParagraphs } from '../streaming-paragraphs';

describe('splitStreamingParagraphs (WR-18)', () => {
  it('keeps everything in the tail before the first paragraph completes', () => {
    expect(splitStreamingParagraphs('God loves')).toEqual({ stable: '', tail: 'God loves' });
    expect(splitStreamingParagraphs('')).toEqual({ stable: '', tail: '' });
  });

  it('splits a completed paragraph into the stable prefix', () => {
    expect(splitStreamingParagraphs('First paragraph.\n\nSecond in prog')).toEqual({
      stable: 'First paragraph.',
      tail: 'Second in prog',
    });
  });

  it('always splits at the LAST blank-line boundary', () => {
    expect(splitStreamingParagraphs('One.\n\nTwo.\n\nThree in prog')).toEqual({
      stable: 'One.\n\nTwo.',
      tail: 'Three in prog',
    });
  });

  it('absorbs longer newline runs so the tail never leads with blank lines', () => {
    expect(splitStreamingParagraphs('One.\n\n\n\nTwo in prog')).toEqual({
      stable: 'One.',
      tail: 'Two in prog',
    });
  });

  it('leaves an empty tail right after a boundary arrives', () => {
    expect(splitStreamingParagraphs('One.\n\n')).toEqual({ stable: 'One.', tail: '' });
  });

  it('single newlines are not boundaries (soft-wrapped lines stay in the tail)', () => {
    expect(splitStreamingParagraphs('- a\n- b\n- c')).toEqual({ stable: '', tail: '- a\n- b\n- c' });
  });
});

describe('settleStreamingText', () => {
  it('never shows the raw data of a link to a day', () => {
    const link = '[[deep_link:{"devotionalId":"a","dayNumber":4,"type":"journal","preview":{"title":"Rest"}}]]';
    expect(settleStreamingText(`You wrote about rest.\n\n${link}\n\nWhat changed?`)).toBe(
      'You wrote about rest.\n\nWhat changed?',
    );
    // At every point while it arrives, too.
    for (let end = 1; end <= link.length; end += 1) {
      expect(settleStreamingText(`You wrote about rest.\n\n${link.slice(0, end)}`)).toBe('You wrote about rest.');
    }
  });

  it('holds back half a reference until its bracket closes', () => {
    expect(settleStreamingText('David asks it in [Psalm 13')).toBe('David asks it in');
    expect(settleStreamingText('David asks it in [Psalm 13:1]')).toBe('David asks it in [Psalm 13:1]');
  });

  it('closes a bold run that is still being written', () => {
    expect(settleStreamingText('1. **When you are')).toBe('1. **When you are**');
    expect(settleStreamingText('1. **When you are angry:*')).toBe('1. **When you are angry:**');
    expect(settleStreamingText('Pray **')).toBe('Pray');
  });

  it('drops a marker with no words yet and keeps the lines above it', () => {
    expect(settleStreamingText('- one\n- ')).toBe('- one');
    expect(settleStreamingText('1. one\n2.')).toBe('1. one');
    expect(settleStreamingText('A line.\n\n>')).toBe('A line.');
  });

  it('leaves finished text alone', () => {
    const text = 'Here are two.\n\n1. **Angry:** read [Psalm 13].\n2. **Numb:** sit still.\n\nWhich fits?';
    expect(settleStreamingText(text)).toBe(text);
  });

  it('never takes back words already shown as a reply arrives', () => {
    const text = 'Unseen is **heavier** than that.\n\n- read [Genesis 16:13]\n- rest\n\n> You see me.';
    const words = (value: string) => value.replace(/[^A-Za-z ]/g, ' ').split(/\s+/).filter(Boolean).length;
    let previous = 0;
    for (let end = 1; end <= text.length; end += 1) {
      const count = words(settleStreamingText(text.slice(0, end)));
      expect(count).toBeGreaterThanOrEqual(previous);
      previous = count;
    }
  });
});
