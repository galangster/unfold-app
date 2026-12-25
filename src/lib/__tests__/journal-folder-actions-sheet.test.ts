import * as fs from 'fs';
import * as path from 'path';

/**
 * Contract tests for the Journal hub screen's de-slop changes (PR4 Tier-2):
 *   #12 — folder long-press OS Alert replaced by the branded bottom sheet
 *   #21 — undo toast after note deletion (kept wired)
 *
 * Source-contract style (matches the repo's other journal tests in this dir):
 * we assert on the screen source so the invariants survive refactors without
 * needing a full RN render harness.
 */
const screenSrc = fs.readFileSync(
  path.join(__dirname, '../../app/(tabs)/(journal)/index.tsx'),
  'utf-8',
);

describe('#12 — folder long-press uses the branded sheet, not the OS Alert', () => {
  it('no longer imports React Native Alert', () => {
    // The destructured RN import block must not pull in Alert.
    expect(screenSrc).not.toMatch(/^\s*Alert,\s*$/m);
  });

  it('never calls the stock Alert.alert / Alert.prompt for folder actions', () => {
    expect(screenSrc).not.toContain('Alert.alert');
    expect(screenSrc).not.toContain('Alert.prompt');
  });

  it('exposes folder actions to assistive tech, not long-press alone', () => {
    const chipsSrc = fs.readFileSync(
      path.join(__dirname, '../../components/notebook/FolderChips.tsx'),
      'utf-8',
    );
    expect(chipsSrc).toContain("name: 'rename'");
    expect(chipsSrc).toContain("name: 'addSubfolder'");
    expect(chipsSrc).toContain("name: 'delete'");
    expect(chipsSrc).toContain('onAccessibilityAction');
    expect(chipsSrc).toContain('onFolderAction');
    expect(chipsSrc).toMatch(/onAction\(folder, action\)/);
  });

  it('long-press opens the branded FolderActionsSheet instead of an Alert', () => {
    expect(screenSrc).toContain('function FolderActionsSheet');
    expect(screenSrc).toContain('<FolderActionsSheet');
    // The long-press handler routes into sheet state, not an Alert.
    expect(screenSrc).toMatch(/handleFolderLongPress[\s\S]*?setFolderForActions\(folder\)/);
  });

  it('reuses the shared branded Sheet primitive (no bespoke modal)', () => {
    expect(screenSrc).toContain("import { Sheet } from '@/components/ui'");
    expect(screenSrc).toMatch(/<Sheet[\s\S]*?visible=\{visible\}/);
  });

  it('exposes rename, add-subfolder, and delete actions through the sheet', () => {
    expect(screenSrc).toContain('onRename');
    expect(screenSrc).toContain('onAddSubfolder');
    expect(screenSrc).toContain('onDelete');
    // Rename input must exist for keyboard rename parity on Android (Alert.prompt was iOS-only).
    expect(screenSrc).toContain('testID="folder-rename-input"');
  });

  it('keeps the accent caret/selection on the rename input (no blue pixels)', () => {
    expect(screenSrc).toMatch(/<Input\b[^/]*?folder-rename-input/);
    const input = fs.readFileSync(path.join(__dirname, '../../components/ui/Input.tsx'), 'utf8');
    expect(input).toContain('selectionColor={colors.accent}');
    expect(input).toContain('cursorColor={colors.accent}');
  });

  it('uses the destructive token (colors.error) for delete, never a hardcoded red', () => {
    expect(screenSrc).toMatch(/title="Delete folder"[\s\S]*?destructive/);
    const row = fs.readFileSync(path.join(__dirname, '../../components/ui/ActionRow.tsx'), 'utf-8');
    expect(row).toContain('destructive ? colors.error');
    expect(screenSrc).not.toMatch(/color:\s*['"]red['"]/);
  });

  it('opens the new-folder sheet only once this one has left, since iOS drops a sheet opened sooner', () => {
    expect(screenSrc).toContain('title="Add subfolder" onPress={choose(dismiss, onAddSubfolder)}');
    expect(screenSrc).toMatch(/function FolderActionsSheet[\s\S]*?useChoiceAfterClose\(onClose\)[\s\S]*?onClose=\{handleClosed\}/);
  });

  it('preserves the folder-delete undo wiring (delete pushes an undo action)', () => {
    expect(screenSrc).toMatch(/performFolderDelete[\s\S]*?prepareJournalFolderDelete/);
    expect(screenSrc).toMatch(/performFolderDelete[\s\S]*?plan\.undoAction/);
    expect(screenSrc).toMatch(/handleFolderDelete[\s\S]*?performFolderDelete/);
  });

  it('VoiceOver folder actions dispatch the named operation', () => {
    expect(screenSrc).toContain('onFolderAction={handleFolderAction}');
    expect(screenSrc).toMatch(/action === 'rename'[\s\S]*?setFolderActionsStartRenaming\(true\)/);
    expect(screenSrc).toMatch(/action === 'addSubfolder'[\s\S]*?handleFolderAddSubfolder\(folder\)/);
    expect(screenSrc).toMatch(/performFolderDelete\(folder\)/);
  });
});

describe('#21 — note deletion shows an undo toast (not silent)', () => {
  it('deleting a note pushes a note undo action before removing it', () => {
    expect(screenSrc).toMatch(
      /handleNoteDelete[\s\S]*?setUndoActions\(\(prev\) => \[\.\.\.prev, \{ type: 'note', note \}\]\)[\s\S]*?deleteNote\(note\.id\)/,
    );
  });

  it('renders the shared Toast with an Undo action and a finalize timer', () => {
    expect(screenSrc).toContain('<Toast');
    expect(screenSrc).toContain("action={{ label: 'Undo', onPress: handleUndoAction }}");
    // The auto-dismiss timer is what finalizes the delete if not undone.
    expect(screenSrc).toMatch(/handleNoteDelete[\s\S]*?setTimeout\([\s\S]*?setUndoActions\(\[\]\)/);
  });

  it('shows a "Note deleted" message for single note deletions', () => {
    expect(screenSrc).toContain("'Note deleted'");
  });
});
