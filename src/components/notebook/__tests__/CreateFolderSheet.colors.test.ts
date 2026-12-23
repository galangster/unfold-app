import fs from 'fs';
import path from 'path';
import { ACCENT_THEMES } from '@/constants/colors';

const source = fs.readFileSync(path.join(process.cwd(), 'src/components/notebook/CreateFolderSheet.tsx'), 'utf8');

it('names each folder color, so VoiceOver never reads out a hex code', () => {
  expect(source).toContain('accessibilityLabel={`${name} folder color`}');
  expect(ACCENT_THEMES.every(({ name }) => /^[A-Z][a-z]+/.test(name))).toBe(true);
});

it('gives each color a full touch target', () => {
  expect(source).toMatch(/colorTarget: \{\s*width: Spacing\[11\],\s*height: Spacing\[11\]/);
});
