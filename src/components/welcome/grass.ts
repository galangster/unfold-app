import { PaintStyle, Skia, type SkCanvas, type SkImage, type SkPaint } from '@shopify/react-native-skia';
import { GRASS } from './scenes';

/** Fine enough for the nearest row, and still a small picture. */
const SHARP = 2;
/** How far apart the blades of each row stand, as a share of how tall they are. */
const APART = [0.028, 0.024, 0.022, 0.026] as const;

/** What each channel tells the shader: red is grass, green its right edge, blue its left, and all three a seed. */
const [GRASS_IS, RIGHT, LEFT] = [[1, 0, 0], [1, 1, 0], [1, 0, 1]] as const;
const told = ([red, green, blue]: readonly [number, number, number], alpha = 1) => new Float32Array([red, green, blue, alpha]);

/** The same field every time. */
const chances = () => {
  let seed = 11;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
};

/** One blade with its two edges, and now and then a seed. */
function drawBlade(canvas: SkCanvas, paint: SkPaint, x: number, foot: number, { h, lean, w, seed }: { h: number; lean: number; w: number; seed: boolean }) {
  const [tipX, tipY] = [x + lean, foot - Math.sqrt(Math.max(0.2 * h * h, h * h - (lean * lean) / 2))];
  const [bendX, bendY] = [x + lean * 0.1, foot - h * 0.6];
  paint.setStyle(PaintStyle.Fill);
  paint.setColor(told(GRASS_IS));
  const body = Skia.Path.Make().moveTo(x - w / 2, foot).quadTo(bendX - w * 0.42, bendY, tipX, tipY).quadTo(bendX + w * 0.42, bendY, x + w / 2, foot).close();
  canvas.drawPath(body, paint);
  paint.setStyle(PaintStyle.Stroke);
  paint.setStrokeWidth(Math.min(1.25, 0.6 + w * 0.12));
  for (const [side, edge] of [[1, RIGHT], [-1, LEFT]] as const) {
    paint.setColor(told(edge));
    canvas.drawPath(Skia.Path.Make().moveTo(x + side * w * 0.45, foot).quadTo(bendX + side * w * 0.42, bendY, tipX, tipY), paint);
  }
  if (!seed) return;
  paint.setStyle(PaintStyle.Fill);
  for (const [share, alpha] of [[1, 0.2], [0.42, 1]] as const) {
    paint.setColor(told([1, 1, 1], alpha));
    canvas.drawCircle(tipX, tipY, Math.max(1.6, w * 0.95) * share * 1.6, paint);
  }
}

/** Four rows of grass, each joining on to itself at the sides. Null where no picture can be made. */
export function makeGrass(): SkImage | null {
  const surface = Skia.Surface.Make(GRASS.width * SHARP, GRASS.height * SHARP);
  if (!surface) return null;
  const canvas = surface.getCanvas();
  canvas.clear(Skia.Color('black'));
  canvas.scale(SHARP, SHARP);
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  const chance = chances();
  GRASS.tall.forEach((tall, row) => {
    const foot = GRASS.from[row] + tall * 1.1;
    canvas.save();
    canvas.clipRect(Skia.XYWHRect(0, GRASS.from[row], GRASS.width, tall * 1.1), 1, true);
    const count = Math.round(GRASS.width / (tall * APART[row]));
    for (let i = 0; i < count; i += 1) {
      const h = tall * (0.42 + 0.62 * chance() ** 0.8);
      const x = ((i + chance() * 1.1) / count) * GRASS.width;
      const blade = { h, lean: (chance() - 0.5) * 0.9 * h * (0.35 + chance() * 0.6), w: tall * 0.0125 * (0.7 + 0.6 * chance()), seed: chance() > 0.86 };
      // One that leans over a side comes in again at the other.
      const reach = Math.abs(blade.lean) + blade.w * 2 + 4;
      for (const turn of [-1, 0, 1]) {
        const at = x + turn * GRASS.width;
        if (at + reach > 0 && at - reach < GRASS.width) drawBlade(canvas, paint, at, foot, blade);
      }
    }
    canvas.restore();
  });
  const picture = surface.makeImageSnapshot();
  surface.dispose();
  return picture;
}
