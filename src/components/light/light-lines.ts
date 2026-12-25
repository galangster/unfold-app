import { Skia, type SkRuntimeEffect } from '@shopify/react-native-skia';
import { logBugError } from '@/lib/bug-logger';

/**
 * The hand every moving line in the app is drawn by, for the graphics chip:
 * hairlines, each with a softer, brighter stretch running along it. Lengths are
 * in points. Needs `u_px`, one pixel in points.
 *
 * `smoothstep` with its larger edge first, and `pow` of a number below zero,
 * mean nothing on some phones, though a browser draws them.
 */
export const LINE_KIT = `
// A line this far away, this wide, with an edge one pixel soft.
float ink(float d, float w) { return clamp((w * 0.5 + u_px * 0.5 - d) / u_px, 0.0, 1.0); }
// A brighter stretch running along a line: soft in front, long behind.
float comet(float s, float tail) {
  float p = fract(s);
  return pow(p, tail) * (1.0 - smoothstep(0.90, 1.0, p));
}
// A line goes out before it reaches the sides. x is 0 to 1 across the page.
float ends(float x) { return smoothstep(0.0, 0.16, x) * (1.0 - smoothstep(0.84, 1.0, x)); }
// The light coming into a place that has stood there all along: where \`at\` is 0 it is first, where it is 1 it is last.
float reached(float at, float told) { return smoothstep(at * 0.5, at * 0.5 + 0.5, told); }
// Less than one step of color, scattered, so a wide soft light has no bands in it.
float3 grain(float2 p) { return float3((fract(52.9829189 * fract(dot(p / u_px, float2(0.06711056, 0.00583715)))) - 0.5) / 255.0); }
`;

/** A finger on moving lines: up to four touches (`useRipples`), each a soft ring of light that goes out and is gone. */
export const TOUCH_KIT = `
uniform float3 u_touch0;   // where, and how far it has gone out: 0 to 1
uniform float3 u_touch1;
uniform float3 u_touch2;
uniform float3 u_touch3;
uniform float u_hush;      // 1 where nothing may move: the light comes up under the finger and goes
// How strong it is: up at once but softly, then a long time going.
float felt(float gone) { return smoothstep(0.0, 0.12, gone) * (1.0 - gone) * (1.0 - gone); }
// How far from the ring a place is. It sets out fast and comes to rest.
float past(float r, float gone) { return r - 230.0 * (1.0 - (1.0 - gone) * (1.0 - gone)); }
// The light a touch gives a place this far from it.
float ring(float r, float gone) {
  if (gone >= 1.0) { return 0.0; }
  float d = past(r, gone);
  float under = exp(-r * r / 2600.0);
  return felt(gone) * mix(exp(-d * d / 1700.0) + under * (1.0 - gone) * 0.8, under * 1.6, u_hush);
}
// The swell that goes with it, up and down through 0.
float swelling(float r, float gone) {
  if (gone >= 1.0 || u_hush > 0.5) { return 0.0; }
  float d = past(r, gone);
  return felt(gone) * exp(-d * d / 2600.0) * cos(d * 0.075);
}
`;

/** What `LightField` tells every shader drawn in it, and the line kit. A shader adds its own uniforms and `main`. */
export const FIELD_KIT = `
uniform float2 u_size;    // the page, in points
uniform float u_t;        // seconds
uniform float u_px;
uniform float3 u_line;
uniform float3 u_light;
uniform float3 u_page;
uniform float u_paper;    // 1 on a light page
${LINE_KIT}
// The page, the light on it, and the line over both. Solid, because thin color over a clear ground shifts in hue.
half4 lay(float2 p, float glow, float line) {
  float3 col = mix(u_page, u_light, clamp(glow, 0.0, 1.0));
  col = mix(col, u_line, clamp(line, 0.0, 1.0));
  return half4(half3(col + grain(p)), 1.0);
}
`;

/** Small stars that beat slowly, for a sky with depth. Goes after `FIELD_KIT`. */
export const DUST_KIT = `
float hash(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }

// One star in some of the squares of a grid.
float dust(float2 p, float size, float far) {
  float2 cell = floor(p / size);
  float much = hash(cell + far);
  if (much < 0.52) { return 0.0; }
  float2 spot = (cell + 0.15 + 0.7 * float2(hash(cell + far + 3.1), hash(cell + far + 7.7))) * size;
  float r = length(p - spot);
  float beat = 0.72 + 0.28 * sin(u_t * (0.5 + much) + much * 40.0);
  return ink(r, 1.0 + (much - 0.52) * 2.8) * (much - 0.2) * beat;
}
`;

const made = new Map<string, SkRuntimeEffect | null>();

/** Made once for each source; `name` is for the report if it fails. Null on a phone that can't make it, where the screen goes without. */
export function lineEffect(name: string, source: string): SkRuntimeEffect | null {
  const known = made.get(source);
  if (known !== undefined) return known;
  let effect: SkRuntimeEffect | null = null;
  let reason: unknown = new Error('No shader came back');
  try { effect = Skia.RuntimeEffect.Make(source); } catch (error) { reason = error; }
  if (!effect) void logBugError('light-lines', reason, undefined, { element: name });
  made.set(source, effect);
  return effect;
}
