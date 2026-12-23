import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (file: string) => readFileSync(join(__dirname, '../../components', file), 'utf8');
const sheet = read('ui/Sheet.tsx');
const motion = read('ui/useSheetMotion.ts');

describe('Sheet honors reduced motion', () => {
  it('reads the live reduce-motion preference', () => {
    expect(sheet).toContain("import { useAccessibleAnimation } from '@/hooks/useAccessibility'");
    expect(sheet).toContain('const { reducedMotion } = useAccessibleAnimation()');
    expect(sheet).toContain('useSheetMotion({ visible, reducedMotion })');
  });

  it('snaps the panel and scrim instead of timing when reduced motion is on', () => {
    // The scrim has no timing of its own: it reads the panel's position, so it snaps with it.
    expect(sheet).toContain('<SheetScrim motion={sheetMotion} />');
    expect(motion).toContain('opacity: 1 - Math.min(1, Math.max(0, translateY.value / SHEET_OFFSCREEN))');
    expect(motion).toContain('if (reducedMotion || enterFrom === 0)');
    expect(motion).toContain('translateY.value = SHEET_OFFSCREEN;\n        after();');
    expect(motion).toContain('reducedMotion ? 0 : withSpring(0, { ...SHEET_RETURN');
  });

  it.each(['notebook/CreateFolderSheet.tsx', 'notebook/MoveFolderSheet.tsx', 'notebook/ScriptureSearchSheet.tsx'])(
    '%s moves through the shared sheet motion',
    (file) => {
      expect(read(file)).toContain('useSheetMotion({ visible, reducedMotion })');
      expect(read(file)).toContain('<SheetScrim motion={sheetMotion} />');
      expect(read(file)).not.toContain('Gesture.Pan()\n        .onUpdate((e) => {\n          if (e.translationY > 0)');
    },
  );
});
