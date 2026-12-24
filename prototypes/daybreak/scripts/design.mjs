// Daybreak's design check. Values come from the token files, and controls from src/parts.
// It reads the code itself, so it needs nothing but TypeScript. Run `npm run design`.
// `npm run design -- --test` proves that each rule still catches what it is for.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Where values are allowed to be typed: these files are the system. */
const TOKENS = new Set(['src/theme.ts', 'src/type.ts', 'src/space.ts', 'src/motion.ts', 'src/layout.ts', 'src/content.ts', 'src/feel.ts', 'src/music.ts', 'src/sky/shader.ts']);
/** Versions being compared are built here, before one of them becomes a part. */
const STUDIO = 'src/parts/Studio.tsx';
/** The one place each bare control may be built. Everywhere else uses the part. */
const OWNER = {
  TextInput: ['src/parts/Field.tsx', STUDIO],
  GlassView: ['src/parts/Glass.tsx'],
  Pressable: ['src/parts/Button.tsx', 'src/parts/Glass.tsx', 'src/parts/Lift.tsx', 'src/parts/Verse.tsx', 'src/parts/TextSheet.tsx', 'src/Daybreak.tsx', STUDIO],
};
const NEVER = { TouchableOpacity: 'Button', TouchableHighlight: 'Button', TouchableWithoutFeedback: 'Button', Modal: 'Under in parts/Lift', Switch: 'a part of its own', Slider: 'Size in parts/Lift' };

const SPACE = /^(padding|margin)(Top|Bottom|Left|Right|Horizontal|Vertical|Start|End)?$|^(gap|rowGap|columnGap)$/;
const RADIUS = /^border([A-Z][a-z]+)*Radius$/;
const COLOR = /#(?=[0-9a-f]*[a-f]|[0-9]{6}\b)[0-9a-f]{3,8}\b|\b(rgb|hsl)a?\(/i;
const NAMED = /^(white|black|red|gr[ae]y|blue|green|yellow|orange|pink|purple)$/i;
const TIMED = /^(duration|damping|stiffness|mass)$/;
const FRAME = 16;
/** Where a thing sits. Under a step of SPACE it is drawing, such as a glint on a button, and not layout. */
const PLACED = /^(top|left|right|bottom)$/;
/** Calls that take a time last, in seconds or milliseconds. */
const LASTS = /^(toUI|go)$/;

/** Every literal number an expression can come to, through `a ? b : c`, `a || b`, signs and sums. */
function numbers(node, out = []) {
  if (!node) return out;
  if (ts.isNumericLiteral(node)) out.push(Number(node.text));
  else if (ts.isPrefixUnaryExpression(node) || ts.isParenthesizedExpression(node)) numbers(node.operand ?? node.expression, out);
  else if (ts.isConditionalExpression(node)) { numbers(node.whenTrue, out); numbers(node.whenFalse, out); }
  else if (ts.isBinaryExpression(node)) { numbers(node.left, out); numbers(node.right, out); }
  return out;
}
const typed = (node) => numbers(node).some((n) => n !== 0);

export function check(file, text) {
  const found = [];
  if (TOKENS.has(file)) return found;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const say = (node, message) => found.push({ line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1, message });
  const nameOf = (node) => (node && (ts.isIdentifier(node) || ts.isStringLiteral(node)) ? node.text : '');

  const visit = (node) => {
    if (ts.isStringLiteralLike(node) || node.kind === ts.SyntaxKind.TemplateHead || node.kind === ts.SyntaxKind.TemplateMiddle || node.kind === ts.SyntaxKind.TemplateTail) {
      if (COLOR.test(node.text)) say(node, 'a colour or a glow typed here. Take it from theme.ts');
    }
    if (ts.isPropertyAssignment(node)) {
      const key = nameOf(node.name);
      const value = node.initializer;
      if (SPACE.test(key) && typed(value)) say(node, `${key} typed here. Take a step of SPACE from space.ts, or a measure from layout.ts`);
      if (PLACED.test(key) && numbers(value).some((n) => Math.abs(n) >= 8)) say(node, `${key} typed here. Take a measure from layout.ts, or a step of SPACE`);
      if (RADIUS.test(key) && typed(value)) say(node, `${key} typed here. Take it from RADIUS in space.ts`);
      if (/^(fontSize|lineHeight|letterSpacing)$/.test(key) && typed(value)) say(node, `${key} typed here. Use face() with a SIZE from type.ts`);
      if (key === 'fontWeight' || (key === 'fontFamily' && ts.isStringLiteralLike(value))) say(node, `${key} typed here. Every weight is a role in FACE, in type.ts`);
      if (/color$/i.test(key) && ts.isStringLiteralLike(value) && NAMED.test(value.text)) say(node, 'a colour by name. Take it from theme.ts');
      if (TIMED.test(key) && numbers(value).some((n) => n > FRAME)) say(node, `${key} typed here. Every time and spring is in motion.ts`);
    }
    if (ts.isCallExpression(node)) {
      const called = ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text : nameOf(node.expression);
      if (called === 'face') {
        if (typed(node.arguments[1])) say(node, 'a text size typed here. Take it from SIZE in type.ts');
        if (typed(node.arguments[2])) say(node, 'a line height typed here. Take it from LEADING in type.ts');
      }
      if (/^(withDelay|delay|setTimeout|setInterval|after)$/.test(called)) {
        const time = node.arguments[called.startsWith('set') ? 1 : 0];
        if (numbers(time).some((n) => n > FRAME)) say(node, 'a delay typed here. Every time is in motion.ts');
      }
      if (called === 'duration' && numbers(node.arguments[0]).some((n) => n > FRAME)) say(node, 'a duration typed here. Every time is in motion.ts');
      const last = node.arguments.at(-1);
      const lasts = LASTS.test(called) || (called === 'to' && node.expression.expression?.getText() === 'sky');
      // `time / 1000` turns our milliseconds into the sky's seconds.
      if (lasts && node.arguments.length > 1 && numbers(last).some((n) => n !== 0 && n !== 1000)) say(node, 'a time typed here. Every time is in motion.ts');
      if (called === 'bezier') say(node, 'a curve typed here. Every curve is in motion.ts');
    }
    if (ts.isJsxAttribute(node) && nameOf(node.name) === 'delayLongPress' && typed(node.initializer?.expression)) say(node, 'a hold typed here. Every time is in motion.ts');
    if (ts.isJsxAttribute(node) && /color$/i.test(nameOf(node.name)) && NAMED.test(node.initializer?.text ?? '')) say(node, 'a colour by name. Take it from theme.ts');
    if (ts.isJsxAttribute(node) && ['size', 'leading'].includes(nameOf(node.name)) && node.initializer && ts.isJsxExpression(node.initializer)) {
      const tag = node.parent.parent.tagName.getText();
      const value = node.initializer.expression;
      // `size + 3` follows the reader's own text size, so it is a step from it and not a size.
      const follows = ts.isBinaryExpression(value) && ts.isIdentifier(value.left);
      if (tag === 'Words' && !follows && typed(value)) say(node, `${nameOf(node.name)} typed here. Take it from type.ts`);
    }
    if (ts.isJsxOpeningLikeElement(node)) {
      const tag = node.tagName.getText();
      const bare = tag.replace(/^Animated\./, '');
      if (NEVER[bare]) say(node, `<${tag}> is not one of ours. Use ${NEVER[bare]}`);
      else if (OWNER[bare] && !OWNER[bare].includes(file)) say(node, `<${tag}> built here. Use the part: ${OWNER[bare][0]}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

const files = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : []));

const BAD = [
  ["const a = { backgroundColor: '#fff' }", 'colour'], ['const a = `0 0 4px rgba(${b},.5)`', 'glow'], ["const a = { color: 'white' }", 'by name'],
  ['const a = { paddingTop: 13 }', 'SPACE'], ['const a = { gap: duo ? 8 : 0 }', 'SPACE'], ['const a = { borderRadius: 9 }', 'RADIUS'],
  ['const a = { fontSize: 13 }', 'fontSize'], ["const a = { fontWeight: '600' }", 'fontWeight'], ["const a = face('ui', 15)", 'text size'], ["const a = face('ui', SIZE.ui.s, 1.2)", 'line height'],
  ['const a = <Words size={duo ? 40 : 44} />', 'size'], ['const a = withTiming(1, { duration: 300 })', 'duration'], ['const a = withDelay(300, b)', 'delay'], ['setTimeout(go, 330)', 'delay'],
  ['sky.to({ bloom: 0 }, 0.8)', 'time'], ['go(ends, 500)', 'time'], ['const a = <View delayLongPress={900} />', 'hold'], ['const a = { right: 90 }', 'layout.ts'], ['const a = <Text color="white" />', 'by name'],
  ['const a = <TouchableOpacity />', 'not one of ours'], ['const a = <TextInput />', 'Use the part'], ['const a = <Pressable />', 'Use the part'],
];
const GOOD = ['const a = { paddingTop: 0, padding: SPACE[4] }', "const a = face('ui', SIZE.ui.label)", 'const a = <Words size={size + 3} />', 'const a = withTiming(1, { duration: TIME.come })', "const a = { backgroundColor: 'transparent' }", 'const a = { width: 40, height: 2 }', "const a = 'Day #100'", 'const a = { top: -2, left: 3 }', 'sky.to({ bloom: 0 }, TIME.breath / 1000)'];

if (process.argv.includes('--test')) {
  const wrong = [...BAD.filter(([code, says]) => !check('src/parts/New.tsx', code).some((f) => f.message.includes(says))).map(([code]) => `missed: ${code}`), ...GOOD.filter((code) => check('src/parts/New.tsx', code).length).map((code) => `false alarm: ${code}`)];
  if (wrong.length) { console.error(wrong.join('\n')); process.exit(1); }
  console.log(`Design check: ${BAD.length} one-offs caught, ${GOOD.length} right uses left alone.`);
} else {
  const found = files('src').flatMap((f) => check(relative('.', f), readFileSync(join(root, f), 'utf8')).map((x) => `${f}:${x.line}  ${x.message}`));
  if (found.length) { console.error(`${found.join('\n')}\n\n${found.length} one-off${found.length === 1 ? '' : 's'}. See DESIGN.md.`); process.exit(1); }
  console.log('Design check: every value comes from the system.');
}
