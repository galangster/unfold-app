import { LINE_KIT } from '@/components/light/light-lines';
import { PATH_LAND } from '@/components/light/path-shader';
import { CLOTH, MOST_PARTS, REACH, TONES, WEIGHTS } from '@/lib/doors/model';

/**
 * What the tower and its doors are drawn with. They stand in real space, which
 * Skia has none of, so these are written for the graphics chip itself (GLSL ES
 * 3.00) and drawn by `door-painter`. The hand is the same as everywhere: dark
 * solids, hairlines, a brighter stretch running along each.
 */

/** The app's own shaders are written for Skia. The same words, as this chip spells them. */
const spelled = (source: string) => source
  .replace(/\b(?:float|half)([234])\b/g, 'vec$1')
  .replace(/\bhalf\b/g, 'float');

const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

const INKS = `
uniform float u_px;
uniform float u_t;
uniform vec3 u_line;
uniform vec3 u_light;
uniform vec3 u_page;
uniform vec3 u_warm;
${spelled(LINE_KIT)}
vec3 lay(float glow, float line, float core) {
  vec3 col = mix(u_page, u_light, clamp(glow, 0.0, 1.0));
  col = mix(col, u_line, clamp(line, 0.0, 1.0));
  return mix(col, u_warm, clamp(core, 0.0, 1.0));
}
// The page's own point here, from its top left corner.
vec2 here(float tall) { return vec2(gl_FragCoord.x, tall / u_px - gl_FragCoord.y) * u_px; }
`;

/**
 * The cloths of the tent (0 roof, 1 and 2 its flaps) and of the veil (3 and 4
 * its halves). u is across, v is up from the foot, and q is how far it is open.
 */
const CLOTHS = `
uniform float u_open;
uniform float u_t;
float calm(float x) { x = clamp(x, 0.0, 1.0); return x * x * x * (x * (x * 6.0 - 15.0) + 10.0); }
vec3 roof(float u, float v) {
  float x = mix(-1.75, 1.75, u);
  float a = abs(x);
  return vec3(x, 2.28 + 0.95 * exp(-a * 2.3) - 0.20 * a + 0.02 * sin(u * 20.0), mix(0.42, -1.1, v) + 0.12 * (1.0 - min(1.0, a)));
}
vec3 flap(float u, float v, float s, float q) {
  float inner = mix(0.015, 0.70, q);
  // Gathered at the waist.
  float waist = (v - 0.42) / 0.26;
  float held = inner + 0.30 * exp(-waist * waist) * q * q - 0.24 * q * max(v - 0.42, 0.0) / 0.58;
  float x = mix(held, 1.62, u);
  float top = 2.28 + 0.95 * exp(-x * 2.3) - 0.20 * x;
  float sway = sin(u_t * 0.5 + u * 3.0 + s) * 0.014 * (1.0 - v);
  return vec3(s * x + sway, v * top, 0.34 + (0.05 + 0.05 * q) * sin(u * 44.0) * (0.4 + 0.6 * (1.0 - v)) + 0.05 * sin(u * 13.0 + s) - 0.10 * u);
}
// Torn in two from top to bottom (Matthew 27:51): the tear is always widest above.
vec3 veil(float u, float v, float s, float q) {
  float down = calm(q * 1.55 - (1.0 - v) * 0.62);
  float edge = 0.80 * down * (0.62 + 0.38 * v) + 0.035 * sin(v * 31.0) * down * (1.0 - down * 0.4) + 0.018 * sin(v * 77.0) * down + 0.004;
  float x = mix(edge, 1.22, u);
  float fold = (0.045 + 0.05 * q) * sin(u * 50.0 + s) + 0.03 * sin(u * 17.0);
  return vec3(s * x + 0.008 * sin(u_t * 0.6 + v * 4.0) * (1.0 - v), v * 3.35, 0.05 + fold * (1.0 - v * 0.25) + 0.12 * exp(-u * 7.0) * q * (1.0 - v));
}
vec3 cloth(int kind, vec2 at) {
  if (kind == 0) { return roof(at.x, at.y); }
  if (kind < 3) { return flap(at.x, at.y, kind == 1 ? -1.0 : 1.0, 0.10 + 0.90 * u_open); }
  return veil(at.x, at.y, kind == 3 ? -1.0 : 1.0, 0.06 + 0.94 * u_open);
}
`;

const STANDS = `
uniform mat4 u_lens;
uniform mat4 u_stand;                  // where the door or the tower stands
uniform mat4 u_part[${MOST_PARTS}];    // where each moving part of it is
uniform float u_mirror;                // -1 for the picture of it in the floor
mat4 placed(float part) { return part < ${CLOTH}.0 ? u_stand * u_part[int(part + 0.5)] : u_stand; }
vec3 shaped(vec3 at, float part) { return part < ${CLOTH}.0 ? at * ${REACH}.0 : cloth(int(part + 0.5) - ${CLOTH}, at.xy * ${REACH}.0); }
`;

const LAMP = `
uniform float u_lit;     // the light from behind it
uniform float u_dim;     // how far it has come out of the dark
uniform float u_mirror;
uniform vec3 u_lamp;
`;

export const SOLID = {
  vertex: `${HEAD}
layout(location = 0) in vec3 a_at;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec2 a_made;     // which part, and what of
layout(location = 3) in float a_tone;
out vec3 v_world;
out vec3 v_normal;
out vec3 v_at;
out vec3 v_own;
flat out float v_of;
out float v_tone;
${CLOTHS}
${STANDS}
void main() {
  vec3 at = shaped(a_at, a_made.x);
  vec3 normal = a_normal;
  if (a_made.x >= ${CLOTH}.0) {
    int kind = int(a_made.x + 0.5) - ${CLOTH};
    vec2 uv = a_at.xy * ${REACH}.0;
    normal = normalize(cross(cloth(kind, uv + vec2(0.006, 0.0)) - at, cloth(kind, uv + vec2(0.0, 0.012)) - at));
  }
  mat4 stand = placed(a_made.x);
  vec4 world = stand * vec4(at, 1.0);
  v_world = world.xyz;
  v_normal = mat3(stand) * normal;
  v_at = at;
  v_own = normal;
  v_of = a_made.y;
  v_tone = a_tone / ${TONES}.0;
  world.y *= u_mirror;
  gl_Position = u_lens * world;
}`,
  fragment: `${HEAD}
in vec3 v_world;
in vec3 v_normal;
in vec3 v_at;
in vec3 v_own;
flat in float v_of;
in float v_tone;
uniform vec3 u_eye;
out vec4 color;
${INKS}
${LAMP}
// Lines at every whole number of f, this many pixels wide, each with its own light. Where they would crowd they go out.
float rule(float f, float s, float wide, out float run) {
  float w = max(fwidth(f), 1e-5);
  float id = floor(f + 0.5);
  run = comet(s + id * 0.381 - u_t * 0.05, 5.0);
  return (1.0 - smoothstep(wide * 0.5, wide * 0.5 + 1.0, abs(f - id) / w)) * (1.0 - smoothstep(0.22, 0.55, w));
}
void main() {
  vec3 n = normalize(v_normal);
  if (!gl_FrontFacing) { n = -n; }
  vec3 to = u_lamp - v_world;
  float far = length(to);
  float inner = max(dot(n, to / far), 0.0) * exp(-far * far / 7.0) * u_lit;
  float key = max(dot(n, normalize(vec3(-0.55, 0.60, 0.62))), 0.0);
  float rim = pow(1.0 - min(abs(dot(n, normalize(u_eye - v_world))), 1.0), 3.0);
  float up = mix(0.42, 1.0, smoothstep(0.0, 2.8, v_world.y));
  float body = (0.022 + pow(key, 1.5) * 0.42 + rim * 0.12) * up * v_tone;

  vec3 a = abs(v_own);
  vec2 q = a.z > 0.62 ? v_at.xy : (a.x > 0.62 ? v_at.zy : v_at.xz);
  float run = 0.0;
  float l = 0.0;
  if (v_of > 0.5) {
    float r;
    if (v_of < 1.5) {          // stone, laid in rows
      float row = floor(q.y / 0.31);
      l = rule(q.y / 0.31, q.x * 0.4, 1.0, run);
      l = max(l, rule(q.x / 0.62 + mod(row, 2.0) * 0.5 + 0.23 * sin(row * 4.7), 0.0, 1.0, r) * 0.8) * 0.55;
    } else if (v_of < 2.5) {   // wood, in planks
      float plank = floor(q.x / 0.24);
      l = rule(q.x / 0.24, q.y * 0.3, 1.2, run);
      float grown = q.x * 17.0 + sin(q.y * 2.1 + plank * 2.3) * 0.9 + sin(q.y * 5.3 + plank * 5.1) * 0.22;
      l = max(l, rule(grown, q.y * 0.35, 0.7, r) * 0.34);
      run = max(run, r * 0.7);
    } else if (v_of < 3.5) {   // stone worn into strands
      l = rule(q.y * 7.0 + sin(q.x * 2.6 + q.y * 0.9) * 1.2 + sin(q.x * 5.7 - q.y * 1.3) * 0.3, q.x * 0.3, 0.9, run) * 0.6;
    } else if (v_of < 4.5) {   // water, standing
      float seam = 0.17 * sin(v_at.y * 1.75 + 0.5) * (0.4 + v_at.y * 0.25);
      float f = a.z < 0.62
        ? v_at.y * 7.0 + sin(v_at.z * 4.0 + u_t * 0.3 + v_at.y) * 0.5
        : abs(v_at.x - seam) * 8.0 + sin(v_at.y * 2.3 - u_t * 0.22 + v_at.z * 2.0) * 0.55;
      l = rule(f, v_at.y * 0.32, 1.1, run) * 0.9;
    } else {                   // rock
      l = rule(q.y * 5.2 + sin(q.x * 1.9 + v_at.z * 3.0) * 1.1 + sin(q.x * 4.3 + q.y * 1.7) * 0.42, q.x * 0.25, 0.8, run) * 0.42;
    }
  }
  float glow = body + inner * 0.62 * (0.5 + 0.5 * v_tone);
  float line = l * (0.10 + key * 0.42 * up + inner * 1.1 + run * (0.35 + 0.5 * inner)) * u_dim;
  vec3 col = lay(glow * u_dim, line, inner * inner * 0.35 * u_dim) + grain(gl_FragCoord.xy * u_px);
  color = vec4(col, (u_mirror < 0.0 ? 0.55 * exp(-v_world.y * 0.85) : 1.0) * smoothstep(0.0, 0.25, u_dim));
}`,
};

/** Every line is a thin strip turned to the reader, as wide near as far, a little in front of the edge it lies on. */
export const LINES = {
  vertex: `${HEAD}
layout(location = 0) in vec2 a_corner;   // which side of the line, and which end
layout(location = 1) in vec3 a_from;
layout(location = 2) in vec2 a_made;     // which part, and how wide
layout(location = 3) in vec3 a_to;
uniform vec2 u_view;
uniform float u_wide;
out vec3 v_world;
out float v_side;
out float v_half;
flat out float v_weight;
${CLOTHS}
${STANDS}
void main() {
  mat4 stand = placed(a_made.x);
  vec4 from = stand * vec4(shaped(a_from, a_made.x), 1.0);
  vec4 to = stand * vec4(shaped(a_to, a_made.x), 1.0);
  bool end = a_corner.y > 0.5;
  from.y *= u_mirror;
  to.y *= u_mirror;
  vec4 a = u_lens * from;
  vec4 b = u_lens * to;
  // One that goes on past the reader ends just before them.
  float close = 0.03;
  float starts = a.w < close ? clamp((close - a.w) / max(b.w - a.w, 1e-4), 0.0, 1.0) : 0.0;
  float ends = b.w < close ? clamp((close - b.w) / max(a.w - b.w, 1e-4), 0.0, 1.0) : 0.0;
  bool unseen = max(a.w, b.w) <= close;
  vec4 whole = a;
  a = mix(a, b, starts);
  b = mix(b, whole, ends);
  v_world = end ? mix(to.xyz, from.xyz, ends) : mix(from.xyz, to.xyz, starts);
  v_world.y *= u_mirror;
  vec2 along = (b.xy / max(b.w, 0.01) - a.xy / max(a.w, 0.01)) * u_view;
  float far = length(along);
  along = far > 1e-5 ? along / far : vec2(1.0, 0.0);
  v_weight = a_made.y / ${WEIGHTS}.0;
  v_half = u_wide * 0.5 * v_weight + 0.75;
  v_side = a_corner.x * v_half;
  vec4 at = end ? b : a;
  at.xy += vec2(-along.y, along.x) * v_side * 2.0 / u_view * at.w;
  // As deep as a place just nearer to the reader.
  float near = max(at.w - 0.014, 0.001);
  at.z = (u_lens[2][2] * -near + u_lens[3][2] + u_lens[2][2] * u_lens[3][3]) / near * at.w;
  gl_Position = unseen ? vec4(2.0, 2.0, 2.0, 1.0) : at;
}`,
  fragment: `${HEAD}
in vec3 v_world;
in float v_side;
in float v_half;
flat in float v_weight;
out vec4 color;
${INKS}
${LAMP}
void main() {
  float inked = clamp(v_half - abs(v_side), 0.0, 1.0);
  float far = length(u_lamp - v_world);
  float near = exp(-far * far / 5.0) * u_lit;
  float up = mix(0.5, 1.0, smoothstep(0.0, 3.0, v_world.y));
  float run = comet(v_world.y * 0.22 + v_world.x * 0.13 - u_t * 0.055, 6.0);
  float strong = clamp((0.34 * up + near * 0.8 + run * 0.42) * min(v_weight, 1.2), 0.0, 1.0);
  color = vec4(mix(u_line, u_warm, clamp(near * 0.9 + run * 0.4, 0.0, 1.0)), inked * strong * u_dim * (u_mirror < 0.0 ? 0.5 * exp(-v_world.y * 0.85) : 1.0));
}`,
};

/** The land behind a door is the land the series is made in, seen from where it will be seen. */
const LAND = spelled(PATH_LAND).replace('vec4 main(vec2 p)', 'vec4 path_land(vec2 p)');

export const WAY = (clipped: boolean) => ({
  vertex: `${HEAD}
layout(location = 0) in vec3 a_at;
uniform mat4 u_lens;
uniform mat4 u_stand;
uniform float u_deep;
uniform float u_lift;
out vec2 v_way;
void main() {
  v_way = a_at.xy;
  gl_Position = u_lens * u_stand * vec4(a_at.x, a_at.y + u_lift, u_deep, 1.0);
}`,
  fragment: `${HEAD}
in vec2 v_way;
uniform vec2 u_shift;    // so that the door keeps looking at the middle of the land as it turns
uniform float u_gain;    // how far it has come out of the dark
uniform float u_flood;   // light so strong that the land is hardly seen
uniform vec2 u_fades;
uniform vec2 u_gap;
out vec4 color;
${LAND}
void main() {
  ${clipped ? 'if (v_way.x < u_gap.x || v_way.x > u_gap.y) { discard; }' : ''}
  vec2 p = vec2(gl_FragCoord.x, u_size.y / u_px - gl_FragCoord.y) * u_px;
  vec3 land = path_land(p + u_shift).rgb;
  color = vec4(mix(u_page, mix(land, u_light, clamp(u_flood * 0.62, 0.0, 1.0)), u_gain), 1.0 - smoothstep(u_fades.x, u_fades.y, v_way.y));
}`,
});

/** Once the reader is through, the land is all there is. */
export const PAGE_LAND = {
  vertex: `${HEAD}
layout(location = 0) in vec2 a_at;
void main() { gl_Position = vec4(a_at, 0.0, 1.0); }`,
  fragment: `${HEAD}
out vec4 color;
${LAND}
void main() { color = path_land(vec2(gl_FragCoord.x, u_size.y / u_px - gl_FragCoord.y) * u_px); }`,
};

/** The night behind the tower, with the light that comes round it from an open door. */
export const SKY = {
  vertex: PAGE_LAND.vertex,
  fragment: `${HEAD}
uniform vec2 u_size;
uniform vec2 u_middle;
uniform float u_open;
uniform float u_stars;
uniform float u_foot;
out vec4 color;
${INKS}
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  vec2 p = here(u_size.y);
  vec2 v = p - u_middle;
  float r = length(v * vec2(1.0, 0.92));
  float glow = (exp(-r * r / 21000.0) * 0.20 + exp(-r / 150.0) * 0.10) * (0.35 + u_open);
  float m = r / 34.0 - u_t * 0.07;
  float id = floor(m + 0.5);
  float d = abs(m - id) * 34.0;
  // Straight below the middle has no angle of its own.
  float run = r < 1.0 ? 0.0 : comet(atan(v.x, -v.y) / 6.28318 * (mod(id, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.04 + id * 0.381, 4.0);
  float line = (ink(d, 1.0) * (0.16 + run * 1.1) + exp(-d * d / 12.0) * run * 0.2) * smoothstep(110.0, 190.0, r) * exp(-r / 170.0) * (0.45 + u_open * 1.5);
  vec2 c = floor(p / 46.0);
  vec2 o = vec2(hash(c * 7.13 + 3.0), hash(c * 3.71 + 11.0)) * 0.8 + 0.1;
  float q = length(p - (c + o) * 46.0);
  line += step(0.60, hash(c * 5.3 + 1.7)) * (ink(q, 1.4) * 0.6 + exp(-q * q / 6.0) * 0.10) * (0.45 + 0.4 * sin(u_t * 0.6 + hash(c) * 30.0)) * u_stars * (1.0 - smoothstep(u_foot - 90.0, u_foot, p.y));
  float above = 1.0 - smoothstep(u_foot - 2.0, u_foot + 40.0, p.y);
  color = vec4(lay(glow * mix(0.3, 1.0, above), line * above, 0.0) + grain(p), 1.0);
}`,
};

/** How many doors can light the floor at once: the one in front, and the one coming round. */
export const FLOOR_LIGHTS = 2;

/** The floor: dark, with fine furrows, and the light that falls out of each door in the shape of its opening. */
export const FLOOR = {
  vertex: `${HEAD}
layout(location = 0) in vec2 a_at;
uniform mat4 u_lens;
out vec2 v_at;
void main() {
  v_at = a_at * 30.0;
  gl_Position = u_lens * vec4(v_at.x, 0.0, v_at.y, 1.0);
}`,
  fragment: `${HEAD}
in vec2 v_at;
uniform float u_come;
uniform vec4 u_door[${FLOOR_LIGHTS}];   // where it stands, and the sine and cosine of its turn
uniform vec4 u_gap[${FLOOR_LIGHTS}];    // left, right, height, how strong
uniform float u_bars[${FLOOR_LIGHTS}];
out vec4 color;
${INKS}
void main() {
  float spill = 0.0;
  float near = 0.0;
  for (int i = 0; i < ${FLOOR_LIGHTS}; i++) {
    vec4 door = u_door[i];
    vec4 gap = u_gap[i];
    if (gap.w <= 0.0) { continue; }
    vec2 d = v_at - door.xy;
    float x = d.x * door.w - d.y * door.z;
    float z = d.x * door.z + d.y * door.w;
    near = max(near, exp(-dot(d, d) * 0.32) * gap.w * 0.5);
    if (z < 0.05) { continue; }
    // From a lamp a step and a half behind the opening: what is lit here is what can be seen of it.
    float px = x * 1.5 / (z + 1.5);
    float py = 2.0 * z / (z + 1.5);
    float soft = 0.035 + z * 0.045;
    float inside = smoothstep(gap.x - soft, gap.x + soft, px) * (1.0 - smoothstep(gap.y - soft, gap.y + soft, px)) * (1.0 - smoothstep(gap.z - 0.1, gap.z + 0.12, py));
    if (u_bars[i] > 0.0) {
      float bar = abs(fract(px / 0.20 + 0.25) - 0.5);
      inside *= mix(1.0, smoothstep(0.06, 0.06 + soft * 2.4, 0.5 - bar), u_bars[i] * exp(-z * 0.35));
    }
    float ray = 0.82 + 0.18 * sin(px * 19.0 + 1.3) * sin(px * 7.0 + u_t * 0.12);
    spill = max(spill, inside * ray * exp(-z * 0.27) * gap.w);
  }
  float dist = length(v_at - vec2(0.0, 0.4));
  float f = v_at.y * 2.9 + sin(v_at.x * 0.9 + v_at.y * 0.6) * 0.55 + sin(v_at.x * 2.3 - v_at.y * 0.8 + u_t * 0.10) * 0.16;
  float w = max(fwidth(f), 1e-4);
  float id = floor(f + 0.5);
  float furrow = (1.0 - smoothstep(0.5, 1.5, abs(f - id) / w)) * (1.0 - smoothstep(0.25, 0.6, w));
  float run = comet(v_at.x * 0.12 * (mod(id, 2.0) < 1.0 ? 1.0 : -1.0) + id * 0.381 + u_t * 0.04, 4.0);
  float away = exp(-dist * dist / 22.0) * u_come;
  float line = furrow * (0.12 + run * 0.42 + spill * 0.75 + near * 0.3) * (away + spill * 0.6);
  color = vec4(lay(spill * 0.62 + near * 0.07 * u_come, line, spill * spill * 0.42) + grain(gl_FragCoord.xy * u_px), 0.84);
}`,
};

/** The tower's own small windows. */
export const WINDOWS = {
  vertex: `${HEAD}
layout(location = 0) in vec3 a_at;
uniform mat4 u_lens;
uniform mat4 u_stand;
void main() { gl_Position = u_lens * u_stand * vec4(a_at, 1.0); }`,
  fragment: `${HEAD}
uniform float u_lit;
uniform vec3 u_page;
uniform vec3 u_light;
out vec4 color;
void main() { color = vec4(mix(u_page, u_light, u_lit), 1.0); }`,
};

/** Light that lies in the air before an open door. It is added to what is there. */
export const GLOW = {
  vertex: `${HEAD}
layout(location = 0) in vec2 a_at;
uniform mat4 u_lens;
uniform mat4 u_stand;
out vec2 v_at;
void main() {
  v_at = a_at;
  gl_Position = u_lens * u_stand * vec4(a_at.x * 2.7, 1.25 + a_at.y * 2.9, 0.7, 1.0);
}`,
  fragment: `${HEAD}
in vec2 v_at;
uniform vec3 u_light;
uniform float u_lit;
out vec4 color;
void main() {
  float d = length(v_at);
  float a = (exp(-d * d * 5.5) * 0.55 + exp(-d * 3.4) * 0.30) * (1.0 - smoothstep(0.7, 1.0, d));
  color = vec4(u_light * a * u_lit, 1.0);
}`,
};

/** Dust in that light, coming out to meet the reader. */
export const DUST = {
  vertex: `${HEAD}
layout(location = 0) in vec4 a_seed;
uniform mat4 u_lens;
uniform mat4 u_stand;
uniform float u_t;
uniform float u_lit;
uniform float u_dot;
out float v_lit;
void main() {
  float life = fract(a_seed.w + u_t * (0.045 + 0.03 * a_seed.x));
  vec4 at = u_lens * u_stand * vec4((a_seed.x - 0.5) * 1.1 * (1.0 + life * 1.6) + sin(u_t * 0.4 + a_seed.y * 9.0) * 0.08, 0.15 + a_seed.y * 2.0 + life * 0.5, -0.1 + life * 3.0, 1.0);
  v_lit = sin(life * 3.1416) * u_lit * (0.35 + 0.65 * a_seed.z);
  gl_Position = at;
  gl_PointSize = u_dot * (0.5 + a_seed.z) / max(at.w, 0.2);
}`,
  fragment: `${HEAD}
in float v_lit;
uniform vec3 u_warm;
out vec4 color;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  color = vec4(u_warm * exp(-d * d * 4.0) * (1.0 - smoothstep(0.8, 1.0, d)) * v_lit, 1.0);
}`,
};
