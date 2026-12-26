import { FIELD_KIT, lineEffect } from '@/components/light/light-lines';
import type { Way } from '@/lib/listening/choices';

/** How far back the hills go. Each is a stretch of what has been said. */
const HILLS = 26;
/** One hill for this much of the voice, and how much of it each one spans to either side (seconds). */
export const HILL = { every: 0.62, spans: 1.3 } as const;

const KIT = `${FIELD_KIT}
uniform float u_mid;      // the middle of the scene, which is not the page's where the words stand beside it
uniform float u_in;       // the scene coming in, 0 to 1
uniform float u_voice;    // how loud the voice is now
uniform float u_slow;     // the same, as slow as a breath
uniform float u_play;     // 1 while it speaks
uniform float u_told;     // how much of the reading has been heard
uniform float u_end;      // after the last word, 0 to 1
uniform float u_hush;     // 1 where nothing may move
float dice(float2 p) { return fract(52.9829189 * fract(dot(p, float2(0.06711056, 0.00583715)))); }
float way_round(float2 v) { return atan(v.x, v.y) / 6.28318; }
// Small stars down to a height on the page. Each has its own slow time.
float stars(float2 p, float foot) {
  float2 cell = floor(p / 46.0);
  float2 at = float2(dice(cell * 7.13 + 3.0), dice(cell * 3.71 + 11.0)) * 0.8 + 0.1;
  float on = step(0.60, dice(cell * 5.3 + 1.7));
  float d = length(p - (cell + at) * 46.0);
  return on * (ink(d, 1.4) * 0.6 + exp(-d * d / 6.0) * 0.10) * (0.45 + 0.4 * sin(u_t * 0.6 + dice(cell) * 30.0)) * (1.0 - smoothstep(foot - 120.0, foot, p.y));
}
// The page, the light and the lines on it, and what burns brighter than a line.
half4 shine(float2 p, float glow, float line, float core) {
  float3 col = mix(u_page, u_light, clamp(glow * u_in * (1.0 + u_paper * 0.35), 0.0, 1.0));
  col = mix(col, u_line, clamp(line * u_in, 0.0, 1.0));
  float hot = clamp(core * u_in, 0.0, 1.0);
  // On paper the brightest light is the light itself: white would be a hole in the page.
  float3 bright = mix(mix(u_line, float3(1.0, 0.985, 0.95), hot), u_light, u_paper);
  return half4(half3(mix(col, bright, hot) + grain(p)), 1.0);
}
`;

/** Psalm 119:130, "The unfolding of Your words gives light". A light that rests on the word being said. */
const WORDS = `${KIT}
uniform float4 u_word;    // the word: its middle, its foot, how wide it is, and where its line begins
half4 main(float2 p) {
  float dy = p.y - (u_word.y - 6.0);
  float dx = p.x - u_word.x;
  float alive = mix(0.45, 1.0, u_play) * (1.0 - u_end);
  float mid = p.x - u_mid;
  float glow = exp(-dy * dy / 2600.0 - dx * dx / 21000.0) * (0.15 + 0.20 * u_slow)
    + exp(-dy * dy / 620.0 - dx * dx / (700.0 + u_word.z * u_word.z * 0.5)) * (0.10 + 0.22 * u_voice)
    + exp(-dy * dy / 30000.0 - mid * mid / 90000.0) * 0.07;
  // The light has come along the line to here, and no further.
  float d = abs(p.y - (u_word.y + 9.0));
  float to = u_word.x + u_word.z * 0.5;
  float s = clamp((p.x - u_word.w) / max(to - u_word.w, 1.0), 0.0, 1.0);
  float on = step(u_word.w, p.x) * (1.0 - smoothstep(to - 3.0, to + 2.0, p.x));
  float line = ink(d, 0.9) * on * (0.08 + 0.80 * s * s * s) + exp(-d * d / 9.0) * on * s * s * s * s * 0.22;
  // On paper the words are the dark part, so the light stays paler behind them.
  return shine(p, glow * alive * mix(0.56, 0.36, u_paper), line * alive, 0.0);
}
`;

/** Psalm 19:4, "their voice goes out into all the earth". What is said becomes the land, and travels to the light. */
const LAND = `${KIT}
uniform shader u_loud;    // the whole reading, side by side: how loud it was, one point for each stretch of time
uniform float u_each;     // points of it in a second
uniform float u_now;      // seconds
uniform float u_row;      // the newest hill, and how far they all have gone toward the next one's place
uniform float u_far;
// How high a hill is there. What has not been said yet is flat.
float tall(float x, float k) {
  float w = 1.0 - x * x;
  if (w <= 0.0) { return 0.0; }
  float at = (u_row - k + 0.5 + x * ${(HILL.spans / HILL.every).toFixed(3)}) * ${HILL.every.toFixed(2)};
  float said = smoothstep(0.0, 0.9, u_now - at + 0.1);
  float loud = at < 0.0 ? 0.0 : u_loud.eval(float2(at * u_each + 0.5, 0.5)).r * said;
  return loud * w * w * (3.0 - 2.0 * w) * 0.92 + 0.05 * w * w;
}
half4 main(float2 p) {
  float hz = u_size.y * 0.46;
  float ft = u_size.y * 0.815;
  float broad = min(u_size.x, 620.0);
  float2 sun = float2(u_mid, hz + 6.0 - u_told * 30.0);
  float r = length(p - sun);
  float up = 0.45 + 0.55 * u_told;
  // In a low window the words stand nearer to the sun, so its light reaches less far.
  float q = r * max(1.0, 812.0 / u_size.y);
  float glow = exp(-q * q / mix(11000.0, 26000.0, up)) * (0.26 + 0.24 * u_slow + 0.12 * u_end) + exp(-q / mix(80.0, 140.0, up)) * (0.20 + 0.16 * u_slow);
  // Dimmer where the words stand, so that gold can be read on it.
  glow *= 1.0 - 0.7 * smoothstep(0.0, 130.0, (sun.y - p.y) * max(1.0, 812.0 / u_size.y)) * (1.0 - u_paper);
  float core = exp(-r * r / 260.0) * 1.1 + exp(-r * r / 1100.0) * (0.24 + 0.30 * u_voice);
  // Rings go out from the light, as from the sun of the first morning.
  float m = r / 40.0 - u_t * 0.08;
  float id = floor(m + 0.5);
  float d = abs(m - id) * 40.0;
  float turn = mod(id, 2.0) < 1.0 ? 1.0 : -1.0;
  float run = comet(way_round(float2(p.x - sun.x, sun.y - p.y)) * turn - u_t * 0.03 + id * 0.381, 5.0);
  float line = (ink(d, 1.0) * (0.10 + run * 0.70) + exp(-d * d / 12.0) * run * 0.14) * smoothstep(26.0, 60.0, r) * exp(-r / 130.0) * (0.5 + 0.5 * u_slow);
  line += stars(p, hz) * (1.0 - u_told * 0.7) * 0.8;
  // From the nearest hill back. Where a nearer one covers the place, the rest is left out.
  float seen = 1.0;
  float g = 0.0;
  float l = 0.0;
  for (int i = 0; i < ${HILLS}; i++) {
    float k = float(i);
    float close = 1.0 - clamp((k + u_far) / ${HILLS.toFixed(1)}, 0.0, 1.0);
    float per = pow(close, 2.3);
    float y0 = mix(hz + 10.0, ft, per);
    if (p.y < y0 - 190.0 * per - 24.0) { continue; }
    if (seen < 0.004) { break; }
    float wide = broad * mix(0.30, 0.78, per);
    float row = u_row - k;
    float x = (p.x - u_mid) / wide + 0.34 * sin(row * 2.4) * smoothstep(0.05, 0.6, per);
    float born = i == 0 ? smoothstep(0.0, 1.0, u_far) : 1.0;
    float big = mix(16.0, 172.0, pow(per, 0.8)) * born;
    float t0 = tall(x, k);
    float slope = (tall(x + 0.02, k) - tall(x - 0.02, k)) * big / (0.04 * wide);
    float u = (p.y - (y0 - t0 * big)) / sqrt(1.0 + slope * slope);
    if (u < -7.0) { continue; }
    float body = clamp(u / u_px + 0.5, 0.0, 1.0);
    float side = (p.x - u_mid) / (broad * 0.46);
    float near = exp(-side * side);
    // The side of it that is turned to the sun.
    float turned = 1.0 + clamp(-slope * (u_mid - p.x) / broad * 2.2, -0.45, 0.8);
    float last = max(1.0 - per, 0.0);
    g += seen * body * (exp(-max(u, 0.0) / mix(6.0, 30.0, per)) * mix(0.34, 0.10, per) * near * turned * (0.35 + 1.2 * t0 + 0.3 * u_slow) * born
      + (exp(-r / mix(80.0, 140.0, up)) * 0.42 + exp(-r * r / 60000.0) * 0.16) * pow(last, 7.0));
    float go = comet(p.x / broad * 0.55 * (mod(row, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.04 + row * 0.37, 6.0);
    l += seen * (ink(abs(u), mix(0.7, 1.25, per)) * (mix(0.52, 0.34, per) * (0.35 + 0.65 * near) * turned + t0 * 0.9 + go * 0.45) * born * near
      + exp(-u * u / 12.0) * (t0 * 0.30 + go * 0.10) * near * born * per);
    seen *= 1.0 - body;
  }
  float gone = 1.0 - smoothstep(u_size.y * 0.80, u_size.y * 0.835, p.y);
  return shine(p, (g + glow * seen) * gone, (l + line * seen) * gone, core * seen);
}
`;

/**
 * Psalm 147:4, "He calls them each by name". The sky that the stars of a reading
 * stand in, and the light on the one being said. The stars themselves lie over it.
 */
const SKY = `${KIT}
uniform float u_pole;     // how far down the sky turns
uniform float3 u_star;    // the star being said: where, and how lit
uniform float3 u_last;    // the one before it, going out
float2 lit_star(float2 q, float l) {
  float e = dot(q, q);
  if (e > 9000.0) { return float2(0.0); }
  float ray = exp(-abs(q.x) * 1.6 - abs(q.y) * 0.085) + exp(-abs(q.y) * 1.6 - abs(q.x) * 0.085);
  return float2(exp(-e / 620.0) * l * (0.35 + 0.26 * u_voice), exp(-e / 90.0) * l * (0.30 + 0.35 * u_voice) + ray * l * 0.5);
}
half4 main(float2 p) {
  float2 v = p - float2(u_mid, u_pole);
  float r = length(v);
  float m = r / 23.0;
  float id = floor(m + 0.5);
  float d = abs(m - id) * 23.0;
  float run = comet(way_round(v) - u_t * (0.008 + 0.004 * dice(float2(id, 3.0))) + dice(float2(id, 7.0)), 7.0);
  float far = exp(-r * r / 70000.0) * (1.0 - smoothstep(u_pole * 1.62, u_pole * 1.86, p.y));
  float line = (ink(d, 0.8) * (0.055 + run * (0.34 + 0.3 * u_slow)) + exp(-d * d / 9.0) * run * 0.05) * far * smoothstep(10.0, 60.0, r);
  line += stars(p, u_size.y * 0.86) * 0.9;
  float glow = exp(-r * r / 36000.0) * (0.07 + 0.07 * u_slow + 0.16 * u_end);
  float2 now = lit_star(p - u_star.xy, u_star.z) + lit_star(p - u_last.xy, u_last.z);
  return shine(p, glow + now.x, line, now.y);
}
`;

/** Psalm 4:8, "I will lie down and sleep in peace". One flame that leans with the voice, grows small as the reading does, and goes out. */
const FLAME = `${KIT}
uniform float u_low;      // where it stands, from the top
float leaf_of(float v) {
  if (v <= 0.0 || v >= 1.0) { return 0.0; }
  float rest = 1.0 - v;
  return pow(v, 0.56) * pow(rest, 1.02) * 2.12;
}
// Leaves of light, one inside another: their lines, and what they hold.
float2 flame(float2 q, float H, float W, float under) {
  float v = q.y / H;
  float vv = clamp(v, 0.0, 1.2);
  float air = (sin(u_t * 0.9 - v * 2.1) + 0.6 * sin(u_t * 1.6 - v * 3.3 + 1.0)) * (4.0 + 9.0 * u_voice) * (1.0 - u_hush);
  float x = q.x - air * vv * vv;
  float2 o = float2(0.0);
  for (int j = 0; j < 7; j++) {
    float n = float(j);
    float s = 1.0 - n * 0.125;
    float wide = W * (1.0 - n * 0.135);
    float vj = v / s;
    float slope = (leaf_of(vj + 0.015) - leaf_of(vj - 0.015)) * wide / (0.03 * H * s);
    float e = (abs(x) - leaf_of(vj) * wide) / sqrt(1.0 + slope * slope);
    float on = smoothstep(0.0, 0.03, vj) * step(vj, 1.0);
    float go = comet(v * 0.7 - u_t * 0.16 + n * 0.29 + (x < 0.0 ? 0.5 : 0.0), 4.0);
    o.y += clamp(-e / u_px * 0.5 + 0.5, 0.0, 1.0) * on * (0.035 + 0.03 * n);
    o.x += (ink(abs(e), mix(1.2, 0.8, under)) * (0.34 + 0.07 * n + go * 0.5) + exp(-e * e / 16.0) * (0.07 + go * 0.14)) * on;
  }
  return o;
}
half4 main(float2 p) {
  float broad = min(u_size.x, 620.0);
  float R = broad * 2.3;
  float dim = 1.0 - 0.99 * u_end;
  float full = mix(1.0, 0.50, u_told);
  float down = R - length(p - float2(u_mid, u_low + R));
  float H = (196.0 + 40.0 * u_slow + 10.0 * u_voice) * full * mix(1.0, 0.10, u_end) * mix(0.35, 1.0, u_in) * min(1.0, u_low / 560.0);
  float W = (41.0 + 8.0 * u_slow) * full * mix(1.0, 0.16, u_end) * mix(0.5, 1.0, u_in) * min(1.0, u_low / 560.0);
  float2 q = float2(p.x - u_mid, u_low - p.y);
  float2 g = q - float2(0.0, H * 0.36);
  float r = length(g);
  float flick = 1.0 + (0.025 * sin(u_t * 4.3) + 0.018 * sin(u_t * 7.1)) * (1.0 - u_hush);
  float above = step(0.0, -down);
  float glow = (exp(-r * r / (34000.0 * full)) * (0.22 + 0.13 * u_slow) + exp(-r / (130.0 * full)) * (0.24 + 0.12 * u_slow)) * flick * dim;
  float m = r / 33.0 - u_t * 0.05 * (1.0 - u_hush);
  float id = floor(m + 0.5);
  float d = abs(m - id) * 33.0;
  float turn = mod(id, 2.0) < 1.0 ? 1.0 : -1.0;
  float run = comet(way_round(g) * turn - u_t * 0.03 + id * 0.381, 5.0);
  float line = (ink(d, 0.9) * (0.11 + run * 0.66) + exp(-d * d / 10.0) * run * 0.11) * smoothstep(H * 0.55, H * 0.95, r) * exp(-r / (112.0 * full + 18.0)) * (0.7 + 0.4 * u_slow) * dim * above;
  // The ground it stands on, and the flame again in it, as in dark water.
  glow *= mix(1.0, 0.30 * exp(-max(down, 0.0) / 70.0), 1.0 - above);
  line += ink(abs(down), 1.1) * exp(-q.x * q.x / (15000.0 * full)) * 0.85 * dim;
  float2 f = float2(0.0);
  float2 w = float2(0.0);
  if (abs(q.x) < W * 1.3 + 34.0) {
    if (q.y >= 0.0) {
      if (q.y < H * 1.05) { f = flame(q, H, W, 0.0); }
    } else if (q.y > -200.0) {
      w = flame(float2(q.x + sin(p.y * 0.32 - u_t * 1.3) * down * 0.045 * (1.0 - u_hush), down * 1.25), H, W, 1.0) * (1.0 - above) * exp(-max(down, 0.0) / 58.0) * 0.34;
    }
  }
  line += (f.x + w.x) * dim;
  float2 heart = (q - float2(0.0, H * 0.24)) * float2(1.0, 0.34 * W / 20.0);
  float seed = exp(-dot(heart, heart) / (W * W * 0.11 + 3.0));
  float core = (f.y * (0.55 + 0.3 * u_voice) + seed * (0.72 + 0.2 * u_voice) * above + w.y * 0.5) * mix(1.0, 0.45, u_end);
  float gone = 1.0 - smoothstep(u_size.y * 0.78, u_size.y * 0.82, p.y);
  return shine(p, glow * gone, line * gone, core * dim);
}
`;

export const SCENE_SOURCE: Record<Way, string> = { words: WORDS, land: LAND, sky: SKY, flame: FLAME };
export const sceneEffect = (way: Way) => lineEffect(`listening-${way}`, SCENE_SOURCE[way]);
