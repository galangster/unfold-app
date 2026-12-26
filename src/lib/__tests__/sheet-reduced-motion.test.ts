import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (file: string) => readFileSync(join(__dirname, '../../components', file), 'utf8');
const sheet = read('ui/Sheet.tsx');
const frame = read('ui/SheetFrame.tsx');
const motion = read('ui/useSheetMotion.ts');

describe('Sheet honors reduced motion', () => {
  it('reads the live reduce-motion preference', () => {
    expect(sheet).toContain("import { useAccessibleAnimation } from '@/hooks/useAccessibility'");
    expect(sheet).toContain('const { reducedMotion } = useAccessibleAnimation()');
    expect(sheet).toContain('useSheetMotion({ visible, reducedMotion })');
  });

  it('snaps the panel and scrim instead of timing when reduced motion is on', () => {
    // The scrim has no timing of its own: it reads the panel's position, so it snaps with it.
    expect(sheet).toContain('motion={sheetMotion}');
    expect(frame).toContain('<SheetScrim motion={motion} />');
    expect(frame).toContain('animationType="none"');
    expect(motion).toContain('opacity: 1 - Math.min(1, Math.max(0, translateY.value / travel.value))');
    expect(motion).toContain('if (reducedMotion) {\n      translateY.value = 0;');
    expect(motion).toContain('translateY.value = travel.value;\n        after();');
    expect(motion).toContain('reducedMotion ? 0 : withSpring(0, { ...SHEET_RETURN');
  });

  it.each(['notebook/CreateFolderSheet.tsx', 'notebook/MoveFolderSheet.tsx', 'notebook/ScriptureSearchSheet.tsx'])(
    '%s moves through the shared sheet motion',
    (file) => {
      expect(read(file)).toContain('useSheetMotion({ visible, reducedMotion })');
      expect(read(file)).toMatch(/<SheetFrame\s+visible=\{visible\}\s+motion=\{sheetMotion\}/);
      expect(read(file)).not.toContain('Gesture.Pan()\n        .onUpdate((e) => {\n          if (e.translationY > 0)');
    },
  );
});
