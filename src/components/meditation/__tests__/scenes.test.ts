import type { CanvasKit, CanvasKitInitOptions } from 'canvaskit-wasm';
import { DOOR_PLACES, SKY_PLACES } from '@/lib/meditation/places';
import { DOOR_KIT, DOORS } from '../scenes/doors';
import { SCENE_KIT, SCENE_MAIN } from '../scenes/scene-kit';
import { SKIES, SKY_KIT } from '../scenes/skies';

jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));
jest.mock('@shopify/react-native-skia', () => ({ Skia: {} }));

/** The same drawing code the phone runs. */
let kit: CanvasKit;
beforeAll(async () => { kit = await (jest.requireActual('canvaskit-wasm/bin/canvaskit') as (options?: CanvasKitInitOptions) => Promise<CanvasKit>)(); });

const SOURCES = [
  ...Object.entries(SKIES).map(([name, source]) => [`sky ${name}`, SCENE_KIT + SKY_KIT + source + SCENE_MAIN] as const),
  ...Object.entries(DOORS).map(([name, source]) => [`door ${name}`, SCENE_KIT + DOOR_KIT + source + SCENE_MAIN] as const),
];

/** Everything `Scene.tsx` tells a scene. Skia throws for one that is missing. */
const TOLD = [
  'u_px', 'u_line', 'u_light', 'u_page', 'u_paper', 'u_quiet', 'u_size', 'u_box', 'u_area', 'u_edge', 'u_told', 'u_calm',
  'u_open', 'u_view', 'u_c', 'u_from', 'u_words', 'u_t', 'u_breath',
];

describe('the skies and doors', () => {
  test.each(SOURCES)('%s compiles, and asks for nothing it is not told', (_, source) => {
    let said = '';
    const effect = kit.RuntimeEffect.Make(source, (error) => { said = error; });
    expect(said).toBe('');
    const asks = Array.from({ length: effect!.getUniformCount() }, (_unused, i) => effect!.getUniformName(i));
    expect(asks.filter((name) => !TOLD.includes(name))).toEqual([]);
  });

  test.each(SOURCES)('%s draws through OpenGL too', (_, source) => {
    // Skia keeps the start of a name when it writes GLSL, where names that start with gl_ belong to the system.
    expect(source).not.toMatch(/\bgl\b|\bgl_/);
  });

  test('each place has a drawing, and no two look the same', () => {
    const skies = SKY_PLACES.map(({ scene }) => scene);
    const doors = DOOR_PLACES.map(({ scene }) => scene);
    expect(new Set(skies).size).toBe(10);
    expect(new Set(doors).size).toBe(9);
    expect([...skies, ...DOOR_PLACES.map(({ beyond }) => beyond)].filter((name) => !(name in SKIES))).toEqual([]);
    expect(doors.filter((name) => !(name in DOORS))).toEqual([]);
  });
});
