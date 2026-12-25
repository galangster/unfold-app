import { Share } from 'react-native';
import { showDialog } from '@/lib/dialog';
import { noteShare } from './note-html';

/** Opens the share sheet with a note's words, or says that it has none. */
export async function shareNote(note: { title: string; content: string }): Promise<void> {
  const { title, message } = noteShare(note);
  if (!message) {
    showDialog('No words to share yet', 'Write something in this note first.');
    return;
  }
  try {
    await Share.share({ title, message });
  } catch {
    // The reader closed the share sheet.
  }
}
