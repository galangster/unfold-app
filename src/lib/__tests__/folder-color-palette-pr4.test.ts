import * as fs from 'fs';
import * as path from 'path';

import { ACCENT_THEMES } from '@/constants/colors';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, rel), 'utf-8');
const createFolderSheetSource = read('../../components/notebook/CreateFolderSheet.tsx');

describe('folder color palette (de-slop PR4 #25)', () => {
  it('derives folder swatches from the brand ACCENT_THEMES, not hardcoded candy hexes', () => {
    expect(createFolderSheetSource).toContain("import { ACCENT_THEMES } from '@/lib/store'");
    expect(createFolderSheetSource).toContain(
      'const FOLDER_COLORS = ACCENT_THEMES.map((theme) => ({ value: theme.dark, name: theme.name }));',
    );
  });

  it('no longer hardcodes the off-palette candy hex array', () => {
    expect(createFolderSheetSource).not.toContain("'#5B9BD5', // Ocean blue");
    expect(createFolderSheetSource).not.toMatch(/const FOLDER_COLORS = \[/);
  });

  it('the brand palette it reuses covers the full seven-accent set', () => {
    expect(ACCENT_THEMES.map((theme) => theme.id)).toEqual([
      'gold', 'ocean', 'rose', 'forest', 'lavender', 'ember', 'slate',
    ]);
  });
});
