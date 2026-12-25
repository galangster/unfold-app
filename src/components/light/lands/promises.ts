import type { PromiseName } from '@/lib/day-lands';

/** Small beginnings and what came of them. */
export const PROMISES: Record<PromiseName, string> = {
  cloud: `
// A cloud as small as a hand, out over the sea, and then the rain.
float join(float a, float b) { float h = max(9.0 - abs(a - b), 0.0) / 9.0; return min(a, b) - h * h * 2.25; }
float cloud(float2 q) {
  float d = length(q - float2(4.0, 10.0)) - 33.0;
  d = join(d, length(q - float2(-37.0, 2.0)) - 24.0);
  d = join(d, length(q - float2(44.0, 0.0)) - 23.0);
  d = join(d, length(q - float2(-70.0, -7.0)) - 14.0);
  d = join(d, length(q - float2(76.0, -8.0)) - 13.0);
  d = join(d, max(abs(q.x - 3.0) - 72.0, abs(q.y + 14.0) - 9.0));
  // Flat underneath, as clouds are.
  float low = -q.y - 13.0; float h = max(4.0 - abs(d - low), 0.0) / 4.0;
  return max(d, low) + h * h;
}
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0; float unit = min(1.45, u_size.x / 393.0);
  float sea = u_horizon - 12.0 * u_tall;
  float4 c = float4(0.0);
  // It begins small on the edge of the sea, and rises as it grows.
  float grow = smoothstep(0.0, 1.0, u_told); float size = mix(0.13, 1.0, grow) * unit * mix(0.46, 1.0, u_tall);
  float2 at = float2(sin(u_t * 0.12) * 3.0, mix(sea - 9.0 * u_tall, sea - 74.0 * mix(0.5, 1.0, u_tall), grow));
  float2 q = float2(mid - at.x, at.y - p.y) / size;
  float l = 0.0;
  if (abs(q.x) < 118.0 && abs(q.y) < 62.0) {
    float d = cloud(q);
    l += strand(abs(d) * size, 1.1, 0.58, runs(atan(q.y + 6.0, q.x) / 6.2831853, 0.0, 0.045) * 0.9);
    // Inside it, one level line over another, full of water.
    float m = (q.y + 13.0) / 4.6; float id = floor(m + 0.5);
    l += (ink(abs(m - id) * 4.6 * size, 0.8) * (0.16 + runs(q.x / 210.0, id + 20.0, 0.05) * 0.75)) * step(0.5, id) * clamp(-(d + 2.5) / 9.0, 0.0, 1.0);
    l += within(d * size) * (0.05 + 0.11 * clamp((q.y + 19.0) / 60.0, 0.0, 1.0));
  }
  // Rain, once there is enough of it.
  float fall = at.y + 14.0 * size; float deep = sea - fall;
  if (p.y > fall - 2.0 && p.y < sea && abs(q.x) < 92.0) {
    float cell = 7.0; float id = floor(mid / cell + 0.5); float own = fract(sin(id * 12.9898) * 43758.5453);
    float edge = 1.0 - smoothstep(58.0, 84.0, abs(q.x)); float u = (p.y - fall) / max(deep, 1.0);
    l += (0.10 + comet(u * 0.55 - u_t * mix(0.16, 0.24, own) + own * 7.0, 3.0) * 0.85) * ink(abs(mid - id * cell), 0.8) * edge * smoothstep(0.62, 0.95, u_told) * smoothstep(0.0, 0.05, u);
  }
  c = shine(c, min(l, 1.0) * 0.64 * u_sky);
  c = water(c, p, sea, u_horizon + u_deep, 1.0);
  // Rings where the drops come down.
  if (p.y > sea) {
    for (int k = 0; k < 9; k++) {
      float i = float(k); float t = fract(u_t * 0.16 + i * 0.381); float2 o = float2((fract(i * 0.618) - 0.5) * 170.0 * unit, 7.0 + fract(i * 0.271) * 30.0 * u_tall);
      float r = length(float2(mid - o.x, (p.y - sea - o.y) * 4.0)); c = shine(c, ink(abs(r - t * 26.0) * 0.6, 0.9) * (1.0 - t) * smoothstep(0.0, 0.1, t) * 0.8 * smoothstep(0.75, 1.0, u_told) * u_lit);
    }
  }
  return gone(c, p);
}
`,
  seed: `
// A seed in the ground. It sprouts and grows, and nobody knows how.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0; float unit = fit(97.0);
  float top = u_horizon - (26.0 + 5.0 * cos(x * 2.6)) * u_tall; float steep = 13.0 * sin(x * 2.6) * u_tall * 2.0 / u_size.x;
  float4 c = float4(0.0);
  float2 q = float2(mid, u_horizon - 6.0 * u_tall - p.y) / unit;
  c = ground(c, p, top, steep, 1.0, 0.0);
  float under = p.y - top;
  if (under > 0.0) {
    // The ground in its layers. They bend around the seed.
    float r = length(q); float bend = 13.0 * exp(-dot(q * float2(0.55, 1.0), q * float2(0.55, 1.0)) / 900.0) * (q.y > 0.0 ? 1.0 : -1.0) * (1.0 - exp(-q.y * q.y / 60.0));
    for (int k = 1; k < 7; k++) { float i = float(k); float y = (i * 11.0 + sin(x * (3.0 + i * 0.4) + i * 1.9) * 2.6) * u_tall; float d = abs(under + bend * unit * 0.5 - y); c = shine(c, strand(d, 0.8, 0.10, runs(p.x / u_size.x * 0.5, i, 0.045) * 0.5) * ends(p.x / u_size.x) * smoothstep(8.0, 20.0, r) * u_lit); }
  }
  if (abs(q.x) < 90.0 && q.y > -60.0 && q.y < 92.0) {
    float l = 0.0;
    // Roots, going down and out.
    float down = -q.y - 4.0; float reach = 46.0 * smoothstep(0.0, 0.75, u_told);
    if (down > 0.0) {
      for (int k = 0; k < 9; k++) {
        float n = float(k) / 4.0 - 1.0; float u = down / 46.0; float long_ = 1.0 - 0.42 * abs(n);
        float at = n * (62.0 * pow(u + 0.0001, 0.72)) + sin(down * 0.16 + n * 7.0) * 2.6 * u;
        float s = n * 62.0 * 0.72 * pow(max(u, 0.03), -0.28) / 46.0 + cos(down * 0.16 + n * 7.0) * 0.416 * u;
        l += strand(abs(q.x - at) * unit / sqrt(1.0 + s * s), 0.9, 0.52 * (1.0 - u * 0.6), comet(u * 0.7 - u_t * -0.07 + n * 3.1, 4.0) * 0.8) * (1.0 - smoothstep(reach * long_ - 8.0, reach * long_ + 0.01, down));
      }
    }
    // The seed, and the light it keeps.
    float body = max(length(q - float2(4.6, 0.0)), length(q + float2(4.6, 0.0))) - 10.0;
    c = solid(c, dim(0.62 + 0.18 * sin(u_t * 0.7)), within(body * unit));
    l = max(l, ink(abs(body) * unit, 1.0)); l += exp(-dot(q, q) / 190.0) * 0.34 * (0.85 + 0.15 * sin(u_t * 0.7));
    // The stem comes up into the day, and opens.
    float high = 76.0 * smoothstep(0.18, 1.0, u_told); float sway = sin(u_t * 0.5) * 2.0;
    float u = clamp(q.y / 76.0, 0.0, 1.0); float at = sin(u * 3.0) * 5.0 + sway * u * u;
    for (int k = 0; k < 3; k++) { float n = float(k) - 1.0; float w = n * (1.8 * (1.0 - u) + 0.5); l += strand(abs(q.x - at - w) * unit * 0.97, 0.9, 0.58, comet(u * 0.6 - u_t * 0.08 + n * 0.21, 4.0) * 0.7) * step(6.0, q.y) * (1.0 - smoothstep(high - 7.0, high + 0.01, q.y)); }
    for (int k = 0; k < 6; k++) {
      float i = float(k); float side = mod(i, 2.0) < 1.0 ? -1.0 : 1.0; float h = k < 4 ? 32.0 + i * 11.0 : 76.0; float uu = h / 76.0;
      float open = smoothstep(h - 4.0, h + 13.0, high + 13.0 * smoothstep(0.85, 1.0, u_told)); if (open < 0.01) { continue; }
      float2 o = float2(sin(uu * 3.0) * 5.0 + sway * uu * uu, h); float2 v = q - o; v.x *= side;
      float turn = (k < 4 ? 0.42 : 1.02) + (1.0 - open) * 0.8 + 0.05 * sin(u_t * 0.6 + i); v = float2(v.x * cos(turn) + v.y * sin(turn), -v.x * sin(turn) + v.y * cos(turn));
      float size = (k < 4 ? 15.0 - i * 1.4 : 9.0) * open; v.x -= size; v.y += v.x * v.x * 0.012;
      float bow = size * 1.05; float leaf = max(length(v - float2(0.0, bow)), length(v + float2(0.0, bow))) - sqrt(size * size + bow * bow);
      c = solid(c, dim(0.16 + 0.10 * open), within(leaf * unit));
      l = max(l, ink(abs(leaf) * unit, 1.0) * 0.9 * step(0.6, size)); l = max(l, ink(abs(v.y) * unit, 0.7) * step(abs(v.x), size * 0.86) * 0.5);
      // Veins, as fine as the lines of the ground.
      l = max(l, ink(abs(fract((v.x - abs(v.y) * 0.9) / 3.4) - 0.5) * 3.4 * unit * 0.74, 0.6) * within((leaf + 0.8) * unit) * 0.26);
    }
    c = shine(c, min(l, 1.0) * u_lit);
  }
  return gone(c, p);
}
`,
  potter: `
// A pot on the wheel. It was spoiled, and it is being made again.
float turned(float u) {
  float a = 0.5 + 0.5 * sin(u_t * 0.16 - 1.4); float up = 1.0 - u;
  float jar = 17.0 + 27.0 * pow(sin(pow(u, 0.85) * 2.72 + 0.10), 1.25) + 9.0 * smoothstep(0.78, 1.0, u);
  float bowl = 13.0 + 31.0 * pow(u + 0.001, 0.62) - 3.0 * smoothstep(0.75, 1.0, u);
  float lump = 31.0 * sqrt(max(0.02, 1.0 - u * u * 0.80));
  return mix(lump, mix(jar, bowl, 0.34 * a * a * (3.0 - 2.0 * a)), smoothstep(0.05, 0.9, u_told));
}
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0; float unit = fit(92.0);
  float4 c = float4(0.0); float disc = u_horizon + 3.0; float2 q = float2(mid, disc - p.y) / unit;
  // The room: a floor, and rings of light that the wheel sends over it.
  float down = p.y - (disc - 8.0 * unit);
  c = solid(c, dim(0.03 + 0.12 * exp(-x * x * 5.0) * exp(-max(down, 0.0) / 40.0)), down / u_px + 0.5);
  c = shine(c, ink(abs(down), 1.0) * (0.24 + 0.5 * exp(-x * x * 8.0)) * ends(p.x / u_size.x) * u_lit);
  float2 e = float2(q.x, q.y * 3.8); float r = length(e); float push = max(length(float2(e.x, e.y * 3.8)) / max(r, 0.01), 1.0); float a = atan(e.y, e.x) / 6.2831853;
  if (down > 0.0) { for (int k = 0; k < 5; k++) { float i = float(k); c = shine(c, strand(abs(r - 84.0 - i * i * 3.0 - i * 15.0) / push * unit, 0.9, 0.22 - i * 0.03, comet(a - u_t * 0.045 + i * 0.29, 4.0) * 0.8) * u_lit); } }
  // The wheel, turning. Its edge has a thickness.
  float2 e2 = float2(q.x, (q.y + 6.0) * 3.8); float rim = min(length(e2), r) - 70.0; if (abs(q.x) < 70.0 && q.y < 0.0 && q.y > -6.0) { rim = min(rim, -1.0); }
  c = solid(c, dim(0.12), within(rim / push * unit)); c = shine(c, ink(abs(length(e2) - 70.0) / max(length(float2(e2.x, e2.y * 3.8)) / max(length(e2), 0.01), 1.0) * unit, 1.0) * step(q.y, -6.0) * 0.8 * u_lit);
  c = shine(c, ink(abs(abs(q.x) - 70.0) * unit, 1.0) * step(-6.0, q.y) * step(q.y, 0.0) * 0.8 * u_lit);
  c = solid(c, dim(0.16 + 0.12 * sin(a * 12.566 - u_t * 1.1)), within((r - 70.0) / push * unit));
  for (int k = 0; k < 5; k++) { float i = float(k); c = shine(c, strand(abs(r - 70.0 + i * 7.0) / push * unit, k == 0 ? 1.2 : 0.8, k == 0 ? 0.75 : 0.24, comet(a * 1.0 - u_t * 0.16 + i * 0.07, 4.0) * 0.7) * u_lit); }
  // The pot: a line for every turn of the hand, all the way up.
  float high = mix(38.0, 76.0, smoothstep(0.05, 0.9, u_told)) + 2.0 * sin(u_t * 0.16 - 1.4);
  if (abs(q.x) < 56.0 && q.y > -8.0 && q.y < high + 9.0) {
    float bowed = 0.17; float u = clamp(q.y / high, 0.0, 1.0); float w = turned(u); float s = (turned(min(u + 0.01, 1.0)) - w) / (0.01 * high);
    float foot = -sqrt(max(0.0, 1.0 - q.x * q.x / (turned(0.0) * turned(0.0)))) * turned(0.0) * bowed;
    float d = max((abs(q.x) - w) / sqrt(1.0 + s * s), max(foot - q.y, q.y - high));
    c = solid(c, dim(0.10 + 0.36 * exp(-sq((q.x / max(w, 1.0) + 0.30) * 2.1))), within(d * unit));
    float level = q.y + sqrt(max(0.0, 1.0 - q.x * q.x / max(w * w, 1.0))) * w * bowed; float m = level / 4.6; float id = floor(m + 0.5);
    float line = ink(abs(m - id) * 4.6 * unit, 0.8) * (0.22 + comet(q.x / max(w, 1.0) * 0.25 - u_t * 0.16 + id * 0.05, 3.0) * 0.8);
    c = shine(c, max(line * within(d * unit) * step(0.5, id), ink(abs(d) * unit, 1.1) * 0.85) * u_lit);
    // Its mouth.
    float mouth = turned(1.0); float2 b = float2(q.x, (q.y - high) / bowed); float rr = length(b); float pp = max(length(float2(b.x, b.y / bowed)) / max(rr, 0.01), 1.0);
    c = solid(c, mix(u_page.rgb, u_light.rgb, 0.07), within((rr - mouth) / pp * unit) * min(1.0, u_lit * 1.4)); c = shine(c, max(ink(abs(rr - mouth) / pp * unit, 1.2), ink(abs(rr - mouth + 4.0) / pp * unit, 0.8) * 0.5) * u_lit);
  }
  return gone(c, p);
}
`,
  spring: `
// Water that springs up, and does not stop.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float unit = min(1.4, u_size.x / 393.0) * mix(0.45, 1.0, u_tall); float pool = u_horizon - 2.0;
  float2 q = float2(mid, pool - p.y) / unit; float4 c = water(float4(0.0), p, pool - 16.0 * u_tall, u_horizon + u_deep, 1.2); float l = 0.0;
  float rise = smoothstep(0.0, 0.85, u_told); float e = abs(q.x);
  // Each jet is thrown out a little further than the one inside it, and lands a little nearer to us.
  if (q.y > -30.0 && q.y < 102.0) {
    for (int k = 0; k < 6; k++) {
      float i = float(k); float n = i / 5.0; float wide = 11.0 + n * 82.0; float high = (92.0 - 52.0 * n * n + 1.6 * sin(u_t * 0.6 + i)) * rise;
      float land = -4.0 - 9.0 * sin(n * 3.0);
      // Rings where it lands.
      float2 v = float2(e - wide, (q.y - land) * 3.6); float r = length(v); float t = fract(u_t * 0.13 + i * 0.381);
      l += ink(abs(r - t * 22.0) * 0.6 * unit, 0.9) * (1.0 - t) * smoothstep(0.0, 0.12, t) * 0.55 * rise * step(q.y, 10.0);
      // How far off across and how far off up and down, taken together, hold true on the steep sides too.
      float b_ = 4.0 * high + land; float apex = b_ * b_ / (16.0 * max(high, 0.1)); if (q.y > apex + 5.0 || e > wide + 4.0) { continue; }
      float u = clamp(e / wide, 0.0, 1.0); float off = abs(q.y - 4.0 * high * u * (1.0 - u) - land * u);
      float root = sqrt(max(b_ * b_ - 16.0 * high * q.y, 0.0)) / max(8.0 * high, 0.1); float half_ = b_ / max(8.0 * high, 0.1);
      float across = min(abs(e - wide * (half_ - root)), abs(e - wide * (half_ + root)));
      float d = max(across * off / sqrt(across * across + off * off + 0.0001), q.y - apex) * unit; float seed_ = fract(i * 0.618 + (q.x < 0.0 ? 0.5 : 0.0));
      l += strand(d, 1.0, 0.36 - n * 0.12, comet(u * 0.62 - u_t * 0.13 + seed_ * 4.0, 3.0) * 0.95) * (1.0 - smoothstep(0.92, 1.0, u)) * smoothstep(u < 0.5 ? -1.0 : land - 3.0, u < 0.5 ? 4.0 : land + 1.0, q.y) * smoothstep(0.0, 0.2, rise);
    }
    l += exp(-q.x * q.x / 26.0) * smoothstep(-6.0, 4.0, q.y) * exp(-max(q.y, 0.0) / (6.0 + 34.0 * rise)) * (1.0 - smoothstep(48.0, 92.0, q.y)) * 0.5 * rise;
  }
  // The well it comes from: a ring of stone.
  float2 b = float2(q.x, (q.y + 1.0) * 3.4); float r = length(b); float push = max(length(float2(b.x, b.y * 3.4)) / max(r, 0.01), 1.0);
  c = solid(c, dim(0.32 + 0.12 * sin(r * 0.7 - u_t * 1.6)), within((r - 17.0) / push * unit));
  l = max(l, max(ink(abs(r - 17.0) / push * unit, 1.1), ink(abs(r - 21.0) / push * unit, 0.8) * 0.6));
  c = shine(c, min(l, 1.0) * u_lit);
  return gone(c, p);
}
`,
  fish: `
// Down in the deep, a great fish, and one small light inside it.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0; float unit = min(1.7, u_size.x / 393.0); float top = u_horizon - 58.0 * u_tall; float low = u_horizon + u_deep; float deep = low - top;
  float4 c = float4(0.0); float sea = top + (sin(x * 5.0 + u_t * 0.4) * 1.5 + sin(x * 9.0 - u_t * 0.3) * 0.8) * u_tall;
  float down = p.y - sea; if (down < -9.0) { return half4(0.0); }
  c = solid(c, dim(0.10 * exp(-max(down, 0.0) / 24.0) * exp(-x * x * 3.0)), down / u_px + 0.5);
  float l = strand(abs(down), 1.1, 0.30 + 0.45 * exp(-x * x * 9.0), runs(p.x / u_size.x * 0.5, 1.0, 0.05) * 0.8) * ends(p.x / u_size.x);
  // Nose to the left. It hardly moves: a slow wave goes down the length of it.
  float length_ = 268.0 * unit; float s = (mid + sin(u_t * 0.10) * 7.0) / length_ + 0.5; float tall = deep * 0.32;
  float wave = sin(s * 3.4 - u_t * 0.55) * tall * 0.24 * s * s; float y = p.y - (top + deep * 0.50) - wave + tall * 0.10; float body = 0.0; float h = 0.0;
  float shown = smoothstep(0.0, 0.25, u_told * 1.4 - s * 0.8); float mask = 0.0;
  if (s > 0.0 && s < 1.0) {
    h = tall * (s < 0.30 ? sqrt(max(0.0, 1.0 - sq((0.30 - s) / 0.30))) : mix(0.13, 1.0, pow(max(0.0, 0.5 + 0.5 * cos((s - 0.30) / 0.70 * 3.14159265)), 0.85)));
    float grows = s < 0.30 ? tall * (0.30 - s) / 0.09 / sqrt(max(0.004, 1.0 - sq((0.30 - s) / 0.30))) / length_ : 0.0;
    mask = within(abs(y) - h) * (1.0 - smoothstep(0.945, 0.985, s));
    c = solid(c, dim(0.05 + 0.10 * clamp(0.5 - y / max(h, 1.0) * 0.5, 0.0, 1.0)), mask * shown);
    // It is drawn in lines that all run from its mouth to its tail.
    for (int k = 0; k < 11; k++) {
      float n = float(k) / 5.0 - 1.0; float d = abs(y - n * h); if (d > 9.0) { continue; }
      float edge = (k == 0 || k == 10) ? 1.0 - smoothstep(0.95, 1.0, s) : 0.0; float pale = n > 0.1 ? 1.0 : 0.62;
      l += strand(d / sqrt(1.0 + n * n * grows * grows), 0.8 + edge * 0.3, 0.13 * pale + edge * 0.42, comet(s * 0.6 - u_t * 0.045 + float(k) * 0.381, 5.0) * 0.8) * shown * (k == 0 || k == 10 ? 1.0 - smoothstep(0.96, 1.0, s) : smoothstep(0.02, 0.12, s) * (1.0 - smoothstep(0.945, 0.985, s)));
    }
    float2 eye = float2((s - 0.135) * length_, y + h * 0.10); l = max(l, within(length(eye) - 1.7 * unit) * shown);
    // The mouth, a long quiet line.
    float jaw = h * 0.36 + (s - 0.02) * tall * 0.8; l += ink(abs(y - jaw), 0.9) * step(0.015, s) * (1.0 - smoothstep(0.12, 0.16, s)) * 0.7 * shown;
    // The one inside, praying. The light of it is felt through the side.
    float2 m = float2((s - 0.40) * length_, y - h * 0.12); float on = smoothstep(0.55, 1.0, u_told); float beat = 0.85 + 0.15 * sin(u_t * 0.8);
    l += (within(length(m) - 2.6) + exp(-dot(m, m) / 60.0) * 0.6 + exp(-dot(m, m) / 700.0) * 0.30) * mask * on * beat;
    for (int k = 0; k < 3; k++) { float t = fract(u_t * 0.05 + float(k) / 3.0); l += ink(abs(length(m) - t * tall * 1.1), 0.9) * mask * on * (1.0 - t) * smoothstep(0.0, 0.15, t) * 0.5; }
  }
  // Its tail and its fin, in the same lines.
  float2 t = float2(s - 0.945, y) * float2(length_, 1.0); float fan = t.x / (44.0 * unit);
  if (fan > 0.0 && fan < 1.08) {
    // Two flukes: lines that open away from each other, and the hollow edge they end on.
    float bend = sin(min(fan, 1.0) * 1.45); float opens = tall * (0.13 + 1.02 * bend * bend); float grows = tall * 2.96 * bend * cos(min(fan, 1.0) * 1.45) / (44.0 * unit);
    float m = t.y / opens; float stop_ = 0.42 + 0.58 * m * m; float hollow = (fan - stop_) * 44.0 * unit / sqrt(1.0 + sq(1.16 * m * 44.0 * unit / opens));
    float fluke = max(hollow, (abs(m) - 1.0) * opens / sqrt(1.0 + grows * grows)); float part = shown * smoothstep(0.0, 0.24, fan);
    c = solid(c, dim(0.09), within(fluke) * part);
    for (int k = 0; k < 9; k++) { float n = float(k) / 4.0 - 1.0; float rim = abs(n) > 0.9 ? 1.0 : 0.0; l += strand(abs(m - n) * opens / sqrt(1.0 + sq(n * grows)), 0.8 + rim * 0.3, 0.16 + rim * 0.4, comet(fan * 0.3 - u_t * 0.045 + n, 4.0) * 0.7) * within(hollow) * part; }
    l += ink(abs(hollow), 1.1) * 0.55 * within((abs(m) - 1.0) * opens) * part;
  }
  float2 f = float2((s - 0.36) * length_, y - h * 0.55); if (f.y > 0.0 && f.x > -4.0) { for (int k = 0; k < 5; k++) { float n = float(k) / 4.0; float at = f.y * (0.7 + n * 1.3) + f.y * f.y * 0.02; float slope = 0.7 + n * 1.3 + f.y * 0.04; l += strand(abs(f.x - at) / sqrt(1.0 + slope * slope), 0.9, 0.34, runs(f.y / 40.0, float(k), 0.05) * 0.6) * (1.0 - smoothstep(tall * (0.95 - n * 0.35) - 5.0, tall * (0.95 - n * 0.35), f.y)) * shown; } }
  // The deep around it.
  for (int k = 0; k < 6; k++) { float i = float(k); float yy = deep * (0.12 + i * 0.15) + sin(x * (3.0 + i * 0.5) + i * 1.7 + u_t * 0.18) * 3.0; l += strand(abs(down - yy), 0.8, 0.07, runs(p.x / u_size.x * 0.5, i, 0.05) * 0.4) * ends(p.x / u_size.x) * (1.0 - mask * shown); }
  c = shine(c, min(l, 1.0) * u_lit);
  return gone(c, p);
}
`,
  dunes: `
// A straight road through the desert, all the way to the light.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0; float far = u_horizon - 34.0 * u_tall; float low = u_horizon + u_deep; float4 c = float4(0.0);
  float z = clamp((p.y - far) / (low - far), 0.0, 1.0);
  for (int k = 0; k < 6; k++) {
    float i = float(k); float n = i / 5.0; float side = mod(i, 2.0) < 1.0 ? -1.0 : 1.0;
    // Dunes from one side and then the other: long up the wind, short down from it.
    float a = x * side; float peak = 0.62 - 0.22 * n + 0.10 * sin(i * 2.7); float rise = a < peak ? smoothstep(-0.75, peak, a) : 1.0 - 0.55 * smoothstep(peak, peak + 0.8, a);
    float size = mix(18.0, 30.0, n) * u_tall; float base = mix(far + 3.0, low - 6.0, pow(n, 1.25));
    float open = 1.0 - 0.8 * exp(-x * x * 14.0) ; float y = base - size * rise * open; float a2 = a + 0.01; float rise2 = a2 < peak ? smoothstep(-0.75, peak, a2) : 1.0 - 0.55 * smoothstep(peak, peak + 0.8, a2);
    float open2 = 1.0 - 0.8 * exp(-(x + 0.01 * side) * (x + 0.01 * side) * 14.0); float steep = -size * (rise2 * open2 - rise * open) * side / (0.005 * u_size.x); float lit = come(n * 0.5);
    c = ground(c, p, y, steep, lit, i);
    float under = p.y - y;
    // The wind has written on the lit side of each.
    if (under > 0.0) {
      float m = (under + 1.5 * sin(x * 16.0 + i * 3.0 + under * 0.10)) / mix(4.0, 7.0, n); float id = floor(m + 0.5);
      if (id > 0.5) { c = shine(c, ink(abs(m - id) * mix(4.0, 7.0, n) * 0.95, 0.7) * (0.05 + 0.17 * exp(-abs(a - peak + 0.35) * 3.0) + runs(p.x / u_size.x * 0.6, id + i, 0.05) * 0.40) * exp(-under / 34.0) * lit * u_lit); }
    }
    // The road goes over each of them, level and straight.
    if (under > -1.0) {
      float half_ = (0.6 + 74.0 * z) * min(1.6, u_size.x / 393.0); float edge = abs(mid) - half_; float drawn = smoothstep(0.0, 0.25, u_told * 1.35 - (1.0 - z)) * smoothstep(0.0, 0.06, z) * smoothstep(-0.5, 0.5, under);
      if (edge > 10.0) { continue; }
      float s = log(z + 0.05);
      c = solid(c, dim((0.08 + 0.50 * exp(-z * 5.0)) * (0.55 + 0.45 * exp(-under / 9.0)) * lit), within(edge * 0.8) * drawn);
      float l = strand(abs(edge) * 0.8, 1.1, 0.72 - 0.25 * z, comet(s * 0.35 + u_t * 0.09, 4.0) * 0.6);
      l += strand(abs(mid) , 0.9, 0.16, comet(s * 0.35 + u_t * 0.09 + 0.45, 4.0) * 0.8) * smoothstep(4.0, 14.0, half_);
      l += ink(abs(under), 1.0) * within(edge) * 0.5;
      c = shine(c, min(l, 1.0) * drawn * u_lit);
    }
  }
  c = shine(c, exp(-(mid * mid / 900.0 + sq((p.y - far) / 9.0))) * 0.45 * u_told * u_lit);
  return gone(c, p);
}
`,
};
