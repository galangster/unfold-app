import { Modal, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { Covered } from '@/lib/covered';
import { SheetFrame } from '../SheetFrame';

jest.mock('react-native-gesture-handler', () => ({ GestureHandlerRootView: jest.requireActual('react-native').View }));
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: { View: jest.requireActual('react-native').View } }));
jest.mock('@/hooks/useSheetPlacement', () => ({ useSheetPlacement: () => ({ left: 0, width: 390 }) }));
jest.mock('@/lib/theme', () => ({ useTheme: () => ({ colors: {}, isDark: true }) }));
jest.mock('@/components/light/SheetLight', () => ({ SheetLight: () => null }));
jest.mock('../SheetScrim', () => ({ SheetScrim: () => null }));

const motion = { scrimStyle: {}, sheetMotionStyle: {}, onSheetLayout: jest.fn(), onShow: jest.fn() } as any;

it('hides an open sheet while its page is under the journal lock, and brings it back after', () => {
  const page = (covered: boolean) => (
    <Covered.Provider value={covered}>
      <SheetFrame visible motion={motion} onDismiss={jest.fn()}><Text>Save a copy</Text></SheetFrame>
    </Covered.Provider>
  );
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(page(true)); });
  const shown = () => tree.root.findByType(Modal).props.visible;
  expect(shown()).toBe(false);
  act(() => tree.update(page(false)));
  expect(shown()).toBe(true);
  act(() => tree.root.findByType(Modal).props.onShow());
  expect(motion.onShow).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});
