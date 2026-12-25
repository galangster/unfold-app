import { act, renderHook, waitFor } from '@testing-library/react-native';
import { METHOD_SAMPLES } from '@/lib/method-experience-samples';
import type { DevotionalDay } from '@/lib/store';
import { useMethodExperience } from '../useMethodExperience';

const mockFetch = jest.fn();
const mockListeners = new Set<() => void>();
jest.mock('@/lib/bible-api', () => ({ fetchVerseLocal: (...args: unknown[]) => mockFetch(...args) }));

jest.mock('@/lib/bible-db', () => ({ subscribeBibleDbStatus: (tell: () => void) => { mockListeners.add(tell); return () => mockListeners.delete(tell); } }));

const sample = METHOD_SAMPLES[0];
const day = (over: Partial<DevotionalDay> = {}) => ({
  dayNumber: 1, scriptureReference: sample.reference, studyMethod: 'lectio_divina', experience: sample.experience, ...over,
}) as DevotionalDay;
const found = { passage: { verses: sample.verses } };

beforeEach(() => mockFetch.mockReset());

it('gives the method once its quotes are found, in its own translation', async () => {
  mockFetch.mockResolvedValue(found);
  const today = day();
  const { result } = renderHook(() => useMethodExperience(today));
  expect(result.current).toEqual({ experience: null, verses: [], checking: true });
  await waitFor(() => expect(result.current.experience).toEqual(sample.experience));
  expect(result.current.checking).toBe(false);
  expect(mockFetch).toHaveBeenCalledWith(sample.reference, 'BSB');
});

it.each<[string, unknown]>([
  ['the passage says something else', { passage: { verses: [{ verse: 1, text: 'Something else.' }] } }],
  ['the Bible is not on the phone', null],
])('gives nothing when %s', async (_why, answer) => {
  mockFetch.mockResolvedValue(answer);
  const today = day();
  const { result } = renderHook(() => useMethodExperience(today));
  await waitFor(() => expect(result.current).toEqual({ experience: null, verses: [], checking: false }));
});

it('keeps the same one when a sync brings the same day again', async () => {
  mockFetch.mockResolvedValue(found);
  const { result, rerender } = renderHook(({ today }: { today: DevotionalDay }) => useMethodExperience(today), { initialProps: { today: day() } });
  await waitFor(() => expect(result.current.experience).not.toBeNull());
  const before = result.current.experience;
  rerender({ today: day({ experience: JSON.parse(JSON.stringify(sample.experience)) }) });
  expect(result.current).toEqual({ experience: before, verses: sample.verses, checking: false });
  expect(result.current.experience).toBe(before);
});

it('looks again once the Bible has finished downloading, and stops listening after', async () => {
  mockFetch.mockResolvedValue(null);
  const today = day();
  const { result, unmount } = renderHook(() => useMethodExperience(today));
  await waitFor(() => expect(result.current.checking).toBe(false));
  mockFetch.mockResolvedValue(found);
  act(() => mockListeners.forEach((tell) => tell()));
  await waitFor(() => expect(result.current.experience).toEqual(sample.experience));
  unmount();
  expect(mockListeners.size).toBe(0);
});

it('gives nothing when the lookup fails', async () => {
  mockFetch.mockRejectedValue(new Error('no database'));
  const today = day();
  const { result } = renderHook(() => useMethodExperience(today));
  await waitFor(() => expect(result.current).toEqual({ experience: null, verses: [], checking: false }));
});

it.each<[string, DevotionalDay | undefined]>([
  ['no day', undefined],
  ['a day with nothing to read by hand', day({ experience: undefined })],
  ['a translation the phone does not hold', day({ experience: { ...sample.experience, translation: 'NIV' } })],
])('does not look anything up for %s', (_why, today) => {
  const { result } = renderHook(() => useMethodExperience(today));
  expect(result.current).toEqual({ experience: null, verses: [], checking: false });
  expect(mockFetch).not.toHaveBeenCalled();
});

describe('a page that quotes more than the day', () => {
  const topical = METHOD_SAMPLES.find(({ id }) => id === 'topical')!;
  const compared = METHOD_SAMPLES.find(({ experience }) => experience.method === 'comparative_translation')!;
  const voices = topical.experience.method === 'topical' ? topical.experience.voices.map(({ line }) => line) : [];
  const other = compared.experience.method === 'comparative_translation' ? compared.experience.other : undefined;
  const verseOf = (ref: string) => Number(ref.split(':')[1]);
  const open = ({ reference, experience }: typeof topical) => {
    const today = day({ scriptureReference: reference, studyMethod: experience.method, experience });
    return renderHook(() => useMethodExperience(today)).result;
  };
  const voiceAt = (ref: string) => ({ passage: { verses: voices.filter((voice) => voice.ref === ref).map(({ text }) => ({ verse: verseOf(ref), text })) } });

  it('looks each one up where it says it stands', async () => {
    mockFetch.mockImplementation(async (ref: string) => (ref === topical.reference ? { passage: { verses: topical.verses } } : voiceAt(ref)));
    const result = open(topical);
    await waitFor(() => expect(result.current.experience).toEqual(topical.experience));
    for (const { ref } of voices) expect(mockFetch).toHaveBeenCalledWith(ref, 'BSB');
  });

  it('gives nothing when one of them is not there', async () => {
    mockFetch.mockImplementation(async (ref: string) => (ref === topical.reference ? { passage: { verses: topical.verses } } : ref === voices[0].ref ? null : voiceAt(ref)));
    const result = open(topical);
    await waitFor(() => expect(result.current).toEqual({ experience: null, verses: [], checking: false }));
  });

  it.each([['holds the line', true], ['says something else', false]])('checks the other translation, which %s', async (_what, holds) => {
    mockFetch.mockImplementation(async (_ref: string, translation: string) => ({ passage: { verses: translation === 'BSB' ? compared.verses : [{ verse: other?.verse, text: holds ? other?.text : 'Something else.' }] } }));
    const result = open(compared);
    await waitFor(() => expect(result.current.checking).toBe(false));
    expect(mockFetch).toHaveBeenCalledWith('Psalm 46:10', 'KJV');
    expect(result.current.experience).toEqual(holds ? compared.experience : null);
  });
});
