/**
 * Draws the companion as `companion-life.ts` has it, in one picture.
 *
 * The whole character is one canvas and one picture a frame: no views to lay
 * out, and nothing crosses to the JavaScript thread. Colors are made into
 * shaders once and kept; an outline is rebuilt only while it moves.
 */
import {
  BlendMode,
  ClipOp,
  PaintStyle,
  Skia,
  StrokeCap,
  StrokeJoin,
  TileMode,
  type SkCanvas,
  type SkPaint,
  type SkPath,
  type SkShader,
} from '@shopify/react-native-skia';
import { Fixed } from '@/constants/colors';
import { COMPANION_BLUSH, COMPANION_FORM_COLORS, COMPANION_IRIS, COMPANION_LEAF, COMPANION_TONES, PEARL } from '@/constants/palettes';
import { COMPANION_SPHERE_SCALE, COMPANION_SPLIT_X, COMPANION_THINKING_Y, HEAD } from '@/lib/companion-avatar-model';
import { COMPANION_FORMS, OUTLINE_POINTS } from '@/lib/companion-forms';
import { DIAL, FORM, type CompanionLife } from '@/lib/companion-life';
import { COMPANION_HALOS, COMPANION_TONE_NAMES } from '@/lib/companion-look';

const R = HEAD.r;
type Material = { lit: Float32Array; mid: Float32Array; dark: Float32Array; glow: Float32Array };
const material = (hex: { lit: string; mid: string; dark: string; glow: string }): Material => ({
  lit: Skia.Color(hex.lit), mid: Skia.Color(hex.mid), dark: Skia.Color(hex.dark), glow: Skia.Color(hex.glow),
});

/** Tones first, then each shape's own colors where it has them. */
const TONES = COMPANION_TONE_NAMES.map((name) => material(COMPANION_TONES[name]));
const FORM_MATERIALS = COMPANION_FORMS.map((form) =>
  form in COMPANION_FORM_COLORS ? material(COMPANION_FORM_COLORS[form as keyof typeof COMPANION_FORM_COLORS]) : null);

const WHITE = Skia.Color(Fixed.white);
const EYE_DEEP = Skia.Color(PEARL.eyeDeep);
const GLINT = Skia.Color(PEARL.glint);
const HALO_GOLD = Skia.Color(PEARL.halo);
const BLUSH = Skia.Color(COMPANION_BLUSH);
const LEAF = { lit: Skia.Color(COMPANION_LEAF.lit), dark: Skia.Color(COMPANION_LEAF.dark) };

const HALO_Y = -R - 8.6;
const HALO_RX = 15.4;
const HALO_RY = 4.1;
const STYLE = Object.fromEntries(COMPANION_HALOS.map((name, i) => [name, i])) as Record<(typeof COMPANION_HALOS)[number], number>;

export type CompanionPaintKit = {
  fill: SkPaint;
  line: SkPaint;
  shaders: Record<string, SkShader>;
  body: SkPath | null;
  sparkle: SkPath;
  leaf: SkPath;
};

export function createCompanionPaintKit(): CompanionPaintKit {
  'worklet';
  const fill = Skia.Paint();
  fill.setAntiAlias(true);
  const line = Skia.Paint();
  line.setAntiAlias(true);
  line.setStyle(PaintStyle.Stroke);
  line.setStrokeCap(StrokeCap.Round);
  line.setStrokeJoin(StrokeJoin.Round);
  return {
    fill,
    line,
    shaders: {},
    body: null,
    // One unit tall, pointing four ways.
    sparkle: Skia.PathBuilder.Make().moveTo(0, -1).quadTo(0.14, -0.14, 1, 0).quadTo(0.14, 0.14, 0, 1).quadTo(-0.14, 0.14, -1, 0).quadTo(-0.14, -0.14, 0, -1).close().build(),
    // Grows from its stem at the origin toward the right.
    leaf: Skia.PathBuilder.Make().moveTo(0, 0).cubicTo(2, -7, 9, -10, 15, -8).cubicTo(14, -1, 7, 4, 0, 0).close().build(),
  };
}

function materialOf(form: number, tone: number): Material {
  'worklet';
  return FORM_MATERIALS[form] ?? TONES[tone];
}

function withAlpha(color: Float32Array, alpha: number): Float32Array {
  'worklet';
  return Float32Array.of(color[0], color[1], color[2], color[3] * alpha);
}

/** Names the light a form gives off, so its shaders are made once. */
function lightKeyOf(form: number, tone: number): string {
  'worklet';
  return FORM_MATERIALS[form] ? `gf${form}` : `gt${tone}`;
}

function bodyShader(kit: CompanionPaintKit, form: number, tone: number): SkShader {
  'worklet';
  const key = `b${FORM_MATERIALS[form] ? `f${form}` : `t${tone}`}`;
  if (!kit.shaders[key]) {
    const { lit, mid, dark } = materialOf(form, tone);
    kit.shaders[key] = Skia.Shader.MakeRadialGradient({ x: -9.3, y: -12.9 }, 40.8, [lit, mid, dark], [0, 0.5, 1], TileMode.Clamp);
  }
  return kit.shaders[key];
}

/** A soft spot of one color that fades to nothing at `r`. */
function spotShader(kit: CompanionPaintKit, key: string, color: Float32Array): SkShader {
  'worklet';
  if (!kit.shaders[key]) {
    kit.shaders[key] = Skia.Shader.MakeRadialGradient({ x: 0, y: 0 }, 1, [color, withAlpha(color, 0.42), withAlpha(color, 0)], [0, 0.4, 1], TileMode.Clamp);
  }
  return kit.shaders[key];
}

function spot(canvas: SkCanvas, kit: CompanionPaintKit, key: string, color: Float32Array, x: number, y: number, rx: number, ry: number, alpha: number): void {
  'worklet';
  if (alpha <= 0.004) return;
  canvas.save();
  canvas.translate(x, y);
  canvas.scale(rx, ry);
  kit.fill.setShader(spotShader(kit, key, color));
  kit.fill.setAlphaf(alpha);
  canvas.drawCircle(0, 0, 1, kit.fill);
  canvas.restore();
}

function flat(kit: CompanionPaintKit, color: Float32Array, alpha: number): SkPaint {
  'worklet';
  kit.fill.setShader(null);
  kit.fill.setColor(withAlpha(color, alpha));
  return kit.fill;
}

function stroke(kit: CompanionPaintKit, color: Float32Array, alpha: number, width: number): SkPaint {
  'worklet';
  kit.line.setColor(withAlpha(color, alpha));
  kit.line.setStrokeWidth(width);
  return kit.line;
}

/** A closed curve through the middle of every pair of points. */
function smoothPath(points: number[]): SkPath {
  'worklet';
  const n = OUTLINE_POINTS;
  const builder = Skia.PathBuilder.Make();
  const last = (n - 1) * 2;
  builder.moveTo((points[last] + points[0]) / 2, (points[last + 1] + points[1]) / 2);
  for (let i = 0; i < n; i += 1) {
    const a = i * 2;
    const b = ((i + 1) % n) * 2;
    builder.quadTo(points[a], points[a + 1], (points[a] + points[b]) / 2, (points[a + 1] + points[b + 1]) / 2);
  }
  return builder.close().build();
}

/** How much of a shape is showing, for the parts drawn beside its outline. */
function present(life: CompanionLife, form: number): number {
  'worklet';
  if (life.form === form) {
    const p = (life.change - 0.35) / 0.6;
    return p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p);
  }
  return life.before === form ? Math.max(0, 1 - life.change * 2.4) : 0;
}

/** Some shapes move by nature: a flame leans, a heart beats, a page lifts. */
function moving(life: CompanionLife, kit: CompanionPaintKit): SkPath {
  'worklet';
  const { form, time: t } = life;
  const lively = form === FORM.flame || form === FORM.book || form === FORM.cloud;
  if (life.change === 1 && !lively && kit.body) return kit.body;
  if (!lively) {
    const path = smoothPath(life.points);
    kit.body = life.change === 1 ? path : null;
    return path;
  }
  kit.body = null;
  const amount = life.change;
  const points = life.points.slice();
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i];
    const y = points[i + 1];
    if (form === FORM.flame) {
      const up = Math.max(0, (6 - y) / 42);
      points[i] += amount * up * up * (5.2 * Math.sin(t * 3.7 + y * 0.07) + 1.9 * Math.sin(t * 8.3 + y * 0.16));
      points[i + 1] += amount * up * up * 2.6 * Math.sin(t * 5.9);
    } else if (form === FORM.book) {
      const out = Math.abs(x) / 29;
      points[i + 1] += amount * out * out * 1.5 * Math.sin(t * 1.9 + (x > 0 ? 0 : 0.7));
    } else {
      const angle = Math.atan2(y, x);
      const swell = 1 + amount * 0.022 * Math.sin(angle * 4 + t * 1.5);
      points[i] = x * swell;
      points[i + 1] = y > 14 ? y : y * swell;
    }
  }
  return smoothPath(points);
}

function pearl(canvas: SkCanvas, kit: CompanionPaintKit, tone: number, x: number, y: number, scale: number, alpha: number): void {
  'worklet';
  if (alpha <= 0.01) return;
  canvas.save();
  canvas.translate(x, y);
  canvas.scale(scale, scale);
  kit.fill.setShader(bodyShader(kit, 0, tone));
  kit.fill.setAlphaf(alpha);
  canvas.drawCircle(0, 0, R, kit.fill);
  canvas.restore();
}

/**
 * The slit between two curves that share their corners. `up` and `down` are
 * where the middle of each rests. An open eye is `full` at the sides; a closed
 * one runs out to a point.
 */
function slit(half: number, left: number, right: number, up: number, down: number, full: number): SkPath {
  'worklet';
  // A third past the middle is where a curve has to aim to reach it.
  const reach = (peak: number, corner: number) => corner + (peak - (left + right) / 2) * (4 / 3);
  const aim = half * (0.46 + 0.56 * full);
  return Skia.PathBuilder.Make()
    .moveTo(-half, left)
    .cubicTo(-aim, reach(up, left), aim, reach(up, right), half, right)
    .cubicTo(aim * 0.98, reach(down, right), -aim * 0.98, reach(down, left), -half, left)
    .close()
    .build();
}

/** What shows between the lids: the iris, the pupil and the light in them. */
function eyeball(canvas: SkCanvas, kit: CompanionPaintKit, life: CompanionLife, w: number, h: number, up: number, down: number, seen: number, skin: Material, key: string): void {
  'worklet';
  const glint = life.dials[DIAL.glint];
  // The iris is deeper than the glass over it, so it travels farther than the eye does.
  const ix = life.gazeX * w * 0.17;
  const iy = life.gazeY * h * 0.12 + h * 0.015;
  const size = w * 0.55;
  if (!kit.shaders[`${key}iris`]) {
    const shade = ([red, green, blue]: readonly [number, number, number]) => Float32Array.of(skin.glow[0] * red, skin.glow[1] * green, skin.glow[2] * blue, 1);
    kit.shaders[`${key}iris`] = Skia.Shader.MakeLinearGradient({ x: -0.25, y: -0.7 }, { x: 0.3, y: 1 }, [EYE_DEEP, shade(COMPANION_IRIS.deep), shade(COMPANION_IRIS.warm)], [0, 0.55, 1], TileMode.Clamp);
  }
  canvas.save();
  canvas.translate(ix, iy);
  canvas.scale(size, size * 1.22);
  kit.fill.setShader(kit.shaders[`${key}iris`]);
  kit.fill.setAlphaf(seen);
  canvas.drawCircle(0, 0, 1, kit.fill);
  canvas.restore();
  // Light goes in at the top and gathers low on the far side.
  spot(canvas, kit, `${key}gather`, skin.glow, ix * 1.2 + w * 0.08, iy + h * 0.33, w * 0.44, h * 0.2, 0.8 * glint * seen);
  const pupil = w * (0.2 + 0.1 * life.pupil);
  canvas.save();
  canvas.translate(ix * 1.25, iy * 1.2);
  canvas.scale(1, 1.18);
  spot(canvas, kit, 'pupil', EYE_DEEP, 0, 0, pupil * 2.3, pupil * 2.3, seen);
  canvas.drawCircle(0, 0, pupil, flat(kit, EYE_DEEP, seen));
  canvas.restore();
  // The upper lid's shadow falls across it.
  spot(canvas, kit, 'pupil', EYE_DEEP, 0, up, w * 0.95, h * 0.3, 0.95 * seen);
  // The same window in both eyes: it stays with the room, not with the gaze.
  const room = Math.min(1, (down - up) / (h * 0.62));
  const shine = glint * room * seen;
  const hx = -w * 0.17 - life.gazeX * 0.35;
  const hy = Math.max(-h * 0.2, up + h * 0.21 * room) - life.gazeY * 0.3;
  spot(canvas, kit, 'spec', WHITE, hx, hy, w * 0.36, w * 0.4, 0.5 * shine);
  canvas.save();
  canvas.translate(hx, hy);
  canvas.rotate(-24, 0, 0);
  canvas.scale(room, room);
  canvas.drawOval(Skia.XYWHRect(-w * 0.125, -w * 0.165, w * 0.25, w * 0.33), flat(kit, GLINT, Math.min(1, 0.35 * room * seen + shine)));
  canvas.restore();
  canvas.drawCircle(w * 0.17 - life.gazeX * 0.2, h * 0.17, w * 0.055, flat(kit, GLINT, 0.6 * shine));
}

function eye(canvas: SkCanvas, kit: CompanionPaintKit, life: CompanionLife, side: -1 | 1, alpha: number, skin: Material, key: string): void {
  'worklet';
  const d = life.dials;
  const w = d[DIAL.w];
  const h = d[DIAL.h] * (1 - side * 0.12 * d[DIAL.asym]);
  const lon = side * Math.asin(Math.min(0.9, (d[DIAL.gap] / 2 + w / 2) / R)) * life.faceSpread + life.yaw + life.gazeX * 0.1;
  const lat = -0.02 + d[DIAL.gazeY] * 0.35 + life.pitch + life.gazeY * 0.08;
  const facing = Math.cos(lon) * Math.cos(lat);
  if (facing < 0.02) return;
  const seen = alpha * Math.min(1, facing / 0.3);

  canvas.save();
  canvas.translate(R * Math.sin(lon) * Math.cos(lat), R * Math.sin(lat));
  // Turned with the head, and leaning in as the face curves away.
  canvas.scale(Math.cos(lon), Math.cos(lat));
  canvas.skew(-0.1 * Math.sin(lon) * Math.sin(lat), 0.16 * Math.sin(lon) * Math.sin(lat));

  // The lids: each comes down, or up, over the eye. Nothing is squashed.
  const own = side < 0 ? d[DIAL.shutLeft] : d[DIAL.shutRight];
  const blink = side < 0 ? life.blink : life.blinkRight;
  const shut = own + (1 - own) * blink;
  // A blink meets low and nearly straight. An eye closed on purpose has its own bend.
  const bend = own * d[DIAL.arc] * 2.5 - (1 - own) * 1.5;
  const follow = Math.max(0, life.gazeY) * 0.12 - Math.max(0, -life.gazeY) * 0.03;
  const lid = Math.max(0, Math.min(0.8, d[DIAL.lid] + follow));
  const squint = d[DIAL.squint];
  const seam = h * 0.16;
  const rest = h * (lid * 0.5 - squint * 0.42);
  const corner = rest + (seam - rest) * shut;
  const up = (-h / 2 + lid * h) * (1 - shut) + (seam - bend) * shut;
  const down = (h / 2 - squint * h) * (1 - shut) + (seam - bend) * shut;
  const half = (w / 2) * (1 + 0.1 * shut);
  // The inner corners lift for tenderness and drop for mischief.
  const tilt = -side * d[DIAL.tilt] * 1.1;
  const left = corner + tilt;
  const right = corner - tilt;

  // The hollow it sits in, and the light on the cheek below it.
  spot(canvas, kit, `${key}hollow`, skin.dark, -side * w * 0.04, -h * 0.05, w * 1.02, h * 0.84, 0.5 * seen);
  spot(canvas, kit, 'spec', WHITE, 0, h * 0.62 - squint * h * 0.7, w * 0.74, h * 0.2, 0.42 * seen);

  if (down - up > 0.25) {
    // It stays round as it closes, and only comes to a point at the very end.
    const path = slit(half, left, right, up, down, 1 - shut * shut * shut);
    canvas.save();
    canvas.clipPath(path, ClipOp.Intersect, true);
    canvas.drawPath(path, flat(kit, EYE_DEEP, seen));
    eyeball(canvas, kit, life, w, h, up, down, seen, skin, key);
    canvas.restore();
    // The lower lid is wet along its edge, and catches light.
    canvas.drawPath(slit(half * 0.86, left + (down - left) * 0.5, right + (down - right) * 0.5, down - 0.05, down + 0.42, 0.9), flat(kit, skin.lit, 0.6 * seen * (1 - shut)));
  }
  // The edge of the upper lid, thickest in the middle, and the fold above it.
  const thick = 0.42 + 0.5 * shut;
  canvas.drawPath(slit(half * (1.03 + 0.08 * shut), left, right, up - thick, up + thick * (0.4 + 0.6 * shut), 1 - shut * shut * shut), flat(kit, EYE_DEEP, seen));
  const lowered = Math.max(own, blink * 0.4, Math.min(1, lid * 1.6));
  if (lowered > 0.05) {
    const arch = own > 0.5 && d[DIAL.arc] > 0 ? 0.3 : 1;
    const fold = -h * 0.3 + (up + h * 0.3) * 0.22;
    spot(canvas, kit, 'spec', WHITE, -w * 0.06, (up + fold) / 2, w * 0.5, h * 0.2, 0.55 * lowered * arch * seen);
    spot(canvas, kit, `${key}hollow`, skin.dark, 0, fold - 0.3, w * 0.6, h * 0.1, 0.55 * lowered * arch * seen);
  }
  canvas.restore();
}

function faceOf(canvas: SkCanvas, kit: CompanionPaintKit, life: CompanionLife, talking: boolean, alpha: number, skin: Material, key: string): void {
  'worklet';
  if (alpha <= 0.01) return;
  const d = life.dials;
  canvas.save();
  canvas.translate(life.faceX, life.faceY);
  canvas.scale(life.faceScale, life.faceScale);

  const lat = 0.3 + d[DIAL.gazeY] * 0.35 + life.pitch;
  for (const side of [-1, 1]) {
    const lon = side * 0.66 * life.faceSpread + life.yaw;
    const facing = Math.max(0, Math.cos(lon));
    spot(canvas, kit, 'blush', BLUSH, R * Math.sin(lon) * Math.cos(lat), R * Math.sin(lat), 5.6 * facing, 3.7, 0.5 * d[DIAL.blush] * alpha * Math.min(1, facing * 2));
  }

  eye(canvas, kit, life, -1, alpha, skin, key);
  eye(canvas, kit, life, 1, alpha, skin, key);

  const facing = Math.cos(life.yaw);
  const open = d[DIAL.open] + (talking ? 0.3 + 0.26 * Math.sin(life.time * 11.3) * Math.sin(life.time * 4.1) : 0);
  const smile = d[DIAL.smile];
  if (facing > 0.05 && (smile > 0.03 || open > 0.03)) {
    canvas.save();
    const low = 0.33 + d[DIAL.gazeY] * 0.35 + life.pitch;
    canvas.translate(R * Math.sin(life.yaw), R * Math.sin(low));
    canvas.scale(facing, 1);
    const inked = alpha * facing;
    const half = 1.5 + smile * 2.4;
    if (open > 0.03) {
      const [wide, tall] = [1.7 * open + 0.5, 1.65 * open];
      spot(canvas, kit, 'spec', WHITE, 0, tall * 1.3 + 0.9, wide * 2.1, 1.3, 0.3 * inked);
      const lips = slit(wide, -tall * 0.2, -tall * 0.2, -tall, tall * 1.1, 1);
      canvas.save();
      canvas.clipPath(lips, ClipOp.Intersect, true);
      canvas.drawPath(lips, flat(kit, EYE_DEEP, inked * Math.min(1, open * 4) * 0.92));
      spot(canvas, kit, 'blush', BLUSH, 0, tall * 1.1, wide * 1.3, tall, 0.8 * inked);
      canvas.restore();
    } else {
      // Pressed into the face like the eyes: a soft crease, lit from below.
      const [corner, dip] = [-smile * 0.9, smile * 1.3 + 0.42];
      spot(canvas, kit, 'spec', WHITE, 0, dip + 1.4, half * 1.5, 1.2, 0.24 * inked);
      for (const side of [-1, 1]) spot(canvas, kit, `${key}hollow`, skin.dark, side * (half + 0.2), corner, 1.5, 1.5, 0.7 * Math.min(1, smile * 1.6) * inked);
      canvas.drawPath(slit(half, corner, corner, dip - 0.4, dip + 0.4, 0.3), flat(kit, EYE_DEEP, inked * Math.min(1, 0.35 + smile * 1.6) * 0.9));
    }
    canvas.restore();
  }
  canvas.restore();
}

function ring(canvas: SkCanvas, kit: CompanionPaintKit, y: number, rx: number, ry: number, alpha: number, width: number, half: -1 | 0 | 1): void {
  'worklet';
  const box = Skia.XYWHRect(-rx, y - ry, rx * 2, ry * 2);
  // Light around the gold, then the gold.
  if (half === 0) {
    canvas.drawOval(box, stroke(kit, HALO_GOLD, alpha * 0.16, width * 3.4));
    canvas.drawOval(box, stroke(kit, HALO_GOLD, alpha, width));
  } else {
    const start = half < 0 ? 180 : 0;
    canvas.drawArc(box, start, 180, false, stroke(kit, HALO_GOLD, alpha * 0.2, width * 4));
    canvas.drawArc(box, start, 180, false, stroke(kit, HALO_GOLD, alpha, width));
  }
}

function haloOf(canvas: SkCanvas, kit: CompanionPaintKit, life: CompanionLife, style: number): void {
  'worklet';
  if (life.halo <= 0.01) return;
  const alpha = life.halo * 0.96;
  canvas.save();
  canvas.translate(life.x, life.haloY + (1 - life.halo) * 5);
  canvas.rotate(life.haloRotate, 0, HALO_Y);
  const grow = 0.7 + life.halo * 0.3;
  if (style === STYLE.stars || style === STYLE.laurel) {
    const count = style === STYLE.stars ? 7 : 12;
    if (style === STYLE.laurel) canvas.drawOval(Skia.XYWHRect(-HALO_RX * grow, HALO_Y - HALO_RY * grow, HALO_RX * 2 * grow, HALO_RY * 2 * grow), stroke(kit, HALO_GOLD, alpha * 0.5, 0.6));
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + (style === STYLE.stars ? life.time * 0.35 : 0);
      const near = 0.72 + 0.28 * Math.sin(angle);
      canvas.save();
      canvas.translate(Math.cos(angle) * HALO_RX * grow, HALO_Y + Math.sin(angle) * HALO_RY * grow);
      if (style === STYLE.stars) {
        const size = 2.5 * near * (0.86 + 0.14 * Math.sin(life.time * 2.1 + i * 2));
        canvas.scale(size, size);
        canvas.drawPath(kit.sparkle, flat(kit, HALO_GOLD, alpha * near));
      } else {
        canvas.rotate(Math.cos(angle) * 24 + (i % 2 ? 18 : -30), 0, 0);
        canvas.scale(0.34 * near, 0.34 * near);
        canvas.drawPath(kit.leaf, flat(kit, HALO_GOLD, alpha * near));
      }
      canvas.restore();
    }
  } else {
    ring(canvas, kit, HALO_Y, HALO_RX * grow, HALO_RY * grow, alpha, 1.15, 0);
    if (style === STYLE.twin) ring(canvas, kit, HALO_Y - 3.4, HALO_RX * 0.62 * grow, HALO_RY * 0.62 * grow, alpha * 0.8, 0.8, 0);
  }
  canvas.restore();
}

function burstOf(canvas: SkCanvas, kit: CompanionPaintKit, life: CompanionLife, glow: Float32Array): void {
  'worklet';
  const age = (life.time - life.burstAt) / 1.15;
  if (age < 0 || age >= 1) return;
  const count = Math.round(9 * life.burstSize);
  const out = 1 - (1 - age) * (1 - age) * (1 - age);
  for (let i = 0; i < count; i += 1) {
    const chance = Math.abs(Math.sin((i + 1) * 12.9898 + life.burstSeed) * 43758.5453) % 1;
    const angle = ((i + chance * 0.7) / count) * Math.PI * 2;
    const reach = 23 + out * (11 + chance * 17) * Math.min(1.25, life.burstSize);
    const size = (1.2 + chance * 1.9) * Math.sin(Math.PI * Math.min(1, age * 1.15 + 0.12));
    if (size <= 0) continue;
    canvas.save();
    canvas.translate(life.x + Math.cos(angle) * reach, life.y + Math.sin(angle) * reach * 0.94 + age * age * 6);
    canvas.rotate(chance * 90, 0, 0);
    canvas.scale(size, size);
    canvas.drawPath(kit.sparkle, flat(kit, i % 3 === 0 ? GLINT : glow, (1 - age) * 0.95));
    canvas.restore();
  }
}

export type CompanionPaintLook = {
  tone: number;
  halo: number;
  talking: boolean;
  /** Light on the page around it: 0 where the page already has its own. */
  glow: number;
};

/** The canvas is already at the middle of the head, in model units. */
export function paintCompanion(canvas: SkCanvas, life: CompanionLife, look: CompanionPaintLook, kit: CompanionPaintKit): void {
  'worklet';
  const { tone } = look;
  const now = materialOf(life.form, tone);
  const changing = life.change < 1;
  const whole = 1 - life.split;
  const own = FORM_MATERIALS[life.form] ? 1 : 0;
  const lightKey = lightKeyOf(life.form, tone);
  const flare = changing ? Math.sin(Math.PI * life.change) : 0;
  const flicker = life.form === FORM.flame ? 0.05 * Math.sin(life.time * 9.1) + 0.04 * Math.sin(life.time * 5.3) : 0;
  spot(canvas, kit, lightKey, now.glow, life.x, life.y, 52, 52, (look.glow * 0.2 + own * 0.2 + flare * 0.3 + life.voice * 0.12 + flicker) * (0.3 + 0.7 * whole));

  // Its voice, heard: rings that leave it while the reader speaks.
  if (life.voice > 0.02) {
    for (let i = 0; i < 2; i += 1) {
      const p = (life.time * 0.7 + i * 0.5) % 1;
      canvas.drawCircle(life.x, life.y, R + 2 + p * 17, stroke(kit, HALO_GOLD, life.voice * (1 - p) * 0.5, 0.9));
    }
  }

  const beat = life.form === FORM.heart ? (life.time * 0.86) % 1 : 1;
  const pulse = beat < 0.16 ? Math.sin((beat / 0.16) * Math.PI) : beat > 0.22 && beat < 0.42 ? 0.6 * Math.sin(((beat - 0.22) / 0.2) * Math.PI) : 0;
  const rock = life.form === FORM.moon ? 3.2 * Math.sin(life.time * 0.9)
    : life.form === FORM.star ? 5 * Math.sin(life.time * 0.8)
      : life.form === FORM.bell ? 7 * Math.sin(life.time * 3.6) * (0.35 + 0.65 * Math.exp(-((life.time - life.burstAt) * 0.55))) : 0;
  const grown = 1 + pulse * 0.05;

  canvas.save();
  canvas.translate(life.x + life.push * 0.5, life.y + life.float);
  canvas.rotate(life.rotate + rock * life.change, 0, life.form === FORM.bell ? -24 : 16);
  // It squashes against the air beneath it.
  canvas.translate(0, R);
  canvas.scale(life.scaleX * life.breathX * grown, life.scaleY * life.breathY * grown);
  canvas.translate(0, -R);

  const hoopWidth = HALO_RX + 14 * Math.sin(Math.PI * life.change);
  const hoop = changing && life.split < 0.5;
  const hoopAlpha = hoop ? Math.min(1, life.hoop + life.change * 9, (1 - life.change) * 7) : 0;
  if (hoop) ring(canvas, kit, life.hoopY, hoopWidth, hoopWidth * 0.27, hoopAlpha, 1.3, -1);

  // ── Behind it ──
  const sun = present(life, FORM.sun);
  if (sun > 0.01) {
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * 360 + life.time * 9;
      const length = (i % 2 ? 4.4 : 7) * sun * (0.9 + 0.1 * Math.sin(life.time * 2.2 + i));
      canvas.save();
      canvas.rotate(angle, 0, 0);
      canvas.drawLine(0, -21.4, 0, -21.4 - length, stroke(kit, materialOf(FORM.sun, tone).mid, 0.94 * sun, 2.5));
      canvas.restore();
    }
  }
  const sprout = present(life, FORM.sprout);
  if (sprout > 0.01) {
    const sway = 5 * Math.sin(life.time * 1.6) + life.rotate * 0.8;
    canvas.save();
    canvas.translate(0, -18);
    canvas.rotate(sway, 0, 0);
    const stem = Skia.PathBuilder.Make().moveTo(0, 3).quadTo(-1, -4, 0, -9 * sprout).build();
    canvas.drawPath(stem, stroke(kit, LEAF.dark, sprout, 1.9));
    canvas.translate(0, -8.4 * sprout);
    if (!kit.shaders.leaf) kit.shaders.leaf = Skia.Shader.MakeLinearGradient({ x: 14, y: -9 }, { x: 0, y: 2 }, [LEAF.lit, LEAF.dark], [0, 1], TileMode.Clamp);
    for (const side of [1, -1]) {
      canvas.save();
      canvas.scale(side * sprout, sprout * (side < 0 ? 0.88 : 1));
      canvas.rotate(-(1 - sprout) * 50 + 3 * Math.sin(life.time * 2.3 + side), 0, 0);
      kit.fill.setShader(kit.shaders.leaf);
      kit.fill.setAlphaf(sprout);
      canvas.drawPath(kit.leaf, kit.fill);
      canvas.restore();
    }
    canvas.restore();
  }
  const bell = present(life, FORM.bell);
  if (bell > 0.01) {
    const gold = materialOf(FORM.bell, tone);
    canvas.drawCircle(rock * -0.5, 21.5, 3.9 * bell, flat(kit, gold.dark, bell));
    canvas.drawCircle(0, -25.5, 2.9 * bell, stroke(kit, gold.dark, bell, 1.7));
  }

  // ── The three pearls it thinks as ──
  if (life.split > 0.01) {
    const wave = (delay: number) => {
      const p = (((life.time - delay) / 1.9) % 1 + 1) % 1;
      return COMPANION_THINKING_Y * (p < 0.62 ? Math.sin((p / 0.62) * Math.PI) : -0.16 * Math.sin(((p - 0.62) / 0.38) * Math.PI));
    };
    const outer = (s: number) => 0.72 + (COMPANION_SPHERE_SCALE - 0.72) * s;
    pearl(canvas, kit, tone, -COMPANION_SPLIT_X * life.splitLeft, wave(0) * life.splitLeft, outer(life.splitLeft), Math.min(1, life.splitLeft * 2));
    pearl(canvas, kit, tone, COMPANION_SPLIT_X * life.splitRight, wave(0.48) * life.splitRight, outer(life.splitRight), Math.min(1, life.splitRight * 2));
    canvas.translate(0, wave(0.24) * life.split);
    const s = 1 + (COMPANION_SPHERE_SCALE - 1) * life.split;
    canvas.scale(s, s);
  }

  // ── Body ──
  const path = moving(life, kit);
  const paintBody = (form: number) => {
    kit.fill.setShader(bodyShader(kit, form, tone));
    kit.fill.setAlphaf(1);
    canvas.drawPath(path, kit.fill);
  };
  if (hoop && life.before !== life.form) {
    // Above the halo it is already what it will be.
    canvas.save();
    canvas.clipRect(Skia.XYWHRect(-60, life.hoopY, 120, 120), ClipOp.Intersect, true);
    paintBody(life.before);
    canvas.restore();
    canvas.save();
    canvas.clipRect(Skia.XYWHRect(-60, -60, 120, life.hoopY + 60), ClipOp.Intersect, true);
    paintBody(life.form);
    canvas.restore();
  } else {
    paintBody(life.form);
  }
  canvas.save();
  canvas.clipPath(path, ClipOp.Intersect, true);
  spot(canvas, kit, 'spec', WHITE, -9.8, -13.8, 13, 8.5, 0.42);
  // Light comes back up from below, in its own color.
  spot(canvas, kit, lightKey, now.glow, 9, 23, 20, 13, 0.34);
  kit.line.setBlendMode(BlendMode.Screen);
  canvas.drawPath(path, stroke(kit, WHITE, 0.07, 6.4));
  canvas.drawPath(path, stroke(kit, WHITE, 0.09, 3.6));
  canvas.drawPath(path, stroke(kit, WHITE, 0.12, 1.5));
  kit.line.setBlendMode(BlendMode.SrcOver);
  const book = present(life, FORM.book);
  if (book > 0.01) {
    const { dark } = materialOf(FORM.book, tone);
    spot(canvas, kit, 'fold', dark, 0, 3, 3.6, 24, 0.6 * book);
    canvas.drawLine(0, -11, 0, 20, stroke(kit, dark, 0.5 * book, 0.6));
    for (const side of [-1, 1]) {
      for (let i = 0; i < 2; i += 1) {
        const y = 10.6 + i * 3.4;
        const words = Skia.PathBuilder.Make().moveTo(side * 7, y - 1.2).quadTo(side * 15, y - 2.8, side * (i ? 19 : 24), y - 1.4 + (i ? 0 : 0.6)).build();
        canvas.drawPath(words, stroke(kit, dark, 0.42 * book, 0.8));
      }
    }
  }
  if (bell > 0.01) {
    const { dark } = materialOf(FORM.bell, tone);
    const lip = Skia.PathBuilder.Make().moveTo(-22, 13).quadTo(0, 17.5, 22, 13).build();
    canvas.drawPath(lip, stroke(kit, dark, 0.5 * bell, 0.9));
  }
  canvas.restore();

  // The face is part of the surface, so it goes around the edge with it.
  canvas.save();
  canvas.clipPath(path, ClipOp.Intersect, true);
  // It keeps its old colors until the halo is over its eyes, which are shut by then.
  const worn = changing && life.hoopY < 0 ? life.before : life.form;
  faceOf(canvas, kit, life, look.talking && whole > 0.9, Math.max(0, 1 - life.split * 2.6), materialOf(worn, tone), lightKeyOf(worn, tone));
  canvas.restore();

  const moon = present(life, FORM.moon);
  if (moon > 0.01) {
    const size = moon * (3.4 + 0.7 * Math.sin(life.time * 2.4));
    canvas.save();
    canvas.translate(13.5, -6.5);
    canvas.scale(size, size);
    canvas.drawPath(kit.sparkle, flat(kit, HALO_GOLD, moon));
    canvas.restore();
  }
  const star = present(life, FORM.star);
  if (star > 0.01) {
    for (let i = 0; i < 3; i += 1) {
      const twinkle = Math.max(0, Math.sin(life.time * 1.7 + i * 2.1));
      canvas.save();
      canvas.translate([-27, 28, 22][i], [-15, -9, 21][i]);
      canvas.scale(2.6 * twinkle, 2.6 * twinkle);
      canvas.drawPath(kit.sparkle, flat(kit, now.glow, star * twinkle));
      canvas.restore();
    }
  }

  if (hoop) ring(canvas, kit, life.hoopY, hoopWidth, hoopWidth * 0.27, hoopAlpha, 1.3, 1);
  canvas.restore();

  haloOf(canvas, kit, life, look.halo);
  burstOf(canvas, kit, life, now.glow);
}
