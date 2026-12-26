import { act, renderHook } from '@testing-library/react-native';
import { LISTENING_DEFAULTS, useListeningChoices } from '../choices';
import { isListeningOpen, useListeningOpen } from '../source';

let mockTools = false;
let mockSays: boolean | null = null;
let mockTell = () => {};
jest.mock('@/lib/qa-tools', () => ({ isQaToolsEnabled: () => mockTools }));
jest.mock('@/lib/remote-config', () => ({
  readListeningEnabled: () => mockSays,
  refreshRemoteConfig: async () => {},
  subscribeRemoteConfig: (told: () => void) => { mockTell = told; return () => {}; },
}));
beforeEach(() => { mockTools = false; mockSays = null; useListeningChoices.setState(LISTENING_DEFAULTS); });

it('is closed to readers until the server opens it, and always open in test builds', () => {
  expect(isListeningOpen()).toBe(false);
  mockTools = true;
  expect(isListeningOpen()).toBe(true);
});

it('follows the server, and keeps its last word while it says nothing', () => {
  const { result, unmount } = renderHook(useListeningOpen);
  expect(result.current).toBe(false);
  mockSays = true;
  act(() => mockTell());
  expect(result.current).toBe(true);
  unmount();
  mockSays = null;
  expect(renderHook(useListeningOpen).result.current).toBe(true);
  mockSays = false;
  act(() => mockTell());
  expect(isListeningOpen()).toBe(false);
});
