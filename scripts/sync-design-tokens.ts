/**
 * Writes the colors of `src/constants/colors.ts` into the files that cannot
 * import them. Run `bun run sync:tokens` after changing a color.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ACCENT_THEMES, DarkColors, LightColors } from '../src/constants/colors';
import { TOKEN_COPIES } from '../src/lib/design-token-copies';

const root = join(__dirname, '..');
for (const { file, sync } of TOKEN_COPIES) {
  const path = join(root, file);
  const before = readFileSync(path, 'utf8');
  const after = sync(before, { dark: DarkColors, light: LightColors, accents: ACCENT_THEMES });
  if (after !== before) writeFileSync(path, after);
  console.log(`${after === before ? 'same   ' : 'updated'} ${file}`);
}
