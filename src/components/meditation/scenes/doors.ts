/**
 * Doors out of the Bible: different places, each opening in its own way. Written on
 * `SCENE_KIT`, about their own middle, ninety or so to each side, with the ground at 62.
 */

/** What they share. */
export const DOOR_KIT = `
void fade_(float2 q, float a, float b) {
  float g = 1.0 - smoothstep(a, b, q.y);
  shed *= g;
  ln *= g;
  hot *= g;
}
float arch(float2 q, float w, float spring, float foot) {
  float d = q.y < spring ? length(q - float2(0.0, spring)) - w : abs(q.x) - w;
  return max(d, q.y - foot);
}
void glow(float2 q, float2 c, float r, float k) {
  float d = length(q - c);
  shed += (exp(-sq(d / r)) * 0.34 + exp(-sq(d / (r * 2.1))) * 0.13) * k;
}
// Light out of a doorway, going out in arches that open wider than the page.
void echo(float2 q, float2 c, float r0, float gap, float k) {
  float2 v = q - c;
  float r = v.y < 0.0 ? length(v) : abs(v.x);
  float m = (r - r0) / gap - u_t * 0.07;
  float id = floor(m + 0.5);
  float d = abs(m - id) * gap;
  float s = v.y < 0.0 ? atan(v.x, -v.y) / 1.5708 : sign(v.x) * (1.0 + v.y / 90.0);
  float a = smoothstep(r0, r0 + gap, r) * exp(-(r - r0) / 54.0) * k * (1.0 - smoothstep(20.0, 64.0, q.y));
  strand(d, 1.0, 0.26 * a, runs(s * 0.3, id, 0.05) * 1.3 * a, 1.0);
}
// Building in stone. x runs down to the right, y down to the left, z is up, and every edge keeps to those three ways.
float IS = 6.0;
float2 IO = float2(0.0);
float haze = 50.0;
float3 lamp = float3(0.0);
float lampR = 60.0;
float2 iso(float3 a) { return IO + float2((a.x - a.y) * 0.866, (a.x + a.y) * 0.5 - a.z) * IS; }
float hold(float2 v, float2 lo, float2 hi) {
  float2 c = (lo + hi) * 0.5;
  float2 d = abs(v - c) - (hi - lo) * 0.5;
  return max(d.x, d.y) * 0.866 * IS;
}
void block(float2 q, float3 lo, float3 hi, float lit) {
  float2 m = (q - IO) / IS;
  float u = m.x / 0.866;
  if (u < lo.x - hi.y - 0.3 || u > hi.x - lo.y + 0.3) return;
  float fall = exp(-max(q.y - iso(float3(hi.xy, hi.z)).y, 0.0) / haze);
  float near = 0.55 + 0.9 * exp(-sq(length(q - lamp.xy) / lampR)) * lamp.z;
  float x = hi.y + u, z = (x + hi.y) * 0.5 - m.y;
  float dl = hold(float2(x, z), float2(lo.x, lo.z), float2(hi.x, hi.z));
  solid(within(dl), 0.30 * lit * fall * near);
  float y = hi.x - u, w = (hi.x + y) * 0.5 - m.y;
  float dr = hold(float2(y, w), float2(lo.y, lo.z), float2(hi.y, hi.z));
  solid(within(dr), 0.115 * lit * fall * near);
  float v = (m.y + hi.z) * 2.0;
  float dt = hold(float2((v + u) * 0.5, (v - u) * 0.5), lo.xy, hi.xy);
  solid(within(dt), 0.60 * lit * near);
  put(mark(abs(dt), 1.0) * (0.46 + 0.34 * near) * min(lit, 1.0));
  put(mark(abs(u - hi.x + hi.y) * 0.866 * IS, 1.0) * step(max(dl, dr), 0.6) * step(z, hi.z) * 0.42 * fall * near *
      lit);
}
// An arch cut into the wall that faces left. A leaf still covers part of it, and the thickness of the wall shows.
void gate(float2 q, float wall, float c, float half_, float z0, float tall, float thick, float open_) {
  float2 m = (q - IO) / IS;
  float x = wall + m.x / 0.866, z = (x + wall) * 0.5 - m.y;
  float2 v = float2(x - c, -z);
  float a = arch(v, half_, -(z0 + tall - half_), -z0) * 0.866 * IS;
  float in_ = within(a);
  if (in_ > 0.0) {
    solid(in_, 0.20);
    float2 k = v + float2(-thick, thick);
    float b = arch(k, half_, -(z0 + tall - half_), -z0) * 0.866 * IS;
    float s = within(b) * in_;
    float side = (k.x + half_) / (2.0 * half_);
    float leaf = smoothstep(-0.04, 0.04, side - open_);
    float up = clamp((z - z0) / tall, 0.0, 1.0);
    shed = mix(shed, mix(1.25, 0.16, leaf), s);
    hot = max(hot, s * (1.0 - leaf) * (0.55 + 0.45 * (1.0 - up)));
    shed += in_ * (1.0 - s) * 0.30 * open_ * (1.0 - up * 0.6);
    put(s * mark(abs(side - open_) * 2.0 * half_ * 0.8 * IS, 1.2) * 0.9);
  }
  put(mark(abs(a), 1.1) * 0.85);
}
`;

export const DOORS = {
  // The house door. It stands ajar, and light comes down the steps. Revelation 3:20.
  house: `
void scene(float2 p) {
  float2 q = p - u_c;
  float o = 0.20 + 0.80 * u_open;
  IS = 11.0;
  IO = float2(8.0, 20.0);
  haze = 46.0;
  lamp = float3(-18.0, 26.0, 0.5 + 0.9 * o);
  lampR = 52.0;
  put(stars(q + float2(200.0), 190.0) * 0.8);
  glow(q, float2(-16.0, 18.0), 44.0, 0.30 + 0.5 * o);
  echo(q, float2(-16.0, 10.0), 40.0, 17.0, 0.35 + 0.65 * o);
  block(q, float3(-3.6, -3.6, -9.0), float3(3.6, 3.6, 0.0), 0.55);
  block(q, float3(-2.6, -2.6, 0.0), float3(2.6, 2.2, 3.9), 0.95);
  block(q, float3(-2.8, -2.8, 3.9), float3(2.8, 2.4, 4.3), 1.05);
  block(q, float3(-2.5, -2.5, 4.3), float3(0.2, -0.1, 6.0), 0.9);
  block(q, float3(-2.65, -2.65, 6.0), float3(0.35, 0.05, 6.3), 1.0);
  gate(q, -0.1, -1.15, 0.34, 4.6, 1.0, 0.16, 0.9);
  gate(q, 2.2, -0.1, 0.95, 0.0, 3.0, 0.42, o);
  for (int k = 0; k < 6; k++) {
    float i = float(k);
    block(q, float3(-1.5, 3.0 + i * 0.75, -9.0), float3(1.3, 3.75 + i * 0.75, -0.40 * (i + 1.0) + 0.4),
          0.60 + 0.55 * o * exp(-i * 0.30));
  }
  fade_(q, 48.0, 82.0);
}
`,
  // A tent at midday. The cloth is drawn aside, and there is shade and light inside. Genesis 18:1.
  tent: `
void scene(float2 p) {
  float2 q = p - u_c;
  float o = 0.16 + 0.84 * u_open;
  float ax = abs(q.x);
  float br = sin(u_t * 0.35) * 0.6;
  glow(q, float2(0.0, 26.0), 27.0, 0.5 + 0.8 * o);
  float edge = -22.0 + ax * ax * 0.0042 + sin(ax * 0.075 + 0.6) * 1.6;
  float inn = within(max(ax - 84.0, edge - q.y));
  float foot = 62.0 + ax * 0.04;
  // what is inside
  solid(within(max(ax - 82.0, max(edge - q.y, q.y - foot))), 0.05);
  float w = (3.0 + 27.0 * o);
  {
    float d = length((q - float2(0.0, 30.0)) * float2(1.0, 0.72));
    shed += (exp(-sq(d / (15.0 + 12.0 * o))) * 0.95 + exp(-sq(d / 40.0)) * 0.35) *
            within(max(ax - 82.0, q.y - foot)) * (0.5 + 0.5 * o);
    hot += exp(-sq(d / (5.0 + 7.0 * o))) * (0.6 + 0.4 * o);
  }
  // the two cloths, hung in folds and gathered to the side
  float y01 = clamp((q.y - edge) / (foot - edge), 0.0, 1.0);
  float tie = exp(-sq((y01 - 0.60) / 0.26));
  float in_ = w * (0.25 + 0.95 * smoothstep(0.0, 0.62, y01) - 0.28 * smoothstep(0.62, 1.0, y01)) + br * y01;
  float out_ = 80.0 - 6.0 * tie * o;
  in_ = mix(in_, in_ + 14.0 * o, tie);
  float t = (ax - in_) / (out_ - in_);
  float cloth = within(max(in_ - ax, max(ax - out_, max(edge - q.y, q.y - foot))));
  if (cloth > 0.0) {
    float f = t + 0.018 * sin(y01 * 5.0 + t * 9.0 + u_t * 0.3);
    float fold_ = 0.5 + 0.5 * sin(f * 50.3);
    float lit = exp(-t * 2.6) * (0.55 + 0.6 * o);
    solid(cloth, (0.05 + 0.42 * lit) * (0.30 + 0.70 * fold_) * (1.0 - 0.25 * y01) + 0.02);
    float N = 24.0;
    float e = abs(fract(f * N) - 0.5) / N * (out_ - in_);
    put(mark(e, 0.8) * (0.14 + 0.42 * lit) * cloth);
  }
  put(mark(abs(ax - in_), 1.2) * (0.55 + 0.4 * o) * step(edge, q.y) * step(q.y, foot));
  // the roof, stretched between its poles
  float pk = -84.0 + (-22.0 + 84.0) * (1.0 - exp(-ax / 30.0)) + ax * 0.13 - 1.5 * exp(-sq(ax / 2.5));
  float roof = within(max(ax - 88.0, max(pk - q.y, q.y - edge)));
  if (roof > 0.0) {
    float h = (q.y - pk) / (edge - pk);
    solid(roof, 0.05 + 0.20 * h * exp(-sq(ax / 70.0)) + 0.13 * exp(-sq((ax - 30.0) / 14.0)) * (1.0 - h));
    for (int k = 1; k < 8; k++) {
      float n = float(k) / 8.0;
      put(mark(abs(q.y - mix(pk, edge, n)), 0.85) * (0.12 + 0.26 * n) * exp(-sq(ax / 86.0)));
    }
  }
  float side = 1.0 - smoothstep(66.0, 88.0, ax);
  put((mark(abs(q.y - pk) * 0.86, 1.0) * 0.75 + mark(abs(q.y - edge), 1.2) * 0.8) * side * step(ax, 88.0));
  // its light lies on the sand
  float n = (q.y - foot) / 30.0;
  if (n > 0.0) {
    float sp = w * (1.0 + n * 1.2);
    shed += (1.0 - smoothstep(sp * 0.7, sp * 1.25 + 6.0, ax)) * exp(-n * 1.8) * 0.55 * (0.4 + 0.6 * o);
    for (int k = 0; k < 6; k++) {
      float i = float(k);
      put(mark(abs(q.y - foot - 1.0 - i * (2.6 + i * 0.9) - sin(q.x * 0.05 + i * 1.7) * 1.1), 0.9) *
          (0.40 - 0.06 * i) * (1.0 - smoothstep(30.0, 84.0, ax)));
    }
  }
  float far = smoothstep(66.0, 90.0, ax);
  shed *= 1.0 - far * step(-24.0, q.y);
  ln *= 1.0 - far;
}
`,
  // The way through the sea. The water stands back, and the way leads to the light. Exodus 14:22.
  sea: `
void scene(float2 p) {
  float2 q = p - u_c;
  float o = 0.10 + 0.90 * u_open;
  float hz = -14.0;
  float2 s = float2(0.0, hz - 13.0);
  put(stars(q + float2(200.0), 180.0) * 0.8);
  sun(q, s, 7.5 + 1.5 * u_breath, 0.75 + 0.25 * o);
  {
    float2 v = q - s;
    float r = length(v);
    float m = r / 15.0 - u_t * 0.07;
    float id = floor(m + 0.5);
    float d = abs(m - id) * 15.0;
    float a = smoothstep(10.0, 24.0, r) * exp(-r / 44.0) * step(q.y, hz);
    strand(d, 1.0, 0.30 * a, runs(atan(v.y, v.x) / 6.283, id, 0.05) * 1.2 * a, 1.0);
  }
  float deep = q.y - hz;
  if (deep > -14.0) {
    float ax = abs(q.x);
    float n = max(deep, 0.0) / 78.0;
    float wy = (0.8 + 44.0 * n) * o + 0.5;
    solid(within(-deep), 0.03);
    if (deep > 0.0) {
      float on = 1.0 - smoothstep(wy * 0.86, wy * 1.02, ax);
      shed += on * (0.70 * exp(-n * 1.7) + 0.12) * (0.35 + 0.65 * o);
      hot += on * exp(-n * 8.0) * 0.5;
      shed += exp(-sq(ax / (30.0 + 30.0 * n))) * exp(-n * 2.2) * 0.20;
    }
    for (int k = 0; k < 17; k++) {
      float i = float(k);
      float b = 1.2 + 1.9 * i + 0.20 * i * i;
      float nn = b / 78.0;
      float ww = (0.8 + 44.0 * nn) * o + 0.5;
      float away = ax - ww;
      float up = (2.0 + 26.0 * nn) * o * exp(-max(away, 0.0) / (5.0 + 30.0 * nn));
      float y = hz + b - up -
                sin(ax * (0.13 - 0.07 * min(nn, 1.0)) - u_t * 0.35 + i * 1.3) * (0.35 + 1.5 * nn) *
                    (1.0 - exp(-max(away, 0.0) / 14.0));
      float sl = up / (5.0 + 30.0 * nn);
      float u = (q.y - y) / sqrt(1.0 + sl * sl);
      if (away < -1.0 || u < -6.0) continue;
      float body = within(max(-u, wy - ax));
      float crest = exp(-max(away, 0.0) / (9.0 + 26.0 * nn));
      solid(body, (0.035 + 0.32 * crest * (0.5 + 0.5 * o)) * exp(-max(u, 0.0) / (5.0 + 14.0 * nn)) + 0.012);
      float a = smoothstep(-1.0, 0.5, ax - wy) * (1.0 - smoothstep(56.0, 90.0, ax));
      strand(abs(u), 1.0, (0.22 + 0.62 * crest) * a, runs(ax / 90.0 * 0.6, i, 0.04) * 0.6 * a, 1.0);
    }
    put(mark(abs(deep), 1.0) * (0.25 + 0.6 * exp(-ax / 26.0)) * (1.0 - smoothstep(60.0, 90.0, ax)) *
        step(1.0, ax - 1.0));
  }
  fade_(q, 50.0, 86.0);
}
`,
  // The tomb. A great stone, and behind it the light, as when the moon moves off the sun. Mark 16:4.
  tomb: `
void scene(float2 p) {
  float2 q = p - u_c;
  float o = 0.17 + 0.83 * u_open;
  put(stars(q + float2(200.0), 150.0) * 0.7);
  float hill = -46.0 + q.x * q.x * 0.0062;
  float dh = (q.y - hill) / sqrt(1.0 + sq(q.x * 0.0124));
  float2 c = float2(0.0, 22.0);
  float R = 33.0;
  float2 v = q - c;
  float r = length(v);
  solid(within(-dh), 0.050 + 0.20 * exp(-sq(r / 58.0)) * (0.3 + 0.7 * o));
  for (int k = 0; k < 9; k++) {
    float i = float(k);
    float e = abs(dh - i * (3.4 + i * 0.75));
    put(mark(e, k == 0 ? 1.15 : 0.85) * (k == 0 ? 0.70 : (0.34 - 0.030 * i)) *
        (1.0 - smoothstep(48.0, 88.0, abs(q.x))) * step(R + 3.0, r));
  }
  // the light inside, and its corona
  float door = within(r - R);
  solid(door, 1.05);
  hot = max(hot, door * (0.30 + 0.68 * exp(-sq(r / 25.0))));
  shed +=
      (exp(-max(r - R, 0.0) / 9.0) * 0.75 + exp(-max(r - R, 0.0) / 26.0) * 0.30) * (1.0 - door) * (0.35 + 0.65 * o);
  strand(abs(r - R), 1.3, 0.95, 0.0, 1.0);
  // the stone
  float at = mix(3.0, 66.0, o) * 1.0 + 2.0;
  float2 w = q - c - float2(at, 1.0);
  float SR = 36.0;
  float sr = length(w);
  float st = within(sr - SR);
  float face = clamp(0.5 - w.x / SR * 0.62 - w.y / SR * 0.18, 0.0, 1.0);
  solid(st, 0.035 + 0.20 * face * face * (1.0 - smoothstep(SR * 0.2, SR, sr) * 0.3));
  shed += st * exp(-(SR - sr) / 3.4) * smoothstep(0.35, 1.0, face) * 0.75;
  float turn = at / SR;
  float an = atan(w.y, w.x) - turn;
  for (int k = 1; k < 6; k++) {
    float i = float(k);
    float e = abs(sr - SR + i * i * 0.55 + i * 3.1);
    strand(e, 0.95, (0.16 + 0.36 * face) * st * (1.0 - i * 0.10), runs(an / 6.283, i, 0.03) * 0.5 * st, 1.0);
  }
  put(mark(abs(sr - SR), 1.3) * (0.30 + 0.7 * smoothstep(0.2, 0.9, face)));
  // the ground, with the light lying on it
  float g = q.y - 58.0;
  if (g > 0.0) {
    float in_ = within(-g);
    solid(in_, 0.03);
    float wx = (q.x + 4.0) / (20.0 + 34.0 * o + g * 1.2);
    shed += exp(-wx * wx * 1.6) * exp(-g / 13.0) * (0.35 + 0.65 * o) * 0.85;
  }
  for (int k = 0; k < 6; k++) {
    float i = float(k);
    float e = abs(g - i * (2.4 + i * 0.85));
    float wx = exp(-sq((q.x + 3.0) / (26.0 + 30.0 * o)));
    strand(e, 1.0, (0.22 + 0.6 * wx) * (1.0 - i * 0.15) * (1.0 - smoothstep(46.0, 86.0, abs(q.x))),
           runs(q.x / 120.0, i, 0.05) * 0.5, 1.0 - i * 0.12);
  }
  fade_(q, 66.0, 84.0);
}
`,
  // A garden. Branches rise from either side and meet, and their fruit is light. Song of Songs 4:16.
  garden: `
void scene(float2 p) {
  float2 q = p - u_c;
  float o = 0.30 + 0.70 * u_open;
  float sway = sin(u_t * 0.30 + q.y * 0.02) * 0.9 * (1.0 - (q.y + 70.0) / 132.0);
  q.x += sway;
  float2 c = float2(0.0, 24.0);
  glow(q, c, 34.0, 0.35 + 0.65 * o);
  sun(q, c, 5.0 + 3.0 * o + u_breath, 0.55 + 0.45 * o);
  for (int s = 0; s < 2; s++) {
    float g = s == 0 ? 1.0 : -1.0;
    float2 v = float2(q.x * g + 50.0, q.y - 60.0);
    for (int k = 0; k < 13; k++) {
      float i = float(k), n = i / 12.0;
      float L = mix(9.0, 124.0, pow(n, 1.15)), Hh = mix(52.0, 122.0, sin(n * 1.95)) * (0.90 + 0.10 * o);
      float2 w = v - float2(L * 0.5, 0.0);
      if (w.y > 1.0) continue;
      float2 r = float2(L * 0.5, Hh);
      float e = ring(w, r);
      float a = atan(-w.y / r.y, -w.x / r.x) / 3.14159;
      float grown = mix(0.50, 0.86, o) + 0.10 * sin(i * 2.4);
      float fade_in = smoothstep(0.0, 0.03, a) * (1.0 - smoothstep(grown - 0.16, grown, a));
      float near = exp(-sq(length(q - c) / 72.0));
      strand(e, 1.15 - 0.3 * a, (0.22 + 0.46 * near + 0.20 * (1.0 - n)) * fade_in,
             comet(a * 0.8 - u_t * 0.045 + i * 0.381, 6.0) * 0.8 * fade_in, 1.0);
      // fruit of light along the branch
      for (int m = 0; m < 4; m++) {
        float f = float(m);
        float t = (0.30 + 0.155 * f + 0.05 * sin(i * 3.1 + f * 2.0)) * 3.14159;
        if (t / 3.14159 > grown - 0.05) continue;
        float2 z = float2(-cos(t) * r.x, -sin(t) * r.y);
        float d = length(w - z - float2(0.0, 1.8));
        float tw = 0.55 + 0.45 * sin(u_t * 0.6 + i * 2.3 + f * 4.0);
        float big = step(0.62, h1(i * 4.0 + f + float(s) * 17.0));
        hot += exp(-d * d / (0.7 + 1.3 * big)) * 0.85 * tw * o * step(0.35, h1(i + f * 7.0 + 3.0));
        shed += exp(-d * d / (10.0 + 26.0 * big)) * 0.30 * tw * o * step(0.35, h1(i + f * 7.0 + 3.0));
      }
    }
  }
  float g = q.y - 60.0;
  for (int k = 0; k < 7; k++) {
    float i = float(k);
    float y = i * (2.0 + i * 0.72) - sin(q.x * 0.035 + i * 0.9) * 1.2 + q.x * q.x * 0.0008;
    strand(abs(g - y), 1.0,
           (0.20 + 0.55 * exp(-sq(q.x / 34.0))) * (1.0 - i * 0.13) * (1.0 - smoothstep(50.0, 88.0, abs(q.x))),
           runs(q.x / 130.0, i, 0.05) * 0.4, 1.0 - i * 0.12);
  }
  shed += smoothstep(0.0, 2.0, g) * exp(-g / 12.0) * exp(-sq(q.x / (24.0 + 16.0 * o))) * 0.55 * o;
}
`,
  // The ancient gates. Arch stands within arch, and the two leaves swing in. Psalm 24:7.
  gates: `
void scene(float2 p) {
  float2 q = p - u_c;
  float o = 0.10 + 0.90 * u_open;
  float sp = -4.0;
  put(stars(q + float2(200.0), 150.0) * 0.6);
  echo(q, float2(0.0, sp), 70.0, 13.0, 0.30 + 0.55 * o);
  glow(q, float2(0.0, 8.0), 62.0, 0.25 + 0.4 * o);
  float ax = abs(q.x);
  float an = q.y < sp ? atan(q.x, -(q.y - sp)) : sign(q.x) * 1.5708;
  // the wall, stepping in
  for (int k = 0; k < 5; k++) {
    float i = float(k);
    float r = 68.0 - i * 8.6;
    float d = arch(q, r, sp, 62.0);
    float in_ = within(d);
    float low = clamp((q.y + 70.0) / 132.0, 0.0, 1.0);
    float side = 0.5 - 0.5 * sin(an);
    float tone = (0.045 + 0.040 * i) +
                 (0.10 + 0.075 * i) * o * (0.35 + 0.65 * side) * exp(-max(-d, 0.0) / 14.0) * (0.45 + 0.55 * low);
    solid(in_, tone);
    put(mark(abs(d), 1.1) * (0.46 + 0.10 * i) * step(q.y, 61.5));
    put(mark(abs(d + 3.2), 0.8) * (0.16 + 0.06 * i) * step(q.y, 61.5));
    strand(abs(d), 1.0, 0.0,
           comet(an * 0.22 * (mod(i, 2.0) * 2.0 - 1.0) - u_t * 0.05 + i * 0.381, 5.0) * 0.8 * step(q.y, 61.0), 1.0);
  }
  float R = 25.0;
  float dA = arch(q, R, sp, 62.0);
  float in_ = within(dA);
  if (in_ > 0.0) {
    float2 s = q - float2(0.0, 16.0);
    shed = mix(shed, 1.15, in_);
    hot = max(hot, in_ * (0.45 + 0.55 * exp(-sq(length(s * float2(1.0, 0.6)) / 30.0))));
    ln *= 1.0 - in_;
    float th = o * 1.32;
    float cs = cos(th);
    float w = (R - ax) / max(cs, 0.02);
    float leaf = in_ * within((w - R) * cs);
    float per = 1.0 + 0.16 * sin(th) * w / R;
    float2 l = float2(R - w, (q.y - 10.0) / per + 10.0);
    float la = arch(l, R, sp, 62.0);
    leaf *= within(la);
    float u = w / R;
    solid(leaf, 0.05 + 0.16 * u * (1.0 - o * 0.3) + 0.12 * o * u * u);
    for (int k = 1; k < 6; k++) put(mark(abs(u - float(k) / 6.0) * R * cs, 0.8) * 0.36 * leaf);
    for (int k = 1; k < 4; k++) put(mark(abs(la + float(k) * 2.4), 0.7) * 0.20 * leaf * cs);
    put(mark(abs(l.y - sp), 0.9) * 0.35 * leaf + mark(abs(l.y - 30.0), 0.9) * 0.28 * leaf);
    float e = abs(ax - (R - R * cs));
    hot += in_ * exp(-e * e / 2.5) * 0.55 * step(q.y, 61.0);
    put(mark(e, 1.3) * in_ * 0.9);
  }
  put(mark(abs(dA), 1.2) * 0.9 * step(q.y, 61.5));
  // three broad steps
  for (int k = 0; k < 4; k++) {
    float i = float(k);
    float y0 = 62.0 + i * 6.2, hw = 36.0 + i * 13.0;
    float d = max(ax - hw, max(y0 - q.y, q.y - y0 - 6.2));
    float lie = exp(-sq(q.x / (12.0 + 20.0 * o + i * 5.0)));
    solid(within(d), (0.06 + 0.62 * lie * (0.3 + 0.7 * o) * exp(-i * 0.34) * (q.y < y0 + 2.6 ? 1.25 : 0.55)));
    put(mark(abs(q.y - y0), 1.0) * step(ax, hw) * (0.30 + 0.6 * lie) * (1.0 - i * 0.16));
    put(mark(abs(q.y - y0 - 2.6), 0.8) * step(ax, hw) * (0.14 + 0.3 * lie) * (1.0 - i * 0.2));
  }
  fade_(q, 70.0, 88.0);
}
`,
  // Jacob's stairway. It climbs round upon itself, and the gate of heaven stands at the top. Genesis 28:12.
  stair: `
void scene(float2 p) {
  float2 q = p - u_c;
  float o = 0.18 + 0.82 * u_open;
  IS = 11.5;
  IO = float2(0.0, 20.0);
  haze = 74.0;
  put(stars(q + float2(200.0), 190.0) * 0.9);
  float2 top = float2(0.0, -51.0);
  lamp = float3(top, 0.5 + 0.8 * o);
  lampR = 74.0;
  glow(q, top, 34.0, 0.5 + 0.6 * o);
  {
    float2 v = q - top;
    float r = length(v);
    float m = r / 16.0 - u_t * 0.07;
    float id = floor(m + 0.5);
    float d = abs(m - id) * 16.0;
    float a = smoothstep(12.0, 28.0, r) * exp(-r / 50.0);
    strand(d, 1.0, 0.32 * a, runs(atan(v.y, v.x) / 6.283, id, 0.05) * 1.3 * a, 1.0);
  }
  for (int k = 0; k < 13; k++) {
    float i = float(k);
    float2 c;
    float n;
    if (i < 5.0) {
      c = float2(i, 0.0);
      n = 12.0 - i;
    } else if (i < 9.0) {
      c = float2(i - 5.0, 4.0);
      n = i - 5.0;
    } else {
      c = float2(4.0, i - 8.0);
      n = i > 11.5 ? 4.0 : 16.0 - i;
    }
    c -= 2.0;
    float h = -1.7 + n * 0.42 + 0.42;
    float walk = o * 15.0 - 1.5;
    float on = smoothstep(n - 1.0, n + 1.5, walk);
    block(q, float3(c.x - 0.5, c.y - 0.5, -9.0), float3(c.x + 0.5, c.y + 0.5, h),
          0.62 + 0.52 * on + 0.55 * exp(-sq(walk - n - 1.5)));
    if (k == 0) {
      block(q, float3(-2.44, -2.44, h), float3(-1.56, -1.56, h + 1.75), 1.05);
      gate(q, -1.56, -2.0, 0.27, h, 1.35, 0.16, 1.0);
      sun(q, iso(float3(-2.0, -1.56, h + 0.62)), 2.6 + 2.6 * o, 0.35 + 0.65 * o);
    }
  }
  fade_(q, 40.0, 80.0);
}
`,
  // The sheepfold on the hill at night. The shepherd's light stands in the gap: the light is the door. John 10:9.
  sheepfold: `
void scene(float2 p) {
  float2 q = p - u_c;
  float o = 0.30 + 0.70 * u_open;
  put(stars(q + float2(200.0), 190.0) * 1.1);
  float2 c = float2(0.0, 22.0);
  float rx = 60.0, ry = 21.0, h = 17.0;
  // hills behind
  for (int k = 0; k < 3; k++) {
    float i = float(k);
    float y = -16.0 + i * 13.0 - sin(q.x * 0.026 + i * 2.1 + 0.7) * (9.0 - i * 1.5);
    float sl = cos(q.x * 0.026 + i * 2.1 + 0.7) * 0.026 * (9.0 - i * 1.5);
    float u = (q.y - y) / sqrt(1.0 + sl * sl);
    solid(within(-u), (0.04 + 0.14 * exp(-sq(q.x / 34.0))) * exp(-max(u, 0.0) / 26.0) + 0.004);
    float s = 1.0 - smoothstep(52.0, 88.0, abs(q.x));
    strand(abs(u), 1.0, (0.30 + 0.10 * i) * s, runs(q.x / 130.0, i, 0.035) * 0.4 * s, 1.0);
    put(mark(abs(u - 4.5 - i), 0.8) * 0.14 * s);
    put(mark(abs(u - 10.0 - i * 2.0), 0.7) * 0.08 * s);
  }
  float2 v = q - c;
  float xx = v.x / rx;
  float root = sqrt(max(1.0 - xx * xx, 0.0));
  float inside = step(abs(xx), 1.0);
  float2 lp = float2(0.0, c.y + ry - 4.0);
  float near = exp(-sq(length((q - lp) * float2(0.8, 1.2)) / 38.0));
  glow(q, float2(0.0, 26.0), 30.0, 0.25 + 0.5 * o);
  // the far wall, seen from within, and the floor
  float yb = -ry * root, yf = ry * root;
  float fl = within(max(yb - v.y, v.y - yf)) * inside;
  solid(fl, (0.08 + 0.62 * near * o + 0.16 * o));
  for (int k = 1; k < 5; k++) {
    float i = float(k);
    put(mark(ring(q - lp + float2(0.0, 3.0), float2(11.0 * i, 3.9 * i)), 0.8) * (0.44 - 0.08 * i) * fl * o);
  }
  float bw = within(max(yb - h - v.y, v.y - yb)) * inside;
  float bh = (yb - v.y) / h;
  solid(bw, (0.10 + 0.42 * exp(-sq(xx / 0.55)) * o) * (1.0 - 0.45 * bh));
  for (int k = 1; k < 4; k++) put(mark(abs(bh - float(k) / 4.0) * h, 0.75) * 0.22 * bw);
  // the near wall, open in the middle
  float gap = 0.155;
  float fw = within(max(yf - h - v.y, v.y - yf)) * inside;
  float ag = (abs(v.x) - gap * rx);
  fw *= within(-ag);
  float fh = (yf - v.y) / h;
  solid(fw, (0.055 + 0.12 * exp(-max(ag, 0.0) / 16.0) * o + 0.05 * fh));
  for (int k = 1; k < 4; k++)
    put(mark(abs(fh - float(k) / 4.0) * h, 0.75) * (0.15 + 0.3 * exp(-max(ag, 0.0) / 14.0) * o) * fw);
  // the top of the wall has a breadth
  float2 t = v + float2(0.0, h);
  float e1 = ring(t, float2(rx, ry)), e2 = ring(t, float2(rx - 4.5, ry - 3.0));
  float on = (t.y < 0.0 ? 1.0 : step(0.0, ag));
  float band = within(max((length(t / float2(rx, ry)) - 1.0) * ry,
                          (1.0 - length(t / float2(rx - 4.5, ry - 3.0))) * (ry - 3.0))) *
               on;
  solid(band, 0.20 + 0.40 * near * o + 0.14 * exp(-sq(xx / 0.8)));
  put((mark(e1, 1.0) * 0.62 + mark(e2, 1.0) * 0.62) * on * (0.6 + 0.4 * exp(-sq(xx))));
  put(mark(abs(ag), 1.2) * 0.85 * step(yf - h, v.y) * step(v.y, yf) * step(0.0, v.y));
  put(mark(ring(v, float2(rx, ry)), 1.0) * step(0.0, v.y) * step(0.0, ag) * 0.36);
  // the light in the gap, and where it falls
  sun(q, lp, 3.4 + 1.8 * o + 0.8 * u_breath, 0.75 + 0.25 * o);
  float g = (q.y - lp.y - 2.0) / 40.0;
  if (g > 0.0) {
    float wd = 7.0 + 34.0 * g;
    shed += (1.0 - smoothstep(wd * 0.4, wd * 1.3, abs(q.x))) * exp(-g * 2.4) * 0.72 * o;
    for (int k = 1; k < 6; k++) {
      float i = float(k);
      put(mark(ring(q - lp, float2(13.0 * i, 4.7 * i)), 0.9) * (0.42 - 0.07 * i) * step(ry - 4.0, q.y - c.y + 0.0) *
          o);
    }
  }
  fade_(q, 62.0, 88.0);
}
`,
  // The cleft of the rock. Wall behind wall, worn smooth, and a way in just wide enough. Exodus 33:22.
  cleft: `
void scene(float2 p) {
  float2 q = p - u_c;
  float o = 0.22 + 0.78 * u_open;
  float y = q.y;
  float env = 1.0 - smoothstep(0.62, 1.0, length(float2(q.x / 94.0, q.y / 118.0)));
  float mid = sin(y * 0.030 + 0.6) * 7.0 + sin(y * 0.071) * 2.0;
  float x = q.x - mid;
  shed += 0.95 * exp(-sq(x / (9.0 + 9.0 * o)));
  float sky = 1.0 - smoothstep(-80.0, 40.0, y);
  hot += exp(-sq(x / (3.0 + 6.0 * o))) * (0.45 + 0.55 * sky) * (0.6 + 0.4 * o);
  for (int k = 0; k < 8; k++) {
    float i = float(k), n = i / 7.0;
    float g = 1.2 + 5.6 * o + i * (4.1 + 1.0 * o) + i * i * 0.62;
    for (int s = 0; s < 2; s++) {
      float d = s == 0 ? -1.0 : 1.0;
      float ph = i * 1.27 + float(s) * 2.1;
      float wv = sin(y * 0.045 + ph) * (1.6 + 5.6 * n) + sin(y * 0.085 - ph * 1.7) * (0.5 + 0.7 * n);
      float sl = cos(y * 0.045 + ph) * 0.045 * (1.6 + 5.6 * n) + cos(y * 0.085 - ph * 1.7) * 0.085 * (0.5 + 0.7 * n);
      float u = (x * d - g - wv * 0.8) / sqrt(1.0 + sl * sl);
      if (u < -6.0) continue;
      float light = exp(-n * 2.5) * (0.55 + 0.45 * o);
      float wash = 0.55 + 0.45 * sky;
      solid(within(-u), (0.72 * light * wash + 0.025) * exp(-max(u, 0.0) / (5.0 + 7.0 * n)) + 0.02 + 0.05 * light);
      float r = runs(y / 150.0, i + float(s) * 3.0, 0.045);
      strand(abs(u), 1.1, (0.30 + 0.62 * light), r * 0.6, 1.0);
      for (int m = 1; m < 4; m++) {
        float f = float(m);
        put(mark(abs(u - f * (1.9 + 1.5 * n) - sin(y * 0.06 + f + ph) * 0.6), 0.75) * (0.30 - 0.07 * f) *
            (0.35 + light));
      }
    }
  }
  float top = smoothstep(-94.0, -66.0, y), bot = 1.0 - smoothstep(56.0, 86.0, y);
  shed *= env * top * bot;
  ln *= env * top * bot;
  hot *= top * bot;
}
`,
} as const;
