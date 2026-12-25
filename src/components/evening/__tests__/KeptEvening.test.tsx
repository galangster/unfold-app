import { act, fireEvent, render } from '@testing-library/react-native';
import type { EveningAnswer } from '@/lib/evening-sky';

const mockAsks = { show: jest.fn(), send: jest.fn(), turn: jest.fn(), sleep: jest.fn(), hush: jest.fn() };
let mockAnswers: (answers: EveningAnswer[]) => void;
let mockEnabled = false;
jest.mock('../useEveningSky', () => ({
  useEveningSky: ({ onAnswers, enabled }: { onAnswers: typeof mockAnswers; enabled: boolean }) => {
    mockAnswers = onAnswers;
    mockEnabled = enabled;
    return { state: { value: { t: 9, lights: Array.from({ length: 5 }, () => ({ comes: { from: 1, to: 1, at: 0, over: 1 }, away: 0 })) } }, gesture: {}, seconds: {}, uniforms: {}, asks: mockAsks };
  },
}));
const mockSound = { take: jest.fn(), go: jest.fn(), kept: jest.fn(), verse: jest.fn(), night: jest.fn() };
jest.mock('../useEveningSound', () => ({ useEveningSound: () => mockSound }));
jest.mock('../kept-shader', () => ({ keptSkyEffect: () => ({}) }));
jest.mock('@/components/light/LightField', () => ({ LightField: () => null }));
jest.mock('@/lib/haptics');
jest.mock('@/lib/bible-api', () => ({}));
jest.mock('@/lib/examen-service', () => ({}));
jest.mock('@/lib/theme', () => ({ AlwaysDarkTheme: ({ children }: { children: unknown }) => children, useTheme: () => ({ isDark: true, colors: {} }) }));
jest.mock('react-native-reanimated', () => {
  const chain: object = new Proxy({}, { get: () => () => chain });
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: { View }, FadeIn: chain, FadeOut: chain, FadeInDown: chain, ReduceMotion: {}, Easing: new Proxy({}, { get: () => () => (t: number) => t }), useAnimatedStyle: (make: () => object) => make() };
});
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('react-native-gesture-handler', () => ({ GestureDetector: ({ children }: { children: unknown }) => children }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }) }));
jest.mock('@/hooks/useAccessibility', () => ({ useAccessibleAnimation: () => ({ reducedMotion: false }) }));
jest.mock('@/lib/useReadingFont', () => ({ useReadingFont: () => ({ body: 'Body' }) }));
jest.mock('@/components/ui/ScreenHeader', () => ({ ScreenHeader: 'ScreenHeader' }));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { KeptWords } from '@/constants/light';
import { wordsFromThePsalms } from '@/lib/evening-words';
import { KeptEvening, type KeptEveningProps } from '../KeptEvening';
/* eslint-enable import/first */

const { lights } = wordsFromThePsalms();
const verse = { text: 'In peace I will lie down and sleep.', reference: 'Psalm 4:8 BSB' };
const calls = { onTooLong: jest.fn(), onBack: jest.fn(), onGoodnight: jest.fn(() => true), onLeave: jest.fn() };
const evening = (given: Partial<KeptEveningProps> = {}) => <KeptEvening name="Ana" about="Bread for one day" lights={lights} verse={verse} {...calls} {...given} />;
const pass = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });
const hear = (...answers: EveningAnswer[]) => act(() => mockAnswers(answers));
const go = (light: number) => hear({ kind: 'go', light });

beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); });
afterEach(() => jest.useRealTimers());

it('says what each light held, in whatever order they are lifted', () => {
  const page = render(evening());
  expect(page.getByText('The day is winding down, Ana.')).toBeTruthy();
  expect(page.getByText('Looking back on “Bread for one day”')).toBeTruthy();
  expect(mockAsks.show).toHaveBeenCalledTimes(1);
  go(3);
  expect(page.getByTestId('kept-words')).toHaveTextContent(lights[3].words);
  expect(page.getByText('Psalm 55:22')).toBeTruthy();
  expect(mockSound.go).toHaveBeenLastCalledWith(0);
  hear({ kind: 'kept', light: 3 });
  expect(mockSound.kept).toHaveBeenLastCalledWith(0);
  go(0);
  expect(page.getByTestId('kept-words')).toHaveTextContent(lights[0].words);
  expect(mockSound.go).toHaveBeenLastCalledWith(1);
});

it('asks only after a while in which nobody did it, and not while a light is held', () => {
  const page = render(evening());
  expect(page.queryByText('Lift one up, and let it go')).toBeNull();
  pass(KeptWords.asks);
  expect(page.getByText('Lift one up, and let it go')).toBeTruthy();
  hear({ kind: 'take', light: 1 });
  expect(page.queryByText('Lift one up, and let it go')).toBeNull();
  pass(60_000);
  expect(page.queryByText('Lift one up, and let it go')).toBeNull();
  go(1);
  pass(KeptWords.asksAgain);
  expect(page.getByText('And another')).toBeTruthy();
});

it('turns the sky after the last one, says the verse, and ends on a black page', () => {
  const page = render(evening());
  for (const light of [0, 1, 2, 3, 4]) go(light);
  expect(mockAsks.turn).not.toHaveBeenCalled();
  pass(KeptWords.verse.least);
  expect(page.getByTestId('kept-verse')).toHaveTextContent(verse.text);
  expect(mockAsks.turn).toHaveBeenCalledTimes(1);
  expect(mockSound.verse).toHaveBeenCalledTimes(1);
  expect(page.queryByTestId('kept-end')).toBeNull();
  pass(KeptWords.goodnight);
  fireEvent.press(page.getByTestId('kept-end'));
  expect(calls.onGoodnight).toHaveBeenCalledTimes(1);
  expect(page.getByTestId('kept-goodnight')).toHaveTextContent('Goodnight, Ana.');
  expect(mockAsks.sleep).toHaveBeenCalledTimes(1);
  // A second tap on the button doesn't end it before it is dark.
  fireEvent.press(page.getByTestId('kept-black'));
  expect(calls.onLeave).not.toHaveBeenCalled();
  // The words fade with the layer they stand on. Taken out of a layer that stays, they would be gone at once under a sky that still shows.
  let layer = page.getByTestId('kept-goodnight');
  while (layer.parent && !layer.props.exiting) layer = layer.parent;
  expect(layer.props.exiting).toBeTruthy();
  pass(KeptWords.night);
  expect(page.queryByTestId('kept-goodnight')).toBeNull();
  expect(() => layer.props).toThrow('unmounted');
  fireEvent.press(page.getByTestId('kept-black'));
  expect(calls.onLeave).toHaveBeenCalledTimes(1);
});

it('goes on standing when the evening can’t end yet', () => {
  const page = render(evening({ onGoodnight: () => false }));
  for (const light of [0, 1, 2, 3, 4]) go(light);
  pass(KeptWords.verse.least);
  pass(KeptWords.goodnight);
  fireEvent.press(page.getByTestId('kept-end'));
  expect(mockAsks.sleep).not.toHaveBeenCalled();
  expect(page.getByTestId('kept-verse')).toBeTruthy();
});

it('waits for the words with the sky already there', () => {
  const page = render(evening({ lights: null, verse: null }));
  expect(mockAsks.show).not.toHaveBeenCalled();
  expect(mockEnabled).toBe(false);
  pass(KeptWords.gathers);
  expect(page.getByText('Gathering your day')).toBeTruthy();
  page.rerender(evening());
  expect(page.queryByText('Gathering your day')).toBeNull();
  expect(mockAsks.show).toHaveBeenCalledTimes(1);
  expect(mockEnabled).toBe(true);
});

it('says no more what to do once the last light is up, however it went', () => {
  const page = render(evening());
  for (const light of [4, 2, 0, 1]) go(light);
  // A switch sends the last one: no finger took it first.
  pass(KeptWords.asksAgain - 100);
  go(3);
  hear({ kind: 'kept', light: 1 });
  expect(mockSound.kept).toHaveBeenLastCalledWith(3);
  hear({ kind: 'kept', light: 3 });
  expect(mockSound.kept).toHaveBeenLastCalledWith(4);
  pass(KeptWords.verse.least - 100);
  expect(page.queryByText('And another')).toBeNull();
});

it('can be done without a finger on the sky', () => {
  const page = render(evening());
  const light = page.getByTestId('kept-light-2');
  expect(light.props.accessibilityLabel).toBe('What was hard');
  fireEvent(light, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
  expect(mockAsks.send).toHaveBeenCalledWith(2);
});

it('gives words that don’t fit to the page that scrolls', () => {
  render(evening({ lights: lights.map((light) => ({ ...light, words: 'quiet '.repeat(200) })) }));
  expect(calls.onTooLong).toHaveBeenCalled();
});

it('keeps its size when the page gets too small for it later', () => {
  const page = render(evening());
  go(0);
  page.rerender(evening({ foot: 330 }));
  expect(calls.onTooLong).not.toHaveBeenCalled();
  expect(page.getByTestId('kept-words')).toHaveTextContent(lights[0].words);
});
