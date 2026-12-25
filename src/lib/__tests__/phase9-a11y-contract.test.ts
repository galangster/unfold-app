import { readFileSync } from 'fs';
import { join } from 'path';

function readSource(relativePath: string): string {
  return readFileSync(join(process.cwd(), relativePath), 'utf8');
}

function extractBlock(source: string, startNeedle: string, endNeedle: string): string {
  const start = source.indexOf(startNeedle);
  expect(start).toBeGreaterThanOrEqual(0);
  const end = source.indexOf(endNeedle, start + startNeedle.length);
  expect(end).toBeGreaterThan(start);
  return source.slice(start, end);
}

describe('Phase 9 accessibility source contracts', () => {
  it('keeps the closed CompanionDrawer out of touch and accessibility traversal', () => {
    const source = readSource('src/components/companion/CompanionDrawer.tsx');
    const drawerPanel = extractBlock(source, 'testID="companion-history-page"', '</Animated.View>');

    expect(drawerPanel).toContain("pointerEvents={isOpen ? 'auto' : 'none'}");
    expect(drawerPanel).toContain('accessibilityElementsHidden={!isOpen}');
    expect(drawerPanel).toContain("importantForAccessibility={isOpen ? 'yes' : 'no-hide-descendants'}");
  });

  it('keeps Companion action controls accessible and non-system', () => {
    const source = readSource('src/components/companion/CompanionDrawer.tsx');
    const actionPanel = extractBlock(source, 'function ConversationActionPanel', '// ── CompanionDrawer');

    expect(source).toContain('accessibilityLabel={`Chat options for ${title}`}');
    expect(source).toContain('onLongPress={handleLongPress}');
    expect(actionPanel).toContain('accessibilityRole="button"');
    expect(actionPanel).toContain('disabled={!canSaveRename}');
    expect(actionPanel).toContain('accessibilityLabel="Confirm delete chat"');
    expect(source).not.toContain('ActionSheetIOS');
    expect(source).not.toContain('Alert.prompt');
    expect(source).toContain('Search');
    expect(source).toContain('No matches');
    expect(source).toContain('backLabel="Close history"');
    expect(source).toContain('accessibilityLabel="Close options"');
    expect(source).toContain('accessibilityRole="header"');
    expect(source).toContain('Chats');
    expect(source).toContain('New chat');
    expect(source).toContain('numberOfLines={2}');
    expect(source).toContain('clearLabel="Clear search"');
    expect(source).toContain('width: Size.touch');
    expect(source).toContain('height: Size.touch');
    expect(source).toContain('accessibilityElementsHidden={activeActionConversation != null}');
    expect(source).toContain("importantForAccessibility={activeActionConversation ? 'no-hide-descendants' : 'auto'}");
    expect(readSource('src/components/companion/ChatThreadList.tsx')).toContain('keyboardShouldPersistTaps="handled"');
    expect(actionPanel).toContain('<Sheet visible onClose={onClose}');
    expect(source).toContain('Keyboard.dismiss');
    expect(source).toContain('handleDrawerNewChat');
    expect(source).not.toContain('onClose();\n            onNewChat();');
    expect(actionPanel).not.toContain('KeyboardAvoidingView');
  });

  it('keeps touched reader/settings controls on the shared 44pt accessible-control contract', () => {
    const appearanceSource = readSource('src/components/reader/ReaderAppearanceControls.tsx');
    const stepperSource = readSource('src/components/reader/TextSizeStepper.tsx');
    const libraryRowSource = readSource('src/components/reader/ReaderLibraryRow.tsx');
    const bibleSheetSource = readSource('src/components/bible/ReadingSettingsSheet.tsx');

    const fontTilesSource = readSource('src/components/appearance/FontTiles.tsx');
    const accentRowSource = readSource('src/components/appearance/AccentRow.tsx');
    const segmentSource = readSource('src/components/ui/SegmentButton.tsx');

    expect(segmentSource).toContain('minHeight: Size.touch');
    expect(stepperSource).toContain('width: Size.touch');
    expect(stepperSource).toContain('height: Size.touch');
    expect(appearanceSource).toContain('accessibilityRole="button"');
    expect(segmentSource).toContain('accessibilityState={{ selected }}');
    expect(fontTilesSource).toContain('accessibilityState={{ selected: chosen }}');
    expect(accentRowSource).toContain('height: Size.touch');
    expect(appearanceSource).toContain('accessibilityState={{ disabled: false }}');
    expect(appearanceSource).toContain('accessibilityRole="adjustable"');

    expect(libraryRowSource).toContain('minHeight: Size.touch');
    expect(libraryRowSource).toContain('accessibilityRole="button"');
    expect(libraryRowSource).toContain('accessibilityLabel={accessibilityLabel');
    expect(libraryRowSource).toContain('accessibilityState={{ disabled: false }}');

    expect(bibleSheetSource).toContain('<SegmentButton');
    expect(segmentSource).toContain('accessibilityRole="button"');
  });
});
