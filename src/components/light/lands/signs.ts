import type { SignName } from '@/lib/day-lands';

/** Signs that were given: in the sky, in fire, in water. */
export const SIGNS: Record<SignName, string> = {
  bow: `
// Seven arches of one bow, over water that has gone down.
half4 main(float2 p) {
  float4 c = float4(0.0);
  float lake = u_horizon - 10.0 * u_tall;
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0;
  float unit = min(1.5, u_size.x / 393.0);
  float l = 0.0; float wide = sqrt(x * x + 0.03); float swell = 0.4 + 0.6 * wide;
  for (int side = 0; side < 2; side++) {
    // Once in the sky, and once more on the water, pressed flat.
    float press = side == 0 ? 1.0 : 0.20;
    float up = side == 0 ? lake - p.y : (p.y - lake) / press;
    if (up < 0.0) { continue; }
    float r = length(float2(mid, up)); float push = length(float2(mid, up / press)) / max(r, 1.0);
    float turn = atan(up, mid) / 3.14159265;
    for (int k = 0; k < 7; k++) {
      float i = float(k); float ring = (190.0 - i * 9.5) * min(unit, 1.35);
      if (side == 1) { ring += sin(p.y * 0.22 + u_t * 0.7) * 1.6; }
      float d = abs(r - ring) / push; if (side == 1 && mod(i, 3.0) > 0.5) { continue; }
      // It is drawn from one side to the other.
      float drawn = smoothstep(0.0, 0.18, u_told * 1.45 - (1.0 - turn) - i * 0.035);
      l += strand(d, 1.0, 0.44 - abs(i - 3.0) * 0.05, comet((1.0 - turn) * 0.7 - u_t * 0.05 + i * 0.09, 4.0) * 0.8) * drawn * (side == 0 ? 1.0 : 0.42);
    }
  }
  // Between the lines the air itself is lit, most toward the outermost.
  if (p.y < lake) {
    float r = length(float2(mid, lake - p.y)); float w = min(unit, 1.35); float in_ = clamp((r - 133.0 * w) / (57.0 * w), 0.0, 1.0); float turn = atan(lake - p.y, mid) / 3.14159265;
    l += smoothstep(131.0 * w, 135.0 * w, r) * (1.0 - smoothstep(188.0 * w, 192.0 * w, r)) * (0.07 + 0.17 * in_ * in_) * (0.75 + 0.25 * sin(turn * 7.0 - u_t * 0.25)) * smoothstep(0.0, 0.3, u_told * 1.35 - (1.0 - turn));
    l += exp(-max(133.0 * w - r, 0.0) / 60.0) * step(r, 133.0 * w) * 0.07 * u_told;
  }
  float4 sky = shine(float4(0.0), min(l, 1.0) * 0.62 * u_sky);
  for (int k = 0; k < 3; k++) {
    float i = float(k) - 1.0;
    float a = x * 2.6 + i * 2.4; float more = k == 0 ? 1.6 : 1.0;
    float y = lake + 1.0 - (12.0 + 9.0 * sin(a)) * swell * more * u_tall;
    if (p.y < lake + 1.0) { sky = ground(sky, p, y, -(23.4 * cos(a) * swell + (12.0 + 9.0 * sin(a)) * 0.6 * x / wide) * more * u_tall * 2.0 / u_size.x, come(0.2 + float(k) * 0.15) * (k == 0 ? 0.70 : 1.0), float(k)); }
  }
  c = water(sky, p, lake, u_horizon + u_deep, 1.1);
  if (p.y > lake) { c = shine(c, min(l, 1.0) * u_lit * 0.8); }
  return gone(c, p);
}
`,
  bush: `
// A bush on fire that is not burned up: flame inside flame, and every leaf still there.
// One tongue of it, k of five: narrow at the foot, widest low down, bending more the higher it goes.
// x is how far off its middle line, y how wide it is there.
float2 tongue(float2 q, float n, float high, float wide, float lean) {
  float u = clamp(q.y / high, 0.0, 1.0);
  float at = n * (16.0 + 34.0 * sqrt(u + 0.01) - 16.0 * u * u) + sin(u * 4.2 - u_t * 0.55 + lean) * 8.0 * min(1.0, high / 90.0) * u * sqrt(u);
  return float2(q.x - at, wide * (0.42 + 1.75 * u) * pow(1.0 - u, 1.25));
}
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0;
  float unit = fit(102.0);
  float foot = u_horizon - 8.0 * u_tall;
  float4 c = float4(0.0);
  float2 q = float2(mid, foot - p.y) / unit;
  float warm = exp(-dot(q - float2(0.0, 34.0), (q - float2(0.0, 34.0)) * float2(1.0, 0.7)) / 3000.0) * 0.40 * u_told;
  c = shine(c, warm * u_lit);
  if (abs(q.x) < 92.0 && q.y > -3.0 && q.y < 122.0) {
    // The fire: the tallest stands behind, the small ones in front, and each holds a smaller one.
    float grown = mix(0.62, 1.0, smoothstep(0.0, 0.85, u_told)); float shown = smoothstep(0.0, 0.3, u_told) * smoothstep(1.0, 14.0, q.y);
    for (int k = 0; k < 5; k++) {
      float i = float(k); float side = mod(i, 2.0) < 1.0 ? 1.0 : -1.0; float out_ = floor((i + 1.0) / 2.0);
      float n = side * out_ * 0.62; float high = (104.0 - out_ * 25.0 - (side > 0.0 ? 5.0 * out_ : 0.0) + 2.5 * sin(u_t * 0.5 + i)) * grown; float wide = 20.0 - out_ * 2.5;
      if (q.y > high) { continue; }
      float2 a = tongue(q, n, high, wide, i * 1.9); float2 b = tongue(q + float2(0.0, 0.5), n, high, wide, i * 1.9);
      float edge = abs(a.x) - a.y; float steep = (abs(b.x) - b.y - edge) * 2.0; float d = edge / sqrt(1.0 + steep * steep);
      float body = within(d * unit) * shown;
      float heart = exp(-sq(a.x / max(a.y, 1.0)) * 1.6) * (1.0 - 0.75 * q.y / high);
      c = solid(c, dim(0.30 + 0.16 * q.y / high + 0.62 * heart), body * (0.62 + 0.32 * heart));
      float run = comet(q.y / 104.0 * 0.6 - u_t * 0.09 + i * 0.381 + (a.x > 0.0 ? 0.4 : 0.0), 4.0) * 0.8;
      c = shine(c, strand(abs(d) * unit, 1.2, 0.66, run) * shown * u_lit);
      if (q.y < high * 0.66) {
        a = tongue(q, n, high * 0.66, wide * 0.52, i * 1.9); b = tongue(q + float2(0.0, 0.5), n, high * 0.66, wide * 0.52, i * 1.9);
        edge = abs(a.x) - a.y; steep = (abs(b.x) - b.y - edge) * 2.0;
        edge /= sqrt(1.0 + steep * steep); c = shine(c, (strand(abs(edge) * unit, 0.8, 0.40, run * 0.7) + within(edge * unit) * 0.55 * (1.0 - q.y / high)) * shown * u_lit);
      }
    }
    // The bush: branches, and leaves that are as green as they were, lit from within.
    for (int k = 0; k < 11; k++) {
      float i = float(k); float n = i / 5.0 - 1.0; float e = abs(n); float high = 54.0 - 26.0 * e * e;
      float u = clamp(q.y / high, 0.0, 1.0); float root = pow(u + 0.03, 0.25);
      float at = n * 62.0 * pow(u + 0.001, 0.75) + sin(u * 7.0 + i * 2.0) * 1.6 * u; float steep = (n * 46.5 / root + cos(u * 7.0 + i * 2.0) * 11.0 * u) / high;
      float d = (q.x - at) / sqrt(1.0 + steep * steep); float w = mix(1.7, 0.4, u); float there = step(0.0, q.y) * step(q.y, high);
      c = solid(c, dim(0.04 + 0.34 * smoothstep(-w, w, -d * (n < 0.0 ? -1.0 : 1.0))), within((abs(d) - w) * unit) * there * min(1.0, u_lit * 1.4));
      c = shine(c, strand(abs(d + w * (n < 0.0 ? -1.0 : 1.0)) * unit, 0.8, 0.50, comet(u * 0.6 - u_t * 0.07 + n * 3.3, 4.0) * 0.5) * there * u_lit);
    }
    float cell = 9.0; float2 g = float2(q.x / cell, q.y / (cell * 0.84)); g.x += 0.5 * mod(floor(g.y + 0.5), 2.0); float2 near = floor(g + 0.5);
    for (int k = 0; k < 9; k++) {
      if (q.y > 74.0) { break; }
      float2 id = near + float2(mod(float(k), 3.0) - 1.0, floor(float(k) / 3.0) - 1.0);
      float2 own = fract(sin(float2(dot(id, float2(127.1, 311.7)), dot(id, float2(269.5, 183.3)))) * 43758.5453);
      float2 at = float2((id.x - 0.5 * mod(id.y, 2.0)) * cell, id.y * cell * 0.84) + (own - 0.5) * 5.0; float far = length(at / float2(66.0, 56.0));
      // Fewest at its heart, where the fire is.
      if (at.y < 9.0 || far > 0.97 || own.x * 0.9 > far * 1.25 - 0.10) { continue; }
      float2 v = q - at; float2 way = normalize(at * float2(1.0, 0.8) + float2(0.0, 6.0) + (own - 0.5) * 50.0); float turn = 0.09 * sin(u_t * 0.6 + own.y * 6.0);
      way = float2(way.x * cos(turn) - way.y * sin(turn), way.x * sin(turn) + way.y * cos(turn));
      float size = mix(9.0, 12.5, own.y); float2 w = float2(dot(v, way) + size * 0.5, dot(v, float2(-way.y, way.x)));
      c = leaf(c, w, size, size * 0.23, unit, clamp(dot(float2(-way.y, way.x), float2(0.0, 40.0) - at) / 12.0, -1.0, 1.0), (0.55 + 0.45 * u_told) * (1.05 - 0.35 * far));
    }
  }
  for (int k = 0; k < 4; k++) {
    float i = float(k);
    float y = foot + i * i * 2.4 + i * 9.0 + x * x * (10.0 - i * 6.0) * u_tall - sin(x * 4.0 + i) * 1.6;
    c = ground(c, p, y, (x * 2.0 * (10.0 - i * 6.0) * u_tall - cos(x * 4.0 + i) * 6.4) * 2.0 / u_size.x, come(i * 0.2), i);
  }
  return gone(c, p);
}
`,
  falls: `
// Deep calls to deep: one long fall of water between two cliffs.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float side = mid < 0.0 ? -1.0 : 1.0;
  float unit = min(1.5, u_size.x / 393.0);
  float pool = u_horizon + 4.0; float top = pool - 88.0 * u_tall;
  float gap = 40.0 * unit;
  float4 c = float4(0.0);
  float e = abs(mid);
  // Ledges on both sides, each further out and further down.
  for (int k = 0; k < 5; k++) {
    float i = float(k);
    float from = gap + (i < 0.5 ? 0.0 : i * 27.0 + sin(i * 2.6 + side * 1.4) * 9.0) * unit;
    float y = top + (i * 17.0 + sin(i * 1.7 + side) * 5.0 * min(i, 1.0)) * u_tall;
    float lit = wake(0.1 + i * 0.12);
    // Every ledge has a worn corner.
    float2 a = float2(from - e, y - p.y) + 6.0; float d = length(max(a, 0.0)) + min(max(a.x, a.y), 0.0) - 6.0; float level_ = smoothstep(-1.0, 1.0, a.y - a.x);
    if (p.y > pool + 1.0) { break; }
    c = solid(c, dim((0.05 + 0.34 * exp(-(e - from) / 13.0) * (0.55 + 0.45 * smoothstep(y, pool, p.y)) + 0.22 * exp(-max(p.y - y, 0.0) / 7.0) + 0.05 * exp(-(e - from) / 60.0)) * lit), within(d));
    float edge = ink(abs(d), 1.0) * mix(0.55 * exp(-max(p.y - y, 0.0) / 70.0), 0.35 + 0.65 * exp(-(e - from) / 40.0) + runs(e / u_size.x, i, 0.05) * 0.6, level_);
    // The rock is drawn in long strokes that keep to the wall.
    float m = (e - from) / (6.0 * unit); float id = floor(m + 0.5);
    float stroke = ink(abs(m - id) * 6.0 * unit, 0.7) * step(from + 2.0, e) * smoothstep(y + 2.0, y + 14.0, p.y) * (0.10 + 0.16 * fract(sin(id * 7.1 + i) * 91.7));
    c = shine(c, (edge + stroke) * lit * u_lit);
  }
  // The water: over the lip and straight down, its light falling with it.
  if (e < gap + 1.0 && p.y > top - 1.5 && p.y < pool + 2.0) {
    float down = (p.y - top) / (pool - top);
    c = solid(c, dim((0.20 + 0.26 * down + 0.10 * cos(mid / gap * 1.5)) * (0.25 + 0.75 * smoothstep(0.0, 0.5, u_told))), within(max(e - gap, top - p.y)));
    float l = 0.0;
    float m = (mid + sin(down * 3.0 - u_t * 0.6 + mid * 0.12) * 0.7) / (gap * 0.071); float id = floor(m + 0.5); float own = fract(sin(id * 12.9898 + 4.0) * 43758.5453);
    l += strand(abs(m - id) * gap * 0.071, 0.8, 0.20 + 0.22 * own, comet(down * 0.55 - u_t * mix(0.13, 0.19, own) + own * 5.0, 3.0) * 0.95) * step(0.0, down) * step(abs(id), 13.5) * (0.22 + 0.78 * smoothstep(0.0, 0.3, u_told * 1.5 - down));
    l += ink(abs(p.y - top), 1.1) * 0.9 * (1.0 - smoothstep(gap - 0.5, gap + 1.0, e));
    c = shine(c, min(l, 1.0) * u_lit);
  }
  c = water(c, p, pool, u_horizon + u_deep + 8.0, 1.3);
  // Where it lands: rings, and the light that stands over them.
  float2 q = float2(mid, (p.y - pool) * 4.2); float r = length(q);
  if (p.y > pool) {
    for (int k = 0; k < 4; k++) { float go = fract(u_t * 0.055 + float(k) * 0.25); c = shine(c, ink(abs(r - gap - go * 130.0 * unit) * 0.5, 1.0) * (1.0 - go) * smoothstep(0.0, 0.14, go) * smoothstep(0.0, 9.0, p.y - pool) * 0.75 * u_lit * u_told); }
  }
  c = shine(c, exp(-(mid * mid) / (gap * gap * 1.6) - sq((p.y - pool) / 12.0)) * 0.42 * u_lit * u_told);
  // Spray: soft heaps of it at the foot, that swell and sink.
  for (int k = 0; k < 7; k++) {
    if (e > gap * 2.6 || abs(p.y - pool) > 52.0 * unit) { break; }
    float i = float(k) - 3.0; float2 at = float2(i * gap * 0.42, pool - (7.0 + 5.0 * sin(u_t * 0.35 + i * 1.9) - i * i * 0.5) * u_tall); float size = (15.0 + 3.0 * sin(u_t * 0.28 + i * 2.7)) * unit;
    float d = length((float2(mid, p.y) - at) * float2(1.0, 1.25)) / size; if (d < 2.0) { c = shine(c, exp(-d * d * 2.2) * 0.26 * u_told * u_lit); }
  }
  return gone(c, p);
}
`,
  aurora: `
// The heavens declare it: a curtain of light that hangs over a quiet land.
float hem(float x, float i) { return sin(x * 2.1 + i * 1.3 + u_t * 0.16) * 0.55 + sin(x * 4.3 - i * 0.9 - u_t * 0.11) * 0.27 + sin(x * 7.7 + u_t * 0.07 + i * 3.0) * 0.10; }
half4 main(float2 p) {
  float x = (p.x / u_size.x - 0.5) * 2.0; float4 c = float4(0.0);
  float room = u_horizon; float l = 0.0;
  for (int k = 0; k < 3; k++) {
    float i = float(k);
    float y = room * (0.40 + i * 0.17) - hem(x, i) * room * 0.12;
    float up = (y - p.y) / (room * (0.44 - i * 0.04));
    if (up < -0.03 || up > 1.0) { continue; }
    // Folded along its hem, so its threads stand closer where it turns away.
    float turn = (hem(x + 0.01, i) - hem(x, i)) / 0.01;
    float m = (x * 44.0 + hem(x, i + 0.4) * 13.0);
    float per = (44.0 + (hem(x + 0.01, i + 0.4) - hem(x, i + 0.4)) * 1300.0) * 2.0 / u_size.x;
    float id = floor(m + 0.5); float d = abs(m - id) / max(abs(per), 0.004);
    float own = fract(sin(id * 12.9898 + i * 7.0) * 43758.5453);
    float reach = mix(0.45, 1.0, own);
    float fall = max(0.0, 1.0 - up / reach);
    float drawn = smoothstep(0.0, 0.35, u_told * 1.5 - abs(x) * 0.5 - i * 0.2);
    float t = ink(d, 0.9) * (0.13 + 0.17 * fall + 0.65 * comet(up * 0.6 - u_t * 0.06 + own * 5.0, 4.0)) * fall * smoothstep(-0.02, 0.0, up);
    t += (exp(-max(up, 0.0) * 6.0) * 0.20 + exp(-max(up, 0.0) * 2.2) * 0.09) * step(0.0, up) * (0.80 + 0.35 * sin(x * 9.0 + i * 2.0 + u_t * 0.12)) * (1.0 + 0.1 * turn);
    t += strand(abs(y - p.y) / sqrt(1.0 + sq(turn * room * 0.24 / u_size.x)), 1.1, 0.34, runs(p.x / u_size.x * 0.6, i, 0.05) * 0.9);
    l += t * drawn * (0.6 + 0.4 * i * 0.5);
  }
  c = shine(c, min(l * ends(p.x / u_size.x * 0.88 + 0.06), 1.0) * 0.64 * u_sky);
  for (int k = 0; k < 4; k++) {
    float i = float(k); float n = i / 3.0;
    float a = x * (2.2 + n) + i * 2.1;
    float y = u_horizon + mix(-30.0 * u_tall, u_deep * 0.55, n) + sin(a) * mix(13.0, 5.0, n) * u_tall;
    c = ground(c, p, y, cos(a) * (2.2 + n) * mix(13.0, 5.0, n) * u_tall * 2.0 / u_size.x, come(n * 0.6), i);
  }
  return gone(c, p);
}
`,
  wheels: `
// A wheel within a wheel, high and full of eyes, turning any way without turning round.
half4 main(float2 p) {
  float4 c = float4(0.0); float l = 0.0;
  float2 v = p - u_sun; float unit = min(1.3, u_size.x / 393.0);
  if (length(v) < 150.0 * unit) {
    for (int k = 0; k < 4; k++) {
      float i = float(k); float side = mod(i, 2.0) < 1.0 ? 1.0 : -1.0;
      float R = (130.0 - i * 21.0) * unit;
      // A round thing seen more and less from the side.
      float turn = i * 0.7854 + side * u_t * 0.035;
      float open = 0.61 + 0.31 * sin(u_t * 0.07 + i * 1.9 + 0.6);
      float2 q = float2(v.x * cos(turn) + v.y * sin(turn), -v.x * sin(turn) + v.y * cos(turn));
      float2 e = float2(q.x, q.y / open); float r = length(e);
      // How far it is on the page, not in the turned wheel.
      float2 g = float2(e.x, e.y / open) / max(r, 0.01); float push = max(length(g), 0.01);
      float s = atan(e.y, e.x) / 6.2831853;
      float drawn = come(i * 0.22);
      for (int j = 0; j < 3; j++) {
        float d = abs(r - (R - float(j) * 4.6 * unit)) / push;
        l += strand(d, j == 1 ? 0.7 : 1.0, j == 1 ? 0.16 : 0.36, comet(s * side - u_t * 0.045 + i * 0.3 + float(j) * 0.03, 5.0) * 0.9) * drawn;
      }
      // The rim between its lines, and the half of it that is nearer to us.
      float near = 0.55 + 0.45 * sin(s * 6.2831853 + i * 1.7);
      float rim = within(abs(r - (R - 4.6 * unit)) / push - 4.6 * unit / push); l += rim * (0.07 + 0.20 * near * near) * drawn;
      // The eyes in its rim.
      float eyes = 18.0 - i * 3.0; float m = (s - side * u_t * 0.006) * eyes; float id = floor(m + 0.5);
      float a = (id / eyes + side * u_t * 0.006) * 6.2831853;
      float2 at = float2(cos(a), sin(a) * open) * (R - 4.6 * unit);
      float o = length(q - at); float blink = 0.55 + 0.45 * sin(u_t * 0.5 + mod(id, eyes) * 2.3 + i);
      l += (within(o - 1.5 * unit) * 0.9 + exp(-o * o / 16.0) * 0.4) * blink * drawn;
    }
  }
  c = shine(c, min(l, 1.0) * 0.64 * u_sky);
  float x = (p.x / u_size.x - 0.5) * 2.0;
  for (int k = 0; k < 4; k++) {
    float i = float(k); float n = i / 3.0;
    float y = u_horizon + mix(-10.0 * u_tall, u_deep * 0.6, n) + x * x * mix(20.0, 4.0, n) * u_tall - sin(x * 3.0 + i * 2.0) * 2.4;
    c = ground(c, p, y, (x * 2.0 * mix(20.0, 4.0, n) * u_tall - cos(x * 3.0 + i * 2.0) * 7.2) * 2.0 / u_size.x, come(n * 0.5), i);
  }
  return gone(c, p);
}
`,
  bethlehem: `
// One star that stands still over a little town.
float2 house(float2 q, float2 at, float2 size) {
  float2 v = abs(q - float2(at.x, at.y + size.y * 0.5)) - size * float2(0.5, 0.5);
  return float2(max(v.x, v.y), 0.0);
}
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0; float unit = min(1.4, u_size.x / 393.0);
  float4 c = float4(0.0);
  float2 v = p - u_sun; float brow = u_horizon - 5.0 * u_tall;
  // Long rays: the longest comes down to the town.
  float l = 0.0;
  // Of the sixteen, the three nearest to this place. The first points straight down.
  float nearest = floor((atan(v.y, v.x + 0.0001) - 1.5707963) / 0.39269908 + 0.5);
  for (int k = 0; k < 3; k++) {
    if (p.y > brow + 2.0) { break; }
    float i = mod(nearest + float(k) + 15.0, 16.0); float a = i * 0.39269908 + 1.5707963;
    float2 way = float2(cos(a), sin(a)); float along = dot(v, way); float d = abs(dot(v, float2(-way.y, way.x)));
    if (along < 22.0 || d > 9.0) { continue; }
    float reach = (i < 0.5 ? brow - u_sun.y : mod(i, 4.0) < 1.0 ? 150.0 : mod(i, 2.0) < 1.0 ? 96.0 : 62.0) * (i < 0.5 ? 1.0 : unit * (0.96 + 0.04 * sin(u_t * 0.6 + i)));
    float u = clamp(along / reach, 0.0, 1.0);
    float w = (i < 0.5 ? 6.0 : 3.6) * (1.0 - u);
    float hair = strand(abs(d - w * 0.8), 0.8, 0.34, comet(u * 0.7 - u_t * 0.07 + i * 0.381, 4.0) * 0.8);
    l += (hair + exp(-d * d / (2.0 + w * w)) * 0.20) * (i < 0.5 ? 1.0 - 0.55 * u : pow(1.0 - u, 0.8)) * step(along, reach) * smoothstep(22.0, 48.0, along) * smoothstep(0.0, 0.3, u_told * 1.5 - u);
  }
  c = shine(c, min(l, 1.0) * 0.62 * u_sky);
  for (int k = 0; k < 2; k++) {
    float i = float(k); float a = x * (1.7 + i) + 2.2 * i;
    float y = brow - (18.0 - 9.0 * i) * u_tall * (0.4 + 0.6 * sin(a) * sin(a)) * smoothstep(0.1, 0.9, abs(x));
    float y2 = brow - (18.0 - 9.0 * i) * u_tall * (0.4 + 0.6 * sin(a + 0.017 + 0.01 * i) * sin(a + 0.017 + 0.01 * i)) * smoothstep(0.1, 0.9, abs(x + 0.01));
    c = ground(c, p, y, (y2 - y) / (0.005 * u_size.x), wake(0.1), i);
  }
  float2 q = float2(mid, brow + 5.0 - p.y) / (unit * mix(0.5, 1.0, u_tall));
  if (abs(q.x) < 100.0 && q.y > -12.0 && q.y < 60.0) {
    for (int k = 0; k < 11; k++) {
      float i = float(k); float own = fract(i * 0.618 + 0.1); float two = fract(i * 0.381 + 0.6);
      float at = (i - 5.0) * 15.6 + (own - 0.5) * 7.0; float e = abs(i - 5.0) / 5.0;
      float2 size = float2(15.0 + own * 9.0, (12.0 + two * 15.0 + 12.0 * (1.0 - e)));
      if (k == 5) { size = float2(17.0, 21.0); }
      float d = house(q, float2(at, -6.0), size).x;
      // Some have a round roof.
      if (two > 0.55 && k != 5) { d = min(d, max(length(q - float2(at, size.y - 6.0)) - size.x * 0.33, size.y - 6.0 - q.y)); }
      float lit = wake(0.15 + e * 0.5); float up = clamp((q.y + 6.0) / size.y, 0.0, 1.0);
      // One wall of each is turned to the star, and the other stands in shade. A round roof is lit from the side it is on.
      float to = at > 0.5 ? -1.0 : 1.0; float corner = (q.x - at) * to - size.x * 0.12; float wall = k == 5 ? 0.5 : smoothstep(-0.5, 0.5, corner * unit);
      float2 dome = float2(q.x - at, q.y - size.y + 6.0) / (size.x * 0.33); float over_ = step(size.y - 6.0, q.y);
      float day = over_ > 0.5 ? 0.10 + 0.78 * round_(dome * 0.95, to) : 0.09 + 0.30 * wall + 0.20 * up * (1.2 - e) * (0.4 + 0.6 * wall);
      c = solid(c, dim(day * lit), within(d * unit));
      c = shine(c, ink(abs(d) * unit, 0.9) * (0.36 + 0.34 * (1.0 - e)) * lit * u_lit);
      if (d < 0.0) { c = shine(c, (k == 5 ? 0.0 : ink(abs(corner) * unit, 0.7) * 0.34 * (1.0 - over_)) * lit * u_lit); c = shine(c, ink(abs(q.y - size.y + 8.6) * unit, 0.6) * 0.30 * (1.0 - over_) * lit * u_lit); }
      // Windows come on one after another; the door under the star is open.
      float2 w = q - float2(at + (own - 0.5) * 5.0, size.y * 0.42 - 3.0);
      float pane = k == 5 ? max(max(abs(q.x - at) - 3.4, -6.0 - q.y), length(float2(q.x - at, max(q.y - 3.0, 0.0))) - 3.4) : max(max(abs(w.x) - 1.3, -w.y - 2.6), length(float2(w.x, max(w.y - 0.6, 0.0))) - 1.3);
      float on = k == 5 ? smoothstep(0.35, 0.7, u_told) : smoothstep(0.35 + own * 0.4, 0.55 + own * 0.4, u_told) * (0.6 + 0.12 * sin(u_t * 0.7 + i * 3.0));
      c = shine(c, within(pane * unit) * on * u_lit);
      if (k == 5) { c = shine(c, exp(-dot(q - float2(at, -1.0), q - float2(at, -1.0)) / 150.0) * 0.4 * on * u_lit); }
    }
  }
  // Two palms at the edge of the town.
  for (int k = 0; k < 2; k++) {
    float to = k == 0 ? -1.0 : 1.0; float2 v = q - float2(to * 108.0 + (k == 0 ? 0.0 : 4.0), -5.0); float high = k == 0 ? 34.0 : 27.0; if (abs(v.x) > 29.0 || v.y < -5.0 || v.y > high + 18.0) { continue; }
    float u = clamp(v.y / high, 0.0, 1.0); float at = -to * 5.0 * u * u; float d = v.x - at; float w = 1.1 - 0.4 * u; float lit = wake(0.6);
    c = solid(c, dim((0.10 + 0.40 * smoothstep(-w, w, -d * to)) * lit), within((abs(d) - w) * unit) * step(v.y, high)); c = shine(c, ink(abs(fract(v.y / 2.4) - 0.5) * 2.4 * unit, 0.5) * within((abs(d) - w) * unit) * step(v.y, high) * 0.3 * lit * u_lit);
    float2 o = v - float2(-to * 5.0, high);
    // Eight that bow, and behind them three that still stand up.
    for (int j = 0; j < 3; j++) {
      float n = float(j) - 1.0; float t = (o.y + 1.0) / (15.0 - 3.0 * abs(n)); if (t < 0.0 || t > 1.0) { continue; }
      float bend = n * (3.5 * t + 6.5 * t * t) + sin(u_t * 0.5 + n + to) * 0.7 * t; float st = (n * (3.5 + 13.0 * t)) / (15.0 - 3.0 * abs(n));
      c = blade(c, (o.x - bend) / sqrt(1.0 + st * st) * unit, 1.4 * unit * sin(3.14159 * min(t * 0.9 + 0.08, 1.0)), t, -to, 0.70 * lit);
    }
    for (int j = 0; j < 8; j++) {
      float n = float(j) / 3.5 - 1.0; float way = n < 0.0 ? -1.0 : 1.0; float reach = 21.0 - 4.0 * (1.0 - abs(n)); float t = o.x * way / (reach * (0.35 + 0.65 * abs(n))); if (t < 0.0 || t > 1.0) { continue; }
      float lift = 6.0 + 17.0 * (1.10 - abs(n)); float sway = sin(u_t * 0.5 + n * 2.0 + to) * 0.8 * t; float y = lift * t - (lift + 9.0 * abs(n) - 3.0) * t * t + sway; float st = (lift - 2.0 * (lift + 9.0 * abs(n) - 3.0) * t) / (reach * (0.35 + 0.65 * abs(n)));
      c = blade(c, (o.y - y) / sqrt(1.0 + st * st) * unit, 1.5 * unit * sin(3.14159 * min(t * 0.9 + 0.08, 1.0)), t, 1.0, 0.85 * lit);
    }
  }
  for (int k = 0; k < 3; k++) { float i = float(k); float y = brow + 9.0 + i * 12.0 + sin(x * 3.0 + i * 2.0) * 2.0; c = ground(c, p, y, cos(x * 3.0 + i * 2.0) * 12.0 / u_size.x, wake(0.2 + i * 0.2), i); }
  return gone(c, p);
}
`,
};
