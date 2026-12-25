import { Directory, File, Paths } from 'expo-file-system';
import { mmkvStorage } from '@/lib/mmkv-storage';

/**
 * Test builds once had spoken check-ins. What one of them left on a phone, an
 * unsent recording, still goes when the reader erases everything.
 */
export const VOICE_CHECK_IN_DRAFT_KEY = '@unfold_voice_check_in_draft_v1';
export const VOICE_CHECK_IN_PENDING_DELETIONS_KEY = '@unfold_voice_check_in_pending_deletions_v1';
const DRAFT_DIRECTORY = 'voice-check-ins';

function readStored(key: string): unknown {
  try {
    const raw = mmkvStorage.getItem(key) as string | null;
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearVoiceCheckInLocalData(): void {
  const draft = readStored(VOICE_CHECK_IN_DRAFT_KEY) as { audioUri?: unknown } | null;
  const pending = readStored(VOICE_CHECK_IN_PENDING_DELETIONS_KEY);
  const uris = [...(Array.isArray(pending) ? pending : []), draft?.audioUri]
    .filter((uri): uri is string => typeof uri === 'string');
  const left: string[] = [];
  for (const uri of uris) {
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      left.push(uri);
    }
  }
  mmkvStorage.removeItem(VOICE_CHECK_IN_DRAFT_KEY);
  // What could not be deleted is remembered, so erasing again tries it once more.
  if (left.length > 0) mmkvStorage.setItem(VOICE_CHECK_IN_PENDING_DELETIONS_KEY, JSON.stringify(left));
  else mmkvStorage.removeItem(VOICE_CHECK_IN_PENDING_DELETIONS_KEY);
  try {
    const directory = new Directory(Paths.document, DRAFT_DIRECTORY);
    if (directory.exists) directory.delete();
  } catch {
    // The known recordings are remembered above.
  }
}
