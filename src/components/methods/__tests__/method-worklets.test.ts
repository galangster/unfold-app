import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { parseSync, traverse, types as t, type NodePath } from '@babel/core';

const FOLDER = join(__dirname, '..');
const FILES = ['.', 'kit', 'screens'].flatMap((folder) => readdirSync(join(FOLDER, folder)).filter((name) => /\.tsx?$/.test(name)).map((name) => join(folder, name)));
/** What Reanimated and the gesture library run on the drawing thread, without being told so. */
const RUNS_THERE = new Set(['useDerivedValue', 'useAnimatedStyle', 'useAnimatedReaction', 'useAnimatedProps', 'withTiming', 'withSpring', 'onBegin', 'onStart', 'onUpdate', 'onEnd', 'onFinalize']);

const isWorklet = (node: t.Node | null | undefined) => t.isFunction(node) && t.isBlockStatement(node.body) && node.body.directives.some(({ value }) => value.value === 'worklet');
const calls = ({ parent, node }: NodePath<t.Function>) => {
  if (!t.isCallExpression(parent) || !parent.arguments.includes(node as t.Expression)) return false;
  const { callee } = parent;
  return RUNS_THERE.has(t.isIdentifier(callee) ? callee.name : t.isMemberExpression(callee) && t.isIdentifier(callee.property) ? callee.property.name : '');
};

const read = (source: string, filename: string) => parseSync(source, { filename, babelrc: false, configFile: false, parserOpts: { plugins: ['typescript', 'jsx'] } });
const textOf = (file: string) => readFileSync(join(FOLDER, file), 'utf8');

/** Whether the function of this name, declared at the top of a source, is marked for the drawing thread. */
const marks = (source: string, filename: string, name: string): boolean =>
  (read(source, filename)?.program.body ?? []).some((line) => {
    const said = t.isExportNamedDeclaration(line) ? line.declaration : line;
    if (t.isFunctionDeclaration(said)) return said.id?.name === name && isWorklet(said);
    return t.isVariableDeclaration(said) && said.declarations.some(({ id, init }) => t.isIdentifier(id) && id.name === name && isWorklet(init));
  });
/** The file of ours that an import names, or none for a library. */
const fileOf = (from: string) => FILES.find((file) => from.startsWith('.') && `/${file.replace(/\.tsx?$/, '')}`.endsWith(`/${from.replace(/^[./]+/, '')}`));

/** Calls from the drawing thread to a function that only lives on the other one. On a phone each would close the app; Jest and a browser run them fine. */
const strayCalls = (source: string, filename: string): string[] => {
  const found: string[] = [];
  const tree = read(source, filename);
  if (!tree) return [`${filename} could not be read`];
  traverse(tree, {
    Function(path: NodePath<t.Function>) {
      if (!isWorklet(path.node) && !calls(path)) return;
      for (const param of path.node.params) if (t.isAssignmentPattern(param)) found.push(`${filename}:${param.loc?.start.line} has a default parameter`);
      path.traverse({
        CallExpression(call) {
          const { callee } = call.node;
          const held = t.isIdentifier(callee) ? call.scope.getBinding(callee.name) : undefined;
          if (!t.isIdentifier(callee) || !held || held.path.findParent((above) => above === path)) return;
          const from = held.kind === 'module' && t.isImportDeclaration(held.path.parent) ? held.path.parent.source.value : '';
          // Reanimated's own, and `vec` of Skia, are made for it.
          if (from === 'react-native-reanimated' || (from === '@shopify/react-native-skia' && callee.name === 'vec')) return;
          const { node } = held.path;
          const file = fileOf(from);
          if (from ? file && marks(textOf(file), file, callee.name) : isWorklet(t.isVariableDeclarator(node) ? node.init : node)) return;
          found.push(`${filename}:${callee.loc?.start.line} calls ${callee.name}`);
        },
      });
    },
  });
  return found;
};

it('sees a call that a phone could not make', () => {
  expect(strayCalls("const faint = (x: number) => x; useDerivedValue(() => faint(1));", 'a.tsx')).toEqual(['a.tsx:1 calls faint']);
  expect(strayCalls("const faint = (x: number) => { 'worklet'; return x; }; useDerivedValue(() => faint(1));", 'a.tsx')).toEqual([]);
});

it('is not taken in by another function that is marked', () => {
  const source = "export const faint = (x: number) => x * 2; export const bright = (x: number) => { 'worklet'; return x; };";
  expect(marks(source, 'a.ts', 'faint')).toBe(false);
  expect(marks(source, 'a.ts', 'bright')).toBe(true);
});

it.each(FILES)('%s calls nothing from the drawing thread that is not there', (file) => {
  expect(strayCalls(textOf(file), file)).toEqual([]);
});
