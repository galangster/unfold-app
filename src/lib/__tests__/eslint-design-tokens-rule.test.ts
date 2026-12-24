import { Linter } from 'eslint';

const RULE = 'unfold/design-tokens';
const rule = jest.requireActual('../../../eslint-rules/design-tokens');

function reports(code: string, options: object[] = []) {
  return new Linter()
    .verify(code, [
      {
        files: ['**/*.js'],
        languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
        plugins: { unfold: { rules: { 'design-tokens': rule } } },
        rules: { [RULE]: ['error', ...options] as never },
      },
    ], 'example.js')
    .map((message) => (message.fatal ? `FATAL ${message.message}` : message.ruleId));
}

describe('unfold/design-tokens', () => {
  it.each([
    ['a hex color', "export const s = { color: '#C8A55C' };"],
    ['an rgba color', "export const s = { backgroundColor: 'rgba(0, 0, 0, 0.5)' };"],
    ['a color inside alpha()', "export const s = { borderColor: alpha('#fff', Tint.line) };"],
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
    ['an entrance length', 'export const s = FadeIn.duration(400).easing(Ease.out);'],
    ['an animation curve', 'export const s = Easing.bezier(0.2, 0, 0, 1);'],
    ['a nested curve, once', 'export const s = Easing.out(Easing.back(2));'],
    ['an icon color', 'export const s = <Icon color="#ffffff" />;'],
    ['a color under any other key', "export const s = { bg: '#0A1628' };"],
    ['a color in a gradient', "export const s = ['#0A1628'];"],
    ['a color passed to a function', "export const s = Skia.Color('rgba(0, 0, 0, 0.4)');"],
    ['a color in CSS text', 'export const s = `box-shadow: 0 0 2px rgba(0,0,0,0.3);`;'],
    ['a font size in CSS text', 'export const s = `font-size: 14px; color: ${ink};`;'],
    ['a step added to a token', 'export const s = { paddingTop: insets.top + 4 };'],
    ['a style passed as a prop', 'export const s = <Bar marginBottom={12} />;'],
    ['a tint', 'export const s = { borderColor: alpha(colors.accent, 0.12) };'],
    ['one side of a tint', 'export const s = (dark) => alpha(colors.accent, dark ? 0.2 : Tint.soft);'],
    ['a line thickness', 'export const s = { borderBottomWidth: 1 };'],
    ['a touch area', 'export const s = { minHeight: 44 };'],
    ['an icon weight', 'export const s = <Gift weight="bold" />;'],
    ['a vibration', "import * as Haptics from 'expo-haptics';"],
    ['an icon size', 'export const s = <CaretIcon size={18} />;'],
    ['the size of an icon named otherwise', "import { Gift } from '@/components/icons'; export const s = <Gift size={18} />;"],
    ['a press fade', 'export const s = <Row activeOpacity={0.7} />;'],
    ['an entrance delay', 'export const s = FadeIn.delay(300);'],
    ['a delay before a move', 'export const s = withDelay(400, move);'],
    ['a delay per list item', 'export const s = FadeIn.delay(index * 40);'],
    ['a move with no length', 'export const s = withTiming(1);'],
    ['an entrance with no length', 'export const s = <Row entering={FadeIn} />;'],
    ['a move with no curve', 'export const s = withTiming(1, { duration: Duration.fast });'],
    ['an entrance with no curve', 'export const s = FadeIn.duration(Duration.fast);'],
    ['a number behind a name', 'const PAD = 13; export const s = { padding: PAD };'],
    ['a color with its own opacity', "export const s = ['#00000030'];"],
    ['a shadow offset', 'export const s = { shadowOffset: { width: 0, height: 4 } };'],
    ['a spring of its own', 'export const s = { damping: 12 };'],
    ['a font weight', "export const s = { fontWeight: '600' };"],
    ['a shadow that dark mode would lose', 'export const s = [styles.card, Shadow.md];'],
    ['a dimmed control', 'export const s = { opacity: disabled ? 0.65 : 1 };'],
    ['a faded row under any name', 'export const s = { opacity: ready ? 1 : 0.45 };'],
    ['a number inside Math.max', 'export const s = { paddingBottom: Math.max(insets.bottom, 20) };'],
    ['a layout change timed by hand', 'LayoutAnimation.configureNext(LayoutAnimation.Presets.spring);'],
    ['spacing in CSS text', 'export const s = `padding: 0 12px; color: ${ink};`;'],
    ['a corner in CSS text', 'export const s = `border-radius: 12px;`;'],
    ['a time in CSS text', 'export const s = `transition: opacity 160ms;`;'],
    ['a short color in CSS text', 'export const s = `color: #fff;`;'],
    ['a named color in CSS text', 'export const s = `border-top: 1px solid black;`;'],
    ['a color by name', "export const s = { color: 'tomato' };"],
    ['a web shadow', "export const s = { boxShadow: '0 2px 8px black' };"],
    ['a dimmed control, written short', 'export const s = { opacity: disabled && 0.3 };'],
    ['a dimmed control in a stylesheet', 'export const s = { buttonDisabled: { opacity: 0.3 } };'],
    ['a spring with no settings', 'export const s = withSpring(1);'],
    ['a delay per list item, as a prop', 'export const s = <Row delay={i * 400} />;'],
    ['a line height in CSS text', 'export const s = `line-height: 24px;`;'],
    ['a number kept in a table', 'const SIZES = { pad: 13 }; export const s = { padding: SIZES.pad };'],
    ['a step worked out from a token', "const PAD = Spacing['2'] + 5; export const s = { padding: PAD };"],
    ['a number that can change', 'let gap = 13; export const s = { gap };'],
    ['a token times a number', "export const s = { padding: Spacing['2'] * 1.3 };"],
    ['a sum written out', 'export const s = { borderRadius: 26 / 2 };'],
    ['pixels in quotes', "export const s = { padding: '13px' };"],
    ['a color name in backticks', 'export const s = { color: `tomato` };'],
    ['an hsl color in backticks', 'export const s = { color: `hsl(20, 50%, 50%)` };'],
    ['a color name in a gradient', "export const s = <Gradient colors={['tomato', colors.text]} />;"],
    ['a named background', "export const s = { background: 'tomato' };"],
    ['a press with no strength', 'export const s = <TouchableOpacity onPress={go} />;'],
    ['a place in the stack', 'export const s = { zIndex: 10 };'],
    ['a limit on text size behind a name', 'const MOST = 1.35; export const s = <Words maxFontSizeMultiplier={MOST} />;'],
    ['a limit on text size', 'export const s = <Words maxFontSizeMultiplier={1.4} />;'],
    ['a widest width', 'export const s = { maxWidth: 400 };'],
    ['a tap reach', 'export const s = <Row hitSlop={12} />;'],
    ['one side of a tap reach', 'export const s = <Row hitSlop={{ top: 12, left: 0 }} />;'],
    ['a hairline', 'export const s = { height: 1, flex: 1 };'],
    ['a fixed opacity', 'export const s = { opacity: 0.4 };'],
    ['className', 'export const s = <View className="p-4" />;'],
  ])('rejects %s', (_name, code) => {
    expect(reports(code)).toEqual([RULE]);
  });

  it('accepts tokens, zero and transparent', () => {
    expect(
      reports(`export const s = {
        color: colors.text, backgroundColor: 'transparent', borderColor: alpha(colors.accent, Tint.line), shadowColor: alpha(colors.accent, 0),
        fontSize: FontSize.base, padding: 0, marginTop: insets.top + Spacing[2], borderRadius: Radius.md,
        duration: Duration.fast, easing: Ease.out, spin: Easing.linear, half: { fontSize: size * 0.5 }, dim: { opacity: disabled ? DISABLED_OPACITY : 1 }, width: 200, height: Size.touch, borderWidth: Stroke.line, borderTopWidth: 0,
      };
      export const t = [withDelay(beat(2), move), withDelay(16, move), FadeIn.delay(i * Delay.sm)];
      export const u = <><CaretIcon size={IconSize.md} weight={IconWeight.base} /><Avatar size={64} /><Row activeOpacity={PressOpacity.default} /></>;
      export const css = \`color: \${ink}; font-size: \${FontSize.sm}px; margin: \${Spacing[1]}px; transition: opacity \${Duration.fast}ms;\`;`),
    ).toEqual([]);
  });

  it('accepts named layers, widths and reach, a share of a drawing, and a box only VoiceOver finds', () => {
    expect(
      reports(`export const s = [
        { zIndex: Layer.bar, maxWidth: Measure.page, height: Stroke.line, opacity: Veil.muted },
        { x: 0, y: 0, width: 1, height: 0.5 }, { width: 1, height: 1, opacity: 0 }, { maxWidth: '80%', zIndex: 0 },
      ];
      export const t = <Row hitSlop={Reach.base} maxFontSizeMultiplier={0} />;`),
    ).toEqual([]);
  });

  it('leaves out the checks a file has not met yet, and only those', () => {
    const code = 'export const s = { zIndex: 10, padding: 13 };';
    expect(reports(code)).toEqual([RULE, RULE]);
    expect(reports(code, [{ skip: ['layer'] }])).toEqual([RULE]);
  });

  it('pins the exempt files', () => {
    const config = jest.requireActual('../../../eslint.config.js') as { ignores?: string[]; rules?: Record<string, unknown> }[];
    const entry = config.find((item) => item.rules?.[RULE]);
    expect(entry?.ignores).toMatchSnapshot();
  });
});
