import { act, render } from '@testing-library/react-native';
import { View } from 'react-native';
import { TourOwner, useTodayTour } from '@/lib/today-tour';
import { useTourSpot } from '../useTourSpot';

const tour = () => useTodayTour.getState();
const mockMeasure = (y: number) => (tell: (x: number, y: number, w: number, h: number) => void) => tell(0, y, 100, 50);

function Spot({ y }: { y: number }) {
  const { ref, onLayout } = useTourSpot('reading');
  ref.current = { measureInWindow: mockMeasure(y) } as unknown as View;
  return <View onLayout={onLayout} />;
}
const today = (owner: string, y: number) => <TourOwner value={owner} key={owner}><Spot y={y} /></TourOwner>;

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => {
  act(() => tour().stop('front'));
  jest.useRealTimers();
});

it('goes by the Today in front, and keeps its place when the covered one is let go', () => {
  const view = render(<>{today('under', 500)}{today('front', 100)}</>);
  act(() => { tour().start('front'); });
  act(() => { jest.advanceTimersByTime(50); });
  expect(tour().spots.reading?.y).toBe(100);
  view.rerender(<>{today('front', 100)}</>);
  expect(tour().spots.reading?.y).toBe(100);
  view.rerender(<></>);
  act(() => { jest.advanceTimersByTime(50); });
  expect(tour().spots.reading).toBeUndefined();
});

it('keeps the light where it is while one card takes the place of another', () => {
  const card = (key: string, y: number) => <TourOwner value="front"><Spot key={key} y={y} /></TourOwner>;
  const view = render(card('unread', 100));
  act(() => { tour().start('front'); });
  act(() => { jest.advanceTimersByTime(50); });
  const seen: unknown[] = [];
  const stopWatching = useTodayTour.subscribe((state) => seen.push(state.spots.reading?.y));
  view.rerender(card('read', 120));
  expect(seen).toEqual([]);
  act(() => { jest.advanceTimersByTime(50); });
  stopWatching();
  // Never without a place in between, or the light would leave for the next thing.
  expect(seen).toEqual([120]);
  expect(tour().spots.reading?.y).toBe(120);
});
