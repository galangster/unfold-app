import { render } from '@testing-library/react-native';
import type { View } from 'react-native';
import type { AnimatedRef, SharedValue } from 'react-native-reanimated';
import { PlaceOfThought } from '../ThinksInPlace';

let mockFrame = () => {};
let mockMeasured: object | null = null;
const mockPage = { pageX: 0, pageY: 100, width: 390, height: 600 };
jest.mock('react-native-reanimated', () => {
  const { useRef } = jest.requireActual('react');
  return {
    __esModule: true,
    default: { View: jest.requireActual('react-native').View },
    Easing: { bezier: () => undefined, inOut: () => undefined, out: () => undefined },
    measure: (part: { current: unknown }) => (part.current === 'page' ? mockPage : mockMeasured),
    useAnimatedRef: () => useRef(null),
    useFrameCallback: (frame: () => void) => { mockFrame = frame; },
    useSharedValue: (value: unknown) => useRef({ value }).current,
  };
});

const page = { current: 'page' } as unknown as AnimatedRef<View>;
const placeIn = () => ({ value: null }) as unknown as SharedValue<{ x: number; y: number } | null>;

describe('where the companion thinks', () => {
  it('is the middle of the first line of the coming reply', () => {
    const place = placeIn();
    render(<PlaceOfThought place={place} page={page} height={26} />);
    mockMeasured = { pageX: 20, pageY: 600, width: 300, height: 26 };
    mockFrame();
    expect(place.value).toEqual({ x: 20, y: 613 });
  });

  it('is gone with the row, also when one more frame is drawn', () => {
    const place = placeIn();
    const view = render(<PlaceOfThought place={place} page={page} height={26} />);
    mockFrame();
    view.unmount();
    expect(place.value).toBeNull();
    mockFrame();
    expect(place.value).toBeNull();
  });

  it('is nowhere while the reader has scrolled the reply out of sight', () => {
    const place = placeIn();
    render(<PlaceOfThought place={place} page={page} height={26} />);
    mockMeasured = { pageX: 20, pageY: 600, width: 300, height: 26 };
    mockFrame();
    mockMeasured = { pageX: 20, pageY: 720, width: 300, height: 26 };
    mockFrame();
    expect(place.value).toBeNull();
    mockMeasured = { pageX: 20, pageY: 600, width: 300, height: 26 };
    mockFrame();
    expect(place.value).toEqual({ x: 20, y: 613 });
  });

  it('is not the corner that a row without a size reports', () => {
    const place = placeIn();
    render(<PlaceOfThought place={place} page={page} height={26} />);
    mockMeasured = { pageX: 0, pageY: 0, width: 0, height: 0 };
    mockFrame();
    expect(place.value).toBeNull();
  });
});
