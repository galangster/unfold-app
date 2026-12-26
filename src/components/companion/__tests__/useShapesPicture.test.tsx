import { act, renderHook } from '@testing-library/react-native';

const mockDownload = jest.fn();
jest.mock('expo-asset', () => ({ Asset: { fromModule: () => ({ downloadAsync: () => mockDownload() }) } }));
jest.mock('@/lib/logger', () => ({ logger: { warn: jest.fn() } }));
jest.mock('@shopify/react-native-skia', () => ({
  AlphaType: {}, ColorType: {},
  Skia: { Data: { fromURI: async () => ({}) }, Image: { MakeImageFromEncoded: () => ({ isPicture: true }) } },
}));
const wait = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });

beforeEach(() => { jest.useFakeTimers(); mockDownload.mockReset(); });
afterEach(() => jest.useRealTimers());
/** A copy that has loaded nothing yet. */
const load = () => {
  let fresh!: typeof import('../useShapesPicture');
  const react = jest.requireActual('react');
  jest.isolateModules(() => {
    jest.doMock('react', () => react);
    fresh = jest.requireActual('../useShapesPicture');
  });
  return fresh.useShapesPicture;
};

it('opens the picture once for all of them', async () => {
  mockDownload.mockResolvedValue({ localUri: 'file:///shapes.webp' });
  const useShapesPicture = load();
  const one = await renderHook(() => useShapesPicture());
  const two = await renderHook(() => useShapesPicture());
  await wait(10);
  expect(one.result.current).toEqual({ shapes: { isPicture: true }, isLate: false });
  expect(two.result.current.shapes).toBe(one.result.current.shapes);
  expect(mockDownload).toHaveBeenCalledTimes(1);
});

it('tries again when it never got an answer', async () => {
  mockDownload.mockReturnValueOnce(new Promise(() => undefined)).mockResolvedValue({ localUri: 'file:///shapes.webp' });
  const useShapesPicture = load();
  const { result } = await renderHook(() => useShapesPicture());
  await wait(500);
  expect(result.current).toEqual({ shapes: null, isLate: true });
  await wait(9_100);
  expect(result.current.shapes).toEqual({ isPicture: true });
});

it('says when it is late, and tries again after it failed', async () => {
  mockDownload.mockImplementationOnce(() => { throw new Error('gone'); }).mockRejectedValueOnce(new Error('gone')).mockResolvedValue({ localUri: 'file:///shapes.webp' });
  const useShapesPicture = load();
  const { result } = await renderHook(() => useShapesPicture());
  await wait(10);
  expect(result.current).toEqual({ shapes: null, isLate: true });
  await wait(1_100);
  expect(result.current.shapes).toBeNull();
  await wait(5_100);
  expect(result.current.shapes).toEqual({ isPicture: true });
});

it('takes a picture that comes after it was given up, once', async () => {
  let answer: (asset: object) => void = () => undefined;
  mockDownload.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; })).mockReturnValue(new Promise(() => undefined));
  const useShapesPicture = load();
  const { result } = await renderHook(() => useShapesPicture());
  await wait(8_500);
  expect(result.current.shapes).toBeNull();
  await act(async () => { answer({ localUri: 'file:///shapes.webp' }); });
  await wait(10);
  expect(result.current.shapes).toEqual({ isPicture: true });
});
