/**
 * Runs a widget's layout as the widget extension does. The 'widget' directive
 * compiles a layout to its source string, and the extension evaluates that
 * string with the swift-ui views and modifiers as globals. This does the same
 * in a fresh context, so a layout that reaches for module scope fails here as
 * it would on a phone. Import the layout with `expo-widgets` mocked so that
 * `createWidget` gives it back.
 */
import vm from 'vm';

export type Modifier = { modifier: string; args: unknown[] };
export type Node = {
  type: string;
  props: { children?: unknown; value?: number; uiImage?: string; systemName?: string; modifiers?: Modifier[] };
};

export function runLayout(source: unknown, views: string[], modifiers: string[], others: Record<string, unknown> = {}) {
  const element = (type: string, props: Node['props']): Node => ({ type, props });
  const runtime: Record<string, unknown> = { _jsx: element, _jsxs: element, ...others };
  for (const view of views) runtime[view] = view;
  for (const name of modifiers) runtime[name] = (...args: unknown[]) => ({ modifier: name, args });
  return vm.runInNewContext(`(${String(source)})`, runtime) as (props: object, environment: object) => Node;
}

/** Every element of `type` in the tree, depth first. */
export function findAll(node: unknown, type: string): Node[] {
  if (Array.isArray(node)) return node.flatMap((child) => findAll(child, type));
  if (node === null || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as Node;
  return [...(element.type === type ? [element] : []), ...findAll(element.props.children, type)];
}
export const texts = (tree: Node) => findAll(tree, 'Text').map((text) => [text.props.children].flat().join(''));
export const label = (tree: Node) => tree.props.modifiers?.find(({ modifier }) => modifier === 'accessibilityLabel')?.args[0];
