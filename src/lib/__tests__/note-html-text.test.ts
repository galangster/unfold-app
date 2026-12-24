import { noteChecklist, noteHeading, noteMatch, noteShare, noteText, stripHtml } from '../note-html';

const IOS_LIST = '<ul data-type="checklist"><li data-level="2" data-checked="true">Rice</li><li data-level="3" data-checked="false">Two bags</li></ul>';
const WEB_LIST = '<ul data-type="taskList"><li data-checked="true"><label><input type="checkbox" checked><span></span></label><div><p>Rice</p></div></li></ul>';

describe('noteText', () => {
  it('keeps every line of the page', () => {
    expect(noteText('<h2>The father ran</h2><p>In public.</p><p></p><p>He did not wait.<br>He ran.</p>'))
      .toBe('The father ran\nIn public.\n\nHe did not wait.\nHe ran.');
  });

  it('marks bullets, numbers and boxes, from either editor', () => {
    expect(noteText('<ul><li>One</li><li>Two</li></ul><ol><li><p>First</p></li><li><p>Second</p></li></ol><p>End</p>'))
      .toBe('• One\n• Two\n1. First\n2. Second\nEnd');
    expect(noteText(IOS_LIST)).toBe('☑ Rice\n  ☐ Two bags');
    expect(noteText(WEB_LIST)).toBe('☑ Rice');
    expect(noteText('<ul><li><p>Out</p><ul><li><p>In</p></li></ul></li></ul>')).toBe('• Out\n  • In');
  });

  it('numbers a list as the page does', () => {
    const item = (level: number, words: string) => `<li data-level="${level}">${words}</li>`;
    // The iOS editor stores an item that is not indented as level 2.
    expect(noteText(`<ol>${item(2, 'a')}${item(3, 'sub')}${item(3, 'sub')}${item(4, 'deep')}${item(2, 'b')}${item(3, 'sub')}</ol>`))
      .toBe('1. a\n  a. sub\n  b. sub\n    i. deep\n2. b\n  a. sub');
    expect(noteText(`<ol>${item(1, 'a')}${item(1, 'b')}</ol>`)).toBe('1. a\n2. b');
    expect(noteText(`<ol>${item(4, 'x').repeat(14)}</ol>`).split('\n').at(-1)).toBe('    xiv. x');
    expect(noteText(`<ol>${item(99999999999, 'x')}</ol>`)).toBe(`${' '.repeat(40)}i. x`);
    expect(noteText('<ol start="3"><li><p>c</p></li><li><p>d</p></li></ol>')).toBe('3. c\n4. d');
  });

  it('keeps the space a poem has, and leaves out what is not on the page', () => {
    expect(noteText('<p>a</p><p></p><p></p><p>b</p>')).toBe('a\n\n\nb');
    expect(noteText('<!-- hi --><p>x</p>')).toBe('x');
    expect(noteText('<p>a &constructor; b</p>')).toBe('a &constructor; b');
  });

  it('keeps bold words and entities inside their line', () => {
    expect(noteText('<p>Grace <b>upon</b> grace &amp; <i>truth</i></p>')).toBe('Grace upon grace & truth');
  });

  it('leaves a note stored as plain text as it is', () => {
    expect(noteText('One\n\nTwo')).toBe('One\n\nTwo');
  });
});

describe('stripHtml', () => {
  it('does not join words across a line break', () => {
    expect(stripHtml('<p>one<br>two</p><p>three</p>')).toBe('one two three');
  });

  it('reads an entity once and knows an apostrophe', () => {
    expect(stripHtml('<p>&amp;lt;b&amp;gt; isn&#39;t &#x2014; here</p>')).toBe('&lt;b&gt; isn\'t — here');
  });
});

describe('noteHeading', () => {
  it('names a note without a title by its first line and previews the rest', () => {
    expect(noteHeading({ title: '', content: '<p>You do not have to hold it.</p><p>Ana said this.</p>' }))
      .toEqual({ title: 'You do not have to hold it.', preview: 'Ana said this.' });
    expect(noteHeading({ title: ' ', content: '<ul><li>Milk</li><li>Bread</li></ul>' })).toEqual({ title: 'Milk', preview: '• Bread' });
  });

  it('cuts a long first line between words and loses none of them', () => {
    const line = 'I keep coming back to the idea that hope is a discipline and not a mood that arrives';
    const { title, preview } = noteHeading({ title: '', content: `<p>${line}</p>` });
    expect(title).toBe('I keep coming back to the idea that hope is a discipline and…');
    expect(`${title.slice(0, -1)} ${preview}`).toBe(line);
  });

  it('keeps a number or a dot the reader typed', () => {
    expect(noteHeading({ title: '', content: '<p>1. Corinthians notes</p>' }).title).toBe('1. Corinthians notes');
    expect(noteHeading({ title: '', content: '• Milk' }).title).toBe('• Milk');
  });

  it('keeps an emoji whole, and does not take an invisible character for words', () => {
    const { title, preview } = noteHeading({ title: '', content: `<p>a${'🙏'.repeat(40)}</p>` });
    expect(title.slice(0, -1) + preview).toBe(`a${'🙏'.repeat(40)}`);
    expect(title.slice(0, -1).isWellFormed()).toBe(true);
    expect(noteHeading({ title: '', content: '<p>\u200b</p>' }).title).toBe('Untitled');
    expect(noteShare({ title: '', content: '<p>\u200b</p>' }).message).toBe('');
  });

  it('keeps a given title and says when there is nothing', () => {
    expect(noteHeading({ title: 'Sunday', content: '<p>A</p><p></p><p>B</p>' })).toEqual({ title: 'Sunday', preview: 'A\nB' });
    expect(noteHeading({ title: '', content: '<p></p>' }).title).toBe('Untitled');
  });
});

it('shares a note with its title and its lines', () => {
  expect(noteShare({ title: 'Sunday', content: '<p>One</p><p>Two</p>' })).toEqual({ title: 'Sunday', message: 'Sunday\n\nOne\nTwo' });
  expect(noteShare({ title: '', content: '<p>One</p>' })).toEqual({ title: 'Note', message: 'One' });
});

it('counts a checklist', () => {
  expect(noteChecklist(IOS_LIST)).toEqual({ done: 1, total: 2 });
  expect(noteChecklist('<p>No boxes</p>')).toBeNull();
});

describe('noteMatch', () => {
  it('shows the words around a match, in the case they were written', () => {
    expect(noteMatch('<p>He restores my Soul.</p>', ' my soul ')).toEqual({ before: 'He restores ', match: 'my Soul', after: '.' });
  });

  it('starts at a whole word when the match is far in', () => {
    const { before, match } = noteMatch(`<p>${'word '.repeat(40)}here</p>`, 'here')!;
    expect(before).toMatch(/^…(word )+$/);
    expect(match).toBe('here');
  });

  it('takes a search for what it says, and finds nothing that is not there', () => {
    expect(noteMatch('<p>Why? (Ask.)</p>', '? (a')?.match).toBe('? (A');
    expect(noteMatch('<p>Hope</p>', 'faith')).toBeNull();
    expect(noteMatch('<p>Hope</p>', ' ')).toBeNull();
  });
});
