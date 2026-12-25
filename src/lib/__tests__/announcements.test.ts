import { AnnouncementError, loadAnnouncements, sendAnnouncement, stopAnnouncement, tryAnnouncement } from '../announcements';

const mockFetch = jest.fn();
jest.mock('../api-config', () => ({
  PRIMARY_BACKEND_URL: 'https://example.test',
  getAuthHeaders: jest.fn(async () => ({ 'X-Device-ID': 'owner' })),
}));
jest.mock('../device-credential', () => ({ authenticatedFetch: (...args: unknown[]) => mockFetch(...args) }));

const answer = (body: unknown, status = 200) => mockFetch.mockResolvedValue({ ok: status < 400, status, json: async () => body });
const call = () => {
  const [url, init] = mockFetch.mock.calls[0];
  return [init.method, url, init.body && JSON.parse(init.body)];
};
beforeEach(() => mockFetch.mockReset());

it('asks the server for each step', async () => {
  answer({ storeVersion: '1.1.40', audience: { app_update: 2, news: 0 }, announcements: [] });
  await expect(loadAnnouncements()).resolves.toMatchObject({ storeVersion: '1.1.40' });
  expect(call()).toEqual(['GET', 'https://example.test/api/announcements', undefined]);

  mockFetch.mockReset();
  answer({ sent: true });
  await tryAnnouncement('news', { title: 'T', body: 'B' });
  expect(call()).toEqual(['POST', 'https://example.test/api/announcements/test', { kind: 'news', title: 'T', body: 'B' }]);

  mockFetch.mockReset();
  answer({ recipients: 2 });
  const input = { id: 'a', kind: 'app_update' as const, title: 'T', body: 'B', storeVersion: '1.1.40', appVersion: '1.1.40' };
  await expect(sendAnnouncement(input)).resolves.toEqual({ recipients: 2 });
  expect(call()).toEqual(['POST', 'https://example.test/api/announcements', input]);

  mockFetch.mockReset();
  answer({ heldBack: 1 });
  await expect(stopAnnouncement('a')).resolves.toEqual({ heldBack: 1 });
  expect(call()).toEqual(['POST', 'https://example.test/api/announcements/a/stop', {}]);
});

it('passes on the server’s own words', async () => {
  answer({ error: { code: 'NOT_IN_STORE', message: 'Not in the App Store yet.' } }, 409);
  await expect(loadAnnouncements()).rejects.toMatchObject({ code: 'NOT_IN_STORE', message: 'Not in the App Store yet.' });
});

it('has words of its own when the server has none', async () => {
  mockFetch.mockResolvedValue({ ok: false, status: 502, json: async () => { throw new Error('html'); } });
  await expect(loadAnnouncements()).rejects.toThrow('That didn’t work. Try again.');
  mockFetch.mockRejectedValue(new TypeError('Network request failed'));
  await expect(loadAnnouncements()).rejects.toThrow(AnnouncementError);
  await expect(loadAnnouncements()).rejects.toThrow('Unfold’s server didn’t answer. Try again.');
});
