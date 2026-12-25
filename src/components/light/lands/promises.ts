import type { PromiseName } from '@/lib/day-lands';

/** Small beginnings and what came of them. */
export const PROMISES: Record<PromiseName, string> = {
  cloud: `
// A cloud as small as a hand, out over the sea, and then the rain.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0; float unit = min(1.45, u_size.x / 393.0);
  float sea = u_horizon - 12.0 * u_tall;
  float4 c = float4(0.0);
  // It begins small on the edge of the sea, and rises as it grows.
  float grow = smoothstep(0.0, 1.0, u_told); float size = mix(0.13, 1.0, grow) * unit * mix(0.46, 1.0, u_tall);
  float2 at = float2(sin(u_t * 0.12) * 3.0, mix(sea - 9.0 * u_tall, sea - 74.0 * mix(0.5, 1.0, u_tall), grow));
  float2 q = float2(mid - at.x, at.y - p.y) / size;
  float l = 0.0;
  // Rain, once there is enough of it.
  float fall = at.y + 6.0 * size; float deep = sea - fall;
  if (p.y > fall - 2.0 && p.y < sea && abs(q.x) < 92.0) {
    float cell = 4.6; float id = floor(mid / cell + 0.5); float own = fract(sin(id * 12.9898) * 43758.5453);
    float edge = (1.0 - smoothstep(50.0, 84.0, abs(q.x))) * (0.5 + 0.5 * own); float u = (p.y - fall) / max(deep, 1.0);
    l += edge * exp(-u * 1.5) * 0.10 * smoothstep(0.0, 0.05, u) * smoothstep(0.62, 0.95, u_told);
    l += (0.08 + comet(u * 0.55 - u_t * mix(0.16, 0.24, own) + own * 7.0, 3.0) * 0.85) * ink(abs(mid - id * cell), 0.8) * edge * smoothstep(0.62, 0.95, u_told) * smoothstep(0.0, 0.05, u);
  }
  c = shine(c, min(l, 1.0) * 0.64 * u_sky);
  if (abs(q.x) < 118.0 && abs(q.y) < 62.0) {
    // Heap over heap. They are poured together: each point leans the way the nearest heaps lean, so no heap has an edge inside the cloud.
    float all = 0.0; float2 way = float2(0.0); float back = 0.0;
    for (int k = 0; k < 16; k++) {
      float i = float(k); float row = k < 5 ? 0.0 : k < 11 ? 1.0 : 2.0; float n = k < 5 ? (i - 2.0) / 2.0 : k < 11 ? (i - 7.5) / 2.5 : (i - 13.0) / 2.0; float own = fract(i * 0.618 + 0.35);
      float3 h = float3(n * (30.0 + row * 15.0) + (own - 0.5) * 10.0 + 3.0, 19.0 - row * 12.0 - n * n * (9.0 - row * 1.0) + own * 4.0, (22.0 - row * 1.0) * (1.0 - 0.20 * n * n) + own * 6.0);
      h.xy += float2(sin(u_t * 0.16 + i * 2.1), cos(u_t * 0.13 + i * 1.3)) * 1.1;
      float2 g = (q - h.xy) / h.z; float w = exp(5.5 * (1.0 - dot(g, g) + 0.14 * row)); all += w; way += g * w; back += row * w;
    }
    // Far from every heap there is almost nothing to divide by.
    all = max(all, 0.0000001); way /= all; back /= all; float thick = log(all) / 5.5 - 0.14 * back;
    float body = smoothstep(0.0, 0.30, thick); float2 g = way * min(1.0, 0.98 / max(length(way), 0.001));
    float day = 0.16 + 0.60 * sq(clamp(dot(float3(g, sqrt(max(0.0, 1.0 - dot(g, g)))), float3(-q.x * 0.005, 0.86, 0.40)), 0.0, 1.0)) + 0.14 * smoothstep(0.2, 0.95, g.y);
    float level = smoothstep(-17.0, -8.0, q.y + 1.4 * sin(q.x * 0.09 + u_t * 0.2)); day *= 0.55 + 0.45 * smoothstep(-16.0, 14.0, q.y);
    c = solid(c, dim(day / max(u_lit, 0.3)), body * level * 0.88 * u_sky);
    // Its upper edge is drawn, brightest toward the sun, and two lines follow it in, as they do in every other scene.
    float slope = max(length(way) * 0.10, 0.02); float crown = smoothstep(-0.1, 0.7, g.y) * level;
    for (int k = 0; k < 3; k++) { float i = float(k); c = shine(c, ink(abs(thick - 0.13 - i * 0.22) / slope * size, 1.0) * (0.62 - 0.22 * i) * crown * (0.55 + 0.45 * exp(-q.x * q.x / 1600.0)) * u_sky); }
  }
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
  // Small stones in the ground, and young grass along the top of it.
  if (under > 6.0) {
    float2 g = float2(mid, under) / 23.0; float2 id = floor(g); float2 own = fract(sin(float2(dot(id, float2(127.1, 311.7)), dot(id, float2(269.5, 183.3)))) * 43758.5453);
    float2 v = (g - id - 0.25 - 0.5 * own) * 23.0; float size = 1.0 + 2.0 * own.x * own.x; v.y *= 1.5; float d = length(v) - size;
    // It is there whole or not at all.
    float2 to = float2(v.x, v.y / 1.5); if (own.y > 0.45 && d < 1.5 && under - to.y > 9.0 && length(q * unit - float2(to.x, -to.y)) > 24.0 * unit) { float fade = exp(-under / 60.0); c = solid(c, dim((0.05 + 0.40 * round_(float2(v.x, -v.y) / size * 0.9, mid < 0.0 ? 1.0 : -1.0)) * fade), within(d)); }
  }
  for (int k = 0; k < 2; k++) {
    float i = float(k); float h = top - p.y; if (h < -0.5 || h > 13.0) { continue; }
    float cell = 3.6 + i * 2.2; float m = (mid - 0.9 * sin(u_t * 0.5 - mid * 0.015) * sq(max(h, 0.0) / 9.0)) / cell; float id = floor(m + 0.5); float own = fract(sin(id * 12.9898 + i * 6.3) * 43758.5453);
    // None grows right beside the stem.
    if (abs(id * cell) < 11.0) { continue; }
    float v = max(h, 0.0) / ((3.0 + 7.0 * own * own + i * 2.0) * mix(0.5, 1.0, u_tall)); if (v > 1.0) { continue; }
    c = shine(c, ink(abs(m - id - (own - 0.5) * (0.25 + 0.35 * v * v)) * cell, 1.1 - 0.6 * v) * (0.22 + 0.34 * exp(-x * x * 5.0)) * u_lit);
  }
  if (abs(q.x) < 90.0 && q.y > -60.0 && q.y < 96.0) {
    // Roots, going down and out, each thinner as it goes.
    float down = -q.y - 4.0; float reach = 46.0 * smoothstep(0.0, 0.75, u_told);
    if (down > 0.0) {
      for (int k = 0; k < 9; k++) {
        float n = float(k) / 4.0 - 1.0; float u = down / 46.0; float long_ = 1.0 - 0.42 * abs(n);
        float at = n * (62.0 * pow(u + 0.0001, 0.72)) + sin(down * 0.16 + n * 7.0) * 2.6 * u;
        float s = n * 62.0 * 0.72 * pow(max(u, 0.03), -0.28) / 46.0 + cos(down * 0.16 + n * 7.0) * 0.416 * u;
        float shown = 1.0 - smoothstep(reach * long_ - 8.0, reach * long_ + 0.01, down); if (shown <= 0.0) { continue; }
        float d = (q.x - at) / sqrt(1.0 + s * s); float w = 1.5 * (1.0 - u / long_) + 0.25; float fade = 1.0 - u * 0.5;
        c = solid(c, dim((0.12 + 0.44 * smoothstep(-w, w, -d)) * fade), within((abs(d) - w) * unit) * shown);
        c = shine(c, strand(abs(d + w) * unit, 0.8, 0.50, comet(u * 0.7 + u_t * 0.06 + n * 3.1, 4.0) * 0.8) * fade * shown * u_lit);
        // Fine hairs on both sides of it.
        float m = down / 4.2 + float(k) * 0.4; float hair = abs(fract(m + abs(d) * 0.13) - 0.5) * 4.2 * 0.85; float far = 2.0 + 5.0 * fract(floor(m) * 0.618);
        c = shine(c, ink(hair * unit, 0.5) * step(w, abs(d)) * (1.0 - smoothstep(w + far * 0.3, w + far, abs(d))) * 0.11 * fade * shown * smoothstep(3.0, 8.0, down) * u_lit);
      }
    }
    // The stem comes up into the day, and opens.
    float high = 78.0 * smoothstep(0.18, 1.0, u_told); float sway = sin(u_t * 0.5) * 2.0;
    float u = clamp(q.y / 78.0, 0.0, 1.0); float at = sin(u * 3.0) * 6.0 + sway * u * u; float s = (18.0 * cos(u * 3.0) + 2.0 * sway * u) / 78.0;
    float d = (q.x - at) / sqrt(1.0 + s * s); float w = mix(2.3, 0.9, u); float stem = step(3.0, q.y) * (1.0 - smoothstep(high - 7.0, high + 0.01, q.y));
    c = solid(c, dim(0.10 + 0.52 * round_(float2(clamp(d / w, -1.0, 1.0), 0.3) * 0.9, 0.8)), within((abs(d) - w) * unit) * stem);
    c = shine(c, strand(abs(d - w) * unit, 0.8, 0.62, comet(u * 0.6 - u_t * 0.07, 4.0) * 0.7) * stem * u_lit);
    for (int k = 0; k < 9; k++) {
      float i = float(k); float side = mod(i, 2.0) < 1.0 ? -1.0 : 1.0; float h = k < 6 ? 28.0 + i * 8.0 : 78.0; float uu = h / 78.0;
      float open = smoothstep(h - 4.0, h + 13.0, high + 13.0 * smoothstep(0.85, 1.0, u_told)); if (open < 0.01) { continue; }
      float2 o = float2(sin(uu * 3.0) * 6.0 + sway * uu * uu, h); float2 v = q - o; if (k == 8) { side = 1.0; } v.x *= side;
      float turn = (k < 6 ? 0.34 + 0.05 * i : k == 8 ? 1.50 : 0.86) + (1.0 - open) * 0.8 + 0.05 * sin(u_t * 0.5 + i); v = float2(v.x * cos(turn) + v.y * sin(turn), -v.x * sin(turn) + v.y * cos(turn));
      float size = (k < 6 ? 34.0 - i * 2.6 : k == 8 ? 12.0 : 18.0) * open; v.y += (v.x - size * 0.4) * (v.x - size * 0.4) * 0.010 - size * size * 0.0016;
      c = leaf(c, v, size, size * 0.22, unit, 1.0, 0.72 + 0.28 * uu);
    }
    // The seed, round and split, and the light it keeps.
    float body = max(length(q - float2(4.6, 0.0)), length(q + float2(4.6, 0.0))) - 10.0; float keep = 0.85 + 0.15 * sin(u_t * 0.6);
    c = shine(c, exp(-dot(q, q) / 260.0) * 0.40 * keep * step(0.0, body) * u_lit);
    c = solid(c, dim(0.22 + 0.72 * round_(q / float2(6.2, 9.8), -0.5) * keep), within(body * unit));
    c = shine(c, (ink(abs(body) * unit, 0.9) * 0.85 + (ink(abs(q.x - 1.4 * cos(q.y * 0.16)) * unit, 0.8) * 0.9 + ink(abs(abs(q.x) - 3.4 * cos(q.y * 0.16)) * unit, 0.5) * 0.3) * within(body * unit)) * u_lit);
  }
  return gone(c, p);
}
`,
  potter: `
// A pot on the wheel. It was spoiled, and it is being made again.
float turned(float u) {
  float a = 0.5 + 0.5 * sin(u_t * 0.16 - 1.4); float up = 1.0 - u;
  float jar = 17.0 + 27.0 * pow(sin(pow(u, 0.85) * 2.72 + 0.10), 1.25) + 9.0 * smoothstep(0.35, 1.0, u);
  float bowl = 16.0 + 27.0 * sin(u * 1.75);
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
  // Its shadow on the wheel, away from the light.
  { float2 z = float2(q.x - 9.0, (q.y + 0.5) * 3.8); c = solid(c, dim(0.02), (1.0 - smoothstep(12.0, 46.0, length(z * float2(0.8, 1.0)))) * 0.75 * within((r - 69.0) / push * unit)); }
  // The pot: a line for every turn of the hand, all the way up.
  float high = mix(38.0, 76.0, smoothstep(0.05, 0.9, u_told)) + 2.0 * sin(u_t * 0.16 - 1.4);
  if (abs(q.x) < 56.0 && q.y > -8.0 && q.y < high + 9.0) {
    float bowed = 0.17; float u = clamp(q.y / high, 0.0, 1.0); float w = turned(u); float s = (turned(min(u + 0.01, 1.0)) - w) / (0.01 * high);
    float under = turned(0.0) * 1.3; float foot = -sqrt(max(0.0, 1.0 - q.x * q.x / (under * under))) * under * bowed * 0.8;
    float d = max(-meld((w - abs(q.x)) / sqrt(1.0 + s * s), q.y - foot, 5.0), q.y - high);
    c = solid(c, dim(0.05 + 0.62 * exp(-sq((q.x / max(w, 1.0) + 0.34) * 2.2)) * (0.45 + 0.55 * u) + 0.20 * exp(-sq((q.x / max(w, 1.0) - 0.90) * 5.0)) + 0.16 * exp(-sq((q.x / max(w, 1.0) + 0.42) * 9.0))), within(d * unit));
    float level = q.y + sqrt(max(0.0, 1.0 - q.x * q.x / max(w * w, 1.0))) * w * bowed; float m = level / 4.6; float id = floor(m + 0.5);
    float line = ink(abs(m - id) * 4.6 * unit, 0.8) * (0.22 + comet(q.x / max(w, 1.0) * 0.25 - u_t * 0.16 + id * 0.05, 3.0) * 0.8);
    c = shine(c, max(line * 0.70 * within(d * unit) * step(0.5, id), ink(abs(d) * unit, 1.1) * 0.85) * u_lit);
    // Its mouth.
    float mouth = turned(1.0); float2 b = float2(q.x, (q.y - high) / bowed); float rr = length(b); float pp = max(length(float2(b.x, b.y / bowed)) / max(rr, 0.01), 1.0);
    c = solid(c, mix(u_page.rgb, u_light.rgb, 0.05 + 0.34 * smoothstep(-0.2, 1.0, q.x / max(mouth, 1.0)) * smoothstep(0.35, 1.0, rr / max(mouth, 1.0))), within((rr - mouth) / pp * unit) * min(1.0, u_lit * 1.4)); c = shine(c, max(ink(abs(rr - mouth) / pp * unit, 1.2), ink(abs(rr - mouth + 4.0) / pp * unit, 0.8) * 0.5) * u_lit);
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
  // Drops that leave the top and come down again, and the mist that hangs where they fall.
  for (int k = 0; k < 14; k++) {
    if (e > 94.0 || q.y > 100.0 || q.y < -8.0) { break; }
    float i = float(k); float own = fract(i * 0.618 + 0.13); float way = mod(i, 2.0) < 1.0 ? -1.0 : 1.0; float t = fract(u_t * 0.065 + i * 0.731); float high = (54.0 + 40.0 * fract(i * 0.447)) * (1.0 - 0.45 * own); float2 at = float2(way * (14.0 + 72.0 * own) * t, 4.0 * high * t * (1.0 - t));
    float2 v = q - at; if (dot(v, v) > 60.0) { continue; } l += (within((length(v) - 0.8 - 0.5 * own) * unit) + exp(-dot(v, v) / 7.0) * 0.30) * smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.85, 1.0, t)) * 0.75 * smoothstep(0.6, 1.0, rise);
  }
  l += exp(-sq(e / 62.0) * 1.2 - sq((q.y - 2.0) / 13.0)) * 0.20 * rise;
  // The well it comes from: a ring of stone.
  float2 b = float2(q.x, (q.y + 1.0) * 3.4); float r = length(b); float push = max(length(float2(b.x, b.y * 3.4)) / max(r, 0.01), 1.0);
  c = solid(c, dim(0.32 + 0.12 * sin(r * 0.7 - u_t * 1.6)), within((r - 17.0) / push * unit));
  { float side = (r - 20.5) / 3.5; float stone = atan(b.y, b.x + 0.0001) / 6.2831853 * 16.0; c = solid(c, dim(0.14 + 0.46 * sqrt(max(0.0, 1.0 - side * side)) * (0.55 + 0.45 * b.y / max(r, 1.0))), within((abs(r - 20.5) - 3.5) / push * unit)); c = solid(c, dim(0.05), ink(abs(fract(stone) - 0.5) * r * 0.39 / push * unit, 0.8) * within((abs(r - 20.5) - 3.5) / push * unit) * 0.8); }
  l = max(l, max(ink(abs(r - 17.0) / push * unit, 0.9) * 0.8, ink(abs(r - 24.0) / push * unit, 0.9) * 0.7));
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
  // Its head is half of an egg: how far off that line is.
  float2 egg = float2((0.30 - s) / 0.30, y / tall); float size = length(egg); float skull = (size - 1.0) * size / max(length(float2(egg.x / (0.30 * length_), egg.y / tall)), 0.0001);
  if (s > 0.0 && s < 1.0) {
    h = tall * (s < 0.30 ? sqrt(max(0.0, 1.0 - sq((0.30 - s) / 0.30))) : mix(0.13, 1.0, pow(max(0.0, 0.5 + 0.5 * cos((s - 0.30) / 0.70 * 3.14159265)), 0.85)));
    float grows = s < 0.30 ? tall * (0.30 - s) / 0.09 / sqrt(max(0.004, 1.0 - sq((0.30 - s) / 0.30))) / length_ : 0.0;
    mask = within(s < 0.30 ? skull : abs(y) - h) * (1.0 - smoothstep(0.945, 0.985, s));
    float n = clamp(y / max(h, 1.0), -1.0, 1.0);
    // Round as a hill: the day comes down on its back, its side is dark, and its belly is pale and pleated.
    float back = exp(-sq((n + 0.62) * 1.9)); float belly = smoothstep(0.22, 0.40, n + 0.05 * sin(s * 7.0)) * (1.0 - smoothstep(0.42, 0.62, s));
    float skin = 0.04 + 0.44 * back * (0.75 + 0.25 * sin(s * 26.0 + sin(n * 5.0) * 1.5 + u_t * 0.25)) + belly * (0.16 + 0.12 * (1.0 - n));
    c = solid(c, dim(skin * (1.0 - 0.35 * s)), mask * shown);
    float pleat = abs(fract(n * 9.0) - 0.5) / 9.0 * h; l += ink(pleat, 0.7) * belly * smoothstep(0.03, 0.10, s) * 0.42 * mask * shown;
    // It is drawn in lines that all run from its mouth to its tail.
    for (int k = 0; k < 11; k++) {
      float n = float(k) / 5.0 - 1.0; bool rim = k == 0 || k == 10; if (rim && s < 0.30) { continue; } float d = abs(y - n * h); if (d > 9.0) { continue; }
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
  if (s < 0.30) { l += strand(abs(skull), 1.1, 0.55, comet(s * 0.6 - u_t * 0.045 + (y > 0.0 ? 3.81 : 0.0), 5.0) * 0.8) * shown; }
  // Its tail, in the same lines.
  float2 t = float2(s - 0.945, y) * float2(length_, 1.0); float fan = t.x / (44.0 * unit);
  if (fan > 0.0 && fan < 1.08) {
    // Two flukes: lines that open away from each other, and the hollow edge they end on.
    float bend = sin(min(fan, 1.0) * 1.45); float opens = tall * (0.13 + 1.02 * bend * bend); float grows = tall * 2.96 * bend * cos(min(fan, 1.0) * 1.45) / (44.0 * unit);
    float m = t.y / opens; float stop_ = 0.42 + 0.58 * m * m; float hollow = (fan - stop_) * 44.0 * unit / sqrt(1.0 + sq(1.16 * m * 44.0 * unit / opens));
    float fluke = max(hollow, (abs(m) - 1.0) * opens / sqrt(1.0 + grows * grows)); float part = shown * smoothstep(0.0, 0.24, fan);
    c = solid(c, dim(0.07 + 0.30 * (1.0 - smoothstep(-1.0, 0.7, m)) * bend), within(fluke) * part);
    for (int k = 0; k < 9; k++) { float n = float(k) / 4.0 - 1.0; float rim = abs(n) > 0.9 ? 1.0 : 0.0; l += strand(abs(m - n) * opens / sqrt(1.0 + sq(n * grows)), 0.8 + rim * 0.3, 0.16 + rim * 0.4, comet(fan * 0.3 - u_t * 0.045 + n, 4.0) * 0.7) * within(hollow) * part; }
    l += ink(abs(hollow), 1.1) * 0.55 * within((abs(m) - 1.0) * opens) * part;
  }
  // Long soft shafts of day come down to it, and its breath goes up.
  float lean = (mid - down * 0.22 * sign(mid) * abs(x)) / u_size.x; float shaft = 0.5 + 0.5 * sin(lean * 34.0 + u_t * 0.10) * sin(lean * 15.0 - u_t * 0.07 + 1.0);
  c = shine(c, shaft * shaft * 0.17 * exp(-max(down, 0.0) / (deep * 0.42)) * exp(-x * x * 1.6) * step(0.0, down) * u_lit * (1.0 - 0.5 * mask * shown));
  for (int k = 0; k < 7; k++) {
    float i = float(k); float t = fract(u_t * 0.05 + i * 0.381); float2 at = float2(-length_ * 0.33 + sin(i * 2.7) * 9.0 + sin(u_t * 0.6 + i) * 2.0, deep * mix(0.34, 0.03, t)); float r = 1.0 + 1.5 * fract(i * 0.618); float d = length(float2(mid, down) - at);
    if (d < 6.0) { l += (ink(abs(d - r), 0.8) * 0.7 + within(d - r) * 0.12) * smoothstep(0.0, 0.2, t) * (1.0 - smoothstep(0.75, 1.0, t)) * shown; }
  }
  // The deep around it.
  for (int k = 0; k < 6; k++) { float i = float(k); float yy = deep * (0.12 + i * 0.15) + sin(x * (3.0 + i * 0.5) + i * 1.7 + u_t * 0.18) * 3.0; l += strand(abs(down - yy), 0.8, 0.07, runs(p.x / u_size.x * 0.5, i, 0.05) * 0.4) * ends(p.x / u_size.x) * (1.0 - mask * shown); }
  c = shine(c, min(l, 1.0) * u_lit);
  // Its fin, folded back along its side.
  float2 f = float2((s - 0.33) * length_, y - tall * 0.52); float open = 0.52 + 0.05 * sin(u_t * 0.35); f = float2(f.x * cos(open) + f.y * sin(open), -f.x * sin(open) + f.y * cos(open)); f.y -= f.x * f.x * 0.10 / tall;
  c = mix(c, leaf(c, f, tall * 1.25, tall * 0.19, 1.0, -1.0, 0.85), shown * smoothstep(0.0, 9.0, f.x));
  return gone(c, p);
}
`,
  dunes: `
// A straight road through the desert, all the way to the light.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0; float far = u_horizon - 34.0 * u_tall; float low = u_horizon + u_deep; float4 c = float4(0.0);
  float z = clamp((p.y - far) / (low - far), 0.0, 1.0); float swell = 60.0;
  for (int k = 0; k < 6; k++) {
    float i = float(k); float n = i / 5.0; float side = mod(i, 2.0) < 1.0 ? -1.0 : 1.0;
    // Dunes from one side and then the other: long up the wind, short down from it.
    float a = x * side; float peak = 0.62 - 0.22 * n + 0.10 * sin(i * 2.7); float rise = a < peak ? smoothstep(-0.75, peak, a) : 1.0 - 0.55 * smoothstep(peak, peak + 0.8, a);
    float size = mix(18.0, 30.0, n) * u_tall; float base = mix(far + 3.0, low - 6.0, pow(n, 1.25));
    float open = 1.0 - 0.8 * exp(-x * x * 14.0) ; float y = base - size * rise * open; float a2 = a + 0.01; float rise2 = a2 < peak ? smoothstep(-0.75, peak, a2) : 1.0 - 0.55 * smoothstep(peak, peak + 0.8, a2);
    float open2 = 1.0 - 0.8 * exp(-(x + 0.01 * side) * (x + 0.01 * side) * 14.0); float steep = -size * (rise2 * open2 - rise * open) * side / (0.005 * u_size.x); float lit = wake(n * 0.5);
    c = ground(c, p, y, steep, lit, i);
    float under = p.y - y; if (under < -14.0) { continue; }
    // From its peak an edge comes winding down: sun on one side of it, and shade on the other.
    if (under > 0.0) {
      float edge = a - peak - 0.075 * sqrt(under) + 0.030 * sin(under * 0.11 + i * 2.0) - 0.030 * sin(i * 2.0); float shade = smoothstep(-0.10 - under * 0.003, 0.08 + under * 0.003, edge); float fall = exp(-under / mix(26.0, 44.0, n));
      c = solid(c, dim(mix(0.12 + 0.26 * exp(min(edge, 0.0) * 2.4), 0.07 + 0.15 * smoothstep(0.0, 0.55, edge), shade) * fall * lit), 0.80 * fall * within(-under));
    }
    // The wind has written on the lit side of each.
    if (under > 0.0) {
      float m = (under + 1.5 * sin(x * 16.0 + i * 3.0 + under * 0.10)) / mix(4.0, 7.0, n); float id = floor(m + 0.5);
      if (id > 0.5) { c = shine(c, ink(abs(m - id) * mix(4.0, 7.0, n) * 0.95, 0.7) * (0.05 + 0.17 * exp(-abs(a - peak + 0.35) * 3.0) + runs(p.x / u_size.x * 0.6, id + i, 0.05) * 0.40) * exp(-under / 34.0) * lit * u_lit); }
    }
    // Where the road will lie, the top of each is only a soft swell in it.
    if (under > 0.0) { swell = under; }
  }
  // The road goes straight on over all of them, opening wide as it comes near.
  float wide = min(1.6, u_size.x / 393.0); float half_ = (0.8 + 84.0 * pow(z + 0.0001, 1.28)) * wide; float edge = (abs(mid) - half_) / sqrt(1.0 + sq(107.5 * wide * pow(z + 0.0001, 0.28) / (low - far)));
  if (p.y > far + 2.0 && edge < 10.0) {
    float drawn = smoothstep(0.0, 0.6, u_told * 1.6 - (1.0 - z)) * smoothstep(0.0, 0.10, z); float s = log(z + 0.05);
    c = solid(c, dim((0.15 + 0.42 * exp(-z * 4.0)) * (0.72 + 0.45 * exp(-swell / 10.0)) + 0.24 * exp(-sq(mid / max(half_, 1.0)) * 5.0) * (0.45 + 0.65 * comet(s * 0.35 + u_t * 0.09 + 0.45, 2.5))), within(edge) * drawn);
    c = shine(c, strand(abs(edge), 1.0, 0.50 * smoothstep(0.0, 0.35, z) + 0.06, comet(s * 0.35 + u_t * 0.09, 4.0) * 0.6) * drawn * u_lit);
  }
  c = shine(c, exp(-(mid * mid / 900.0 + sq((p.y - far) / 9.0))) * 0.45 * u_told * u_lit);
  return gone(c, p);
}
`,
};
