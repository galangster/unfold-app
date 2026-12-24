import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import * as ts from 'typescript';

const PRESSABLES = new Set(['TouchableOpacity', 'Pressable', 'PressScale', 'PressFade', 'GesturePressFade']);

function screens(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return ['__tests__', 'dev', 'qa'].includes(entry.name) ? [] : screens(path);
    return entry.name.endsWith('.tsx') && !entry.name.startsWith('qa-') ? [path] : [];
  });
}

/** Controls with an onPress that never say what they are. A spread may carry the role, so it is trusted. */
function unnamedControls(path: string): string[] {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && PRESSABLES.has(node.tagName.getText())) {
      const { properties } = node.attributes;
      const names = properties.map((property) => (ts.isJsxAttribute(property) ? property.name.getText() : '...'));
      const hidden = properties.some((property) => property.getText() === 'accessible={false}');
      if (names.includes('onPress') && !names.includes('accessibilityRole') && !names.includes('...') && !hidden) {
        found.push(`${path}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe('controls people can press', () => {
  it('tell VoiceOver what they are', () => {
    const root = join(__dirname, '../..');
    const missing = [...screens(join(root, 'app')), ...screens(join(root, 'components'))].flatMap(unnamedControls);
    expect(missing.map((line) => line.replace(`${root}/`, ''))).toEqual([]);
  });
});

describe('sheets and full-screen covers', () => {
  // The celebration is one big button, the tips have a Skip button on every step,
  // and the practice page inside the reading handles leaving itself.
  const LEAVES_ANOTHER_WAY = ['EveningCelebration.tsx', 'HomeOnboardingTooltips.tsx', 'reading.tsx'];

  it('close with the VoiceOver two-finger gesture', () => {
    const root = join(__dirname, '../..');
    const stuck = [...screens(join(root, 'app')), ...screens(join(root, 'components'))].filter((path) => {
      const source = readFileSync(path, 'utf8');
      return /<Modal\b/.test(source) && !source.includes('onAccessibilityEscape') && !LEAVES_ANOTHER_WAY.some((name) => path.endsWith(name));
    });
    expect(stuck.map((path) => path.replace(`${root}/`, ''))).toEqual([]);
  });
});
