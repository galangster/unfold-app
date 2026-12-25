import { VOICE_CHECK_IN_DRAFT_KEY, VOICE_CHECK_IN_PENDING_DELETIONS_KEY, clearVoiceCheckInLocalData } from '@/lib/voice-check-ins';

const mockValues = new Map<string, string>();
const mockDeleted: string[] = [];
let mockStuck = '';

jest.mock('@/lib/mmkv-storage', () => ({
  mmkvStorage: {
    getItem: (key: string) => mockValues.get(key) ?? null,
    setItem: (key: string, value: string) => mockValues.set(key, value),
    removeItem: (key: string) => mockValues.delete(key),
  },
}));
jest.mock('expo-file-system', () => ({
  File: class {
    exists = true;
    uri: string;
    constructor(uri: string) { this.uri = uri; }
    delete() {
      if (this.uri === mockStuck) throw new Error('in use');
      mockDeleted.push(this.uri);
    }
  },
  Directory: class { exists = true; delete() { mockDeleted.push('directory'); } },
  Paths: { document: 'file:///documents' },
}));

beforeEach(() => {
  mockValues.clear();
  mockDeleted.length = 0;
  mockStuck = '';
  mockValues.set(VOICE_CHECK_IN_DRAFT_KEY, JSON.stringify({ version: 1, audioUri: 'file:///documents/draft.m4a' }));
  mockValues.set(VOICE_CHECK_IN_PENDING_DELETIONS_KEY, JSON.stringify(['file:///documents/old.m4a']));
});

it('deletes every recording an earlier test build left', () => {
  clearVoiceCheckInLocalData();
  expect(mockDeleted).toEqual(['file:///documents/old.m4a', 'file:///documents/draft.m4a', 'directory']);
  expect(mockValues.size).toBe(0);
});

it('remembers a recording it could not delete, and tries it again', () => {
  mockStuck = 'file:///documents/draft.m4a';
  clearVoiceCheckInLocalData();
  expect(mockValues.get(VOICE_CHECK_IN_PENDING_DELETIONS_KEY)).toBe('["file:///documents/draft.m4a"]');
  mockStuck = '';
  clearVoiceCheckInLocalData();
  expect(mockDeleted).toContain('file:///documents/draft.m4a');
  expect(mockValues.size).toBe(0);
});

it('is not stopped by something unreadable', () => {
  mockValues.set(VOICE_CHECK_IN_DRAFT_KEY, '{');
  expect(clearVoiceCheckInLocalData).not.toThrow();
});
