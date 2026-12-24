import { Linter } from 'eslint';

import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Type } from '@/constants/typography';

const RULE = 'unfold/type-presets';
const rule = jest.requireActual('../../../eslint-rules/type-presets');
const config = [
  {
    files: ['**/*.js'],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { unfold: { rules: { 'type-presets': rule } } },
    rules: { [RULE]: 'error' },
  },
] as Linter.Config[];
const FONTS = "import { FontFamily, FontSize, Leading } from '@/constants/fonts';\n";
const verify = (code: string) => new Linter().verify(FONTS + code, config, 'example.js').filter((m) => m.messageId !== 'unused' && m.messageId !== 'missing');
const fix = (code: string) => new Linter().verifyAndFix(code, config, 'example.js');

describe('unfold/type-presets', () => {
  it.each([
    ['a face and a size', 'export const s = { fontFamily: FontFamily.ui, fontSize: FontSize.sm };'],
    ['a face, a size and a line height', 'export const s = { fontFamily: FontFamily.ui, fontSize: FontSize.sm, lineHeight: Leading[20] };'],
    ['a size with no face', "export const s = { fontSize: FontSize['2xl'] };"],
    ['a size picked as it runs', 'export const s = (on) => ({ fontFamily: FontFamily.ui, fontSize: on ? FontSize.sm : FontSize.md });'],
    ['a line height with no size', 'export const s = { lineHeight: Leading[20] };'],
    ['a line height the size does not have', 'export const s = { fontFamily: FontFamily.ui, fontSize: FontSize.sm, lineHeight: Leading[40] };'],
    ['a face chosen at run time', 'export const s = (on) => ({ fontFamily: on ? FontFamily.uiSemiBold : FontFamily.ui, fontSize: FontSize.sm });'],
  ])('rejects %s', (_name, code) => {
    expect(verify(code).map((m) => m.ruleId)).toEqual([RULE]);
  });

  it('rejects them under another name for the table', () => {
    const code = "import { FontFamily, FontSize as TypeSize } from '@/constants/fonts';\nexport const s = { fontFamily: FontFamily.ui, fontSize: TypeSize.sm };";
    expect(new Linter().verify(code, config, 'example.js')).toHaveLength(1);
  });

  it.each([
    ['a preset', 'export const s = { ...Type.line.text.sm, color: ink };'],
    ['a preset with a heavier face', 'export const s = { ...Type.line.text.sm, fontFamily: FontFamily.uiMedium };'],
    ['a face on its own, inside other text', 'export const s = { fontFamily: FontFamily.uiSemiBold };'],
    ['a size that follows the reader', 'export const s = { fontSize: body, lineHeight: body * 1.6 };'],
  ])('allows %s', (_name, code) => {
    expect(verify(code)).toEqual([]);
  });

  it('rewrites a style to the preset with the same values, and tidies the imports', () => {
    const { output, messages } = fix(`${FONTS}export const s = {
  fontFamily: FontFamily.uiMedium,
  // Keeps its note.
  color: ink,
  fontSize: FontSize['2xl'],
  lineHeight: Leading[32],
  marginTop: 4,
};
export const t = { fontFamily: FontFamily.ui, fontSize: FontSize.sm };
`);
    expect(messages).toEqual([]);
    expect(output).toBe(`import { Type } from '@/constants/typography';
export const s = {
  ...Type.block.medium['2xl'],
  // Keeps its note.
  color: ink,
  marginTop: 4,
};
export const t = { ...Type.line.text.sm };
`);
    expect(Type.block.medium['2xl']).toEqual({ fontFamily: FontFamily.uiMedium, fontSize: FontSize['2xl'], lineHeight: Leading[32] });
  });

  it('keeps a face chosen at run time beside the preset', () => {
    const { output } = fix(`${FONTS}export const s = { fontFamily: on ? FontFamily.uiSemiBold : FontFamily.ui, fontSize: FontSize.sm };`);
    expect(output).toContain('{ ...Type.line.text.sm, fontFamily: on ? FontFamily.uiSemiBold : FontFamily.ui }');
  });

  it.each([
    ['at the end of the line', 'fontFamily: FontFamily.ui, // Inter\n  fontSize: FontSize.sm, color: ink,'],
    ['on the line above', 'fontFamily: FontFamily.ui,\n  // Small.\n  fontSize: FontSize.sm, color: ink,'],
    ['at the end', 'fontFamily: FontFamily.ui, fontSize: FontSize.sm // Small.\n'],
  ])('leaves a style with a comment %s to a person, so no line is swallowed', (_name, body) => {
    const code = `${FONTS}export const s = { ${body} };`;
    expect(fix(code).output).toContain(body);
  });

  it('leaves a style alone when a spread after it could win', () => {
    expect(verify('export const s = { fontFamily: FontFamily.ui, fontSize: FontSize.sm, ...rest };')[0].fix).toBeUndefined();
  });
});
