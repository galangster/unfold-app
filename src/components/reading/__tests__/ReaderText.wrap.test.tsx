import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { ReaderText } from '../ReaderText';

it('reflows stranded endings and preserves the next reading and selectable text', () => {
  const body = '  Stay here a moment.\n\nRead that line again.  ';
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<ReaderText>{body}</ReaderText>); });
  const host = () => tree.root.findByType(Text).props;
  const lines = ['Stay here a ', 'moment.\n', '\n', 'Read that line ', 'again.'];
  act(() => host().onTextLayout({ nativeEvent: { lines: lines.map(text => ({ text })) } }));
  expect(host().children).toBe('  Stay here a\u00a0moment.\n\nRead that line\u00a0again.  ');
  const mixed = ['Stay here ', 'a\u00a0moment.\n', '\n', 'Read that line\u00a0', 'again.'];
  act(() => host().onTextLayout({ nativeEvent: { lines: mixed.map(text => ({ text })) } }));
  expect(host().children).toBe('  Stay here a\u00a0moment.\n\nRead that line again.  ');

  act(() => { tree.update(<ReaderText>Turn to the next page.</ReaderText>); });
  expect(host().children).toBe('Turn to the next page.');
  act(() => { tree.update(<ReaderText selectable>{body}</ReaderText>); });
  expect(host().children).toBe(body);
  act(() => { tree.unmount(); });
});

it('binds only a measured ending and releases it if the pair splits or the column changes', () => {
  const body = 'Stay here a moment.\nRead that line again.';
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<ReaderText>{body}</ReaderText>); });
  const host = () => tree.root.findByType(Text).props;
  const layout = (width: number) => act(() => host().onLayout({ nativeEvent: { layout: { width } } }));
  const measure = (...lines: string[]) => act(() => host().onTextLayout({
    nativeEvent: { lines: lines.map(text => ({ text, height: 19 })) },
  }));
  layout(180);
  measure('Stay here a ', 'moment.\n', 'Read that line again.');
  expect(host().children).toBe('Stay here a\u00a0moment.\nRead that line again.');
  measure('Stay here ', 'a\u00a0moment.\n', 'Read that line again.');
  layout(120);
  expect(host().children).toBe(body);
  measure('Stay here a ', 'moment.\n', 'Read that line again.');
  measure('Stay here a\u00a0', 'moment.\n', 'Read that line again.');
  expect(host().children).toBe(body);
  measure('Stay here a ', 'moment.\n', 'Read that line again.');
  expect(host().children).toBe(body);
  act(() => { tree.unmount(); });
});
