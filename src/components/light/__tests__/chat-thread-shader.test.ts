import { chatThreadEffect } from '../chat-thread-shader';

const mockSources: string[] = [];
jest.mock('@shopify/react-native-skia', () => ({
  Skia: { RuntimeEffect: { Make: (source: string) => { mockSources.push(source); return {}; } } },
}));

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));

/** What Skia itself says is wrong with a drawing, or nothing. */
interface Kit { RuntimeEffect: { Make(source: string, onError: (error: string) => void): { delete(): void } | null } }
// eslint-disable-next-line @typescript-eslint/no-require-imports
const CanvasKitInit = require('canvaskit-wasm/bin/canvaskit.js') as () => Promise<Kit>;

// A phone that cannot compile one draws no lines and says nothing, so a typing mistake would go unseen.
it('compiles', async () => {
  const kit = await CanvasKitInit();
  mockSources.length = 0;
  chatThreadEffect();
  expect(mockSources).toHaveLength(1);
  const errors: string[] = [];
  const effect = kit.RuntimeEffect.Make(mockSources[0], (error) => errors.push(error));
  expect(errors).toEqual([]);
  expect(effect).not.toBeNull();
  // A negative number raised to a power is undefined on Apple's graphics chips.
  expect(mockSources[0]).not.toMatch(/pow\([^,]*-[^,]*,/);
  effect?.delete();
});
