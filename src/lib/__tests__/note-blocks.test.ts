import { blocksToHtml, blocksToMarkdown, noteBlocks } from '@/lib/note-blocks';

const markdown = (html: string) => blocksToMarkdown(noteBlocks(html));
const html = (note: string) => blocksToHtml(noteBlocks(note));

describe('a note written out as Markdown', () => {
  it.each([
    ['paragraphs', '<p>One</p><p>Two</p>', 'One\n\nTwo'],
    ['words without any formatting', 'One\nTwo', 'One\n\nTwo'],
    ['headings', '<h1>Hope</h1><h3>Small</h3><h6>Smallest</h6>', '# Hope\n\n### Small\n\n### Smallest'],
    ['bold, italic, struck and linked words', '<p><strong>Bold</strong> <em>soft</em> <s>gone</s> <a href="https://example.com/a(b)">there</a></p>', '**Bold** *soft* ~~gone~~ [there](https://example.com/a%28b%29)'],
    ['formatting inside formatting', '<p><strong>all <em>of</em></strong> it</p>', '**all *of*** it'],
    ['formatting that goes on over other formatting', '<p><b>One <u>two</u>, three</b> <i>The <b>Lord</b>, my shepherd</i></p>', '**One two, three** *The **Lord**, my shepherd*'],
    ['a link inside bold words', '<p><b>see <a href="https://a.b">this</a> now</b></p>', '**see [this](https://a.b) now**'],
    ['a sign between bold words and others', '<p><b>Prayer:</b>thanks a<i>(b)</i></p>', '**Prayer**:thanks a(*b)*'],
    ['a sign and a space at the end of bold words', '<p><b>Read <i>Ruth</i>. </b>Then rest. <i>Trust <b>God</b>: </i>he hears</p>', '**Read *Ruth*.** Then rest. *Trust **God**:* he hears'],
    ['a link after a cry', '<p>Look!<a href="https://a.b">here</a></p>', 'Look\\![here](https://a.b)'],
    ['a heading with a box', '<ul><li data-checked="true"><h2>x</h2></li></ul>', '- [x] x'],
    ['a quote inside an item', '<ul><li>a<ul><li><p>b</p><blockquote><p><b>Be</b> still</p></blockquote></li></ul></li></ul>', '- a\n  - b\n\n    > **Be** still'],
    ['a later list right under an item', '<ul><li>a<ol start="3"><li>b</li></ol></li></ul>', '- a\n\n  3. b'],
    ['a line break inside code', '<p><code>a<br>- b</code></p>', '`a - b`'],
    ['a list that starts further in', '<ul><li data-level="4">deep</li><li data-level="5">deeper</li></ul>', '- deep\n  - deeper'],
    ['words under a long number', '<ol start="100"><li><p>A</p><p>more</p></li></ol>', '100. A\n\n     more'],
    ['a space beside a mark', '<p>so<strong> bold </strong>then</p>', 'so **bold** then'],
    ['a quote', '<blockquote><p>Be still</p><p>and know</p></blockquote><p>After</p>', '> Be still\n>\n> and know\n\nAfter'],
    ['code', '<pre><code>a  b\n*c*</code></pre>', '```\na  b\n*c*\n```'],
    ['line breaks', '<p>One<br>Two</p>', 'One  \nTwo'],
    ['a line break before a sign', '<p>One<br>--- two</p>', 'One  \n\\--- two'],
    ['backticks inside code', '<p><code>a`b</code></p><pre>```\nx</pre>', '`` a`b ``\n\n````\n```\nx\n````'],
    ['lists inside lists', '<ul><li><p>A</p><ul><li><p>B</p></li></ul></li><li><p>C</p></li></ul>', '- A\n  - B\n- C'],
    ['the flat lists of the iPhone', '<ol><li data-level="2">A</li><li data-level="3">B</li><li data-level="2">C</li></ol>', '1. A\n   1. B\n2. C'],
    ['two lists that each count from one', '<ol><li>A</li></ol><p>x</p><ol><li>B</li></ol>', '1. A\n\nx\n\n1. B'],
    ['a list that starts later', '<ol start="3"><li>c</li><li>d</li></ol>', '3. c\n4. d'],
    ['two paragraphs in one item', '<ol><li><p>A</p><p>more</p></li><li><p>B</p></li></ol>', '1. A\n\n   more\n\n2. B'],
    ['lists under separate bullets', '<ul><li>x<ol><li>A</li></ol></li><li>y<ol><li>B</li></ol></li></ul>', '- x\n  1. A\n- y\n  1. B'],
    ['the checklists of the web editor', '<ul data-type="taskList"><li data-checked="true"><label><input type="checkbox" checked><span></span></label><div><p>Done</p><ul><li data-checked="false"><div><p>In</p></div></li></ul></div></li></ul>', '- [x] Done\n  - [ ] In'],
    ['a list inside a quote, and the quote after it', '<blockquote><p>a</p><ul><li>b</li><li>c</li></ul><blockquote>d</blockquote><p>e</p></blockquote>', '> a\n>\n> - b\n> - c\n>\n> d\n>\n> e'],
    ['tags that never close', '<ul><li>a<li><b>b</ul><p>c', '- a\n- **b**\n\n**c**'],
    ['the place of a picture', '<p>Here <img src="a.png"></p>', 'Here *(picture)*'],
    ['checklists', '<ul><li data-level="2" data-checked="true">Done</li><li data-level="2" data-checked="false">Open</li></ul>', '- [x] Done\n- [ ] Open'],
    ['marks the reader typed', '<p>2 * 3 * 4 [x] # not</p><p># no</p><p>1. no</p><p>- no</p>', '2 \\* 3 \\* 4 \\[x\\] # not\n\n\\# no\n\n1\\. no\n\n\\- no'],
    ['a sign the reader typed', '<p>&lt;b&gt; &amp; 1 < 2</p>', '\\<b\\> \\& 1 \\< 2'],
    ['nothing for blank paragraphs', '<p></p><p><br></p><p>&nbsp;</p><p>\u200b</p><p>Yes</p>', 'Yes'],
  ])('keeps %s', (_, note, expected) => expect(markdown(note)).toBe(expected));

  it.each([['<b>'.repeat(40_000) + 'x'], [`<p>a${'&nbsp;'.repeat(40_000)}b</p>`], [`<ul>${'<li>x'.repeat(20_000)}</ul>`]])('is quick with a damaged note', (note) => {
    const from = Date.now();
    markdown(note);
    expect(Date.now() - from).toBeLessThan(2_000);
  });

  it('starts headings below those of the page', () => {
    expect(blocksToMarkdown(noteBlocks('<h1>Hope</h1>'), 3)).toBe('#### Hope');
  });
});

describe('a note written out for print', () => {
  it('keeps its formatting in tags of its own', () => {
    expect(html('<p class="x"><b>Bold</b> <u>under</u></p><blockquote>Still</blockquote><h2>Hope</h2>'))
      .toBe('<p><strong>Bold</strong> <u>under</u></p><blockquote><p>Still</p></blockquote><h4>Hope</h4>');
    expect(html('<ul><li data-level="3" data-checked="true">Done</li></ul>')).toBe('<div class="item" style="--depth:1"><span class="mark">☑</span><span>Done</span></div>');
  });

  it('sets a quote inside an item under that item', () => {
    expect(html('<ul><li><p>a</p><blockquote>b</blockquote></li></ul>'))
      .toBe('<div class="item" style="--depth:0"><span class="mark">•</span><span>a</span></div><div class="within" style="--depth:1"><blockquote><p>b</p></blockquote></div>');
  });

  it.each([
    '<p><script>alert(1)</script>x</p>',
    '<p><img src=x onerror="alert(1)">x</p>',
    '<p>&lt;script&gt;x</p>',
    '<p><a href="javascript:alert(1)">x</a></p>',
    '<p><a href="https://a.b/&quot; onclick=&quot;x">x</a></p>',
  ])('lets nothing in a note run: %s', (note) => {
    expect(html(note)).not.toMatch(/<script|<img|javascript:|" onclick/);
  });
});
