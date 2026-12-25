import type { SkRuntimeEffect } from '@shopify/react-native-skia';
import { FIELD_KIT, lineEffect } from '@/components/light/light-lines';
import { Firelight, Sunlit } from '@/constants/light';

/** A color of ours as a shader writes it. */
const written = (hex: string) => `float3(${[1, 3, 5].map((at) => (parseInt(hex.slice(at, at + 2), 16) / 255).toFixed(3)).join(', ')})`;
const WARM = written(Sunlit.warm);
const COALS = written(Firelight.coals);
const BODY = written(Firelight.body);
const TONGUE = written(Firelight.tongue);
const TIP = written(Firelight.tip);
const HEART = written(Firelight.heart);
const FAR = written(Firelight.far);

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

/** What the lands at night share: stars, and one sun with a small white heart in a wide soft light. */
const SKY = `
float hash(float2 q) { return fract(sin(dot(q, float2(12.9898, 78.233))) * 43758.5453); }
float stars(float2 p) {
  float2 cell = floor(p / 46.0);
  float2 inside = (fract(p / 46.0) - 0.5) * 46.0 - (float2(hash(cell), hash(cell + 7.3)) - 0.5) * 34.0;
  float s = step(0.66, hash(cell + 3.1)) * (1.0 - smoothstep(0.4, 1.1, length(inside)));
  return s * (0.22 + 0.4 * hash(cell + 5.7)) * (0.75 + 0.25 * sin(u_t * 1.1 + hash(cell) * 40.0));
}
float3 sunlit(float3 col, float2 p, float2 at, float on, float soft) {
  float r = length(p - at);
  col = mix(col, u_light, on * (0.40 * exp(-r * r / 32000.0) + 0.42 * exp(-r / (30.0 + soft * 3.0))));
  return mix(col, ${WARM}, on * (1.0 - smoothstep(max(0.0, 4.0 - soft * 0.4), 20.0 + soft, r)) * (1.0 - soft * 0.03));
}
`;

/** Praying a psalm. An army camped all around the words at night, which draws back as the reader prays it as their own. */
const CAMP = `${SKY}
uniform float2 u_mid;     // the middle of the words
uniform float2 u_half;    // how far from there they reach
uniform float u_calm;     // 0 surrounded, 1 the fires have drawn back

half4 main(float2 p) {
  float3 col = u_page + u_light * stars(p) * mix(0.25, 0.8, u_calm);
  float2 q = (p - u_mid) / u_half;
  float er = length(q);
  // The light that was in the words all along goes out from them.
  col = mix(col, u_light, exp(-er * er * 1.5) * mix(0.05, 0.24, u_calm));
  float m = (er - 1.05) / 0.17 - u_t * 0.05;
  float id = floor(m + 0.5);
  float near = u_calm * 2.4;
  float seen = smoothstep(1.0, 1.2, er) * (1.0 - smoothstep(near * 0.7, near + 0.01, er)) * exp(-(er - 1.0) * 1.3);
  float2 g = q / (u_half * max(er, 0.01));
  float d = abs(m - id) * 0.17 / max(length(g), 0.0001);
  float line = ink(d, 1.0) * (0.14 + 0.6 * comet(atan(q.y, q.x) / 6.2831853 * (mod(id, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.04 + id * 0.381, 5.0)) * seen;

  float push = 1.16 + u_calm * 0.62;
  float3 ember = mix(u_light, ${COALS}, 0.5);
  float glow = 0.0; float flame = 0.0;
  for (int k = 0; k < 22; k++) {
    float i = float(k);
    float th = (i + 0.35 * sin(i * 4.7)) / 22.0 * 6.2831853;
    float out_ = push + 0.07 * sin(i * 2.4);
    float2 v = p - u_mid - float2(cos(th), sin(th)) * u_half * out_;
    if (abs(v.x) < 60.0 && abs(v.y) < 60.0) {
      float alive = 0.72 + 0.28 * sin(u_t * 2.4 + i * 2.4);
      float r2 = dot(v, v);
      glow += (0.34 * exp(-r2 / 420.0) + 0.10 * exp(-r2 / 90.0)) * alive;
      float up = clamp(-v.y / 13.0, 0.0, 1.0);
      float sway = sin(u_t * 2.1 + i * 1.7 - up * 2.0) * 2.4 * up;
      float wide = mix(2.6, 0.5, up);
      flame += exp(-(v.x - sway) * (v.x - sway) / (wide * wide)) * smoothstep(-3.0, 0.0, -v.y) * (1.0 - smoothstep(0.6, 1.0, up)) * alive;
    }
  }
  float left = mix(1.0, 0.34, u_calm);
  col = mix(col, ember, clamp(glow * left, 0.0, 0.8));
  col = mix(col, ${FAR}, clamp(flame * left, 0.0, 1.0));
  col = mix(col, u_light, clamp(line, 0.0, 1.0));
  return half4(half3(col + grain(p)), 1.0);
}
`;

/** Lament. A valley at dusk, and the sun coming up out of the bottom of it. */
const VALLEY = `${SKY}
uniform float u_rim;      // where the way down starts
uniform float u_deep;     // how far down it goes
uniform float u_side;     // how far from the sides it starts and ends
uniform float u_dusk;
uniform float u_dawn;

float floorAt(float x) {
  float t = clamp((x - u_side) / (u_size.x - u_side * 2.0), -0.12, 1.12);
  float way = t < 0.0 ? t * 1.27 : pow(max(t, 0.0), 0.92);
  return u_rim + u_deep * sin(3.14159265 * way);
}
half4 main(float2 p) {
  float crest = floorAt(p.x);
  float low = u_rim + u_deep;
  float2 at = float2(u_size.x * 0.5, mix(low + 60.0, u_rim - 20.0, u_dawn));
  float3 col = u_page + u_light * stars(p) * (1.0 - u_dusk) * (1.0 - u_dawn * 0.7);
  col = mix(col, u_light, 0.17 * u_dusk * exp(-p.y / (u_size.y * 0.25)));
  col = sunlit(col, p, at, u_dawn, 0.0);
  float under = smoothstep(-0.5, 0.5, (p.y - crest) / max(u_px, 0.34));
  if (under > 0.0) {
    float3 land = u_page + u_light * 0.03 * u_dawn;
    float ahead = floorAt(p.x + 1.0);
    float x = p.x / u_size.x;
    float lines = 0.0;
    for (int k = 0; k < 9; k++) {
      float i = float(k); float n = i / 8.0;
      float f = mix(crest, low + 6.0, n * 0.62) + i * (9.0 + i * 1.5) + sin(x * (4.6 - n) + u_t * 0.18 + i * 0.7) * 4.0 * n;
      float slope = (ahead - crest) * (1.0 - n * 0.62);
      float d = abs(p.y - f) / sqrt(1.0 + slope * slope);
      if (d < 9.0) {
        float run = comet(x * 0.5 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.032 + i * 0.381, 5.0);
        float away = (p.x - at.x) / 120.0;
        float lit = exp(-away * away) * u_dawn;
        lines = max(lines, (ink(d, 1.0) * (0.12 + 0.12 * u_dawn + run * mix(0.45, 0.75, u_dawn) + lit * 0.4) + exp(-d * d / 10.0) * run * 0.12) * (1.0 - n * 0.75));
      }
    }
    col = mix(col, mix(land, u_light, lines), under);
  }
  return half4(half3(col + grain(p)), 1.0);
}
`;

/** Examen. The day's sun over still water, on its way from one edge of the day to the other. */
const DAYARC = `${SKY}
uniform float2 u_sun;
uniform float u_level;    // the horizon
uniform float u_round;    // how wide the day's way is, from its middle
uniform float u_high;     // 0 at the edges of the day, 1 at noon

half4 main(float2 p) {
  float on = 0.62 + 0.38 * u_high;
  float3 col;
  if (p.y < u_level) {
    col = u_page + u_light * stars(p) * (1.0 - u_high) * 0.8;
    col = sunlit(col, p, u_sun, on, 0.0);
    float2 v = p - u_sun; float r = length(v);
    float gap = 44.0; float m = (r - 52.0) / gap; float id = floor(m + 0.5); float d = abs(m - id) * gap;
    float turn = mod(id, 2.0) < 1.0 ? 1.0 : -1.0;
    float run = comet(atan(v.y, v.x) / 6.2831853 * turn - u_t * 0.032 + id * 0.381, 5.0);
    float ring = ink(d, 1.0) * (0.08 + run * 0.5) * step(-0.5, m) * exp(-r / 170.0);
    float2 a = p - float2(u_size.x * 0.5, u_level);
    float way = ink(abs(length(a) - u_round), 1.0) * (0.26 + 0.6 * comet(atan(-a.y, -a.x) / 3.14159265 * 0.5 - u_t * 0.036, 5.0));
    col = mix(col, u_light, clamp(max(ring, way), 0.0, 1.0));
    col = mix(u_page, col, smoothstep(0.0, 150.0, p.y));
  } else {
    float lines = 0.0;
    for (int k = 0; k < 8; k++) {
      float i = float(k); float f = u_level + 3.0 + i * (4.0 + i * 1.15) + sin(p.x * 0.018 + u_t * 0.5 + i * 1.7) * 0.25 * i;
      float d = abs(p.y - f);
      float wide = (26.0 + i * 13.0) * (1.0 + 0.22 * sin(i * 2.4 + u_t * 0.8));
      float path = (p.x - u_sun.x) / wide;
      float run = comet(p.x / u_size.x * 0.5 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.036 + i * 0.381, 5.0);
      lines = max(lines, ink(d, 1.0) * (0.10 + exp(-path * path) * 0.85 * on + run * 0.3) * ends(p.x / u_size.x) * (1.0 - i / 8.5));
    }
    float s = (p.x - u_sun.x) / 150.0;
    col = mix(u_page, u_light, exp(-s * s) * exp(-(p.y - u_level) / 34.0) * 0.20 * on);
    col = mix(col, u_light, clamp(lines, 0.0, 1.0));
  }
  return half4(half3(col + grain(p)), 1.0);
}
`;

/** Prophets. Three ranges of hills, and a focus that goes from the near one to the far one. */
const RANGES = `${SKY}
uniform float u_focus;    // 0 the near hills, 2 the far ones
uniform float3 u_crest;   // how low each range stands: near, middle, far
uniform float u_sunY;

float crestOf(float k, float x) {
  if (k < 0.5) return u_crest.x - 30.0 * sin(x * 5.2 + 0.4) - 12.0 * sin(x * 9.4 + 2.0);
  if (k < 1.5) return u_crest.y - 30.0 * sin(x * 6.4 - 1.5) - 10.0 * sin(x * 3.1 + 1.0);
  return u_crest.z - 26.0 * sin(x * 5.6 + 2.6) - 9.0 * sin(x * 11.0 + 0.6);
}
half4 main(float2 p) {
  float x = p.x / u_size.x;
  float far = abs(2.0 - u_focus);
  float2 at = float2(u_size.x * 0.5, u_sunY - u_focus * 4.0);
  float3 col = u_page + u_light * stars(p) * 0.6;
  col = sunlit(col, p, at, 0.72 + 0.28 * smoothstep(0.0, 2.0, u_focus), far * 6.0);
  for (int j = 0; j < 3; j++) {
    float k = 2.0 - float(j);
    float off = abs(k - u_focus); float soft = off * 5.0;
    float c = crestOf(k, x) + u_focus * (k < 0.5 ? 26.0 : k < 1.5 ? 11.0 : 2.0);
    float under = smoothstep(-0.5 - soft, 0.5 + soft, p.y - c);
    if (under > 0.0) {
      float3 land = mix(u_page, u_light, (k < 0.5 ? 0.012 : k < 1.5 ? 0.05 : 0.12) * exp(-max(p.y - c, 0.0) / 60.0) + (k < 0.5 ? 0.0 : 0.02 * k));
      float slope = (crestOf(k, x + 0.0026) - crestOf(k, x)) / (0.0026 * u_size.x);
      float lines = 0.0;
      for (int q = 0; q < 7; q++) {
        float i = float(q); float n = i / 6.0;
        float swell = sin(x * (5.0 - n) + u_t * 0.16 + i * 0.8 + k) * 3.0 * n;
        float f = c + i * (9.0 + i * 1.7) * (k < 0.5 ? 0.62 : 1.0) + swell;
        float d = abs(p.y - f) / sqrt(1.0 + slope * slope);
        float run = comet(x * 0.5 * (mod(i + k, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.036 + i * 0.381 + k * 0.21, 5.0);
        float w = 0.7 + soft * 0.8;
        float hair = mix(ink(d, q == 0 ? 1.3 : 1.0), exp(-d * d / (w * w * 2.0)) / (1.0 + soft * 0.85), smoothstep(0.0, 0.12, off));
        lines = max(lines, hair * ((q == 0 ? 0.62 : 0.22) + run * 0.75) * (1.0 - n * 0.92) * mix(1.0, 0.75, min(off, 1.0)));
      }
      col = mix(col, mix(land, u_light, clamp(lines, 0.0, 1.0)), under);
    }
  }
  return half4(half3(col + grain(p)), 1.0);
}
`;

/** Storytelling. A fire of rising threads, with its light on the ground. */
const FIRE = `${SKY}
uniform float2 u_base;
uniform float u_scale;    // 1 is a fire 176 points tall
uniform float u_flare;    // 1 as a new line is told, then back to 0

half4 main(float2 at) {
  float3 col = u_page + u_light * stars(at) * 0.35 * (1.0 - smoothstep(u_base.y * 0.2, u_base.y * 0.6, at.y));
  float2 p = (at - u_base) / u_scale;
  float breath = 1.0 + 0.05 * sin(u_t * 1.7) + 0.03 * sin(u_t * 2.9 + 1.0) + 0.35 * u_flare;
  float2 g = (p + float2(0.0, 40.0)) / float2(1.0, 1.15); float r = length(g);
  float3 ember = mix(u_light, ${COALS}, 0.45);
  col = mix(col, ember, clamp((0.34 * exp(-r * r / 26000.0) + 0.26 * exp(-r / 60.0)) * breath, 0.0, 1.0));
  // Rings of light on the ground around it.
  float2 e = float2(p.x, (p.y - 4.0) * 4.6); float er = length(e);
  float m = (er - 66.0) / 34.0; float id = floor(m + 0.5);
  float ground = ink(abs(m - id) * 34.0 * u_scale / (1.0 + 3.6 * abs(e.y) / max(er, 1.0)), 1.0) * step(-0.5, m) * smoothstep(0.0, 6.0, p.y + 10.0 + er * 0.1);
  ground *= (0.12 + 0.6 * comet(atan(e.y, e.x) / 6.2831853 - u_t * 0.036 + id * 0.381, 5.0)) * exp(-er / 130.0) * breath;
  float h = -p.y / 176.0;
  float lines = 0.0; float body = 0.0;
  if (h > -0.02 && h < 1.25 && abs(p.x) < 90.0) {
    float hh = clamp(h, 0.0, 1.25);
    float sway = (sin(hh * 4.2 - u_t * 1.3) * 9.0 + sin(hh * 7.5 - u_t * 2.1 + 1.3) * 4.5) * hh;
    float env = 47.0 * pow(max(sin(3.14159265 * min(1.0, pow(hh + 0.035, 0.58) * 0.94)), 0.0), 1.1);
    float bx = (p.x - sway) / max(env, 1.0);
    body = exp(-bx * bx * 2.4) * (1.0 - smoothstep(0.05, 1.02, hh)) * smoothstep(-0.02, 0.05, h);
    for (int k = 0; k < 13; k++) {
      float i = float(k); float n = i / 6.0 - 1.0;
      float tall = 1.18 - 0.55 * n * n + 0.10 * sin(u_t * 1.2 + i * 2.4) + 0.12 * u_flare;
      float hk = hh / tall;
      float ek = 47.0 * pow(max(sin(3.14159265 * min(1.0, pow(hk + 0.035, 0.58) * 0.94)), 0.0), 1.1);
      float cross_ = sin(hh * 5.0 - u_t * 0.7 + i * 1.9) * 0.16;
      float x = sway + ek * (n + cross_ * (1.0 - n * n) * 2.0);
      float lean = 0.35 + 0.8 * abs(n) * (hk < 0.12 ? 1.6 : 0.6);
      float d = abs(p.x - x) / sqrt(1.0 + lean * lean) * u_scale;
      float run = comet(hk * 0.75 - u_t * 0.26 + i * 0.381, 2.6);
      float there = (1.0 - smoothstep(0.72, 1.0, hk)) * smoothstep(-0.02, 0.03, h);
      lines = max(lines, (ink(d, 1.2) * (0.34 + run * 0.8) + exp(-d * d / 9.0) * run * 0.30) * there);
    }
  }
  col = mix(col, ${BODY}, clamp(body * 0.52 * breath, 0.0, 1.0));
  float heart = length((p + float2(0.0, 26.0)) / float2(1.0, 1.5));
  col = mix(col, ${HEART}, exp(-heart * heart / 330.0) * 0.86);
  col = mix(col, mix(${TONGUE}, ${TIP}, body), clamp(lines, 0.0, 1.0));
  col = mix(col, u_light, clamp(ground, 0.0, 1.0));
  return half4(half3(col + grain(at)), 1.0);
}
`;

const SOURCES = { rings: RINGS, horizon: HORIZON, strings: STRINGS, camp: CAMP, valley: VALLEY, dayarc: DAYARC, ranges: RANGES, fire: FIRE } as const;
export type FieldName = keyof typeof SOURCES;

/** The lines behind each method, drawn by `LightField`. Null on a phone that cannot make them, where the page goes without. */
export const fieldEffect = (name: FieldName): SkRuntimeEffect | null => lineEffect(`method-${name}`, FIELD_KIT + SOURCES[name]);
