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
  float4 sky = shine(float4(0.0), min(l, 1.0) * 0.62 * u_sky);
  for (int k = 0; k < 2; k++) {
    float i = float(k);
    float a = x * 2.6 + i * 2.4;
    float y = lake + 1.0 - (12.0 + 9.0 * sin(a)) * swell * u_tall;
    if (p.y < lake + 1.0) { sky = ground(sky, p, y, -(23.4 * cos(a) * swell + (12.0 + 9.0 * sin(a)) * 0.6 * x / wide) * u_tall * 2.0 / u_size.x, come(0.2 + i * 0.2), i); }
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
  float warm = exp(-dot(q - float2(0.0, 34.0), (q - float2(0.0, 34.0)) * float2(1.0, 0.7)) / 2600.0) * 0.30 * u_told;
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
      c = solid(c, dim(0.26 + 0.34 * exp(-sq(a.x / max(a.y, 1.0)) * 2.0) * (1.0 - 0.6 * q.y / high)), body * 0.92);
      float run = comet(q.y / 104.0 * 0.6 - u_t * 0.09 + i * 0.381 + (a.x > 0.0 ? 0.4 : 0.0), 4.0) * 0.8;
      c = shine(c, strand(abs(d) * unit, 1.2, 0.66, run) * shown * u_lit);
      if (q.y < high * 0.66) {
        a = tongue(q, n, high * 0.66, wide * 0.52, i * 1.9); b = tongue(q + float2(0.0, 0.5), n, high * 0.66, wide * 0.52, i * 1.9);
        edge = abs(a.x) - a.y; steep = (abs(b.x) - b.y - edge) * 2.0;
        c = shine(c, strand(abs(edge) / sqrt(1.0 + steep * steep) * unit, 0.9, 0.34, run * 0.7) * shown * u_lit);
      }
    }
    // The bush: branches, and leaves that are as green as they were.
    float l = 0.0;
    for (int k = 0; k < 11; k++) {
      float n = float(k) / 5.0 - 1.0; float e = abs(n); float high = 50.0 - 24.0 * e * e;
      float u = clamp(q.y / high, 0.0, 1.0);
      float at = n * 58.0 * pow(u + 0.001, 0.75); float steep = n * 43.5 / max(pow(u + 0.03, 0.25), 0.3) / high;
      l += strand(abs(q.x - at) * unit / sqrt(1.0 + steep * steep), 1.0, 0.52, comet(u * 0.6 - u_t * 0.08 + n * 3.3, 4.0) * 0.5) * step(0.0, q.y) * step(q.y, high);
    }
    c = shine(c, l * u_lit);
    for (int k = 0; k < 15; k++) {
      // Two on every branch but the outer ones: at its end, and lower down.
      float i = float(k); float n = k < 11 ? i / 5.0 - 1.0 : (i - 12.5) / 2.5; float e = abs(n); float high = 50.0 - 24.0 * e * e;
      float u = k < 11 ? 1.0 - 0.10 * mod(i, 2.0) : 0.66; float2 v = q - float2(n * 58.0 * pow(u, 0.75), u * high);
      if (dot(v, v) > 90.0) { continue; }
      float turn = 1.5708 - n * 1.15 + (mod(i, 2.0) < 1.0 ? 0.4 : -0.4) + 0.10 * sin(u_t * 0.7 + i);
      v = float2(v.x * cos(turn) + v.y * sin(turn), -v.x * sin(turn) + v.y * cos(turn)) - float2(3.8, 0.0);
      float leaf = max(length(v - float2(0.0, 3.0)), length(v + float2(0.0, 3.0))) - 4.9;
      c = solid(c, mix(u_page.rgb, u_light.rgb, 0.16), within(leaf * unit) * min(1.0, u_lit * 1.4));
      c = shine(c, max(ink(abs(leaf) * unit, 0.9), ink(abs(v.y) * unit, 0.6) * step(abs(v.x), 3.2) * 0.5) * 0.85 * u_lit);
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
    float lit = come(0.1 + i * 0.12);
    // Every ledge has a worn corner.
    float2 a = float2(from - e, y - p.y) + 6.0; float d = length(max(a, 0.0)) + min(max(a.x, a.y), 0.0) - 6.0; float level_ = smoothstep(-1.0, 1.0, a.y - a.x);
    if (p.y > pool + 1.0) { break; }
    c = solid(c, dim((0.05 + 0.20 * exp(-(e - from) / 22.0) + 0.12 * exp(-(p.y - y) / 9.0)) * lit), within(d));
    float edge = ink(abs(d), 1.0) * mix(0.55 * exp(-max(p.y - y, 0.0) / 70.0), 0.35 + 0.65 * exp(-(e - from) / 40.0) + runs(e / u_size.x, i, 0.05) * 0.6, level_);
    // The rock is drawn in long strokes that keep to the wall.
    float m = (e - from) / (6.0 * unit); float id = floor(m + 0.5);
    float stroke = ink(abs(m - id) * 6.0 * unit, 0.7) * step(from + 2.0, e) * smoothstep(y + 2.0, y + 14.0, p.y) * (0.10 + 0.16 * fract(sin(id * 7.1 + i) * 91.7));
    c = shine(c, (edge + stroke) * lit * u_lit);
  }
  // The water: over the lip and straight down, its light falling with it.
  if (e < gap + 1.0 && p.y > top - 1.5 && p.y < pool + 2.0) {
    float down = (p.y - top) / (pool - top);
    c = solid(c, dim((0.10 + 0.10 * down) * smoothstep(0.0, 0.5, u_told)), within(max(e - gap, top - p.y)));
    float l = 0.0;
    float m = (mid + sin(down * 3.0 - u_t * 0.6 + mid * 0.12) * 0.7) / (gap * 0.1); float id = floor(m + 0.5); float own = fract(sin(id * 12.9898 + 4.0) * 43758.5453);
    l += strand(abs(m - id) * gap * 0.1, 0.9, 0.26, comet(down * 0.55 - u_t * mix(0.13, 0.19, own) + own * 5.0, 3.0) * 0.95) * step(0.0, down) * step(abs(id), 9.5) * smoothstep(0.0, 0.3, u_told * 1.5 - down);
    l += ink(abs(p.y - top), 1.1) * 0.9 * (1.0 - smoothstep(gap - 5.0, gap, e));
    c = shine(c, min(l, 1.0) * u_lit);
  }
  c = water(c, p, pool, u_horizon + u_deep + 8.0, 1.3);
  // Where it lands: rings, and the light that stands over them.
  float2 q = float2(mid, (p.y - pool) * 4.2); float r = length(q);
  if (p.y > pool) {
    for (int k = 0; k < 4; k++) { float go = fract(u_t * 0.055 + float(k) * 0.25); c = shine(c, ink(abs(r - gap - go * 130.0 * unit) * 0.5, 1.0) * (1.0 - go) * smoothstep(0.0, 0.14, go) * 0.75 * u_lit * u_told); }
  }
  c = shine(c, exp(-(mid * mid) / (gap * gap * 1.6) - sq((p.y - pool) / 12.0)) * 0.42 * u_lit * u_told);
  return gone(c, p);
}
`,
  lampstand: `
// Seven lamps on one stand, lit from the middle out.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float unit = fit(102.0);
  float foot = u_horizon + 6.0;
  float2 q = float2(mid, foot - p.y) / unit;
  float4 c = float4(0.0);
  float arms = 76.0; float gap = 23.0; float e = abs(q.x);
  // The glow of every flame, and rings of light around the seven.
  float l = 0.0; float hot = 0.0; bool near = e < 116.0 && q.y > -14.0 && q.y < 126.0;
  for (int k = 0; k < 7; k++) {
    if (!near) { break; }
    float n = float(k) - 3.0; float order = abs(n) / 3.0;
    float on = smoothstep(0.12 + order * 0.45, 0.42 + order * 0.45, u_told);
    float2 v = q - float2(n * gap, arms + 6.0);
    float r = length(v - float2(0.0, 6.0));
    hot += exp(-r * r / 160.0) * 0.32 * on;
    // The flame: round at the foot, drawn to a point that leans and rights itself.
    v.x += sin(u_t * 1.3 + n * 2.1) * 0.9 * clamp(v.y / 14.0, 0.0, 1.0);
    float high = 14.5 + sin(u_t * 0.9 + n * 1.7) * 1.2;
    float w = 3.9 * sqrt(clamp(v.y / 4.0, 0.0, 1.0)) * (1.0 - smoothstep(2.0, high, v.y)) ;
    float flame = max(abs(v.x) - w, max(-v.y, v.y - high));
    l = max(l, within(flame * unit) * on);
    // The cup it stands in.
    float cup = max(abs(v.x) - 5.2 - v.y * 0.25, max(v.y, -v.y - 5.0));
    l = max(l, max(ink(abs(cup) * unit, 0.9) * 0.85, within(cup * unit) * 0.34) * come(0.1));
  }
  for (int k = 0; k < 4; k++) {
    if (!near) { break; }
    float i = float(k);
    // Every arm is three hairs side by side.
    for (int j = 0; j < 3; j++) {
      float o = (float(j) - 1.0) * 1.9;
      float d; float s;
      if (k == 0) { d = abs(q.x - o); s = q.y / 90.0; if (q.y < 0.0 || q.y > arms) { continue; } }
      else {
        float r = i * gap + o; float2 v = float2(e, q.y - arms);
        d = v.y < 0.0 ? abs(length(v) - r) : 200.0; s = 0.3 + atan(e, -v.y) / 3.2;
      }
      l = max(l, strand(d * unit, 0.9, 0.42, comet(s - u_t * 0.09 - i * 0.12 + float(j) * 0.04, 4.0) * 0.9) * come(0.1 + i * 0.12));
    }
  }
  // Knops along the stem, and its three steps.
  for (int k = 0; k < 3; k++) { float d = length((q - float2(0.0, arms - float(k + 1) * gap + (k == 2 ? 3.0 : 0.0))) * float2(1.0, 1.7)) - 5.0; l = max(l, max(ink(abs(d) * unit * 0.8, 0.9) * 0.9, within(d * unit) * 0.5) * come(0.1)); }
  for (int k = 0; k < 3; k++) { float i = float(k); float d = max(e - 13.0 - i * 9.0, abs(q.y + i * 4.5 - 1.0) - 2.1); l = max(l, max(ink(abs(d) * unit, 0.9) * 0.8, within(d * unit) * 0.24) * come(0.0)); }
  float x = mid / u_size.x * 2.0;
  c = shine(c, hot * u_lit);
  float y = foot + 13.0 * unit;
  if (p.y > y - 8.0) {
    c = ground(c, p, y, 0.0, 1.0, 0.0);
    // The light of it lies on the floor in seven parts.
    for (int k = 0; k < 7; k++) {
      float n = float(k) - 3.0; float on = smoothstep(0.12 + abs(n) * 0.15, 0.42 + abs(n) * 0.15, u_told);
      float down = p.y - y; float d = abs(mid - n * gap * unit * (1.0 + down * 0.022));
      c = shine(c, ink(d / sqrt(1.0 + sq(n * gap * unit * 0.022)), 1.0) * step(0.0, down) * exp(-down / 20.0) * (0.42 + 0.3 * sin(down * 0.5 - u_t * 1.2 + n)) * on * u_lit);
    }
  }
  c = shine(c, min(l, 1.0) * u_lit);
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
    float m = (x * 34.0 + hem(x, i + 0.4) * 10.0);
    float per = (34.0 + (hem(x + 0.01, i + 0.4) - hem(x, i + 0.4)) * 1000.0) * 2.0 / u_size.x;
    float id = floor(m + 0.5); float d = abs(m - id) / max(abs(per), 0.004);
    float own = fract(sin(id * 12.9898 + i * 7.0) * 43758.5453);
    float reach = mix(0.45, 1.0, own);
    float fall = max(0.0, 1.0 - up / reach);
    float drawn = smoothstep(0.0, 0.35, u_told * 1.5 - abs(x) * 0.5 - i * 0.2);
    float t = ink(d, 0.9) * (0.13 + 0.17 * fall + 0.65 * comet(up * 0.6 - u_t * 0.06 + own * 5.0, 4.0)) * fall * smoothstep(-0.02, 0.0, up);
    t += exp(-max(up, 0.0) * 7.0) * step(0.0, up) * 0.09 * (1.0 + 0.5 * turn * 0.2);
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
    c = ground(c, p, y, (y2 - y) / (0.005 * u_size.x), come(0.1), i);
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
      float lit = come(0.15 + e * 0.5); float up = clamp((q.y + 6.0) / size.y, 0.0, 1.0);
      c = solid(c, dim((0.07 + 0.22 * up * (1.2 - e)) * lit), within(d * unit));
      c = shine(c, ink(abs(d) * unit, 0.9) * (0.36 + 0.34 * (1.0 - e)) * lit * u_lit);
      // Windows come on one after another; the door under the star is open.
      float2 w = q - float2(at + (own - 0.5) * 5.0, size.y * 0.42 - 3.0);
      float pane = k == 5 ? max(max(abs(q.x - at) - 3.4, -6.0 - q.y), length(float2(q.x - at, max(q.y - 3.0, 0.0))) - 3.4) : max(max(abs(w.x) - 1.3, -w.y - 2.6), length(float2(w.x, max(w.y - 0.6, 0.0))) - 1.3);
      float on = k == 5 ? smoothstep(0.35, 0.7, u_told) : smoothstep(0.35 + own * 0.4, 0.55 + own * 0.4, u_told) * (0.6 + 0.12 * sin(u_t * 0.7 + i * 3.0));
      c = shine(c, within(pane * unit) * on * u_lit);
      if (k == 5) { c = shine(c, exp(-dot(q - float2(at, -1.0), q - float2(at, -1.0)) / 150.0) * 0.4 * on * u_lit); }
    }
  }
  for (int k = 0; k < 3; k++) { float i = float(k); float y = brow + 9.0 + i * 12.0 + sin(x * 3.0 + i * 2.0) * 2.0; c = ground(c, p, y, cos(x * 3.0 + i * 2.0) * 12.0 / u_size.x, come(0.2 + i * 0.2), i); }
  return gone(c, p);
}
`,
};
