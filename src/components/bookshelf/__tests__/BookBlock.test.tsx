import renderer, { act } from 'react-test-renderer';
import { getSeriesCover } from '@/lib/series-cover';
import { projectBook } from '@/lib/series-book-geometry';
import { BookBlock } from '../BookBlock';

jest.mock('react-native-svg', () => ({
  __esModule: true, default: 'Svg', Defs: 'Defs', LinearGradient: 'LinearGradient', Path: 'Path', Stop: 'Stop',
}));

const cover = getSeriesCover('book');
function block(read?: number) {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<BookBlock width={200} height={280} cover={cover} point={projectBook(200, 280).point} read={read} />); });
  const [ribbon] = tree.root.findAllByProps({ testID: 'book-ribbon' });
  // Where the ribbon leaves the paper, from the back of the book to the front.
  const place = ribbon && Number(/^M[\d.]+,([\d.]+)/.exec(ribbon.props.d as string)?.[1]);
  return { place, pages: tree.root.findByProps({ testID: 'book-pages' }).props.fill as string };
}

describe('BookBlock', () => {
  it('moves the ribbon on as the book is read', () => {
    const places = [0, 0.25, 0.5, 0.95].map((read) => block(read).place!);
    expect(places.every(Number.isFinite)).toBe(true);
    expect([...places].sort((a, b) => a - b)).toEqual(places);
    expect(new Set(places).size).toBe(4);
  });

  it('gilds the pages at the end, and only there', () => {
    expect(block(1)).toEqual({ place: undefined, pages: 'url(#gilt)' });
    expect(block(0.95).pages).toBe(cover.paper);
    expect(block().pages).toBe(cover.paper);
  });
});
