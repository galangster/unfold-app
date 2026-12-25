import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { exportDevotionalToPDF } from '@/lib/pdf-export';
import type { Devotional } from '@/lib/store';

const mockMove = jest.fn();
jest.mock('@/lib/scripture-words', () => ({ MAX_RELATED_VERSES: 8, scriptureWords: async () => null }));
jest.mock('react-native-reanimated', () => ({ Easing: { bezier: () => () => 0, in: () => undefined, out: () => undefined, inOut: () => undefined } }));
jest.mock('expo-print', () => ({ printToFileAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn(async () => undefined) }));
jest.mock('expo-file-system', () => ({
  File: class {
    uri: string;
    exists = false;
    constructor(...parts: string[]) { this.uri = parts.join('/'); }
    move(to: unknown) { return mockMove(to); }
  },
  Paths: { cache: 'file:///cache' },
}));

const series = {
  id: 'series-1', title: 'Quiet Days', totalDays: 1, currentDay: 1, createdAt: '2026-07-21T00:00:00.000Z', generationMode: 'batch',
  userContext: { name: 'Reader', aboutMe: '', currentSituation: '', emotionalState: '' },
  days: [{ dayNumber: 1, title: 'Day One', scriptureReference: 'Matthew 11:28', scriptureText: 'Come to me.', bodyText: 'Rest is received.', quotableLine: 'Rest.', isRead: true }],
} as Devotional;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(Print.printToFileAsync).mockResolvedValue({ uri: 'file:///cache/1234.pdf', numberOfPages: 4 });
});

it('shares the book only once the file has its name', async () => {
  let named!: () => void;
  mockMove.mockReturnValue(new Promise<void>((done) => { named = done; }));
  const exported = exportDevotionalToPDF(series);
  await new Promise((later) => setTimeout(later, 0));
  expect(mockMove).toHaveBeenCalled();
  expect(Sharing.shareAsync).not.toHaveBeenCalled();
  named();
  await expect(exported).resolves.toBe(true);
  expect(Sharing.shareAsync).toHaveBeenCalledWith('file:///cache/Quiet Days.pdf', expect.anything());
});

it('shares the file under its first name when it cannot be renamed', async () => {
  mockMove.mockRejectedValue(new Error('no room'));
  await expect(exportDevotionalToPDF(series)).resolves.toBe(true);
  expect(Sharing.shareAsync).toHaveBeenCalledWith('file:///cache/1234.pdf', expect.anything());
});
