import { VERSE_COUNT, turnAround, versePlace, verseSeat, verseUnder, type VerseView } from '../verse-lights';
import { VERSE_LIGHTS_SHADER, verseLightsEffect } from '../verse-lights-shader';

jest.mock('@shopify/react-native-skia', () => ({ Skia: { RuntimeEffect: { Make: () => ({}) } } }));
jest.mock('@/lib/bug-logger', () => ({ logBugError: jest.fn() }));

const flat: VerseView = { spacing: 1.13, tilt: 0, turn: 0.5, x: 201, y: 300, overX: 0, overY: 0 };

describe('the lights of the Bible', () => {
  it('compiles', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const kit = await (require('canvaskit-wasm/bin/canvaskit.js') as () => Promise<{ RuntimeEffect: { Make(s: string, e: (error: string) => void): unknown } }>)();
    const errors: string[] = [];
    expect(kit.RuntimeEffect.Make(VERSE_LIGHTS_SHADER, (error) => errors.push(error))).not.toBeNull();
    expect(errors).toEqual([]);
    expect(verseLightsEffect()).not.toBeNull();
  });

  it('holds every verse within the page on a small phone', () => {
    const rim = verseSeat(VERSE_COUNT - 1);
    expect(Math.hypot(rim.x, rim.y) * flat.spacing).toBeLessThan(201);
  });

  // The shader turns in two steps to stay within what a phone can count.
  it('puts a verse where the shader does', () => {
    for (const n of [0, 1, 255, 256, 14_624, 23_485, VERSE_COUNT - 1]) {
      const high = Math.floor(n / 256);
      const turn = (high * 0.2167011 + (n - high * 256) * 0.6180339887) % 1;
      const seat = verseSeat(n);
      expect(Math.sqrt(n) * Math.cos(turn * Math.PI * 2)).toBeCloseTo(seat.x, 1);
      expect(Math.sqrt(n) * Math.sin(turn * Math.PI * 2)).toBeCloseTo(seat.y, 1);
    }
  });

  it('finds the verse under a finger, also when the field lies tilted and off its middle', () => {
    for (const view of [flat, { ...flat, spacing: 6.2, tilt: 1.02, turn: 1, overX: 20, overY: -14 }]) {
      const at = versePlace(16_002, view);
      expect(verseUnder(at.x + 3, at.y - 2, view, [14_624, 16_002, 23_485], 60)).toBe(16_002);
    }
  });

  it('finds nothing where no light is near', () => {
    expect(verseUnder(-500, -500, flat, [16_002], 60)).toBeNull();
  });

  it('turns the field until the reader’s own verses stand around its middle', () => {
    const verses = [16_002, 16_410, 23_485, 29_400, 15_990];
    const across = (turn: number) => verses.map((n) => versePlace(n, { ...flat, x: 0, turn }).x);
    const turn = turnAround(verses, 2.2);
    const middle = (all: number[]) => Math.abs(Math.max(...all) + Math.min(...all));
    expect(Math.abs(turn - 2.2)).toBeLessThanOrEqual(1.21);
    expect(middle(across(turn))).toBeLessThanOrEqual(middle(across(2.2)));
  });
});
