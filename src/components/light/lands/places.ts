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
    c = shine(c, min(l, 1.0) * 0.62 * u_sky);
  }
  float lake = u_horizon - 4.0;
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
float petal(float2 q, float lean, float curl, float size) {
  float s = sin(lean); float k = cos(lean);
  float2 v = float2(q.x * k - q.y * s, q.x * s + q.y * k) / size;
  // One leaf-shaped petal, standing on its foot, with its tip curling out.
  float u = clamp(v.y, 0.0, 1.0);
  float w = 0.17 * sin(3.14159 * pow(u, 1.15));
  return max((abs(v.x - curl * u * u * u * u) - w) / sqrt(1.0 + sq(4.0 * curl * u * u * u)), max(-v.y, v.y - 1.0)) * size;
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
    c = ground(c, p, y, -(x * 4.0 * mix(20.0, 8.0, n) * u_tall + cos(a) * (1.5 + n) * 10.0) / u_size.x, come(n * 0.5), i);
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
    float h = foot - p.y; float u = clamp(h / tall, 0.0, 1.0);
    float stem = abs(mid - from - sway * u * u) / sqrt(1.0 + sq(2.0 * sway * u / tall));
    float lit = come(n * 0.55 + 0.1);
    float l = ink(stem, 1.0) * step(h, tall) * step(0.0, h) * smoothstep(0.1, 0.5, u) * (0.38 + comet(u * 0.7 - u_t * 0.09 + own, 4.0) * 0.6);
    c = solid(c, dim(0.04), within(stem - 0.6) * step(h, tall) * step(0.0, h));
    c = shine(c, l * lit * u_lit);
    float open = mix(0.12, 1.0, smoothstep(0.2 + n * 0.3, 0.75 + n * 0.25, u_told));
    // Two slim leaves on the stem.
    for (int j = 0; j < 2; j++) {
      float way = j == 0 ? 1.0 : -1.0; float2 v = float2((mid - from - sway * u * u) * way, h - tall * (0.42 + 0.13 * float(j) + 0.1 * own)) / size;
      float2 w = float2(v.x * 0.80 + v.y * 0.60, v.y * 0.80 - v.x * 0.60) - float2(0.62, 0.0); w.y += w.x * w.x * 0.22;
      float leaf = (max(length(w - float2(0.0, 1.05)), length(w + float2(0.0, 1.05))) - 1.22) * size;
      c = solid(c, dim(0.10 * lit), within(leaf)); c = shine(c, ink(abs(leaf), 0.8) * 0.5 * lit * u_lit);
    }
    // The flower bows a little toward the middle.
    float2 q = float2(mid - from - sway, h - tall + 1.0); float bow = -side * (0.20 + 0.16 * own);
    q = float2(q.x * cos(bow) - q.y * sin(bow), q.x * sin(bow) + q.y * cos(bow));
    if (q.y < -3.0 || q.y > size * 1.2) { continue; }
    for (int j = 0; j < 3; j++) { float t = (float(j) - 1.0) * 0.22 * open; float2 v = q / size; float fine = abs(v.x - t * v.y * v.y) * size; c = shine(c, (ink(fine, 0.7) * step(0.3, v.y) * step(v.y, 0.98) + within(length(q - float2(t * 0.96, 0.98) * size) - 1.1)) * 0.7 * smoothstep(0.5, 1.0, open) * lit * u_lit); }
    // The petals behind come first, and the middle one stands before them all.
    for (int j = 0; j < 5; j++) {
      float way = j == 4 ? 0.0 : (j < 2 ? -1.0 : 1.0); float far = mod(float(j), 2.0) < 1.0 ? 1.0 : 0.0;
      float d = petal(q, way * mix(0.10, 0.26, far) * open, way * mix(0.24, 0.62, far) * open, size * (j == 4 ? 0.86 : mix(0.98, 0.92, far)));
      float tone = 0.10 + 0.34 * clamp(q.y / size, 0.0, 1.0);
      c = solid(c, dim(tone * lit), within(d));
      c = shine(c, ink(abs(d), 1.0) * (0.55 + 0.35 * comet(q.y / size * 0.5 - u_t * 0.10 + own, 4.0)) * lit * u_lit);
    }
  }
  return gone(c, p);
}
`,
  vines: `
// Rows of vines going away on both sides, their fruit filling with light.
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
  float l = 0.0; float dark = 0.0; float fill = 0.0;
  // One row to a side, tallest at the edge of the page.
  float dx = max(abs(mid), 1.0); float wide = u_size.x * 0.5;
  float z = log(dx / wide) * 1.55 + 0.30; float id = floor(z); float f = z - id;
  float lit = come(clamp(dx / wide, 0.0, 1.0) * 0.7) * smoothstep(6.0, 40.0, dx);
  float up = (base - p.y) / dx; float top = 0.40 * u_tall; float sag = 4.0 * f * (1.0 - f);
  for (int j = 0; j < 3; j++) {
    float w = float(j);
    float y = top - w * 0.042 - sag * (0.050 + 0.018 * w) + 0.004 * sin(u_t * 0.5 + w * 2.0 + id) * sag;
    l += strand(abs(up - y) * dx * 0.92, 0.9, 0.34 - w * 0.06, runs(z * 0.4, w, 0.05) * 0.9) * lit;
  }
  // The posts.
  float post = min(f, 1.0 - f) * dx / 1.55;
  l += ink(post, 1.5) * step(up, top + 0.03) * step(-0.20, up) * 0.55 * lit;
  // The fruit under every span, and the leaves it hangs from.
  float at = wide * exp((id + 0.5 - 0.30) / 1.55);
  float size = 0.031 * at; float hang = sin(u_t * 0.6 + id * 2.0) * 0.4;
  float2 q = float2(dx - at, (base - p.y) - (top - 0.155) * at) / size;
  q.y = -q.y; q.x += hang * clamp(q.y, 0.0, 9.0) * 0.12;
  float fruit = smoothstep(14.0, 44.0, at) * step(at, wide - 6.0) * lit;
  for (int j = 0; j < 5; j++) {
    float row = float(j); float count = j == 0 ? 3.0 : 5.0 - row;
    float shift = mod(count, 2.0) < 1.0 ? 0.5 : 0.0;
    float one = clamp(floor(q.x / 1.9 + shift + 0.5) - shift, -(count - 1.0) * 0.5, (count - 1.0) * 0.5);
    float d = (length(float2(q.x - one * 1.9, q.y - row * 1.62)) - 0.93) * size;
    float ripe = smoothstep(0.30 + 0.09 * row, 0.62 + 0.09 * row, u_told);
    dark = max(dark, within(d) * fruit);
    fill = max(fill, within(d) * (0.16 + ripe * (0.34 + 0.16 * sin(u_t * 0.5 + row + one * 2.0))) * fruit);
    l = max(l, ink(abs(d), 0.8) * (0.40 + 0.45 * ripe) * fruit);
  }
  for (int j = 0; j < 2; j++) {
    float2 v = q + float2(j == 0 ? 2.2 : -2.2, 1.7); v.x = j == 0 ? -v.x : v.x;
    v = float2(v.x * 0.88 + v.y * 0.47, v.y * 0.88 - v.x * 0.47) / float2(3.1, 1.5);
    float leaf = max(length(v - float2(0.0, 0.55)), length(v + float2(0.0, 0.55))) - 1.14;
    l = max(l, ink(abs(leaf) * 1.6 * size, 0.9) * 0.62 * fruit);
    l = max(l, ink(abs(v.y) * 1.5 * size, 0.7) * step(abs(v.x), 0.8) * 0.36 * fruit);
  }
  c = solid(c, dim(0.05), dark);
  c = shine(c, max(min(l, 0.95), fill) * u_lit);
  return gone(c, p);
}
`,
  reeds: `
// Reeds at the water's edge. One of them is bent, and it is not broken: it is slowly lifted up.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5;
  float unit = min(1.5, u_size.x / 393.0);
  float lake = u_horizon - 12.0 * u_tall;
  float x = mid / u_size.x * 2.0;
  float4 c = float4(0.0);
  float far = lake - (9.0 + 9.0 * sin(x * 2.2 + 0.8)) * u_tall;
  if (p.y < lake + 1.0) { c = ground(c, p, far, -(9.0 * cos(x * 2.2 + 0.8) * 4.4) * u_tall / u_size.x, come(0.1), 1.0); }
  c = water(c, p, lake, u_horizon + u_deep, 1.25);
  for (int k = 0; k < 14; k++) {
    float i = float(k); float side = mod(i, 2.0) < 1.0 ? -1.0 : 1.0;
    float n = floor(i / 2.0) / 6.0; float own = fract(i * 0.618 + 0.2);
    // The bent one stands alone, nearer the middle.
    bool bent = k == 0;
    float from = (bent ? -0.34 : side * (0.50 + 0.46 * n + (own - 0.5) * 0.06)) * u_size.x * 0.5;
    float foot = u_horizon + u_deep * mix(0.25, 0.8, own);
    float tall = ((bent ? 84.0 : 62.0 + 46.0 * n + 26.0 * own) * mix(0.12, 1.0, u_tall) + u_deep * 0.4) * unit;
    float h = foot - p.y; float u = h / tall;
    if (h < -12.0 || u > 1.12 || abs(mid - from) > 74.0 * unit) { continue; }
    float gust = sin(u_t * 0.5 + own * 5.0 - side * n) + 0.4 * sin(u_t * 0.83 + own * 9.0);
    float lean = (gust * 4.0 - side * (4.0 + 6.0 * own)) * unit + (bent ? mix(62.0, 14.0, smoothstep(0.15, 1.0, u_told)) * unit : 0.0);
    float curve = bent ? 2.6 : 2.0;
    float uu = clamp(u, 0.0, 1.0);
    float bend = bent ? pow(max(uu, 0.001), 1.6) : uu; float steep = curve * lean * bend / tall;
    float d = abs(mid - from - lean * bend * uu) / sqrt(1.0 + steep * steep);
    float lit = come(0.15 + n * 0.5) * (bent ? 1.25 : 0.72 + 0.28 * own);
    float l = strand(d, 1.1, 0.42, comet(u * 0.6 - u_t * 0.08 + own, 4.0) * 0.6) * step(0.0, u) * step(u, 1.0) * smoothstep(0.0, 0.25, u);
    // The head: a smooth velvet rod below the tip.
    float low = tall * 0.74; float top = tall * 0.93;
    float head = length(float2(d, max(max(low - h, h - top), 0.0))) - 3.3 * unit;
    c = solid(c, dim(0.04), within(d - 0.6) * smoothstep(0.0, 0.12, u) * step(u, 1.0));
    c = shine(c, l * lit * u_lit);
    c = solid(c, dim((0.30 + 0.45 * clamp((h - low) / (top - low), 0.0, 1.0)) * lit), within(head));
    c = shine(c, ink(abs(head), 0.9) * 0.85 * lit * u_lit);
    // One long leaf from the foot.
    float reach = tall * 0.62; float v = clamp(h / reach, 0.0, 1.0);
    float off = side * (own > 0.5 ? 1.0 : -1.0) * 26.0 * unit * v * v + gust * 2.0 * v;
    float leaf = abs(mid - from - off) / sqrt(1.0 + sq(52.0 * unit * v / reach));
    c = shine(c, ink(leaf, 1.6 * (1.0 - v) + 0.5) * step(0.0, h) * step(h, reach) * 0.34 * lit * u_lit * smoothstep(0.0, 0.3, v));
    // Where it stands in the water, a ring opens now and then.
    float2 q = float2(mid - from, (p.y - foot) * 3.4); float r = length(q);
    float go = fract(u_t * 0.07 + own);
    c = shine(c, ink(abs(r - go * 34.0) * 0.6, 0.8) * (1.0 - go) * go * 1.6 * u_lit * lit);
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
  float gap = 27.0; float m = w / gap; float l = 0.0;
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
    l += ink(d, 0.9) * (0.035 + tail * 0.85) * bright;
    float r2 = d * d + ahead * ahead;
    l += (exp(-r2 / 3.0) * 1.1 + exp(-r2 / 60.0) * 0.36) * bright;
    // Four fine points of light on every star.
    float2 q = p - (p + way * ahead - float2(way.y, -way.x) * (m - at) * gap);
    l += (ink(abs(q.x), 0.7) * exp(-abs(q.y) / 5.0) + ink(abs(q.y), 0.7) * exp(-abs(q.x) / 5.0)) * 0.55 * bright * step(r2, 400.0);
  }
  float up = clamp((u_horizon + 4.0 - p.y) / 74.0, 0.0, 1.0);
  c = shine(c, min(l, 1.0) * 0.64 * u_sky * up * up);
  float lake = u_horizon - 2.0;
  for (int k = 0; k < 3; k++) {
    float i = float(k); float side = mod(i, 2.0) < 1.0 ? 1.0 : -1.0;
    float a = x * (2.0 + i * 0.7) * side + i * 1.4;
    float high = mix(58.0, 26.0, i / 2.0) * u_tall;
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
  float unit = fit(96.0);
  float brow = u_horizon - (8.0 - x * x * 16.0) * u_tall;
  float4 c = float4(0.0);
  float2 q = float2(mid + sin(u_t * 0.35) * 0.6, u_horizon - 6.0 * u_tall - p.y) / unit;
  q.x += sin(u_t * 0.45 + q.y * 0.02) * clamp(q.y, 0.0, 80.0) * 0.016;
  if (abs(q.x) < 96.0 && q.y < 112.0 && q.y > -8.0) {
    // The trunk: strands that part into the branches.
    float l = 0.0;
    for (int k = 0; k < 9; k++) {
      float n = float(k) / 4.0 - 1.0;
      float u = clamp(q.y / 74.0, 0.0, 1.0);
      float at = n * (3.6 + 7.0 * exp(-u * 12.0) + 62.0 * u * u * (1.0 - 0.45 * abs(n) * u));
      float steep = n * (124.0 * u - 83.7 * abs(n) * u * u - 84.0 * exp(-u * 12.0)) / 74.0;
      l += strand(abs(q.x - at) * unit / sqrt(1.0 + steep * steep), 0.9, 0.36, comet(u * 0.7 - u_t * 0.10 + n * 3.1, 4.0) * 0.8) * step(0.0, q.y) * (1.0 - smoothstep(50.0 + 22.0 * (1.0 - abs(n)), 60.0 + 22.0 * (1.0 - abs(n)), q.y)) * smoothstep(0.0, 0.4, u_told * 1.4 - u * 0.4);
    }
    c = shine(c, l * u_lit);
    // The crown: leaf by leaf, each turned the way its branch goes, and lit when its turn comes.
    float2 o = q - float2(0.0, 58.0); float cell = 9.4;
    // The rows bend down at the sides, as branches do under their leaves.
    float2 g = float2(o.x / cell, (o.y + 0.0036 * o.x * o.x) / (cell * 0.86)); g.x += 0.5 * mod(floor(g.y + 0.5), 2.0);
    float2 near = floor(g + 0.5);
    for (int k = 0; k < 9; k++) {
      float2 id = near + float2(mod(float(k), 3.0) - 1.0, floor(float(k) / 3.0) - 1.0);
      float2 at = float2((id.x - 0.5 * mod(id.y, 2.0)) * cell, id.y * cell * 0.86);
      float2 own = fract(sin(float2(dot(id, float2(127.1, 311.7)), dot(id, float2(269.5, 183.3)))) * 43758.5453);
      at.y -= 0.0036 * at.x * at.x; at += (own - 0.5) * 3.4;
      // A wide crown with a soft edge, a little lower at its sides.
      float arch = at.y + 0.0036 * at.x * at.x; float2 e = float2(at.x / 66.0, arch / (arch > 0.0 ? 30.0 : 11.0)); float far = length(e);
      if (far > 0.94 + 0.10 * own.x) { continue; }
      float grown = smoothstep(0.0, 0.22, u_told * 1.35 - 0.30 - far * 0.6); if (grown < 0.01) { continue; }
      float2 way = normalize(at + float2(0.0, 40.0) + (own - 0.5) * 34.0); float turn = 0.10 * sin(u_t * 0.8 + own.x * 6.0);
      way = float2(way.x * cos(turn) - way.y * sin(turn), way.x * sin(turn) + way.y * cos(turn));
      float2 v = o - at; v = float2(dot(v, way), dot(v, float2(-way.y, way.x)));
      float size = mix(3.6, 4.7, own.y) * grown; float bow = size * 0.95;
      float leaf = max(length(v - float2(0.0, bow)), length(v + float2(0.0, bow))) - sqrt(size * size + bow * bow);
      float day = clamp((at.y + 14.0) / 44.0, 0.0, 1.0); float turn_ = comet(own.x * 0.4 + far * 0.4 - u_t * 0.06, 4.0);
      c = solid(c, dim(0.10 + 0.34 * day + 0.40 * turn_), within(leaf * unit) * grown);
      c = shine(c, (ink(abs(leaf) * unit, 0.8) * (0.50 + 0.40 * day) + ink(abs(v.y) * unit, 0.6) * step(abs(v.x), size * 0.8) * 0.30) * grown * u_lit);
    }
  }
  float under = p.y - brow;
  c = ground(c, p, brow, x * 64.0 * u_tall / u_size.x, 1.0, 1.0);
  for (int k = 1; k < 4; k++) { float i = float(k); c = ground(c, p, brow + i * 13.0 + x * x * i * 3.0, x * 0.2, come(i * 0.25), i + 1.0); }
  // Five of them come down out of the sky and settle.
  for (int k = 0; k < 5; k++) {
    float i = float(k); float side = mod(i, 2.0) < 1.0 ? 1.0 : -1.0;
    float t = clamp(u_told * 1.9 - i * 0.2, 0.0, 1.0); t = t * t * (3.0 - 2.0 * t);
    float2 rest = (k == 0 ? float2(24.0, 83.4) : k == 1 ? float2(-19.0, 84.0) : k == 2 ? float2(46.0, 70.6) : k == 3 ? float2(-44.0, 71.6) : float2(1.0, 87.0)) * unit;
    float2 home = float2(u_size.x * 0.5 + rest.x, u_horizon - 6.0 * u_tall - rest.y);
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
