import type { SkRuntimeEffect } from '@shopify/react-native-skia';
import { FIELD_KIT, lineEffect } from '@/components/light/light-lines';

/**
 * Lectio divina. Still water around the words that were chosen: rings spread
 * from them, draw close while the reader holds, then open and go on opening.
 */
const RINGS = `
uniform float2 u_at;      // the middle of the chosen words
uniform float u_clear;    // how far from there the words reach
uniform float u_wave;     // where the reading light is, before anything is chosen
uniform float u_reading;  // how much of that light there is
uniform float u_chosen;
uniform float u_held;
uniform float u_rest;
uniform float u_spread;   // how many rings have set out since the rest began

half4 main(float2 p) {
  float2 v = p - u_at;
  float r = length(v);
  float across = (p.x - u_size.x * 0.5) / u_size.x;

  // Before a choice: a soft light goes down the page at the pace of reading.
  float down = (p.y - u_wave) / 64.0;
  float glow = exp(-down * down) * exp(-across * across * 7.0) * 0.10 * (1.0 - u_chosen) * u_reading;

  // After it: the light gathers behind the words.
  float wide = u_size.x * mix(0.30, 0.62, u_rest);
  glow += exp(-r * r / (wide * wide)) * (0.13 * u_chosen + 0.10 * u_held + 0.12 * u_rest);

  // The rings come out with the choice and never cross the words.
  float gap = mix(36.0, 40.0, u_rest);
  float inner = mix(max(206.0, u_clear), u_clear, max(u_rest, u_held * u_held * (3.0 - 2.0 * u_held)));
  float front = u_chosen * (length(u_size) + 220.0);
  float m = (r - inner) / gap - u_spread;
  float id = floor(m + 0.5);
  float d = abs(m - id) * gap;
  float turn = mod(id, 2.0) < 1.0 ? 1.0 : -1.0;
  float speed = 0.05 + 0.03 * fract(id * 0.618);
  float run = comet(atan(v.y, v.x) / 6.2831853 * turn - u_t * speed + id * 0.381, 5.0);
  float seen = smoothstep(inner - gap * 0.5, inner + gap * 0.6, r) * (1.0 - smoothstep(front - 220.0, front, r));
  seen *= exp(-(r - inner) / mix(150.0, 250.0, max(u_held, u_rest)));
  float strength = (0.16 + 0.22 * u_held + 0.20 * u_rest) + run * (0.45 + 0.35 * u_held + 0.45 * u_rest);
  // The rings nearest the light warm a little as it reaches them.
  float rim = (r - front) / 120.0;
  float edge = exp(-rim * rim) * (1.0 - u_chosen) * u_chosen * 0.6;
  float line = (ink(d, 1.0) * (strength + edge) + exp(-d * d / 12.0) * run * (0.10 + 0.16 * u_rest)) * seen;
  // Quiet where the header and the last words are.
  line *= smoothstep(u_size.y * 0.13, u_size.y * 0.24, p.y);
  return lay(p, glow * mix(1.0, 1.7, u_paper), line);
}
`;

/**
 * Poetry. One stretch of hills at night and in the morning. The line between
 * them is the reader's finger, and the lines of the land run straight through.
 */
const HORIZON = `
uniform float u_split;    // where night ends, from the left
uniform float u_morning;  // how much of the page is morning
uniform float u_top;      // the crest of the first hill
uniform float3 u_paperTone;
uniform float3 u_gold;    // the light, on paper
uniform float3 u_deep;    // a line, on paper

float hash(float2 q) { return fract(sin(dot(q, float2(12.9898, 78.233))) * 43758.5453); }

half4 main(float2 p) {
  float x = p.x / u_size.x;
  float day = smoothstep(-0.5, 0.5, (p.x - u_split) / max(u_px, 0.34));
  float tall = u_size.y - u_top;
  // The land: a long hill, highest where the sun comes up, with a slow swell in it.
  float crest = u_top + 34.0 * cos((x - 0.56) * 4.6) * -1.0 + 34.0;

  float2 sunAt = float2(u_size.x * 0.56, u_top + 60.0 - u_morning * 104.0);
  float away = length(p - sunAt);
  float3 gold = min(u_gold * float3(1.22, 1.16, 1.12), float3(1.0));
  float3 dawn = mix(u_paperTone, gold, 0.16 + 0.52 * smoothstep(0.1, 1.0, p.y / u_size.y));
  dawn = mix(dawn, u_paperTone, exp(-away * away / 26000.0) * 0.75);
  float sun = (1.0 - smoothstep(22.0, 27.0, away));
  dawn = mix(dawn, float3(1.0), max(sun, exp(-away / 26.0) * 0.7) * smoothstep(0.04, 0.4, u_morning));
  // The night is not empty: a few stars, none of them loud.
  float2 cell = floor(p / 46.0);
  float2 inside = (fract(p / 46.0) - 0.5) * 46.0 - (float2(hash(cell), hash(cell + 7.3)) - 0.5) * 34.0;
  float star = step(0.66, hash(cell + 3.1)) * (1.0 - smoothstep(0.4, 1.1, length(inside)));
  star *= (0.22 + 0.4 * hash(cell + 5.7)) * (0.75 + 0.25 * sin(u_t * 1.1 + hash(cell) * 40.0));
  float aside = (p.x - u_size.x * 0.56) / (u_size.x * 0.5);
  float warm = exp(-aside * aside) * exp(-abs(p.y - u_top - 40.0) / 90.0);
  float3 dark = u_page + u_light * (star * step(p.y, crest) + warm * 0.10);

  float lines = 0.0;
  float under = smoothstep(-0.5, 0.5, (p.y - crest) / max(u_px, 0.34));
  // Nothing is drawn above the first line.
  if (p.y > crest - 10.0) {
    for (int k = 0; k < 9; k++) {
      float i = float(k); float n = i / 8.0;
      float swell = sin(x * (4.2 - n * 1.6) + u_t * (0.20 - n * 0.06) + i * 0.7) * 5.0 * n + sin(x * 7.4 - u_t * 0.16 + i * 1.3) * 2.2 * n;
      float f = mix(crest, u_top + 40.0, n * 0.75) + i * (15.0 + i * 1.5) + swell;
      float d = abs(p.y - f);
      if (d < 9.0) {
        float run = comet(x * 0.5 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.055 + i * 0.381, 5.0);
        float fade = 1.0 - smoothstep(0.5, 1.0, n);
        lines = max(lines, (ink(d, k == 0 ? 1.2 : 1.0) * (0.26 + run * 0.74) + exp(-d * d / 10.0) * run * 0.20) * fade);
      }
    }
  }
  dark = mix(mix(dark, u_page + u_light * 0.045, under), u_light, lines);
  dawn = mix(mix(dawn, mix(u_paperTone, gold, 0.62), under), u_deep, lines * 0.85);

  // Where they meet, the morning spills back over the night.
  float back = u_split - p.x;
  float open = smoothstep(0.0, 14.0, u_split) * smoothstep(0.0, 6.0, u_size.x - u_split + 6.0);
  dark = mix(dark, u_gold, exp(-max(back, 0.0) / 34.0) * 0.42 * open);
  float beam = exp(-abs(back) / 1.4) * (0.55 + 0.45 * comet(p.y / u_size.y * 0.8 - u_t * 0.12, 3.0)) * open;
  float3 col = mix(mix(dark, dawn, day), float3(1.0), beam * 0.9);
  return half4(half3(col + grain(p)), 1.0);
}
`;

/**
 * A story. One string is pulled down and the ones beneath give way under it,
 * closer and closer. Let go, they all ring, each a little after the last, and
 * light comes up through them.
 */
const STRINGS = `
uniform float u_rest;     // where the first string lies
uniform float u_pull;     // how far it is drawn, in points
uniform float u_since;    // seconds since it was let go, or below zero
uniform float u_gone;     // 0 to 1, once it is let go
uniform float u_water;    // where the rest settle after that

half4 main(float2 p) {
  float tight = clamp(u_pull / 240.0, 0.0, 1.0);
  float ringing = step(0.0, u_since);
  float line = 0.0;
  float bloom = 0.0;
  // Nothing is drawn above the first line.
  if (p.y > u_rest - 32.0) {
    for (int k = 0; k < 9; k++) {
      float i = float(k); float n = i / 8.0;
      // The first is tied to its pegs. The rest run off the page.
      float half_ = u_size.x * 0.5 + (k == 0 ? -24.0 : 24.0);
      float u = (p.x - u_size.x * 0.5) / half_;
      float base = u_rest + i * (24.0 + i * 1.7);
      // Let go, they sink out from behind the words and lie at the foot of the page like water.
      if (k > 0) base = mix(base, u_water + (i - 1.0) * (17.0 + i * 1.6), u_gone);
      // How far this one is pushed. Each gives a little less than the one above.
      float deep = max(0.0, u_pull - i * 17.0);
      float soft = 0.03 + i * 0.035;
      float bend = sqrt(u * u + soft * soft);
      float full = sqrt(1.0 + soft * soft);
      float shape = clamp((full - bend) / (full - soft), 0.0, 1.0);
      // They leave and rejoin the level without a corner.
      float eased = min(1.0, i * 0.34);
      float round_ = shape * shape * (3.0 - 2.0 * shape);
      float steep = mix(1.0, 6.0 * shape * (1.0 - shape), eased);
      shape = mix(shape, round_, eased);
      float f = base + deep * shape;
      float slope = deep * (u / bend) / (full - soft) / half_ * steep;
      // Let go, a slow swell passes down through them, like water after a stone.
      float s = u_since - i * 0.16;
      if (ringing > 0.5 && s > 0.0) {
        float along = (u * 0.5 + 0.5) * 3.14159265;
        f += sin(s * 2.4) * exp(-s * 0.75) * 15.0 * pow(0.86, i) * sin(along) * step(abs(u), 1.0);
      }
      float d = abs(p.y - f) / sqrt(1.0 + slope * slope);
      float first = k == 0 ? 1.0 : 0.0;
      float side = mix(ends(p.x / u_size.x), step(abs(u), 1.0), first);
      // Clear of the last words on the page.
      side *= mix(1.0, (1.0 - smoothstep(u_size.y - 84.0, u_size.y - 60.0, f)), u_gone);
      if (d < 14.0) {
        float run = comet((k == 0 ? abs(u) * 0.5 : p.x / u_size.x * 0.5 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0)) - u_t * mix(0.07, 0.11, tight) + i * 0.381, 5.0);
        float quiet = mix(0.30 - 0.20 * n, 0.95, first) + tight * 0.22 * (1.0 - n);
        // The light lies in the middle of the water, wider as it comes near.
        float path = (p.x - u_size.x * 0.5) / (u_size.x * mix(0.10, 0.34, n) * (1.0 + 0.25 * sin(i * 2.4 + u_t * 0.8)));
        quiet += exp(-path * path) * 0.8 * (1.0 - first) * u_gone * u_gone;
        float glow = exp(-d * d / 12.0) * (run * 0.20 + first * (0.10 + 0.22 * tight));
        line = max(line, (ink(d, mix(1.0, 1.6, first)) * (quiet + run * mix(0.55, 0.25, u_gone)) + glow) * side);
      }
    }
  }
  // The two pegs.
  float peg = min(length(p - float2(24.0, u_rest)), length(p - float2(u_size.x - 24.0, u_rest)));
  line = max(line, ink(max(peg - 3.0, 0.0), 1.0));
  // Tension warms the place it is pulled to; letting go fills the page.
  float2 v = p - float2(u_size.x * 0.5, u_rest + u_pull * 0.92);
  bloom += exp(-dot(v, v) / 9000.0) * 0.20 * tight;
  float2 w = (p - float2(u_size.x * 0.5, u_rest)) / float2(u_size.x * 0.62, u_size.x * 0.52);
  float flash = ringing * exp(-max(u_since, 0.0) * 0.8) * 0.10;
  bloom += exp(-dot(w, w)) * u_gone * (0.20 + flash);
  return lay(p, bloom * mix(1.0, 1.6, u_paper), line);
}
`;

const SOURCES = { rings: RINGS, horizon: HORIZON, strings: STRINGS } as const;
export type FieldName = keyof typeof SOURCES;

/** The lines behind each method, drawn by `LightField`. Null on a phone that cannot make them, where the page goes without. */
export const fieldEffect = (name: FieldName): SkRuntimeEffect | null => lineEffect(`method-${name}`, FIELD_KIT + SOURCES[name]);
