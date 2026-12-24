import { act, renderHook } from '@testing-library/react-native';
import { useCrossReferenceWords } from '../useCrossReferenceWords';

const mockWords = jest.fn();
jest.mock('@/lib/scripture-words', () => ({ scriptureWords: (...args: unknown[]) => mockWords(...args) }));

const refs = (...names: string[]) => names.map((reference) => ({ reference }));

describe('useCrossReferenceWords', () => {
  it('shows each passage as it arrives, looks up a repeated one once, and drops late words of an old translation', async () => {
    const finish: Record<string, (words: { text: string; translation: string } | null) => void> = {};
    mockWords.mockImplementation((reference: string, translation: string) => new Promise((resolve) => {
      finish[`${reference} ${translation}`] = resolve;
    }));
    const { result, rerender, unmount } = renderHook(
      ({ names, translation }: { names: string[]; translation: 'BSB' | 'KJV' }) => useCrossReferenceWords(refs(...names), translation),
      { initialProps: { names: ['John 3:16', 'Psalm 23:1', 'John 3:16'], translation: 'BSB' } },
    );
    expect(mockWords).toHaveBeenCalledTimes(2);
    await act(async () => finish['John 3:16 BSB']({ text: 'For God so loved', translation: 'BSB' }));
    expect(result.current).toEqual({ 'John 3:16': { text: 'For God so loved', translation: 'BSB' } });

    rerender({ names: ['John 3:16', 'Psalm 23:1'], translation: 'KJV' });
    expect(result.current).toEqual({});
    await act(async () => finish['Psalm 23:1 BSB']({ text: 'Late words', translation: 'BSB' }));
    await act(async () => finish['Psalm 23:1 KJV']({ text: 'The LORD is my shepherd', translation: 'KJV' }));
    expect(result.current).toEqual({ 'Psalm 23:1': { text: 'The LORD is my shepherd', translation: 'KJV' } });
    unmount();
  });
});
