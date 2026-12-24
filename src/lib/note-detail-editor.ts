import type { NoteCategory, ScriptureRef } from './store';
import { Page } from '@/constants/spacing';
import { hasMeaningfulNoteContent, hasVisibleHtmlContent } from './note-html';

export { hasMeaningfulNoteContent };

export type NativeListType = 'bullet' | 'ordered' | 'checklist' | null;
export type RequestedNativeListType = Exclude<NativeListType, null>;

export type NotePersistenceInput = {
  title: string;
  html: string;
  category: NoteCategory;
  scriptureRefs: ScriptureRef[];
  devotionalId?: string;
  dayNumber?: string;
  bookId?: string;
  chapter?: string;
  folderId?: string;
};

export function buildNotePersistencePayload({
  title,
  html,
  category,
  scriptureRefs,
  devotionalId,
  dayNumber,
  bookId,
  chapter,
  folderId,
}: NotePersistenceInput) {
  return {
    title,
    content: html,
    category,
    tags: [],
    isFavorite: false,
    scriptureRefs,
    devotionalId,
    dayNumber: dayNumber ? Number(dayNumber) : undefined,
    bibleBookId: bookId ? Number(bookId) : undefined,
    bibleChapter: chapter ? Number(chapter) : undefined,
    folderId,
  };
}

export type PersistNoteSnapshotOptions = {
  noteId?: string;
  input: NotePersistenceInput;
  allowEmpty?: boolean;
  addNote: (note: ReturnType<typeof buildNotePersistencePayload>) => string;
  updateNote: (
    noteId: string,
    updates: Pick<ReturnType<typeof buildNotePersistencePayload>, 'title' | 'content' | 'category' | 'scriptureRefs'>,
  ) => void;
};

export function persistNoteSnapshot({
  noteId,
  input,
  allowEmpty = false,
  addNote,
  updateNote,
}: PersistNoteSnapshotOptions): string | undefined {
  const html = allowEmpty ? (input.html || '<p></p>') : input.html;

  if (!allowEmpty && !hasMeaningfulNoteContent({ title: input.title, html })) {
    return undefined;
  }

  const payload = buildNotePersistencePayload({
    ...input,
    html,
  });

  if (noteId) {
    updateNote(noteId, {
      title: payload.title,
      content: payload.content,
      category: payload.category,
      scriptureRefs: payload.scriptureRefs,
    });
    return noteId;
  }

  return addNote(payload);
}

export function getNativeListCommand(
  activeListType: NativeListType,
  requestedType: RequestedNativeListType,
): { kind: 'clear-list' } | { kind: 'set-list'; value: RequestedNativeListType } {
  if (activeListType === requestedType) {
    return { kind: 'clear-list' };
  }

  return { kind: 'set-list', value: requestedType };
}

export function getNativeBlockTypeCommand(
  activeBlockType: string,
  requestedType: 'h1' | 'h2' | 'h3',
): 'p' | 'h1' | 'h2' | 'h3' {
  return activeBlockType === requestedType ? 'p' : requestedType;
}

export function normalizeNativeInitialHtml(html: string): string {
  if (!hasVisibleHtmlContent(html)) {
    return '';
  }

  return html;
}

/** `&`, `<`, `>` are the three that can change the parsed structure. */
function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function inlineMarkdownToHtml(text: string): string {
  // Escape FIRST: a legacy plain-text note is not markup. Without this a note
  // containing "a < b" or a pasted tag was injected into the editor as HTML —
  // silently swallowing the text (and, with a <script>, worse).
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
}

function taskItem(text: string, checked: boolean): string {
  const checkbox = checked ? '<input type="checkbox" checked />' : '<input type="checkbox" />';
  return `<li data-type="taskItem" data-checked="${checked}"><label>${checkbox}</label><div>${inlineMarkdownToHtml(text)}</div></li>`;
}

/**
 * Convert a legacy plain-text/markdown note to the minimal HTML the editors
 * expect. Consecutive list lines become ONE list — every line used to open its
 * own <ul>, so a five-item shopping list arrived as five one-item lists.
 */
export function legacyMarkdownToHtml(content: string): string {
  const out: string[] = [];
  let openList: 'bullet' | 'task' | null = null;

  const closeList = () => {
    if (openList) out.push('</ul>');
    openList = null;
  };
  const openListOfType = (type: 'bullet' | 'task') => {
    if (openList === type) return;
    closeList();
    out.push(type === 'task' ? '<ul data-type="taskList">' : '<ul>');
    openList = type;
  };

  for (const line of content.split('\n')) {
    const trimmed = line.trimStart();
    const checked = trimmed.startsWith('[x] ');
    if (checked || trimmed.startsWith('[ ] ')) {
      openListOfType('task');
      out.push(taskItem(trimmed.slice(4), checked));
      continue;
    }
    if (trimmed.startsWith('- ')) {
      openListOfType('bullet');
      out.push(`<li>${inlineMarkdownToHtml(trimmed.slice(2))}</li>`);
      continue;
    }
    closeList();
    out.push(trimmed === '' ? '<p></p>' : `<p>${inlineMarkdownToHtml(trimmed)}</p>`);
  }
  closeList();

  return out.join('') || '<p></p>';
}

export type ExternalNoteReload = { title?: string; html?: string };

/**
 * What to reload into the editor when the store's copy of the open note
 * changed underneath it (a push conflict resolved to the server's row, or a
 * pull). Nothing while a local edit is pending — the autosave is about to
 * overwrite the store anyway — and nothing the editor already shows (our own
 * save moves updatedAt too). Visually-empty HTML is empty on both sides.
 */
export function resolveExternalNoteReload({
  storeTitle,
  storeHtml,
  editorTitle,
  editorHtml,
  hasPendingEdit,
}: {
  storeTitle: string;
  storeHtml: string;
  editorTitle: string;
  editorHtml: string;
  hasPendingEdit: boolean;
}): ExternalNoteReload | null {
  if (hasPendingEdit) return null;
  const reload: ExternalNoteReload = {};
  if (storeTitle !== editorTitle) reload.title = storeTitle;
  if (normalizeNativeInitialHtml(storeHtml) !== normalizeNativeInitialHtml(editorHtml)) {
    reload.html = storeHtml;
  }
  return reload.title === undefined && reload.html === undefined ? null : reload;
}

export function getTitleDividerPresentation({
  isKeyboardUp,
  accentColor,
  borderColor,
}: {
  isKeyboardUp: boolean;
  accentColor: string;
  borderColor: string;
}): { backgroundColor: string; height?: number; marginHorizontal?: number } {
  if (!isKeyboardUp) {
    return { backgroundColor: accentColor };
  }

  const visibleAccent = accentColor || borderColor;
  return {
    backgroundColor: visibleAccent,
    height: 2,
    marginHorizontal: Page.gutter,
  };
}
