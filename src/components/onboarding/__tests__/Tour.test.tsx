import renderer, { act } from 'react-test-renderer';
import { SKY_FIGURES, TOUR_FIGURE } from '@/lib/sky-figures';
import { TOUR_PAGES, TourArt } from '../Tour';

let mockReduced = false;
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: mockReduced }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ isDark: true, colors: jest.requireActual('@/constants/colors').DarkColors }) }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  Easing: { bezier: () => 'bezier', cubic: 'cubic', in: () => 'in', inOut: () => 'inOut', out: () => 'out' },
}));
jest.mock('@/components/light/LinesToCome', () => ({ LinesToCome: () => null }));
jest.mock('@/components/light/InkStroke', () => ({ InkStroke: 'InkStroke' }));
jest.mock('@/components/light/SkyPicture', () => ({ SkyPicture: 'SkyPicture' }));

const strokes = (tree: renderer.ReactTestRenderer) => tree.root.findAllByType('InkStroke' as never);

/** The verse on the page, with every line measured. */
function verse() {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<TourArt art="bible" />); });
  const lines = tree.root.findAll((node) => node.type === ('View' as never) && typeof node.props.onLayout === 'function');
  act(() => { lines.forEach((line) => line.props.onLayout({ nativeEvent: { layout: { width: 200 } } })); });
  return tree;
}

beforeEach(() => { jest.useFakeTimers(); mockReduced = false; });
afterEach(() => { jest.useRealTimers(); });

it('marks the verse a moment after it is seen, line by line', () => {
  const tree = verse();
  expect(strokes(tree)).toHaveLength(0);
  act(() => { jest.runAllTimers(); });
  expect(strokes(tree).map((stroke) => stroke.props.line)).toEqual([0, 1, 2]);
  act(() => tree.unmount());
});

it('has the verse marked at once under Reduce Motion', () => {
  mockReduced = true;
  const tree = verse();
  expect(strokes(tree)).toHaveLength(3);
  expect(jest.getTimerCount()).toBe(0);
  act(() => tree.unmount());
});

it('leaves no timer behind on a page that is turned early', () => {
  const tree = verse();
  const running = jest.getTimerCount();
  act(() => tree.unmount());
  expect(jest.getTimerCount()).toBeLessThan(running);
});

it('shows a picture that no series will draw', () => {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<TourArt art={TOUR_PAGES[1].art} />); });
  expect(tree.root.findByType('SkyPicture' as never).props.figure).toBe(TOUR_FIGURE);
  expect(SKY_FIGURES.map(({ key }) => key)).not.toContain(TOUR_FIGURE.key);
  act(() => tree.unmount());
});
