import { WAYS } from '@/lib/listening/choices';
import { SCENE_SOURCE } from '../listening-shaders';

jest.mock('@shopify/react-native-skia', () => ({ Skia: { RuntimeEffect: { Make: () => ({}) } } }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));

/** What Skia itself says is wrong with a drawing, or nothing. */
interface Kit { RuntimeEffect: { Make(source: string, onError: (error: string) => void): { delete(): void } | null } }
// eslint-disable-next-line @typescript-eslint/no-require-imports
const CanvasKitInit = require('canvaskit-wasm/bin/canvaskit.js') as () => Promise<Kit>;

// A phone that cannot compile one draws no scene and says nothing, so a typing mistake would go unseen.
it.each(WAYS.map(({ id, name }) => [name, SCENE_SOURCE[id]]))('%s compiles', async (_name, source) => {
  const kit = await CanvasKitInit();
  const errors: string[] = [];
  const effect = kit.RuntimeEffect.Make(source, (error) => errors.push(error));
  expect(errors).toEqual([]);
  expect(effect).not.toBeNull();
  // A negative number raised to a power is undefined on Apple's graphics chips.
  expect(source).not.toMatch(/pow\([^,]*-[^,]*,/);
  effect?.delete();
});
