import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => ({ Easing: new Proxy({}, { get: () => () => (t: number) => t }) }));
jest.mock('expo-gl', () => ({ GLView: 'GLView' }));
jest.mock('@/components/light/useLight', () => ({ useLight: () => ({ light: '#ffffff' }) }));
jest.mock('@/components/light/LightField', () => ({ channels: () => [0, 0, 0] }));
jest.mock('@/components/light/useLightSeen', () => ({ useLightSeen: () => true }));
jest.mock('@/lib/theme', () => {
  const colors = jest.requireActual('@/constants/colors').DarkColors;
  return { useTheme: () => ({ colors }) };
});
const mockLoad = jest.fn(async (_name: string) => ({}));
jest.mock('@/lib/doors/load', () => ({ loadDoor: (name: string) => mockLoad(name) }));
const mockPainters: { has: jest.Mock; add: jest.Mock; paint: jest.Mock; dispose: jest.Mock }[] = [];
jest.mock('../door-painter', () => ({
  DoorPainter: function DoorPainter() {
    const bodies = new Set<string>();
    const made = { has: jest.fn((name: string) => bodies.has(name)), add: jest.fn((name: string) => bodies.add(name)), paint: jest.fn(), dispose: jest.fn() };
    mockPainters.push(made);
    return made;
  },
}));

/* eslint-disable import/first -- imports must run after the module mocks are registered. */
import { DOORS } from '@/lib/doors/catalog';
import { TowerScene } from '@/lib/doors/scene';
import { landFor, pathPage } from '@/lib/path-land';
import { DoorStage } from '../DoorStage';
/* eslint-enable import/first */

const page = pathPage(402, 874, 218);
const tower = (still: boolean, count: number) => {
  const scene = new TowerScene(DOORS.slice(0, count).map((door) => ({ place: door.place, land: landFor(door) })), { page, middle: 201, top: 164, bottom: 574 }, { turned: jest.fn(), through: jest.fn() }, still);
  scene.approach('near');
  return scene;
};
const said = { value: 0 } as never;
let tree: ReactTestRenderer;
const pass = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
const begin = async (scene: TowerScene) => {
  await act(async () => { tree = renderer.create(<DoorStage scene={scene} page={page} said={said} covered={false} />); });
  await act(async () => { tree.root.findByType('GLView' as never).props.onContextCreate({ drawingBufferWidth: 804, drawingBufferHeight: 1748, endFrameEXP: jest.fn() }); });
};

beforeEach(() => { jest.useFakeTimers(); mockPainters.length = 0; mockLoad.mockClear(); });
afterEach(async () => { await act(async () => tree.unmount()); jest.useRealTimers(); });

it('draws nothing more once it rests under Reduce Motion, and again when it is asked to', async () => {
  const scene = tower(true, 5);
  await begin(scene);
  await pass(2000);
  const { paint } = mockPainters[0];
  const drawn = paint.mock.calls.length;
  expect(drawn).toBeGreaterThan(5);
  await pass(2000);
  expect(paint).toHaveBeenCalledTimes(drawn);
  await act(async () => scene.turn(1));
  await pass(200);
  expect(paint.mock.calls.length).toBeGreaterThan(drawn);
});

it('goes on drawing the light that flows while motion is on', async () => {
  await begin(tower(false, 5));
  await pass(8000);
  const drawn = mockPainters[0].paint.mock.calls.length;
  await pass(1000);
  expect(mockPainters[0].paint.mock.calls.length).toBeGreaterThan(drawn + 30);
});

it('draws another tower with the same painter, and loads only the doors it lacks', async () => {
  await begin(tower(false, 5));
  await pass(500);
  expect(mockLoad).toHaveBeenCalledTimes(6);
  const all = tower(false, DOORS.length);
  await act(async () => tree.update(<DoorStage scene={all} page={page} said={said} covered={false} />));
  await pass(500);
  expect(mockPainters).toHaveLength(1);
  expect(mockLoad).toHaveBeenCalledTimes(DOORS.length + 1);
});

it('gives everything back when it goes', async () => {
  await begin(tower(false, 5));
  await act(async () => tree.update(<></>));
  expect(mockPainters[0].dispose).toHaveBeenCalledTimes(1);
});
