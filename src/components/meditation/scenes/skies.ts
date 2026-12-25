/** The weather of a meditation: one sky for each way of being, every one its own drawing. Written on `SCENE_KIT`. */

/** What they share. */
export const SKY_KIT = `
// Long, slow noise folded into itself: the body of a cloud.
float billow(float2 q) {
  float a = noise(q * 0.8 + 3.0) * 0.7 + noise(q * 1.7) * 0.3;
  float b = q.x * 0.62 + a * 0.9 - u_t * 0.010;
  return noise(float2(b, q.y * 1.25 + a * 0.55) + 2.7) * 0.62 + noise(float2(b * 1.9, q.y * 2.4 + a) + 9.1) * 0.27 +
         noise(float2(b * 3.8, q.y * 4.6) + 4.0) * 0.11;
}
// A cloud drawn as light: its body, the side that faces the light, and thin lines that follow its height the way a map does.
void mass(float2 p, float2 at, float2 size, float2 from, float lit, float lines) {
  float2 v = (p - at) / size;
  float far = dot(v, v);
  if (far > 2.6) return;
  float S = size.x * 0.62;
  float2 q = float2(p.x, p.y * 1.7) / S + at * 0.013 + float2(u_t * 0.010, 0.0);
  float e = 0.05;
  float m = billow(q), mx = billow(q + float2(e, 0.0)), my = billow(q + float2(0.0, e));
  float2 g = float2(mx - m, my - m) / e;
  float hold = exp(-far * 1.1);
  float body = smoothstep(0.20, 0.60, m * hold * 1.7);
  float2 to = normalize(from - p + float2(0.01));
  float face = clamp(0.34 - dot(g, to) * 0.62, 0.0, 1.6);
  float near = exp(-sq(length((from - p) / size) * 1.5));
  shed += body * (face * (0.05 + 0.62 * near) + 0.025) * lit;
  float slope = length(g * float2(1.0, 1.45)) / S;
  float f = m * 13.0;
  float d = abs(fract(f) - 0.5) / 13.0 / max(slope, 0.0004);
  put(mark(d, 0.8) * body * (0.05 + 0.34 * near * face + 0.10 * face) * lines * lit *
      smoothstep(0.0004, 0.0030, slope));
}
// Rings go out from a light, each with its own brighter stretch running round it.
void rings(float2 p, float2 at, float gap, float reach, float k) {
  float2 v = p - at;
  float r = length(v);
  float m = r / gap - u_t * 0.10;
  float id = floor(m + 0.5);
  float d = abs(m - id) * gap;
  float a = smoothstep(gap * 0.7, gap * 1.5, r) * exp(-r / reach) * k;
  strand(d, 1.0, 0.30 * a, runs(atan(v.y, v.x) / 6.28318, id, 0.05) * 1.2 * a, 1.0);
}
// What every sky comes to in the end: one light, and rings going out from it with the breath.
void clearing(float2 p, float2 at, float k) {
  if (k <= 0.0) return;
  sun(p, at, 18.0 + 4.0 * u_breath, k);
  rings(p, at, mix(34.0, 40.0, u_breath), 170.0, k);
}
// Still water under a horizon, and a light lying in it.
void lake(float2 p, float hz, float low, float x, float lit, float rough) {
  float deep = p.y - hz;
  if (deep < -2.0) return;
  float W = area.x;
  solid(deep / px + 0.5, exp(-max(deep, 0.0) / 38.0) * exp(-sq((p.x - x) / (W * 0.34))) * 0.22 * lit);
  float u = (p.x - x) / W;
  float S = (low - hz) / 80.0;
  for (int k = 1; k < 14; k++) {
    float i = float(k), n = i / 13.0;
    float f = (2.6 * i + 0.27 * i * i) * S + (sin(u * (13.0 - n * 7.0) + u_t * (0.42 - n * 0.12) + i * 0.5) * 0.6 +
                                              sin(u * (7.0 - n * 3.0) - u_t * 0.32 + i * 0.8) * 0.4) *
                                                 mix(0.6, 3.6, n) * (1.0 + rough);
    float e = abs(deep - f);
    if (e > 9.0) continue;
    float wide = mix(0.05, 0.21, n) * (1.0 + 0.35 * sin(i * 2.4 + u_t * 0.7));
    float s = exp(-sq(u / wide));
    float r = runs(p.x / W * 0.55, i, 0.05);
    float fade = (1.0 - smoothstep(0.55, 1.05, n)) * ends(p.x / W) * lit;
    strand(e, mix(0.8, 1.2, n) + s * 0.7, (0.13 + s * 0.85) * fade, r * 0.7 * fade, 1.0);
    shed += exp(-e * e / 10.0) * s * 0.16 * fade;
    hot += mark(e, 0.9) * s * s * 0.42 * fade;
  }
  put(mark(abs(deep), 1.0) * ends(p.x / W) * (0.30 + 0.6 * exp(-abs(p.x - x) / 90.0)) * lit);
}
float2 ridge(float x, float i, float hz, float tall, float deep) {
  float d = i / 7.0;
  float e = abs(x);
  float to = x < 0.0 ? -1.0 : 1.0;
  float one = 2.2 + d * 0.5;
  float two = 4.3 - d;
  float s1 = x * one + i * 0.62 + u_t * (0.10 + d * 0.04);
  float s2 = x * two - i * 0.8 - u_t * (0.14 + d * 0.04);
  float sway = sin(s1) + 0.42 * sin(s2);
  float swing = one * cos(s1) + 0.42 * two * cos(s2);
  float side = mix(78.0, 24.0, d) * tall;
  float wave = mix(7.0, 9.5, d);
  float o = 0.45 + 0.55 * e;
  return float2(hz - mix(50.0 * tall, -deep, pow(d, 0.86)) - e * e * (1.9 - 0.9 * e) * side - sway * wave * o,
                -to * (3.8 * e - 2.7 * e * e) * side - wave * (swing * o + sway * 0.55 * to));
}
void hills(float2 p, float hz, float tall, float deep, float2 s, float lit, float strands) {
  float x = p.x / area.x * 2.0 - 1.0;
  float nr = exp(-sq(length((p - s) * float2(1.0, 0.85)) / (area.x * 0.62)));
  for (int k = 0; k < 8; k++) {
    float i = float(k), d = i / 7.0;
    float2 c = ridge(x, i, hz, tall, deep);
    if (p.y < c.x - 14.0) continue;
    float sl = c.y * 2.0 / area.x;
    float under = (p.y - c.x) / sqrt(1.0 + sl * sl);
    solid(under / px + 0.5,
          exp(-max(under, 0.0) / mix(26.0, 44.0, d)) * mix(0.34, 0.15, d) * (0.22 + nr * 0.95) * lit);
    if (under > 40.0) continue;
    float ph = p.x / area.x * 0.62 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * mix(0.045, 0.08, d) + i * 0.37;
    float run = comet(ph, 5.0) * strands;
    put(mark(abs(under), mix(0.9, 1.3, d)) * clamp(mix(0.30, 0.42, d) * (0.35 + nr) + run, 0.0, 1.0) * lit);
    shed += exp(-under * under / 14.0) * run * 0.20 * lit;
    for (int j = 1; j < 3; j++) {
      float o = float(j) * mix(6.0, 9.5, d) + float(j * j) * 0.8;
      put(mark(abs(under - o), 0.75) * (0.13 * (0.3 + nr) + comet(ph - float(j) * 0.045, 7.0) * 0.40 * strands) *
          (1.0 - float(j) * 0.24) * lit);
    }
  }
}
void fade(float2 p, float hz, float low) {
  float g = 1.0 - smoothstep(hz, low, p.y);
  shed *= g;
  ln *= g;
  hot *= g;
  cool *= 0.5 + 0.5 * g;
}
`;

export const SKIES = {
  // Overwhelmed. Psalm 93:4. A great sea, and a light that stands above it.
  flood: `
void scene(float2 p) {
  float W = area.x, H = area.y, k = 1.0 - u_calm;
  float2 s = float2(W * 0.5, H * mix(0.235, 0.27, u_calm));
  float x = (p.x - W * 0.5) / W;
  sun(p, s, mix(11.0, 18.0, u_calm) + 3.0 * u_breath, mix(0.62, 1.0, u_calm));
  mass(p, float2(W * 0.5, H * 0.13), float2(W * 0.95, H * 0.17), s, 0.95 * k, 0.0);
  rings(p, s, 38.0, 170.0, u_calm);
  for (int j = 0; j < 8; j++) {
    float i = float(j), n = i / 7.0;
    float am = mix(26.0, 74.0, n) * mix(0.16, 1.0, k);
    float fr = mix(5.2, 2.5, n);
    float a = x * fr + i * 2.05 + u_t * mix(0.20, 0.13, n);
    float b = x * fr * 0.47 - i * 1.3 + u_t * 0.09;
    float c = exp(sin(a) * 1.05 - 1.05);
    float w = c * (0.72 + 0.42 * sin(b));
    float dw = c * cos(a) * 1.05 * fr * (0.72 + 0.42 * sin(b)) + c * 0.42 * cos(b) * fr * 0.47;
    float y = H * mix(0.355, 0.565, n * (0.45 + 0.55 * n)) - w * am + am * 0.36;
    float u = (p.y - y) / sqrt(1.0 + sq(dw * am / W));
    if (u < -9.0) continue;
    float nr = exp(-sq(x / 0.42));
    solid(u / px + 0.5,
          (exp(-max(u, 0.0) / mix(24.0, 54.0, n)) * mix(0.40, 0.15, n) * (0.25 + nr) * (0.4 + 0.8 * w) + 0.014));
    float r = runs(x * 0.7, i, 0.045);
    strand(abs(u), mix(0.9, 1.3, n), (0.26 + 0.34 * nr) * (0.4 + 0.75 * w), r * 0.85, 1.0);
    hot += mark(abs(u), 1.0) * w * nr * 0.20 * (1.0 - n);
    for (int q = 1; q < 6; q++) {
      float m = float(q);
      float o = m * mix(5.0, 9.0, n) * (1.0 + (1.0 - w) * 0.75) + m * m * 0.7;
      put(mark(abs(p.y - y - o * (1.0 + 0.25 * sin(b + m * 0.3))) / sqrt(1.0 + sq(dw * am / W)), 0.8) *
              (0.24 - 0.034 * m) * (0.3 + nr) * (0.55 + 0.6 * w) +
          mark(abs(p.y - y - o * (1.0 + 0.25 * sin(b + m * 0.3))), 0.8) *
              comet(x * 0.7 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.045 + i * 0.381 - m * 0.05, 7.0) * 0.30);
    }
  }
  fade(p, H * 0.60, H * 0.70);
}
`,
  // Angry. Psalm 29:3. The light is inside the cloud, and it opens and closes without a sound.
  thunder: `
void scene(float2 p) {
  float W = area.x, H = area.y, hz = H * 0.545, k = 1.0 - u_calm;
  float per = 9.0;
  float c = fract(u_t / per), id = floor(u_t / per);
  float f1 = smoothstep(0.0, 0.09, c) * exp(-c * 5.2) * (1.0 + 0.35 * sin(c * 40.0) * exp(-c * 9.0)) * k;
  float c2 = fract(u_t / per + 0.47), id2 = floor(u_t / per + 0.47);
  float f2 = smoothstep(0.0, 0.10, c2) * exp(-c2 * 5.5) * k;
  float2 a = float2(W * (0.30 + 0.40 * h1(id + 2.0)), H * (0.22 + 0.05 * h1(id + 7.0))),
         b = float2(W * (0.22 + 0.56 * h1(id2 + 31.0)), H * (0.31 + 0.05 * h1(id2 + 4.0)));
  float2 s = float2(W * 0.5, H * 0.29);
  shed +=
      exp(-sq(length((p - float2(W * 0.5, H * 0.28)) / float2(1.0, 0.8)) / (W * 0.62))) * (0.02 + 0.07 * (f1 + f2));
  shed += (exp(-sq(length((p - a) * float2(0.8, 1.0)) / (W * 0.24))) * f1 * 0.9 +
           exp(-sq(length((p - b) * float2(0.8, 1.0)) / (W * 0.18))) * f2 * 0.6);
  hot += exp(-sq(length(p - a) / 20.0)) * sq(min(f1 * 1.3, 1.0)) * 0.9;
  // cloud behind cloud, each lit along its edge by what is burning behind it
  for (int j = 0; j < 8; j++) {
    float i = float(j), n = i / 7.0;
    float x = p.x / W;
    float drift = u_t * mix(0.010, 0.022, n) * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0);
    float a1 = x * mix(5.2, 3.3, n) + i * 2.4 + drift * 3.0;
    float a2 = x * mix(12.0, 8.0, n) - i * 1.7 + drift * 5.0;
    float s1 = sin(a1), s2 = sin(a2);
    float r1 = sqrt(s1 * s1 + 0.05), r2 = sqrt(s2 * s2 + 0.07);
    float am = mix(44.0, 60.0, n);
    float y = H * (0.185 + 0.043 * i) - am * (r1 - 0.5) - am * 0.30 * (r2 - 0.5) * (0.4 + 0.6 * r1) -
              u_calm * i * 3.0;
    float sl =
        -am *
        (s1 * cos(a1) / r1 * mix(5.2, 3.3, n) + 0.30 * (0.4 + 0.6 * r1) * s2 * cos(a2) / r2 * mix(12.0, 8.0, n)) / W;
    float u = (p.y - y) / sqrt(1.0 + sl * sl);
    if (u < -9.0) continue;
    float2 s0 = i < 4.0 ? a : b;
    float fl = i < 4.0 ? f1 : f2;
    float nr = exp(-sq(length((p - s0) * float2(0.75, 1.0)) / (W * 0.30)));
    float rest = 0.30 * exp(-sq((x - 0.5) / 0.36));
    float lit = mix((nr * fl * 1.25 + rest * 0.55), rest * 0.9 + 0.5 * exp(-sq(length(p - s) / (W * 0.30))), u_calm);
    solid(u / px + 0.5, lit * exp(-max(u, 0.0) / mix(20.0, 36.0, n)) * 0.80 + 0.010);
    strand(abs(u), 1.05, clamp(0.20 + lit * 1.05, 0.0, 1.0) * (0.45 + 0.55 * exp(-sq((x - 0.5) / 0.42))),
           runs(x * 0.6, i, 0.03) * 0.30, 1.0 - 0.72 * u_calm);
    hot += mark(abs(u), 1.0) * nr * fl * 0.55;
    for (int m = 1; m < 4; m++) {
      float f = float(m);
      put(mark(abs(u - f * (3.6 + 1.6 * n) - f * f * 0.5), 0.75) * (0.24 - 0.05 * f) * (0.35 + lit) * (1.0 - u_calm));
    }
  }
  {
    float low = H * 0.50;
    shed *= 1.0 - smoothstep(H * 0.44, low, p.y);
    ln *= 1.0 - smoothstep(H * 0.46, low, p.y);
    hot *= 1.0 - smoothstep(H * 0.44, low, p.y);
  }
  clearing(p, s, smoothstep(0.35, 1.0, u_calm));
  lake(p, hz, hz + 92.0, mix(f1 > f2 ? a.x : b.x, W * 0.5, u_calm), 0.42 + 1.0 * max(f1, f2) + 0.5 * u_calm, 0.7 * k);
  fade(p, hz + 44.0, hz + 112.0);
}
`,
  // Anxious. Mark 4:41. Wind, seen as one long cloth of light that will not lie still.
  wind: `
void cloth(float2 p, float yc, float i0, float wide, float lit) {
  float x = p.x / area.x;
  float k = 1.0 - u_calm * 0.86;
  float tw = 0.5 + 0.5 * sin(x * 4.6 + i0 * 2.1 + u_t * 0.21);
  float tw2 = 0.5 + 0.5 * sin(x * 2.3 - i0 * 1.4 - u_t * 0.15);
  float g = wide * (0.10 + 0.90 * tw * (0.4 + 0.6 * tw2));
  float mid = yc + (sin(x * 3.4 + i0 + u_t * 0.27) * 30.0 + sin(x * 7.3 - i0 * 2.0 + u_t * 0.36) * 9.0) * k;
  float t = (p.y - mid) / g;
  if (abs(t) > 1.5) return;
  float sheen = exp(-t * t * 1.5) * (0.5 + 0.5 * sin(x * 4.6 + i0 * 2.1 + u_t * 0.21 + 1.2 + t * 1.4));
  float nr = exp(-sq((x - 0.5) / 0.42));
  shed += sheen * 0.20 * lit * (0.35 + 0.8 * nr) * min(1.4, 22.0 / g + 0.35);
  for (int j = 0; j < 13; j++) {
    float n = float(j) / 12.0 * 2.0 - 1.0;
    float bend = n * (1.0 - 0.18 * sin(x * 5.0 + n * 2.0 + u_t * 0.3));
    float y = mid + bend * g;
    float sl = (cos(x * 3.4 + i0 + u_t * 0.27) * 102.0 + cos(x * 7.3 - i0 * 2.0 + u_t * 0.36) * 66.0) * k / area.x;
    float e = abs(p.y - y) / sqrt(1.0 + sl * sl);
    strand(e, 1.0, (0.16 + 0.26 * nr) * (1.0 - 0.45 * abs(n)),
           comet(x * 0.62 - u_t * (0.085 + 0.02 * h1(n * 7.0 + i0)) + h1(n * 3.0 + i0), 5.0) * 0.85,
           lit * smoothstep(-0.02, 0.10, x) * (1.0 - smoothstep(0.90, 1.02, x)));
  }
}
void scene(float2 p) {
  float W = area.x, H = area.y, k = 1.0 - u_calm;
  float2 s = float2(W * 0.5, H * 0.31);
  shed +=
      exp(-sq(length((p - s) * float2(0.8, 1.0)) / (W * 0.40))) * 0.13 + exp(-sq(length(p - s) / (W * 0.75))) * 0.05;
  put(stars(p, H * 0.5) * 0.6);
  clearing(p, float2(W * 0.5, H * 0.29), smoothstep(0.30, 1.0, u_calm));
  cloth(p, H * 0.185, 2.6, 44.0, 0.55 * (1.0 - 0.5 * u_calm));
  cloth(p, H * 0.33, 0.0, 70.0, 1.0 * (1.0 - 0.45 * u_calm));
  cloth(p, H * 0.475, 4.4, 46.0, 0.75);
  fade(p, H * 0.52, H * 0.66);
}
`,
  // Restless. 1 Kings 19:11. Everything turns, and the middle of it is still.
  whirlwind: `
void scene(float2 p) {
  float W = area.x, H = area.y, k = 1.0 - u_calm;
  float2 c = float2(W * 0.5, H * 0.31);
  put(stars(p, H * 0.6) * 0.55);
  float U = W / 402.0;
  shed += exp(-sq(length((p - c) * float2(0.8, 1.1)) / (W * 0.46))) * 0.12;
  sun(p, c, mix(8.0, 18.0, u_calm) + 2.5 * u_breath, mix(0.85, 1.0, u_calm));
  for (int j = 0; j < 30; j++) {
    float n = float(j) / 29.0;
    float R = (17.0 + 36.0 * n + 192.0 * n * n) * U;
    float a = n * 4.2 * k + u_t * 0.045 + 0.5;
    float ca = cos(a), sa = sin(a);
    float2 v = p - c;
    v = float2(ca * v.x + sa * v.y, ca * v.y - sa * v.x);
    float el = mix(1.0, mix(0.72, 0.50, n), k);
    float e = ring(v, float2(R, R * el));
    if (e > 10.0) continue;
    float an = atan(v.y / el, v.x) / 6.28318;
    float r = comet(an - u_t * mix(0.12, 0.035, n) * (0.4 + 0.6 * k) + n * 2.3, 3.0);
    float sh = 0.5 + 0.5 * cos((an - 0.1) * 6.28318);
    strand(e, 1.0, mix(0.38, 0.13, n) * (0.45 + 0.75 * sh), r * mix(0.95, 0.55, n), (1.0 - smoothstep(0.80, 1.0, n)));
  }
  fade(p, H * 0.52, H * 0.66);
}
`,
  // Grieving. Psalm 56:8. Every drop is followed to where it falls, and the water keeps it.
  rain: `
void scene(float2 p) {
  float W = area.x, H = area.y, hz = H * 0.375, low = hz + H * 0.23, k = 1.0 - u_calm;
  cool = 0.12 * k;
  float2 s = float2(W * 0.5, hz - 6.0);
  shed += exp(-sq(length((p - s) * float2(0.62, 1.25)) / (W * 0.30))) * 0.42 +
          exp(-sq(length((p - s) * float2(0.62, 1.0)) / (W * 0.42))) * 0.11;
  clearing(p, float2(W * 0.5, H * 0.25), smoothstep(0.30, 1.0, u_calm));
  // far rain, as a veil
  {
    float x = p.x + p.y * 0.02;
    float c = floor(x / 5.0);
    float v = h1(c);
    float f = 0.5 + 0.5 * sin(p.y * 0.012 + v * 20.0 - u_t * (0.5 + 0.4 * v));
    put(mark(abs(x - (c + 0.5) * 5.0), 0.8) * 0.13 * f * smoothstep(0.45, 1.0, v) *
        smoothstep(H * 0.06, H * 0.22, p.y) * (1.0 - smoothstep(hz - 50.0, hz - 2.0, p.y)) * k *
        (0.3 + 0.9 * exp(-sq((p.x - W * 0.5) / (W * 0.34)))));
  }
  lake(p, hz, low, W * 0.5, 0.80, 0.0);
  for (int j = 0; j < 9; j++) {
    float i = float(j);
    float T = u_t / 7.6 + h1(i + 3.0);
    float id = floor(T), f = fract(T);
    float z = h2(float2(id, i + 2.0));
    float2 o = float2(W * (0.10 + 0.80 * h2(float2(i * 3.0 + 1.0, id))), mix(hz + 14.0, low - 26.0, z * z));
    float sc = mix(26.0, 96.0, z * z);
    float fall = f / 0.24;
    if (fall < 1.3) {
      float head = mix(H * 0.05, o.y, min(fall * fall * 0.35 + fall * 0.65, 1.0));
      float u = (head - p.y) / 150.0;
      if (u > 0.0 && u < 1.0 && p.y < o.y)
        put(mark(abs(p.x - o.x), mix(0.9, 1.3, z)) * (1.0 - u) * (1.0 - u) * 0.95 * k *
            (1.0 - smoothstep(1.0, 1.3, fall)));
      float d = length(float2(p.x - o.x, p.y - head));
      shed += exp(-d * d / 40.0) * 0.5 * k * (1.0 - smoothstep(1.0, 1.12, fall));
      hot += exp(-d * d / 5.0) * 0.8 * k * (1.0 - smoothstep(1.0, 1.12, fall));
    }
    if (f > 0.24) {
      float g = (f - 0.24) / 0.76;
      float2 v = p - o;
      if (abs(v.x) > sc * 1.1 || abs(v.y) > sc * 0.4) continue;
      for (int q = 0; q < 4; q++) {
        float h = g - float(q) * 0.10;
        if (h <= 0.0) continue;
        float R = sc * (1.0 - exp(-h * 2.6));
        float e = ring(v, float2(R, R * 0.25) + 0.5);
        float a = sq(1.0 - min(h / 0.88, 1.0)) * (1.0 - 0.18 * float(q));
        strand(e, 1.0, 0.80 * a, 0.0, k);
        shed += exp(-e * e / 16.0) * 0.10 * a * k;
      }
      shed += exp(-dot(v * float2(1.0, 3.0), v * float2(1.0, 3.0)) / 90.0) * exp(-g * 9.0) * 0.6 * k;
    }
  }
  fade(p, low - 34.0, low + 26.0);
}
`,
  // Lonely. Psalm 139:12. A wide winter night, and one light in it that does not go out.
  snow: `
void scene(float2 p) {
  float W = area.x, H = area.y, hz = H * 0.50, k = 1.0 - u_calm;
  float2 s = float2(W * 0.5, mix(hz - 34.0, H * 0.29, u_calm));
  cool = 0.62 * (1.0 - 0.5 * u_calm) * (1.0 - exp(-sq(length(p - s) / (W * 0.36))));
  put(stars(p, hz - 30.0) * 0.8);
  // the river of stars
  {
    float2 v = p - float2(W * 0.5, H * 0.20);
    float a = -0.62;
    v = float2(cos(a) * v.x + sin(a) * v.y, cos(a) * v.y - sin(a) * v.x);
    float m = fbm(v * 0.016 + 3.0);
    float b = exp(-sq(v.y / (54.0 + 26.0 * m)));
    shed += b * (0.05 + 0.22 * smoothstep(0.36, 0.72, m)) * 0.75;
    float2 c = floor(p / 9.0);
    float h = h2(c + 2.0);
    float2 o = (c + 0.2 + 0.6 * float2(h2(c + 5.0), h2(c + 9.0))) * 9.0;
    put(step(0.70, h) * mark(length(p - o), 1.0) * b * m * 1.1 * (0.6 + 0.4 * sin(u_t * 0.7 + h * 40.0)));
  }
  sun(p, s, mix(6.5, 18.0, u_calm) + 1.5 * u_breath, 1.0);
  rings(p, s, 38.0, mix(60.0, 170.0, u_calm), mix(0.35, 1.0, u_calm));
  float x = (p.x - W * 0.5) / W;
  for (int j = 0; j < 5; j++) {
    float i = float(j), n = i / 4.0;
    float fr = 3.0 - n * 0.7;
    float y = hz - 20.0 + n * n * 56.0 + n * 20.0 - sin(x * fr + i * 1.75 + 0.5) * mix(13.0, 17.0, n) -
              sin(x * 6.0 - i) * 3.0;
    float sl = (-cos(x * fr + i * 1.75 + 0.5) * mix(13.0, 17.0, n) * fr - cos(x * 6.0 - i) * 18.0) / W;
    float u = (p.y - y) / sqrt(1.0 + sl * sl);
    if (u < -8.0) continue;
    float nr = exp(-sq((p.x - s.x) / (W * 0.22)));
    solid(u / px + 0.5, exp(-max(u, 0.0) / mix(16.0, 40.0, n)) * (0.13 + 0.42 * nr * (1.0 - n * 0.55)) + 0.012);
    strand(abs(u), 1.0, 0.30 + 0.50 * nr * (1.0 - n * 0.4), runs(x * 0.6, i, 0.03) * 0.35, 1.0);
    put(mark(abs(u - 6.0 - n * 4.0), 0.8) * (0.10 + 0.22 * nr));
    put(mark(abs(u - 14.0 - n * 8.0), 0.7) * (0.05 + 0.12 * nr));
  }
  // Snow, near and far: soft, and in no hurry.
  for (int L = 0; L < 5; L++) {
    float l = float(L);
    float g = mix(34.0, 128.0, l / 4.0);
    float2 q = p;
    q.y -= u_t * mix(5.0, 15.0, l / 4.0);
    q.x += sin(u_t * 0.22 + l * 1.7 + p.y * 0.007) * mix(6.0, 20.0, l / 4.0) + l * 23.0;
    float2 c = floor(q / g);
    float2 o = float2(h2(c + l * 3.0), h2(c.yx + l * 7.0)) * 0.6 + 0.2;
    float on = step(0.42, h2(c * 1.7 + l));
    float d = length(q - (c + o) * g);
    float r = mix(0.8, 3.4, sq(l / 4.0));
    shed +=
        exp(-sq(d / (r * 0.95))) * on * mix(0.85, 0.40, l / 4.0) * mix(0.35, 1.0, h2(c + 9.0)) * (0.35 + 0.65 * k);
  }
  fade(p, hz + 40.0, hz + 128.0);
}
`,
  // Unsure. Psalm 119:105. Mist, and enough light for the next step.
  fog: `
void scene(float2 p) {
  float W = area.x, H = area.y, k = 1.0 - u_calm;
  float2 s = float2(W * 0.5, H * 0.275);
  float x = (p.x - W * 0.5) / W;
  shed +=
      exp(-sq(length((p - s) * float2(0.8, 1.0)) / (W * 0.26))) * 0.34 + exp(-sq(length(p - s) / (W * 0.58))) * 0.10;
  hot += exp(-sq(length(p - s) / 26.0)) * 0.16 * k;
  clearing(p, s, smoothstep(0.30, 1.0, u_calm));
  float2 st = float2(W * 0.5 + sin(u_t * 0.12) * 3.0, H * 0.535);
  for (int j = 0; j < 6; j++) {
    float i = float(j), n = i / 5.0;
    float fr = 5.2 - n * 2.4;
    float am = mix(30.0, 15.0, n);
    float y = H * (0.315 + 0.046 * i) - sin(x * fr + i * 2.35 + 0.6) * am - sin(x * fr * 1.9 - i * 1.1) * am * 0.26;
    float sl = -(cos(x * fr + i * 2.35 + 0.6) * fr + cos(x * fr * 1.9 - i * 1.1) * fr * 0.49) * am / W;
    float u = (p.y - y) / sqrt(1.0 + sl * sl);
    if (u > -8.0) {
      float seen = mix(0.22, 0.95, mix(n, 1.0, u_calm));
      solid(u / px + 0.5, mix(0.15, 0.03, n) * exp(-max(u, 0.0) / 70.0) + 0.012);
      strand(abs(u), 1.0, 0.46 * seen, runs(x * 0.6, i, 0.035) * 0.35 * seen, 1.0);
      put(mark(abs(u - 6.0), 0.8) * 0.18 * seen);
      put(mark(abs(u - 13.5), 0.7) * 0.10 * seen);
    }
    float my = y + 36.0 + n * 6.0;
    float2 q = float2(p.x * 0.0052 + u_t * (mod(i, 2.0) < 1.0 ? 0.016 : -0.013) + i * 5.0, p.y * 0.017 + i * 3.0);
    float a = fbm(q);
    float m = fbm(q + float2(a * 1.4, a * 0.5));
    float band = exp(-sq((p.y - my) / mix(30.0, 44.0, n))) * smoothstep(0.26, 0.66, m) * k;
    shed = mix(shed, (0.36 - 0.045 * i) * (0.55 + 0.75 * m), band * 0.90);
    ln *= 1.0 - band * 0.95;
    hot *= 1.0 - band;
  }
  // The light that is carried, and the road for as far as it falls.
  {
    float2 v = p - st;
    for (int q = 1; q < 6; q++) {
      float f = float(q);
      float e = ring(v - float2(0.0, 10.0), float2(15.0 * f, 4.6 * f));
      strand(e, 1.0, 0.46 * (1.0 - f / 6.5), runs(atan(v.y - 10.0, v.x) / 6.28318, f, 0.05) * 0.5,
             1.0 - smoothstep(3.0, 6.0, f) * 0.5);
    }
    shed += exp(-sq(length((v - float2(0.0, 10.0)) * float2(1.0, 3.0)) / 60.0)) * 0.34;
    float d = length(v);
    hot += exp(-sq(d / 5.0)) * 1.05;
    shed += exp(-sq(d / 15.0)) * 0.55 + exp(-sq(d / 52.0)) * 0.30;
  }
  fade(p, H * 0.585, H * 0.68);
}
`,
  // Weary. Isaiah 25:4. Heat over the sand, and a long shade to sit down in.
  heat: `
void scene(float2 p) {
  float W = area.x, H = area.y, hz = H * 0.475, k = 1.0 - u_calm;
  float up = exp(-max(hz - p.y, 0.0) / 90.0) * k;
  float2 q = p + float2(sin(p.y * 0.16 - u_t * 0.8) * 0.9, 0.0) * up;
  float2 s = float2(W * 0.5, H * mix(0.345, 0.29, u_calm));
  float r = mix(74.0, 20.0, smoothstep(0.0, 1.0, u_calm));
  float d = length(q - s);
  // the sun, bright above and going out below, the way it does in dust
  float disc = 1.0 - smoothstep(r - 7.0 * k - 2.0, r + 3.0, d);
  float fall = 1.0 - smoothstep(-0.95, 1.05, (q.y - s.y) / r);
  shed += disc * (0.30 + 0.75 * fall) * k;
  hot += disc * sq(fall) * 0.78 * k;
  shed += exp(-sq(d / (W * 0.30))) * 0.34 + exp(-sq(d / (W * 0.52))) * 0.15 + exp(-sq(d / (W * 0.9))) * 0.03;
  clearing(p, s, smoothstep(0.25, 1.0, u_calm));
  for (int j = 0; j < 7; j++) {
    float n = float(j);
    float R = r + 13.0 + n * (13.0 + n * 1.7);
    float a = atan(q.y - s.y, q.x - s.x);
    strand(abs(d - R), 1.0, 0.30 * exp(-n * 0.32), runs(a / 6.28318, n, 0.03) * 0.5 * exp(-n * 0.2),
           k * (1.0 - smoothstep(-0.1, 0.85, (q.y - s.y) / R)));
  }
  for (int j = 0; j < 9; j++) {
    float i = float(j);
    float y = hz + 10.0 - i * (6.5 + i * 0.8);
    float w = 0.5 + 0.5 * sin(p.x * 0.016 + i * 1.9 + u_t * (0.32 + 0.05 * i));
    put(mark(abs(p.y - y - sin(p.x * 0.03 + u_t * 0.6 + i * 1.4) * 1.6), 0.8) * smoothstep(0.35, 1.0, w) * 0.30 * k *
        (1.0 - i / 9.0) * exp(-sq((p.x - W * 0.5) / (W * 0.36))));
  }
  // Two dunes. A crest runs down each like a drawn line: light on one hand, shade on the other.
  for (int j = 0; j < 3; j++) {
    float i = float(j);
    float cx = W * (j == 0 ? 0.80 : (j == 1 ? 0.24 : 0.66)), wide = W * (j == 0 ? 0.42 : (j == 1 ? 0.50 : 0.62)),
          tall = j == 0 ? 46.0 : (j == 1 ? 64.0 : 84.0), base = hz + (j == 0 ? 26.0 : (j == 1 ? 52.0 : 104.0));
    float t = (p.x - cx) / wide;
    float b = exp(-t * t * 1.7);
    float y = base - tall * b - sin(p.x * 0.012 + i * 2.0) * 3.0;
    float sl = tall * b * 3.4 * t / wide - cos(p.x * 0.012 + i * 2.0) * 0.036;
    float u = (p.y - y) / sqrt(1.0 + sl * sl);
    if (u < -8.0) continue;
    float dn = max(p.y - base + tall, 0.0);
    float to = j == 1 ? 1.0 : -1.0;
    float cr = cx + to * (dn * 0.50 + sin(dn * 0.050) * 15.0);
    float side = (p.x - cr) * to;
    float shade = smoothstep(-1.2, 1.2, -side);
    float nr = exp(-sq((p.x - W * 0.5) / (W * 0.52)));
    float lit = mix(0.36 * exp(-max(u, 0.0) / 54.0) + 0.05, 0.030, shade) * (0.35 + 0.8 * nr);
    solid(u / px + 0.5, lit);
    strand(abs(u), 1.1, 0.30 + 0.45 * nr, runs(p.x / W * 0.6, i, 0.035) * 0.5, 1.0);
    strand(abs(side) * 0.86, 1.05, (0.60 * exp(-dn / 72.0)) * (0.4 + 0.6 * nr), 0.0, step(0.0, u));
    for (int m = 1; m < 9; m++) {
      float f = float(m);
      float o = f * (4.4 + i * 1.5) + f * f * 0.42;
      float e = abs(u - o - sin(p.x * 0.024 + f * 0.55 + i) * 2.4);
      put(mark(e, 0.75) * (0.30 - 0.028 * f) * (1.0 - shade) * (0.35 + 0.75 * nr));
    }
  }
  fade(p, hz + 72.0, hz + 168.0);
}
`,
  // Hopeful. Genesis 9:13. The bow, and the still water that makes it whole.
  rainbow: `
void scene(float2 p) {
  float W = area.x, H = area.y, hz = H * 0.405;
  float un = min(1.3, W / 402.0);
  float2 c = float2(W * 0.5, hz + 2.0);
  float deep = p.y - hz;
  float2 q = p;
  float mir = step(0.0, deep);
  if (deep > 0.0) {
    q.y = hz - deep;
    q.x += (sin(deep * 0.30 + u_t * 0.5) * 0.9 + sin(deep * 0.13 - u_t * 0.4) * 1.4) * min(1.0, deep / 40.0);
  }
  float2 v = q - c;
  float d = length(v);
  float an = atan(-v.y, v.x) / 3.14159;
  float show = smoothstep(0.0, 0.16, an) * (1.0 - smoothstep(0.84, 1.0, an));
  float dim = mix(1.0, 0.46 * exp(-max(deep, 0.0) / 110.0), mir);
  shed += exp(-sq(length((q - c) * float2(0.9, 1.0)) / (110.0 * un))) * 0.24 * dim +
          exp(-sq(length(q - c) / (W * 0.62))) * 0.16 * dim;
  float R = 136.0 * un;
  shed += exp(-sq((d - R - 29.0 * un) / (30.0 * un))) * 0.24 * show * dim;
  shed += 0.07 * (1.0 - smoothstep(R - 90.0, R + 4.0, d)) * dim;
  for (int j = 0; j < 11; j++) {
    float n = float(j);
    float r = R + n * (5.7 + 0.5 * u_breath) * un;
    float mid = 1.0 - abs(n - 5.0) / 6.0;
    strand(abs(d - r), 1.05 + 0.25 * mid, 0.20 + 0.50 * mid,
           comet(an * 0.5 * (mod(n, 2.0) * 2.0 - 1.0) - u_t * 0.032 + n * 0.17, 4.0) * 0.60, show * dim);
    hot += mark(abs(d - r), 0.9) * mid * mid * 0.16 * show * dim;
  }
  // rain that has already gone by, hung with light
  if (mir < 0.5) {
    float cc = floor(p.x / 7.0);
    float h = h1(cc + 4.0);
    float a = 0.5 + 0.5 * sin(p.y * 0.010 + h * 30.0 - u_t * 0.35);
    put(mark(abs(p.x - (cc + 0.5) * 7.0), 0.8) * 0.12 * a * step(0.5, h) * smoothstep(H * 0.05, H * 0.18, p.y) *
        (1.0 - u_calm) * smoothstep(R * 0.9, R * 1.7, d));
  }
  float2 s = float2(W * 0.5, mix(hz - 13.0, H * 0.29, u_calm * 0.7));
  sun(p, s, 12.0 + 4.0 * u_breath + 4.0 * u_calm, 1.0);
  {
    if (deep > 0.0) {
      float u = (p.x - W * 0.5) / W;
      for (int k = 1; k < 15; k++) {
        float i = float(k), n = i / 14.0;
        float f = 2.6 * i + 0.36 * i * i +
                  (sin(u * (13.0 - n * 7.0) + u_t * (0.42 - n * 0.12) + i * 0.5) * 0.6 +
                   sin(u * (7.0 - n * 3.0) - u_t * 0.32 + i * 0.8) * 0.4) *
                      mix(0.6, 3.4, n);
        float e = abs(deep - f);
        if (e > 8.0) continue;
        float wide = mix(0.05, 0.16, n) * (1.0 + 0.35 * sin(i * 2.4 + u_t * 0.7));
        float s2 = exp(-sq(u / wide));
        float fd = (1.0 - smoothstep(0.6, 1.05, n)) * ends(p.x / W);
        strand(e, mix(0.8, 1.1, n) + s2 * 0.6, (0.10 + s2 * 0.80) * fd, runs(p.x / W * 0.55, i, 0.045) * 0.5 * fd,
               1.0);
        shed += exp(-e * e / 10.0) * s2 * 0.15 * fd;
        hot += mark(e, 0.9) * s2 * s2 * 0.4 * fd;
      }
    }
  }
  put(mark(abs(deep), 1.0) * ends(p.x / W) * (0.28 + 0.6 * exp(-abs(p.x - W * 0.5) / 90.0)));
  fade(p, hz + 96.0, hz + 200.0);
}
`,
  // Grateful. Psalm 118:24. Morning comes over the hills, and the light walks down into the valley.
  morning: `
void scene(float2 p) {
  float W = area.x, H = area.y, hz = H * 0.555;
  float2 s = float2(W * 0.5, H * 0.30);
  float2 v = p - s;
  float d = length(v);
  float an = atan(v.x, v.y);
  sun(p, s, 21.0 + 4.0 * u_breath, 1.0);
  shed += exp(-sq(d / (W * 0.72))) * 0.10;
  // wide, soft beams, turning so slowly that you only see that they have moved
  float ry = noise(float2(an * 5.0 + u_t * 0.045, 1.0 + u_t * 0.02)) * 0.55 +
             noise(float2(an * 11.0 - u_t * 0.06, 7.0)) * 0.30 + noise(float2(an * 17.0 + u_t * 0.05, 13.0)) * 0.15;
  float seam = smoothstep(0.0, 0.5, 3.1416 - abs(an));
  ry = mix(0.5, ry, seam);
  shed += smoothstep(0.34, 0.84, ry) * exp(-d / (W * 0.46)) * smoothstep(20.0, 90.0, d) * 0.20;
  rings(p, s, mix(40.0, 46.0, u_breath), 130.0, 0.55);
  hills(p, hz, 0.95, 92.0, s + float2(0.0, 130.0), 1.15, 1.1);
  fade(p, hz + 66.0, hz + 165.0);
}
`,
} as const;
