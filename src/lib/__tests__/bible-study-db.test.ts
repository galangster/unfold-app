const mockCalls: string[] = [];
let mockIsBroken = false;

jest.mock('../../../assets/bible/bible-study-v2.db', () => 1);
jest.mock('expo-sqlite', () => ({
  deleteDatabaseAsync: jest.fn(async () => { mockCalls.push('delete'); mockIsBroken = false; }),
  importDatabaseFromAssetAsync: jest.fn(async () => { mockCalls.push('copy'); }),
  openDatabaseAsync: jest.fn(async () => ({
    getFirstAsync: jest.fn(async () => { if (mockIsBroken) throw new Error('malformed'); return { id: 1 }; }),
    getAllAsync: jest.fn(async () => []),
    closeAsync: jest.fn(async () => { mockCalls.push('close'); }),
  })),
}));

import { getVerseStudy } from '@/lib/bible-study-db';

it('takes a broken copy away before it makes a new one, and opens it once', async () => {
  mockIsBroken = true;
  await expect(getVerseStudy([43003016])).resolves.toEqual([{ id: 43003016, passages: [], notes: [] }]);
  await getVerseStudy([43003017]);
  expect(mockCalls).toEqual(['copy', 'close', 'delete', 'copy']);
});
