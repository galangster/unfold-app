import { mmkvStorage } from '../mmkv-storage';
import { DEFAULT_READING_PAGES } from '../reading-pages';
import { flushUnfoldStorePersist, useUnfoldStore } from '../store';

jest.mock('../mmkv-storage', () => {
  const values = new Map<string, string>();
  return {
    mmkvStorage: {
      getItem: jest.fn((key: string) => values.get(key) ?? null),
      setItem: jest.fn((key: string, value: string) => { values.set(key, value); }),
      removeItem: jest.fn((key: string) => { values.delete(key); }),
    },
    getDeviceId: jest.fn(() => 'test-device-id'),
    getSharedEncryptionKey: jest.fn(() => 'test-key'),
    isRecoverySession: jest.fn(() => false),
  };
});
jest.mock('../bug-logger', () => ({ logBugError: jest.fn(), logBugEvent: jest.fn() }));

const KEY = useUnfoldStore.persist.getOptions().name!;

/** What is on the device now. */
function saved() {
  flushUnfoldStorePersist();
  return JSON.parse(mmkvStorage.getItem(KEY) as string) as { state: Record<string, unknown> };
}

/** Opens the app again on what was saved. */
async function openOn(library: ReturnType<typeof saved>) {
  useUnfoldStore.getState().reset();
  flushUnfoldStorePersist();
  mmkvStorage.setItem(KEY, JSON.stringify(library));
  await useUnfoldStore.persist.rehydrate();
}

describe('the reader’s choice of pages', () => {
  beforeEach(() => useUnfoldStore.getState().reset());

  it('changes one way of holding the device and leaves the other', () => {
    useUnfoldStore.getState().setReadingPages('upright', 'reading-second');
    expect(useUnfoldStore.getState().readingPages).toEqual({ ...DEFAULT_READING_PAGES, upright: 'reading-second' });
  });

  it('is there the next time the app opens', async () => {
    useUnfoldStore.getState().setReadingPages('sideways', 'one');
    await openOn(saved());
    expect(useUnfoldStore.getState().readingPages).toEqual({ upright: 'one', sideways: 'one' });
  });

  it('starts from the default in a library saved before there was a choice', async () => {
    useUnfoldStore.getState().setReadingPages('sideways', 'one');
    const library = saved();
    delete library.state.readingPages;
    await openOn(library);
    expect(useUnfoldStore.getState().readingPages).toEqual(DEFAULT_READING_PAGES);
  });

  it('goes back to the default when everything is erased', () => {
    useUnfoldStore.getState().setReadingPages('sideways', 'one');
    useUnfoldStore.getState().reset();
    expect(useUnfoldStore.getState().readingPages).toEqual(DEFAULT_READING_PAGES);
  });
});

describe('the reader’s margins in a devotional', () => {
  beforeEach(() => useUnfoldStore.getState().reset());

  it('are kept apart from the Bible’s, and are there the next time the app opens', async () => {
    const bible = useUnfoldStore.getState().bibleReaderSettings;
    useUnfoldStore.getState().setReadingMargin('wide');
    expect(useUnfoldStore.getState().bibleReaderSettings).toBe(bible);
    await openOn(saved());
    expect(useUnfoldStore.getState().readingMargin).toBe('wide');
  });

  it('start in the middle in a library saved before there was a choice', async () => {
    useUnfoldStore.getState().setReadingMargin('wide');
    const library = saved();
    delete library.state.readingMargin;
    await openOn(library);
    expect(useUnfoldStore.getState().readingMargin).toBe('medium');
  });
});
