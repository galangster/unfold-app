import { act, renderHook, waitFor } from '@testing-library/react-native';
import { refreshRemoteConfig, resetRemoteConfigForTesting } from '@/lib/remote-config';
import { useCanAnnounce } from '../useCanAnnounce';

const mockFetch = jest.fn();
jest.mock('@/lib/api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://example.test',
  getAuthHeaders: jest.fn(async () => ({})),
}));
jest.mock('@/lib/device-credential', () => ({ authenticatedFetch: (...args: unknown[]) => mockFetch(...args) }));

const respond = (extra: object, ok = true) => mockFetch.mockResolvedValue({
  ok,
  status: ok ? 200 : 500,
  json: async () => ({ version: 1, autoTrialSeries: { enabled: false, platforms: ['ios'], maxTrialDays: 7 }, source: 'db', ...extra }),
});
beforeEach(() => {
  resetRemoteConfigForTesting();
  mockFetch.mockReset();
});

it('is true once the server names this phone as the owner’s, and false again when it stops', async () => {
  respond({ canAnnounce: true });
  const { result } = renderHook(() => useCanAnnounce());
  expect(result.current).toBe(false);
  await waitFor(() => expect(result.current).toBe(true));
  respond({});
  await act(async () => { await refreshRemoteConfig({ force: true }); });
  expect(result.current).toBe(false);
});

it.each([{}, { canAnnounce: false }, { canAnnounce: 'true' }, { canAnnounce: { enabled: true } }])('stays false for %j', async (extra) => {
  respond(extra);
  const { result } = renderHook(() => useCanAnnounce());
  await act(async () => { await refreshRemoteConfig({ force: true }); });
  expect(result.current).toBe(false);
});
