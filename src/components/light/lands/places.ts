import type { PlaceName } from '@/lib/day-lands';

/** The six places John drew for Today, as lines that keep flowing. */
export const PLACES: Record<PlaceName, string> = {
  moon: `
// A crescent of rings that all meet on one side, over mountains and a lake.
float2 peaks(float x, float i) {
  float a = x * mix(2.1, 2.9, i) + i * 1.9 + 0.5;
  float up = 0.62 + 0.38 * cos(a * 2.0) * cos(a * 0.7 + i);
  float side = smoothstep(0.10, 0.85, abs(x + mix(0.16, -0.10, i)));
  return float2(up * side, side);
}
half4 main(float2 p) {
  float x = (p.x / u_size.x - 0.5) * 2.0;
  float4 c = float4(0.0);
  float2 v = p - u_sun;
  float near = length(v);
  float wide = 104.0 * clamp(u_size.x / 393.0, 0.8, 1.35) * mix(0.62, 1.0, u_tall);
  if (near < wide + 12.0) {
    float turn = -0.62;
    v = float2(v.x * cos(turn) - v.y * sin(turn), v.x * sin(turn) + v.y * cos(turn));
    float l = 0.0;
    for (int k = 0; k < 9; k++) {
      float i = float(k); float r = wide * (1.0 - i * 0.0346);
      float2 q = v - float2(r - wide, 0.0);
      float d = abs(length(q) - r);
      float s = atan(q.y, q.x) / 6.2831853;
      float drawn = come(i / 9.0);
      l += strand(d, 0.9, 0.30 - i * 0.018, comet(s - u_t * 0.045 + i * 0.045, 4.0) * 0.9) * drawn;
    }
    // The light it holds, between its first ring and its last.
    float outer = length(v) - wide; float inner = length(v - float2(wide * -0.2768, 0.0)) - wide * 0.7232;
    l += clamp(-outer / 3.0, 0.0, 1.0) * clamp(inner / 3.0, 0.0, 1.0) * (0.10 + 0.13 * exp(-sq(max(-outer, 0.0) / 14.0))) * come(0.8);
    c = shine(c, min(l, 1.0) * 0.62 * u_sky);
  }
  float lake = u_horizon - 4.0;
  // Hills so far away that they are only a paler air.
  if (p.y < lake) {
    float y = lake - (30.0 + 9.0 * sin(x * 3.1 + 1.0) + 4.0 * sin(x * 7.3)) * u_tall;
    float steep = -(27.9 * cos(x * 3.1 + 1.0) + 29.2 * cos(x * 7.3)) * u_tall * 2.0 / u_size.x; float under = (p.y - y) / sqrt(1.0 + steep * steep);
    c = shine(c, (ink(abs(under), 0.8) * 0.26 + within(-under) * 0.10 * exp(-max(under, 0.0) / 16.0)) * come(0.15) * u_lit);
  }
  for (int k = 0; k < 2; k++) {
    float i = float(k);
    float high = mix(74.0, 46.0, i) * u_tall;
    float2 h = peaks(x, i);
    float y = lake + 1.0 - h.x * high;
    float steep = (lake + 1.0 - peaks(x + 0.01, i).x * high - y) / (0.005 * u_size.x);
    float lit = come(0.25 + i * 0.35);
    if (p.y < y - 6.0 || p.y > lake + 1.0) { continue; }
    c = ground(c, p, y, steep, lit, i + 2.0);
  }
  c = water(c, p, lake, u_horizon + u_deep, 1.0);
  return gone(c, p);
}
`,
  lilies: `
// Lilies that open in a meadow, and a few birds a long way off.
float3 petal(float2 q, float lean, float curl, float size) {
  float s = sin(lean); float k = cos(lean);
  float2 v = float2(q.x * k - q.y * s, q.x * s + q.y * k) / size;
  // One leaf-shaped petal, standing on its foot, with its tip curling out. How far off, and where across and up it is.
  float u = clamp(v.y, 0.0, 1.0);
  float w = 0.225 * sin(3.14159 * pow(u, 1.15)); float off = v.x - curl * u * u * u * u;
  return float3(max((abs(off) - w) / sqrt(1.0 + sq(4.0 * curl * u * u * u)), max(-v.y, v.y - 1.0)) * size, clamp(off / max(w, 0.01), -1.0, 1.0), u);
}
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0;
  float unit = min(1.5, u_size.x / 393.0);
  float4 c = float4(0.0);
  for (int k = 0; k < 4; k++) {
    float i = float(k);
    float2 at = float2(u_size.x * (0.70 + i * 0.066) + sin(u_t * 0.12 + i) * 4.0, u_sun.y + 8.0 - i * 17.0 + (k == 1 ? 20.0 : 0.0) + (k == 2 ? 7.0 : 0.0) + sin(u_t * 0.17 + i * 2.0) * 3.0);
    float2 q = (p - at) / (0.75 + 0.12 * i);
    if (abs(q.x) > 12.0 || abs(q.y) > 12.0) { continue; }
    float beat = 0.55 + 0.35 * sin(u_t * 1.1 + i * 1.7);
    float e = abs(q.x);
    float wing = q.y + beat * (5.0 * sin(min(e, 9.0) / 9.0 * 2.2));
    c = shine(c, ink(abs(wing) * 0.85, 1.0) * step(e, 9.0) * (1.0 - e / 12.0) * 0.6 * u_sky);
  }
  for (int k = 0; k < 4; k++) {
    float i = float(k); float n = i / 3.0;
    float a = x * (1.5 + n) + i * 1.7;
    float y = u_horizon + mix(-26.0 * u_tall, u_deep * 0.55, n) - x * x * mix(20.0, 8.0, n) * u_tall - sin(a) * 5.0;
    c = ground(c, p, y, -(x * 4.0 * mix(20.0, 8.0, n) * u_tall + cos(a) * (1.5 + n) * 10.0) / u_size.x, wake(n * 0.5), i);
  }
  // Grass, and small lilies a long way off, all leaning in one wind.
  for (int k = 0; k < 3; k++) {
    float i = float(k); float high = mix(0.4, 1.0, u_tall) * unit;
    float foot = u_horizon + (i - 1.4) * 9.0 * u_tall + i * u_deep * 0.22 - x * x * 14.0 * u_tall; float h = foot - p.y; if (h < -6.0 || h > (22.0 + 6.0 * i) * high) { continue; }
    // One wind bends them all, so it is taken off before a blade is looked for, and none is cut in two.
    float at = mid - (0.8 + 0.6 * sin(u_t * 0.5 - mid * 0.016 + i)) * 1.8 * sq(max(h, 0.0) / ((9.0 + 5.0 * i) * high));
    float cell = (2.6 + i * 1.5) * unit; float m = at / cell; float id = floor(m + 0.5); float own = fract(sin(id * 12.9898 + i * 6.3) * 43758.5453);
    float v = h / ((5.0 + 5.0 * i + 9.0 * own * (0.5 + abs(x))) * high); float d = abs(m - id - (own - 0.5) * (0.24 + 0.24 * v * abs(v))) * cell;
    float l = ink(d, 1.1 * (1.0 - 0.6 * clamp(v, 0.0, 1.0))) * smoothstep(-0.3, 0.6, v) * step(v, 1.0) * (0.20 + 0.12 * i);
    c = shine(c, l * (0.55 + 0.45 * exp(-x * x * 2.0)) * come(0.1 + 0.2 * i) * u_lit);
  }
  for (int k = 0; k < 10; k++) {
    if (p.y < u_horizon - 126.0 * unit) { break; }
    float i = float(k); float side = mod(i, 2.0) < 1.0 ? -1.0 : 1.0;
    float n = floor(i / 2.0) / 4.0;
    float own = fract(i * 0.618 + 0.2);
    float foot = u_horizon + u_deep * 0.95;
    float from = side * (mix(0.30, 0.84, n) + (k == 6 ? -0.03 : 0.0)) * u_size.x * 0.5 + side * (own - 0.5) * 6.0;
    float tall = (mix(30.0, 78.0, n) + own * 32.0) * unit * mix(0.38, 1.0, u_tall) + u_deep * 0.55;
    float size = mix(21.0, 34.0, n) * unit * (0.85 + own * 0.3);
    if (abs(mid - from) > size * 1.5 + 16.0) { continue; }
    float sway = (sin(u_t * 0.55 + own * 6.0 - side * n) * 4.0 - side * 5.0) * unit;
    float h = foot - p.y; if (h > tall + size * 1.3) { continue; } float u = clamp(h / tall, 0.0, 1.0);
    float across = (mid - from - sway * u * u) / sqrt(1.0 + sq(2.0 * sway * u / tall)); float sun = -side; float thick = mix(1.7, 1.0, u) * unit; float stem = abs(across - thick * sun);
    float lit = wake(n * 0.55 + 0.1);
    float l = ink(stem, 0.8) * step(h, tall) * step(0.0, h) * smoothstep(0.1, 0.5, u) * (0.60 + comet(u * 0.7 - u_t * 0.09 + own, 4.0) * 0.6);
    c = solid(c, dim((0.10 + 0.40 * smoothstep(-thick, thick, across * sun)) * lit * smoothstep(0.0, 0.4, u)), within(abs(across) - thick) * step(h, tall) * step(0.0, h));
    c = shine(c, l * lit * u_lit);
    float open = mix(0.12, 1.0, smoothstep(0.2 + n * 0.3, 0.75 + n * 0.25, u_told));
    // Slim leaves on the stem, each lifting and then falling away.
    for (int j = 0; j < 3; j++) {
      float way = mod(float(j) + (own > 0.5 ? 1.0 : 0.0), 2.0) < 1.0 ? 1.0 : -1.0; float2 v = float2((mid - from - sway * u * u) * way, h - tall * (0.30 + 0.15 * float(j) + 0.06 * own));
      float2 w = float2(v.x * 0.74 + v.y * 0.67, v.y * 0.74 - v.x * 0.67); w.y += w.x * w.x * 0.012 / unit;
      c = leaf(c, w, size * (1.55 - 0.22 * float(j)), size * 0.17, 1.0, 1.0, lit * (way * sun > 0.0 ? 0.85 : 0.55));
    }
    // The flower bows a little toward the middle.
    float2 q = float2(mid - from - sway, h - tall + 1.0); float bow = -side * (0.20 + 0.16 * own);
    q = float2(q.x * cos(bow) - q.y * sin(bow), q.x * sin(bow) + q.y * cos(bow));
    if (q.y < -3.0 || q.y > size * 1.2) { continue; }
    for (int j = 0; j < 3; j++) { float t = (float(j) - 1.0) * 0.22 * open; float2 v = q / size; float fine = abs(v.x - t * v.y * v.y) * size; c = shine(c, (ink(fine, 0.7) * step(0.3, v.y) * step(v.y, 0.98) + within(length(q - float2(t * 0.96, 0.98) * size) - 1.1)) * 0.7 * smoothstep(0.5, 1.0, open) * lit * u_lit); }
    // The petals behind come first, and the middle one stands before them all.
    for (int j = 0; j < 5; j++) {
      float way = j == 4 ? 0.0 : (j < 2 ? -1.0 : 1.0); float far = mod(float(j), 2.0) < 1.0 ? 1.0 : 0.0;
      float3 a = petal(q, way * mix(0.10, 0.26, far) * open, way * mix(0.24, 0.62, far) * open, size * (j == 4 ? 0.86 : mix(0.98, 0.92, far))); float d = a.x;
      // Hollow like a hand: bright where it turns to the sun, dark in its heart, with fine veins to the tip.
      float day = round_(float2(a.y, a.z * 1.3 - 0.65) * 0.8, sun); float tone = 0.08 + (0.42 + 0.62 * sqrt(a.z)) * (0.25 + 0.75 * day) * (j == 4 ? 0.95 : mix(0.72, 0.46, far));
      c = solid(c, dim(tone * lit), within(d));
      c = shine(c, ink(abs(fract(a.y * 2.0 + 0.5) - 0.5) * 0.09 * size, 0.6) * within(d + 1.0) * 0.16 * a.z * lit * u_lit);
      c = shine(c, ink(abs(d), 0.9) * (0.72 + 0.28 * a.y * sun) * (0.55 + 0.35 * comet(q.y / size * 0.5 - u_t * 0.10 + own, 4.0)) * lit * u_lit);
    }
  }
  return gone(c, p);
}
`,
  vines: `
// Rows of vines going away on both sides, their fruit filling with light.
// One leaf of a span: five points, cupped, with a vein to each.
float4 vine(float4 c, float2 q, float k, float id, float size, float lit, float there) {
  float own = fract(sin(k * 12.9898 + id * 4.7) * 43758.5453); float two = fract(own * 9.7);
  float2 at = k < 5.0 ? float2((k - 2.0) * 3.1 + 1.5 + (own - 0.5) * 1.2, -2.6 - 1.6 * two - abs(k - 2.0) * 0.4) : float2((k - 6.0) * 3.6 + 1.0 + (own - 0.5) * 1.4, -1.2 + 0.8 * two);
  float r0 = (k < 5.0 ? 2.7 : 2.3) + 0.8 * two; float2 v = q - at; if (dot(v, v) > r0 * r0 * 2.2) { return c; }
  float turn = (own - 0.5) * 1.6 + 0.06 * sin(u_t * 0.6 + k * 2.0 + id); v = float2(v.x * cos(turn) - v.y * sin(turn), v.x * sin(turn) + v.y * cos(turn));
  float r = length(v); float a = atan(v.x, v.y + 0.0001);
  float five = cos(a * 5.0); float edge = r0 * (0.86 + 0.20 * five + 0.035 * cos(a * 25.0)) * (1.0 - 0.55 * smoothstep(2.5, 3.1416, abs(a)));
  float d = (r - edge) * 0.80 * size; if (d > 2.0) { return c; }
  float day = clamp(0.5 - 0.30 * (v.x * cos(turn) + v.y * sin(turn)) / r0 - 0.30 * (v.y * cos(turn) - v.x * sin(turn)) / r0, 0.0, 1.0);
  c = solid(c, dim((0.09 + 0.68 * day * (0.55 + 0.45 * abs(sin(a * 2.5))) * (k < 5.0 ? 0.75 : 1.0)) * lit), within(d) * there);
  float part = abs(mod(a + 0.6283, 1.2566) - 0.6283);
  return shine(c, (ink(abs(d), 0.7) * (0.25 + 0.50 * day) + ink(r * sin(part) * size, 0.6) * within(d + 1.5) * 0.30) * lit * u_lit);
}
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float dir = mid < 0.0 ? -1.0 : 1.0;
  float base = u_horizon - 6.0 * u_tall;
  float4 c = float4(0.0);
  float down = p.y - base; float x = mid / u_size.x;
  if (down > -2.0) {
    // The ground between the rows, drawn to the same far point.
    float near = max(down, 0.0) / (u_deep + 6.0);
    c = solid(c, dim(exp(-max(down, 0.0) / 12.0) * (0.05 + 0.26 * exp(-x * x * 12.0))), down / u_px + 0.5);
    float slope = mid / max(down, 1.0); float m = slope / 0.85; float id = floor(m + 0.5);
    float d = abs(m - id) * 0.85 * max(down, 1.0) / sqrt(1.0 + slope * slope);
    c = shine(c, strand(d, 0.8, 0.14, comet(near * 0.8 - u_t * 0.07 + id * 0.381, 4.0) * 0.5) * smoothstep(0.05, 0.3, near) * smoothstep(3.0, 8.0, 0.85 * max(down, 1.0) / sqrt(1.0 + slope * slope)) * u_lit);
  }
  // One row to a side, tallest at the edge of the page.
  float dx = max(abs(mid), 1.0); float wide = u_size.x * 0.5;
  float z = log(dx / wide) * 1.55 + 0.30; float id = floor(z); float f = z - id;
  float lit = wake(clamp(dx / wide, 0.0, 1.0) * 0.7) * smoothstep(6.0, 40.0, dx);
  float up = (base - p.y) / dx; float top = 0.40 * u_tall; float sag = 4.0 * f * (1.0 - f);
  float seen = smoothstep(8.0, 34.0, dx);
  // The posts, round, with their light on the side of the sun.
  float post = min(f, 1.0 - f) * dx / 1.55; float half_ = max(0.8, 0.014 * dx); float over_ = (f < 0.5 ? f : f - 1.0) * dx / 1.55;
  float stands = step(up, top + 0.035) * step(-0.24, up) * smoothstep(-0.24, -0.08, up);
  c = solid(c, dim((0.08 + 0.42 * smoothstep(-half_, half_, -over_)) * lit), within(post - half_) * stands * seen);
  c = shine(c, ink(abs(over_ + half_), 0.8) * 0.75 * stands * lit * u_lit);
  // The canes, wound about one another from post to post.
  for (int j = 0; j < 3; j++) {
    float w = float(j);
    float y = top - w * 0.030 - sag * (0.050 + 0.018 * w) + (0.004 * sin(u_t * 0.5 + w * 2.0 + id) + 0.010 * sin(z * 15.0 + w * 2.1)) * sag;
    float d = (up - y) * dx * 0.92; float thick = max(0.5, (0.008 - 0.0018 * w) * dx);
    c = solid(c, dim((0.10 + 0.46 * smoothstep(-thick, thick, d)) * lit), within(abs(d) - thick) * seen);
    c = shine(c, strand(abs(d - thick), 0.8, 0.50 - w * 0.08, runs(z * 0.4, w, 0.05) * 0.9) * lit * u_lit);
  }
  // The leaves of every span, then its fruit, then the leaves that lie over it.
  float at = wide * exp((id + 0.5 - 0.30) / 1.55); float size = 0.031 * at; float hang = sin(u_t * 0.5 + id * 2.0) * 0.35;
  float2 q = float2(dx - at, (top - 0.150) * at - (base - p.y)) / size;
  float there = smoothstep(14.0, 44.0, at) * step(at, wide * 1.2); float fruit = there * lit;
  if (fruit > 0.01 && abs(q.x) < 14.0 && q.y > -11.0 && q.y < 13.0) {
    for (int j = 0; j < 5; j++) { c = vine(c, q, float(j), id, size, fruit, there); }
    float2 g = q; g.x += hang * clamp(q.y, 0.0, 11.0) * 0.12;
    for (int j = 0; j < 8; j++) {
      float row = float(j); float count = j == 0 ? 3.0 : j < 3 ? 5.0 : j < 5 ? 4.0 : j < 6 ? 3.0 : 8.0 - row;
      float shift = mod(count, 2.0) < 1.0 ? 0.5 : 0.0; float pace = 1.62; float level = row * 1.30;
      if (abs(g.y - level) > 1.3) { continue; }
      float one = clamp(floor(g.x / pace + shift + 0.5) - shift, -(count - 1.0) * 0.5, (count - 1.0) * 0.5);
      // Those in front hang over those behind.
      for (int m = 0; m < 3; m++) {
        float to = m == 0 ? one - 1.0 : m == 1 ? one + 1.0 : one; if (abs(to) > (count - 1.0) * 0.5) { continue; }
        float own = fract(sin(to * 12.9898 + row * 7.1 + id * 3.3) * 43758.5453);
        float2 b = (g - float2(to * pace + (own - 0.5) * 0.35, level + (own - 0.5) * 0.30)) / (1.02 + 0.10 * own); float d = length(b) - 1.0; if (d > 0.4) { continue; }
        float ripe = smoothstep(0.26 + 0.07 * row, 0.58 + 0.07 * row, u_told);
        // Round and clear: lit on the side of the sun, and holding a little of it on the other.
        float day = round_(float2(b.x, -b.y) * 0.95, -1.0); float held = exp(-dot(b - float2(0.38, 0.42), b - float2(0.38, 0.42)) * 3.0);
        c = solid(c, dim((0.06 + (0.26 + 0.50 * ripe) * day + 0.30 * ripe * held * (0.8 + 0.2 * sin(u_t * 0.5 + own * 6.0))) * (0.80 + 0.20 * own) * lit), within(d * size) * there);
        c = shine(c, (ink(abs(d) * size, 0.8) * (0.30 + 0.35 * ripe * day) + exp(-dot(b + float2(0.42, 0.46), b + float2(0.42, 0.46)) * 22.0) * 0.8 * ripe) * within(d * size - 0.5) * fruit * u_lit);
      }
    }
    for (int j = 5; j < 8; j++) { c = vine(c, q, float(j), id, size, fruit, there); }
  }
  return gone(c, p);
}
`,
  reeds: `
// Reeds at the water's edge. One of them is bent, and it is not broken: it is slowly lifted up.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float unit = min(1.5, u_size.x / 393.0); float up = mix(0.04, 1.0, u_tall);
  float lake = u_horizon - 12.0 * u_tall; float x = mid / u_size.x * 2.0;
  float4 c = float4(0.0);
  for (int k = 0; k < 2; k++) {
    if (p.y > lake + 1.0) { break; }
    float i = float(k); float a = x * (1.5 + i * 0.7) + 0.8 + i * 2.2; float high = 13.0 - i * 5.0;
    c = ground(c, p, lake - (high * 0.8 + high * sin(a)) * u_tall, -high * cos(a) * (1.5 + i * 0.7) * 2.0 * u_tall / u_size.x, wake(0.1) * (0.6 + 0.4 * i), 1.0 + i);
  }
  c = water(c, p, lake, u_horizon + u_deep, 1.25);
  // A far bed of them, thin as mist, on the other side of the water.
  for (int k = 0; k < 2; k++) {
    float i = float(k); float cell = (6.0 + i * 4.0) * unit; float rise = lake + 2.0 + i * 5.0 * u_tall - p.y; if (rise < -40.0 * unit || rise > 60.0 * unit) { continue; } float wind = sin(u_t * 0.45 + mid * 0.02) * 1.6 * rise * abs(rise) / sq((20.0 + 12.0 * i) * up * unit); float id = floor((mid - wind) / cell + 0.5); float own = fract(sin(id * 12.9898 + i * 5.1) * 43758.5453);
    float at = (id + (own - 0.5) * 0.25) * cell; float n = abs(at) / u_size.x * 2.0; float foot = lake + 2.0 + i * 5.0 * u_tall; float tall = (14.0 + 12.0 * i + 20.0 * n * own) * up * unit; float h = foot - p.y; float v = h / tall;
    if (n < 0.34 + 0.1 * own || v > 1.1 || v < -0.8) { continue; }
    float d = abs(mid - wind - at - (own - 0.5) * 0.28 * cell * v * abs(v));
    float rod = length(float2(d, max(max(0.72 - v, v - 0.92), 0.0) * tall)) - (0.9 + 0.5 * i) * unit;
    c = shine(c, (ink(d, 0.7) * 0.26 * step(v, 1.05) + within(rod) * 0.34) * (v < 0.0 ? 0.35 * (1.0 + v) : 1.0) * come(0.2) * u_lit);
  }
  for (int k = 0; k < 14; k++) {
    float i = float(k); float side = mod(i, 2.0) < 1.0 ? -1.0 : 1.0;
    float n = floor(i / 2.0) / 6.0; float own = fract(i * 0.618 + 0.2); float two = fract(i * 0.381 + 0.4);
    // The bent one stands alone, nearer the middle.
    bool bent = k == 0;
    float from = (bent ? -0.34 : side * (0.48 + 0.48 * n + (own - 0.5) * 0.07)) * u_size.x * 0.5;
    float foot = u_horizon + u_deep * mix(0.12, 0.72, bent ? 0.4 : own);
    float tall = ((bent ? 86.0 : 56.0 + 42.0 * n + 34.0 * two) * up + u_deep * 0.4) * unit;
    float size = (bent ? 1.0 : 0.72 + 0.42 * own) * unit;
    float h = foot - p.y; float u = h / tall; float off0 = mid - from;
    if (h < -26.0 * unit || u > 1.14 || abs(off0) > (bent ? 84.0 : 50.0) * unit) { continue; }
    float gust = sin(u_t * 0.5 + two * 5.0 - side * n) + 0.4 * sin(u_t * 0.83 + own * 9.0);
    float lean = (gust * 3.6 - side * (3.0 + 9.0 * two)) * unit + (bent ? mix(62.0, 15.0, smoothstep(0.15, 1.0, u_told)) * unit : 0.0);
    float lit = wake(0.15 + n * 0.5) * (bent ? 1.2 : 0.55 + 0.45 * own); float sun = -side;
    if (h < 0.0) {
      // It stands on its own likeness in the water, and a ring opens round it now and then.
      float wave = sin(h * 0.9 / unit + u_t * 1.1 + i) * (0.6 - h * 0.05);
      c = shine(c, ink(abs(off0 + wave), 1.3 * size) * 0.42 * (1.0 + h / (26.0 * unit)) * lit * u_lit);
    }
    float2 q = float2(off0, h * 3.4); float r = length(q); float go = fract(u_t * 0.05 + own);
    c = shine(c, ink(abs(r - go * 34.0) * 0.6, 0.8) * (1.0 - go) * go * 1.6 * u_lit * lit);
    if (h < 0.0) { continue; }
    // Its leaves: long straps that lean out from the foot, one of them folded over at the top.
    for (int j = 0; j < 3; j++) {
      float f = float(j); float to = (j == 0 ? 1.0 : j == 1 ? -1.0 : 0.35) * (own > 0.5 ? 1.0 : -1.0); float reach = tall * (0.84 - 0.17 * f + 0.10 * two); float v = h / reach; if (v > 1.0) { continue; }
      float wide = to * (24.0 + 12.0 * two - f * 3.0) * size; float at = wide * v * v + gust * 1.8 * v; float steep = (2.0 * wide * v + gust * 1.8) / reach;
      c = blade(c, (off0 - at) / sqrt(1.0 + steep * steep), (2.5 - 0.3 * f) * size * smoothstep(0.0, 0.12, v + 0.05) * sqrt(max(1.0 - v, 0.0)), v, sun, lit * 0.80 * smoothstep(0.0, 0.25, v));
    }
    float uu = clamp(u, 0.0, 1.0); float curve = bent ? 2.6 : 2.0;
    float bend = bent ? pow(max(uu, 0.001), 1.6) : uu; float steep = curve * lean * bend / tall;
    float d = (off0 - lean * bend * uu) / sqrt(1.0 + steep * steep); float e = abs(d); float w = mix(1.25, 0.7, uu) * size;
    float part = within(e - w) * step(u, 1.0);
    c = solid(c, dim((0.16 + 0.44 * smoothstep(-w, w, d * sun)) * lit), part);
    c = shine(c, (strand(abs(d - w * sun), 0.8, 0.60, comet(u * 0.6 - u_t * 0.07 + own, 4.0) * 0.6)) * step(u, 1.0) * smoothstep(0.0, 0.25, u) * lit * u_lit);
    // The head: a round velvet rod below the tip, darker away from the sun.
    float low = tall * 0.75; float top = tall * 0.94; float thick = 3.7 * size;
    float head = length(float2(d, max(max(low - h, h - top), 0.0))) - thick; float along = clamp((h - low) / (top - low), 0.0, 1.0);
    float cap = max(max(low - h, h - top), 0.0) / thick * (h > top ? 1.0 : -1.0);
    float day = round_(float2(clamp(d / thick, -1.0, 1.0), cap) * 0.96, sun);
    float nap = 0.94 + 0.06 * sin(h * 2.6 / size + sin(d * 2.0 / size) * 1.2);
    c = solid(c, dim((0.08 + 0.78 * day * nap + 0.06 * along) * lit), within(head));
    c = shine(c, ink(abs(head), 0.8) * (0.42 + 0.40 * clamp(d * sun / thick, -1.0, 1.0)) * lit * u_lit);
  }
  return gone(c, p);
}
`,
  morning: `
// The morning stars, coming down slowly over a sleeping lake.
half4 main(float2 p) {
  float x = (p.x / u_size.x - 0.5) * 2.0;
  float4 c = float4(0.0);
  // Everything falls the same way. v is along it, w across.
  float2 way = float2(-0.5, 0.8660254);
  float v = dot(p, way); float w = dot(p, float2(way.y, -way.x));
  float gap = 23.0; float m = w / gap; float l = 0.0;
  for (int k = 0; k < 2; k++) {
    float id = floor(m) + float(k);
    float own = fract(sin(id * 12.9898) * 43758.5453);
    float at = id + (own - 0.5) * 0.45;
    float d = abs(m - at) * gap;
    float span = u_size.x * mix(1.5, 2.1, own);
    float s = fract(v / span - u_t * mix(0.020, 0.034, own) + own * 7.0);
    // s runs up to 1 at the star, and its trail lies behind.
    float tail = pow(s, 9.0) * step(s, 0.95);
    float ahead = (0.95 - s) * span;
    float bright = mix(0.45, 1.0, fract(own * 5.3)) * smoothstep(0.0, 0.25, u_told);
    l += (ink(d, 0.9) * (0.05 + tail * 1.0) + exp(-d * d / 12.0) * tail * 0.34) * bright;
    float r2 = d * d + ahead * ahead;
    l += (exp(-r2 / 4.0) * 1.4 + exp(-r2 / 90.0) * 0.52) * bright;
    // Four fine points of light on every star.
    float2 q = p - (p + way * ahead - float2(way.y, -way.x) * (m - at) * gap);
    l += (ink(abs(q.x), 0.7) * exp(-abs(q.y) / 6.5) + ink(abs(q.y), 0.7) * exp(-abs(q.x) / 6.5)) * 0.80 * bright * step(r2, 400.0);
  }
  float up = clamp((u_horizon + 4.0 - p.y) / 74.0, 0.0, 1.0);
  c = shine(c, min(l, 1.0) * 0.66 * u_sky * up);
  float lake = u_horizon - 2.0;
  for (int k = 0; k < 3; k++) {
    float i = float(k); float side = mod(i, 2.0) < 1.0 ? 1.0 : -1.0;
    float a = x * (2.0 + i * 0.7) * side + i * 1.4;
    float high = mix(72.0, 30.0, i / 2.0) * u_tall;
    float e = smoothstep(-0.75, 1.25, x * side);
    float y = lake + 1.5 - high * e * (0.92 + 0.08 * sin(a * 3.0));
    if (p.y > lake + 1.0) { continue; }
    float steep = -high * 1.5 * side * sqrt(max(e * (1.0 - e), 0.0)) * 2.0 / u_size.x;
    c = ground(c, p, y, steep, come(i * 0.3), i);
  }
  c = water(c, p, lake, u_horizon + u_deep, 0.9);
  return gone(c, p);
}
`,
  nest: `
// The smallest seed, grown into a tree that the birds come to.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0;
  float unit = fit(107.0);
  float brow = u_horizon - (8.0 - x * x * 16.0) * u_tall;
  float4 c = float4(0.0);
  float2 q = float2(mid + sin(u_t * 0.35) * 0.6, u_horizon - 6.0 * u_tall - p.y) / unit;
  q.x += sin(u_t * 0.45 + q.y * 0.02) * clamp(q.y, 0.0, 80.0) * 0.016;
  if (abs(q.x) < 104.0 && q.y < 112.0 && q.y > -8.0) {
    // The trunk, solid and round, parting into boughs that go up into the leaves.
    for (int k = 0; k < 9; k++) {
      // The outermost first, so the trunk stands before them.
      float i = float(k); float n = (4.0 - floor(i * 0.5 + 0.01)) / 4.0 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0); if (k == 8) { n = 0.0; }
      float u = clamp(q.y / 74.0, 0.0, 1.0); float e = abs(n);
      float at = n * (2.4 + 7.0 * exp(-u * 12.0) + 82.0 * u * u * (1.0 - 0.45 * e * u)) + sin(u * 9.0 + i * 1.7) * 1.3 * u;
      float steep = (n * (164.0 * u - 110.7 * e * u * u - 84.0 * exp(-u * 12.0)) + cos(u * 9.0 + i * 1.7) * 11.7 * u) / 74.0;
      float w = mix(3.5, 0.5, sqrt(u)) + 1.5 * exp(-u * 14.0); float d = (q.x - at) / sqrt(1.0 + steep * steep); if (abs(d) > w + 6.0) { continue; }
      float there = step(0.0, q.y) * (1.0 - smoothstep(50.0 + 22.0 * (1.0 - e), 60.0 + 22.0 * (1.0 - e), q.y)) * smoothstep(0.0, 0.4, u_told * 1.4 - u * 0.4);
      float day = round_(float2(clamp(d / w, -1.0, 1.0), 0.2) * 0.9, 0.7);
      c = solid(c, dim(0.06 + 0.50 * day), within((abs(d) - w) * unit) * there);
      c = shine(c, (strand(abs(d - w) * unit, 0.8, 0.52, comet(u * 0.7 - u_t * 0.08 + n * 3.1, 4.0) * 0.7) + ink(abs(d + w * 0.2 + sin(q.y * 0.35 + i) * w * 0.25) * unit, 0.6) * step(1.0, w) * 0.22) * there * u_lit);
    }
    // The crown, leaf by leaf, in five round heaps: each is light on top and dark underneath. The far ones first.
    float2 o = q - float2(0.0, 58.0);
    for (int r = 0; r < 2; r++) {
      float cell = r == 0 ? 7.6 : 7.0; float2 g = float2(o.x / cell, (o.y + 0.0020 * o.x * o.x) / (cell * 0.80)) + float(r) * float2(0.37, 0.5); g.x += 0.5 * mod(floor(g.y + 0.5), 2.0);
      if (abs(o.y) > 46.0) { break; }
      float2 near = floor(g + 0.5);
      for (int k = 0; k < 9; k++) {
        float2 id = near + float2(mod(float(k), 3.0) - 1.0, 1.0 - floor(float(k) / 3.0));
        float2 own = fract(sin(float2(dot(id, float2(127.1, 311.7)), dot(id, float2(269.5, 183.3))) + float(r) * 2.7) * 43758.5453);
        float2 at = float2((id.x - 0.5 * mod(id.y, 2.0) - float(r) * 0.37) * cell, (id.y - float(r) * 0.5) * cell * 0.80);
        at.y -= 0.0020 * at.x * at.x; at += (own - 0.5) * 4.2; float2 v = o - at; if (dot(v, v) > 40.0) { continue; }
        // Which heap it is in, and how high in it.
        float far = 9.0; float day = 0.0;
        for (int h = 0; h < 5; h++) {
          float2 m = h == 0 ? float2(0.0, 16.0) : h == 1 ? float2(-36.0, 8.0) : h == 2 ? float2(37.0, 7.0) : h == 3 ? float2(-65.0, -5.0) : float2(66.0, -6.0); float2 b = (at - m) / (h == 0 ? float2(31.0, 17.0) : h < 3 ? float2(28.0, 16.0) : float2(23.0, 12.0));
          float to = length(b); if (to < far) { far = to; day = clamp(0.46 + 0.52 * b.y - 0.004 * m.x * b.x, 0.0, 1.0); }
        }
        if (far > 0.98 + 0.12 * own.x) { continue; }
        float grown = smoothstep(0.0, 0.22, u_told * 1.35 - 0.30 - length(at / float2(88.0, 34.0)) * 0.6); if (grown < 0.01) { continue; }
        float2 way = normalize(at + float2(0.0, 34.0) + (own - 0.5) * 46.0); float turn = 0.10 * sin(u_t * 0.7 + own.x * 6.0);
        way = float2(way.x * cos(turn) - way.y * sin(turn), way.x * sin(turn) + way.y * cos(turn));
        float size = mix(6.6, 9.0, own.y) * grown; float2 w = float2(dot(v, way) + size * 0.5, dot(v, float2(-way.y, way.x)));
        float pass_ = comet(own.x * 0.4 + at.x * 0.006 - u_t * 0.05, 4.0);
        c = leaf(c, w, size, size * 0.25, unit, clamp(way.x * 4.0, -1.0, 1.0), (r == 0 ? 0.62 : 0.85) * (0.34 + 0.95 * day) + 0.35 * pass_);
      }
    }
  }
  float under = p.y - brow;
  c = ground(c, p, brow, x * 64.0 * u_tall / u_size.x, 1.0, 1.0);
  for (int k = 1; k < 4; k++) { float i = float(k); c = ground(c, p, brow + i * 13.0 + x * x * i * 3.0, x * 0.2, come(i * 0.25), i + 1.0); }
  // Five of them come down out of the sky and settle.
  for (int k = 0; k < 5; k++) {
    float i = float(k); float side = mod(i, 2.0) < 1.0 ? 1.0 : -1.0;
    float t = clamp(u_told * 1.9 - i * 0.2, 0.0, 1.0); t = t * t * (3.0 - 2.0 * t);
    float2 rest = (k == 0 ? float2(23.0, 86.6) : k == 1 ? float2(-20.0, 88.0) : k == 2 ? float2(48.0, 78.0) : k == 3 ? float2(-45.0, 78.6) : float2(1.0, 92.0)) * unit;
    float2 home = float2(u_size.x * 0.5 + rest.x, u_horizon - 6.0 * u_tall - rest.y - 1.6);
    float2 at = mix(home + float2(side * 9.0, -22.0 - 2.0 * i), home, t);
    float2 b = p - at;
    if (abs(b.x) > 11.0 || abs(b.y) > 11.0) { continue; }
    float beat = mix(0.55 + 0.4 * sin(u_t * 2.0 + i), 0.0, smoothstep(0.82, 1.0, t));
    float e = abs(b.x); float span_ = mix(8.0, 2.5, smoothstep(0.80, 1.0, t));
    float fly = ink(abs(b.y + beat * 5.0 * sin(min(e, span_) / span_ * 2.2)) * 0.85, 1.1) * step(e, span_) * (1.0 - smoothstep(0.86, 1.0, t));
    // A small body leaning forward, a head, and a tail behind it.
    float2 v = float2(b.x * side, b.y + 2.4); float2 r = float2(v.x * 0.86 - v.y * 0.50, v.x * 0.50 + v.y * 0.86);
    float sit = within((length(r * float2(0.56, 1.0)) - 1.55) * 0.9) + within(length(v - float2(2.0, -1.9)) - 1.15) + ink(seg(v, float2(-1.6, 0.9), float2(-4.9, 2.7)), 1.1);
    c = shine(c, (fly + min(sit, 1.0) * smoothstep(0.86, 1.0, t)) * 0.95 * smoothstep(0.0, 0.45, t) * u_lit);
  }
  return gone(c, p);
}
`,
};
