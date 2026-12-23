import { Linter } from 'eslint';

const RULE = 'unfold/design-tokens';
const rule = jest.requireActual('../../../eslint-rules/design-tokens');

function reports(code: string) {
  return new Linter()
    .verify(code, [
      {
        files: ['**/*.js'],
        languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
        plugins: { unfold: { rules: { 'design-tokens': rule } } },
        rules: { [RULE]: 'error' },
      },
    ], 'example.js')
    .map((message) => (message.fatal ? `FATAL ${message.message}` : message.ruleId));
}

describe('unfold/design-tokens', () => {
  it.each([
    ['a hex color', "export const s = { color: '#C8A55C' };"],
    ['an rgba color', "export const s = { backgroundColor: 'rgba(0, 0, 0, 0.5)' };"],
    ['a color inside alpha()', "export const s = { borderColor: alpha('#fff', 0.2) };"],
    ['one side of a ternary', "export const s = (on) => ({ color: on ? theme.text : '#888' });"],
    ['a font size', 'export const s = { fontSize: 15 };'],
    ['a font name', "export const s = { fontFamily: 'Inter-Medium' };"],
    ['a line height', 'export const s = { lineHeight: 22 };'],
    ['letter spacing', 'export const s = { letterSpacing: 0.3 };'],
    ['negative spacing', 'export const s = { marginTop: -8 };'],
    ['a gap', 'export const s = { gap: 6 };'],
    ['a corner radius', 'export const s = { borderTopLeftRadius: 24 };'],
    ['a shadow', 'export const s = { shadowOpacity: 0.12 };'],
    ['an animation length', 'export const s = { duration: 300 };'],
    ['an entrance length', 'export const s = FadeIn.duration(400);'],
    ['an animation curve', 'export const s = Easing.bezier(0.2, 0, 0, 1);'],
    ['a nested curve, once', 'export const s = Easing.out(Easing.back(2));'],
    ['an icon color', 'export const s = <Icon color="#ffffff" />;'],
    ['className', 'export const s = <View className="p-4" />;'],
  ])('rejects %s', (_name, code) => {
    expect(reports(code)).toEqual([RULE]);
  });

  it('accepts tokens, zero and transparent', () => {
    expect(
      reports(`export const s = {
        color: colors.text, backgroundColor: 'transparent', borderColor: alpha(colors.accent, 0.2),
        fontSize: FontSize.base, padding: 0, marginTop: insets.top + Spacing[2], borderRadius: Radius.md,
        duration: Duration.fast, easing: Ease.out, spin: Easing.linear, width: 44, height: 44, borderWidth: 1,
      };`),
    ).toEqual([]);
  });

  it('pins the exempt files', () => {
    const config = jest.requireActual('../../../eslint.config.js') as { ignores?: string[]; rules?: Record<string, unknown> }[];
    const entry = config.find((item) => item.rules?.[RULE]);
    expect(entry?.ignores).toMatchSnapshot();
  });
});
