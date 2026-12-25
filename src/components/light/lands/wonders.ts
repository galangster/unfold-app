import type { WonderName } from '@/lib/day-lands';

/** Ordinary things that hold more than they could. */
export const WONDERS: Record<WonderName, string> = {
  cup: `
// A cup that runs over, and does not run dry.
float side_(float u) { return u < 0.30 ? mix(17.0, 2.6, smoothstep(0.0, 0.16, u)) : mix(2.6, 31.0, pow(clamp((u - 0.30) / 0.70, 0.0, 1.0), 0.48)); }
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0; float unit = fit(96.0);
  float table = u_horizon + 2.0; float2 q = float2(mid, table - p.y) / unit; float high = 84.0;
  float4 c = float4(0.0); float e = abs(q.x); float s = q.x < 0.0 ? -1.0 : 1.0;
  c = water(c, p, table, u_horizon + u_deep, 1.5);
  // Where it lands, rings go out over the table.
  float2 g = float2(e - 47.0, (p.y - table - 7.0) * 4.6 / unit); float r = length(g);
  if (p.y > table) { for (int k = 0; k < 4; k++) { float go = fract(u_t * 0.06 + float(k) * 0.25); c = shine(c, ink(abs(r - 6.0 - go * 70.0) * 0.55 * unit, 0.9) * (1.0 - go) * smoothstep(0.0, 0.14, go) * 0.65 * smoothstep(0.5, 0.9, u_told) * u_lit); } }
  if (e < 72.0 && q.y > -8.0 && q.y < 112.0) {
    float u = clamp(q.y / high, 0.0, 1.0); float w = side_(u); float steep = (side_(min(u + 0.01, 1.0)) - w) / (0.01 * high);
    float d = max((e - w) / sqrt(1.0 + steep * steep), max(-q.y, q.y - high));
    c = solid(c, dim(0.10 + 0.34 * exp(-sq((q.x / max(w, 1.0) + 0.25) * 2.2))), within(d * unit));
    // It was turned on a wheel: line after line around it, bowed as round things are.
    float bowed = q.y + sqrt(max(0.0, 1.0 - e * e / max(w * w, 1.0))) * w * 0.16;
    float m = bowed / 5.4; float id = floor(m + 0.5);
    float line = ink(abs(m - id) * 5.4 * unit, 0.8) * (0.20 + runs(q.x / 90.0, id, 0.05) * 0.8) * step(4.0, w);
    c = shine(c, max(line * within(d * unit), ink(abs(d) * unit, 1.1) * 0.85) * u_lit);
    // The brim, full.
    float2 b = float2(q.x, (q.y - high) * 5.2); float rim = length(b);
    c = solid(c, dim(0.62 + 0.25 * sin(rim * 0.42 - u_t * 1.0)), within((rim - 31.0) * 0.3 * unit) * smoothstep(0.0, 0.3, u_told));
    float push = max(length(float2(b.x, b.y * 5.2)) / max(rim, 0.01), 1.0);
    c = shine(c, max(ink(abs(rim - 31.0) / push * unit, 1.1), ink(abs(rim - 20.0 - 6.0 * sin(u_t * 0.4)) / push * unit, 0.8) * 0.6) * u_lit);
    // Over the brim on both sides, and down in long threads.
    float l = 0.0;
    for (int k = 0; k < 8; k++) {
      float n = float(k) / 7.0; float from = 25.5 + n * 4.0; float out_ = (e - from) / (9.0 + 11.0 * n); if (out_ < 0.0) { continue; }
      float y = high + 2.4 - n * 1.6 - high * out_ * out_ + sin(out_ * 5.0 - u_t * 0.9 + n * 5.0 + s) * 0.5 * out_; float off = abs(q.y - y); float across = abs(e - from - (9.0 + 11.0 * n) * sqrt(max(high + 2.4 - n * 1.6 - q.y, 0.0) / high)); float t = (high - q.y) / high;
      l += strand(across * off / sqrt(across * across + off * off + 0.0001) * unit, 0.9, 0.28, comet(max(t, 0.0) * 0.55 - u_t * 0.13 + fract(float(k) * 0.618 + (s > 0.0 ? 0.3 : 0.0)), 3.0) * 0.9) * smoothstep(0.0, 0.25, out_) * smoothstep(-5.0, 3.0, q.y) * (1.0 - smoothstep(high + 3.0, high + 5.0, q.y)) * smoothstep(0.0, 0.2, u_told * 1.7 - 0.45 - t);
    }
    c = shine(c, min(l, 1.0) * u_lit);
  }
  return gone(c, p);
}
`,
  steps: `
// Someone has walked here: rings on the water, one after another, coming nearer.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float top = u_horizon - 34.0 * u_tall; float low = u_horizon + u_deep;
  float4 c = water(float4(0.0), p, top, low + 14.0, 0.5);
  float down = p.y - top;
  if (down > 0.0) {
    float l = 0.0;
    for (int k = 0; k < 7; k++) {
      float n = float(k) / 6.0; float side = mod(float(k), 2.0) < 1.0 ? -1.0 : 1.0;
      float y = (low - top) * (0.07 + 0.16 * n + 0.56 * n * n); float near = 0.30 + 0.35 * n + 0.75 * n * n;
      float2 v = float2(p.x - u_size.x * 0.5 - (side * 17.0 + 34.0 * sin(n * 4.4)) * near, (down - y) * 4.4) / near; float r = length(v);
      float push = max(length(float2(v.x, v.y * 4.4)) / max(r, 0.01), 1.0);
      // Each step lights as it is taken, and the light goes out from it over the water.
      float t = fract(u_t / 14.0 - n * 0.62); float first = smoothstep(0.0, 0.14, u_told * 1.3 - n * 0.9);
      float fresh = smoothstep(0.0, 0.14, t) * exp(-t * 2.6);
      // Where the foot was: a small still place that holds the sun.
      l += within((r - 9.5) / push * near) * (0.62 + 0.38 * fresh) * first;
      for (int j = 0; j < 4; j++) {
        float go = 15.0 + (float(j) + t) * 13.0; float d = abs(r - go) / push * near;
        l += ink(d, 1.0) * smoothstep(15.0, 21.0, go) * (1.0 - smoothstep(52.0, 67.0, go)) * exp(-(go - 15.0) / 26.0) * (0.55 + 0.45 * fresh) * first;
      }
      l += exp(-r * r / 420.0) * 0.26 * (0.4 + 0.6 * fresh) * first;
    }
    c = shine(c, min(l, 1.0) * u_lit);
  }
  // Wind on the far water, and it falls quiet.
  float x = mid / u_size.x * 2.0;
  for (int k = 0; k < 3; k++) {
    float i = float(k); float y = top - 6.0 - i * 9.0 * u_tall + sin(x * (4.0 + i) + i * 2.0 + u_t * 0.3) * (2.0 + i) * u_tall;
    float steep = cos(x * (4.0 + i) + i * 2.0 + u_t * 0.3) * (2.0 + i) * (4.0 + i) * u_tall * 2.0 / u_size.x;
    c = shine(c, strand(abs(p.y - y) / sqrt(1.0 + steep * steep), 0.9, 0.10, runs(p.x / u_size.x * 0.5, i, 0.05) * 0.7) * ends(p.x / u_size.x) * 0.62 * u_sky * (1.0 - i * 0.25));
  }
  return gone(c, p);
}
`,
  net: `
// A net let down on the other side, and drawn up full.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0; float top = u_horizon - 46.0 * u_tall; float low = u_horizon + u_deep;
  float4 c = float4(0.0);
  float sea = top + sin(x * 5.0 + u_t * 0.45) * 0.8;
  c = water(c, p, sea, low, 0.7);
  float down = p.y - sea; float e = abs(x);
  if (down > 0.0) {
    // The cork line dips, and the net hangs from it in a long full curve.
    float hang = 7.0 + 5.0 * (1.0 - e * e) ; float full = (low - top) * 0.92 * sqrt(max(0.0, 1.0 - e * e * 1.06)) * smoothstep(-0.2, 0.9, u_told);
    float v = (down - 2.0) / max(full, 1.0);
    if (v < 1.05 && e < 0.96) {
      float bulge = sqrt(max(0.02, 1.0 - e * e * 1.06));
      float a = asin(clamp(x * 1.029, -1.0, 1.0)) * 5.6; float b = v * 5.2 + sin(u_t * 0.35 + x * 3.0) * 0.08;
      float2 m = float2(a + b, a - b); float2 id = floor(m + 0.5); float2 d = abs(m - id);
      float per = length(float2(5.76 / bulge * 2.0 / u_size.x, 5.2 / max(full, 8.0)));
      float2 off = d / per;
      float light_ = 0.26 + 0.30 * exp(-x * x * 5.0);
      float s = strand(off.x, 0.9, light_, runs(v * 0.5 + x * 0.2, id.x, 0.06) * 0.7) + strand(off.y, 0.9, light_, runs(v * 0.5 - x * 0.2, id.y + 1.0, 0.06) * 0.7);
      s += exp(-dot(off, off) / 2.5) * 0.7;
      // The rope along its foot.
      float hem = 0.92 * (low - top) * 1.06 * x / bulge * 2.0 / u_size.x;
      s = max(s * (1.0 - smoothstep(0.93, 1.0, v)), ink(abs(v - 1.0) * full / sqrt(1.0 + hem * hem), 1.0) * 0.6);
      c = shine(c, min(s, 1.0) * smoothstep(0.0, 0.06, v) * (1.0 - smoothstep(0.86, 0.95, e)) * smoothstep(0.10, 0.5, u_told) * u_lit);
    }
    // Fish: slips of light, going round slowly inside it.
    for (int k = 0; k < 9; k++) {
      float i = float(k); float own = fract(i * 0.618); float two = fract(i * 0.381 + 0.3); float way = own > 0.5 ? 1.0 : -1.0;
      float turn = u_t * 0.09 * way + i * 1.7; float2 at = float2(cos(turn) * mix(0.18, 0.70, two) * u_size.x * 0.5, (low - top) * (0.20 + 0.052 * i * (1.0 - two * 0.35) + 0.04 * sin(turn)));
      float2 q = float2(mid - at.x, down - at.y); float going = -sin(turn) * way; float dir = going < 0.0 ? -1.0 : 1.0; float thin = max(0.72, abs(going));
      q.x = q.x * dir / thin; q.y += sin(q.x * 0.35 - u_t * 2.2 + i) * 0.7 * (1.0 - smoothstep(-9.0, 3.0, q.x));
      if (abs(q.x) > 15.0 || abs(q.y) > 7.0) { continue; }
      float fish = max(length(q - float2(0.0, 7.0)), length(q + float2(0.0, 7.0))) - 10.6;
      float tail = max(max(q.x + 6.6, -12.0 - q.x), abs(q.y) - (-q.x - 6.6) * 0.62);
      float on = smoothstep(0.15 + own * 0.5, 0.4 + own * 0.5, u_told) * smoothstep(0.03, 0.40, abs(going));
      c = solid(c, dim(0.20), within(min(fish, tail)) * on);
      c = shine(c, (within(min(fish, tail)) * (0.42 + 0.30 * sin(u_t * 0.6 + i * 2.0)) + ink(abs(min(fish, tail)), 0.9) * 0.6) * on * u_lit);
      c = shine(c, exp(-dot(q, q * float2(0.4, 1.6)) / 40.0) * 0.20 * on * u_lit);
    }
    // Corks along the top.
    float m = (x + 1.0) * 11.0; float2 k = float2((fract(m) - 0.5) / 11.0 * u_size.x * 0.5, down - 2.0);
    float cork = length(k * float2(0.62, 1.0)) - 2.0; c = shine(c, within(cork) * 0.85 * step(abs((floor(m) + 0.5) / 11.0 - 1.0), 0.93) * u_lit);
  }
  return gone(c, p);
}
`,
  tomb: `
// The stone has been rolled away, and the light is on the inside.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0; float unit = fit(101.0);
  float foot = u_horizon + 2.0; float2 q = float2(mid, foot - p.y) / unit; float4 c = float4(0.0);
  // The hill it is cut into, in long lines that follow it over.
  float wide = 0.62; float hill = (92.0 - 4.0 * sin(x * 7.0)) * unit * exp(-pow(abs(x) / wide, 2.6));
  float y = foot - hill; float under = p.y - y;
  float hill2 = (92.0 - 4.0 * sin((x + 0.01) * 7.0)) * unit * exp(-pow(abs(x + 0.01) / wide, 2.6)); float steep = (hill - hill2) / (0.005 * u_size.x);
  float opened = smoothstep(0.05, 0.95, u_told); float2 o = q - float2(0.0, 25.0);
  float door = length(o) - 25.0; float inside = max(door, -q.y);
  if (p.y > y - 8.0 && p.y < foot + 1.0) {
    c = ground(c, p, y, steep, 1.0, 1.0);
    float d = under / sqrt(1.0 + steep * steep);
    for (int k = 2; k < 7; k++) { float i = float(k); c = shine(c, ink(abs(d - i * 9.0 * unit), 0.8) * (0.26 - i * 0.03 + runs(p.x / u_size.x * 0.6, i, 0.05) * 0.7) * smoothstep(16.0, 36.0, door) * smoothstep(0.0, 16.0, hill) * u_lit); }
  }
  // Light, line after line, out of the opening and over the ground.
  float r = length(o); float gap = 13.0; float m = (r - 25.0) / gap - u_t * 0.13; float id = floor(m + 0.5);
  float turn = atan(o.x, o.y) / 6.2831853;
  if (r > 25.0 && q.y > -3.0) { c = shine(c, strand(abs(m - id) * gap * unit, 1.0, 0.30, runs(turn, id, 0.05) * 0.9) * (1.0 - smoothstep(8.0, 34.0, r - 25.0)) * smoothstep(0.0, 6.0, r - 25.0) * opened * 0.62 * u_lit); }
  c = shine(c, exp(-max(door, 0.0) / 15.0) * 0.34 * opened * step(-3.0, q.y) * u_lit);
  float full = mix(0.03, 0.96, opened) * (0.52 + 0.48 * exp(-dot(o * float2(1.0, 0.8), o) / 260.0));
  // On a light page the lines are dark, so what shines here is paler than the paper.
  float3 day = mix(dim(full), mix(dim(0.16), float3(1.0, 0.985, 0.93), full), step(0.5, u_page.r));
  c = solid(c, day, within(inside * unit));
  c = shine(c, ink(abs(inside) * unit, 1.3) * u_lit);
  // The stone: it rolls to the side and comes to rest against the hill.
  float roll = opened * 55.0; float2 s = q - float2(roll, 27.0); float stone = length(s) - 27.0;
  float spin = roll / 27.0; float2 t = float2(s.x * cos(spin) - s.y * sin(spin), s.x * sin(spin) + s.y * cos(spin));
  float facing = exp(-(roll + s.x + 6.0) / 30.0) * opened;
  c = solid(c, dim(0.10 + 0.12 * clamp(s.y / 27.0, -0.5, 1.0) + 0.45 * facing), within(stone * unit));
  float sl = ink(abs(stone) * unit, 1.2) * 0.9;
  for (int k = 1; k < 5; k++) { float i = float(k); sl += strand(abs(stone + i * 5.4) * unit, 0.8, 0.26, runs(atan(t.y, t.x) / 6.2831853, i, 0.03) * 0.5 * (1.0 - i * 0.22)) * within(stone * unit); }
  c = shine(c, min(sl, 1.0) * u_lit);
  // The ground, and the light that lies on it in front of the door.
  float down = p.y - foot;
  if (down > -2.0) {
    float lane = 25.0 * unit + down * 1.5; float beam = (1.0 - smoothstep(-7.0, 3.0, abs(mid) - lane)) * exp(-down / 26.0) * opened;
    c = solid(c, dim(0.05 * exp(-down / 14.0) + beam * 0.52), down / u_px + 0.5);
    float l = ink(abs(down), 1.0) * (0.30 + 0.5 * exp(-x * x * 7.0)) * ends(p.x / u_size.x);
    for (int k = 1; k < 6; k++) { float i = float(k); float g = i * 5.0 + i * i * 1.0 + sin(x * (5.0 + i) + i) * 1.0; l += strand(abs(down - g), 0.9, 0.16, runs(p.x / u_size.x * 0.6, i, 0.06) * 0.7) * ends(p.x / u_size.x); }
    c = shine(c, min(l, 1.0) * u_lit);
  }
  return gone(c, p);
}
`,
  tongues: `
// A sound like wind, and then a small flame over each of them.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0; float unit = min(1.4, u_size.x / 393.0) * mix(0.5, 1.0, u_tall);
  float4 c = float4(0.0); float l = 0.0;
  // The wind: long lines from high on the left, sweeping down and along.
  for (int k = 0; k < 13; k++) {
    if (p.y > u_horizon) { break; }
    float i = float(k); float n = i / 12.0; float s = p.x / u_size.x;
    float y = u_horizon * mix(0.10, 0.74, n) + sin(s * (4.4 - n) + n * 2.2 - 0.6) * u_horizon * mix(0.20, 0.06, n) + sin(s * 9.0 + n * 6.0 - u_t * 0.22) * 4.0;
    if (abs(p.y - y) > 40.0) { continue; }
    float s2 = s + 0.004; float y2 = u_horizon * mix(0.10, 0.74, n) + sin(s2 * (4.4 - n) + n * 2.2 - 0.6) * u_horizon * mix(0.20, 0.06, n) + sin(s2 * 9.0 + n * 6.0 - u_t * 0.22) * 4.0;
    float steep = (y2 - y) / (0.004 * u_size.x); float d = abs(p.y - y) / sqrt(1.0 + steep * steep);
    if (d > 9.0) { continue; }
    l += strand(d, 0.9, 0.13, comet(s * 0.55 - u_t * mix(0.07, 0.10, fract(i * 0.618)) + i * 0.381, 3.0) * 0.95) * smoothstep(0.0, 0.3, u_told * 1.6 - s * 0.7) * ends(s * 0.92 + 0.04);
  }
  c = shine(c, min(l, 1.0) * 0.64 * u_sky);
  float2 q = float2(mid, u_horizon + 3.0 - p.y) / unit;
  for (int k = 0; k < 4; k++) { float i = float(k); float y = u_horizon - 10.0 * u_tall + i * 13.0 + x * x * (18.0 - i * 5.0) * u_tall; c = ground(c, p, y, x * 4.0 * (18.0 - i * 5.0) * u_tall / u_size.x, come(i * 0.2), i); }
  // Twelve, in two rows. The flames come from the middle outward.
  float hot = 0.0; float f = 0.0;
  for (int k = 0; k < 12; k++) {
    if (q.y > 92.0 || q.y < -36.0) { break; }
    float i = float(k); float back = mod(i, 2.0); float n = (i - 5.5) / 5.5;
    float2 at = float2(n * 146.0 + sin(i * 2.4) * 3.0, 36.0 + back * 11.0 - n * n * 17.0 + sin(i * 4.1) * 3.5); float own = fract(i * 0.618);
    float2 v = q - at;
    // The one it rests on: a head and a robe.
    float drop = max(-11.6 - v.y, 0.0); v.x += (own - 0.5) * 0.10 * drop;
    float broad = 7.4 + own * 1.4; float turn = clamp(drop / 7.0, 0.0, 1.0);
    float robe = max(abs(v.x) - broad * sqrt(turn * (2.0 - turn)) - 0.10 * drop, v.y + 11.6);
    float one = meld(length((v - float2(0.0, -8.6)) * float2(1.14, 1.0)) - 4.0, robe, 3.0);
    float shown = smoothstep(-52.0, -30.0, v.y);
    c = solid(c, dim(0.07 + 0.30 * exp(-abs(v.y + 7.0) / 9.0) * u_told), within(one * unit) * shown);
    c = shine(c, ink(abs(one) * unit, 0.8) * 0.62 * shown * u_lit); if (abs(v.x) > 34.0 || v.y < -34.0 || v.y > 46.0) { continue; }
    v.y -= 5.0;
    float on = smoothstep(0.15 + abs(n) * 0.5, 0.42 + abs(n) * 0.5, u_told);
    v.x += sin(u_t * 1.1 + i * 2.1) * 1.8 * clamp(v.y / 20.0, 0.0, 1.0) * clamp(v.y / 20.0, 0.0, 1.0);
    float high = (18.0 + own * 4.0 + sin(u_t * 0.8 + i * 1.7) * 1.6) * mix(0.3, 1.0, on);
    float u = v.y / high; float w = 3.7 * (u < 0.0 ? sqrt(max(0.0, 1.0 - u * u * 12.0)) : pow(max(0.0, 1.0 - u), 1.2) * (1.0 + 1.0 * u));
    float edge = abs(v.x) - w; float body = step(-0.2887, u) * step(u, 1.0);
    f = max(f, within(edge * unit) * body * (0.16 + 0.55 * exp(-sq(abs(v.x) / max(w, 0.5)) * 2.0) * (1.0 - u * 0.5)) * on);
    f = max(f, ink(abs(edge) * unit * 0.92, 1.0) * body * 0.95 * on);
    f = max(f, ink(abs(abs(v.x) - w * 0.5) * unit, 0.8) * body * step(1.0, w) * 0.6 * on);
    float r = length(v - float2(0.0, 7.0)); hot += exp(-r * r / 260.0) * 0.20 * on * (1.0 - smoothstep(24.0, 33.0, abs(v.x)));
  }
  c = shine(c, min(hot, 0.4) * u_lit); c = shine(c, f * u_lit);
  return gone(c, p);
}
`,
  harp: `
// A harp as tall as the sky, playing before the morning.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float foot = u_horizon + 4.0; float s = p.x / u_size.x; float4 c = float4(0.0); float l = 0.0;
  // The neck: from high on the left it dips and rises to the right.
  float neck = u_horizon * (0.17 + 0.16 * s + 0.085 * sin(s * 6.2831853 + 0.5));
  float slope = (u_horizon * (0.16 + 0.085 * 6.2831853 * cos(s * 6.2831853 + 0.5))) / u_size.x;
  for (int j = 0; j < 4; j++) { float o = float(j) * 5.5; l += strand(abs(p.y - neck + o) / sqrt(1.0 + slope * slope), j == 0 ? 1.4 : 0.8, j == 0 ? 0.55 : 0.24, runs(s * 0.6, float(j), 0.05) * 0.8) * ends(s * 0.94 + 0.03); }
  // Strings, plucked one after another. Each swings widest in its middle and slowly comes to rest.
  float gap = u_size.x / 17.0; float id = floor(mid / gap + 0.5);
  for (int k = -1; k < 2; k++) {
    float i = id + float(k); if (abs(i) > 7.5) { continue; }
    float at = i * gap; float sa = (at + u_size.x * 0.5) / u_size.x; float head = u_horizon * (0.17 + 0.16 * sa + 0.085 * sin(sa * 6.2831853 + 0.5));
    float u = (p.y - head) / (foot - head); if (u < 0.0 || u > 1.0) { continue; }
    float order = fract((i + 8.0) * 0.4375); float t = fract(u_t / 12.0 - order); float struck = smoothstep(0.0, 0.04, t); float rest = exp(-t * 5.5) * struck;
    float swing = sin(u * 3.14159265) * rest * 4.2;
    float a = sin(u_t * 9.0 + i); float d = abs(mid - at - swing * a);
    // The place it passes through is lit too, as the eye sees a string that sounds.
    float blur = within(abs(mid - at) - swing) * rest * 0.16;
    float note = exp(-sq((u - 0.5 - (t - 0.03) * 2.2) * 6.0)) + exp(-sq((u - 0.5 + (t - 0.03) * 2.2) * 6.0));
    l += (ink(d, mix(1.3, 0.8, sa)) * (0.26 + rest * 0.65 + note * 0.35 * struck * exp(-t * 4.0)) + blur + exp(-d * d / 12.0) * rest * 0.22) * smoothstep(0.0, 0.25, u_told * 1.5 - abs(sa - 0.5) * 1.2);
    // Its peg.
    float2 v = float2(mid - at, p.y - head + 8.0); l += within(length(v) - 1.8) * 0.7;
  }
  c = shine(c, min(l, 1.0) * mix(0.64 * u_sky, u_lit * 0.9, smoothstep(u_horizon - 60.0, u_horizon, p.y)) );
  // The sound goes out over the ground in slow rings.
  float down = p.y - foot;
  if (down > -2.0) {
    c = solid(c, dim(exp(-max(down, 0.0) / 12.0) * 0.22 * exp(-mid * mid / 14000.0)), down / u_px + 0.5);
    float r = length(float2(mid, down * 4.4)); float m = r / 30.0 - u_t * 0.18; float k = floor(m + 0.5);
    float w = strand(abs(m - k) * 30.0 * mix(0.9, 0.34, clamp(down * 4.4 / max(r, 1.0), 0.0, 1.0)), 0.9, 0.20, runs(atan(down * 4.4, mid) / 3.14159265, k, 0.05) * 0.7) * exp(-r / (u_size.x * 0.42));
    c = shine(c, (w * step(0.0, down) + ink(abs(down), 1.4) * (0.4 + 0.5 * exp(-mid * mid / 9000.0)) * ends(s)) * u_lit);
  }
  return gone(c, p);
}
`,
  snow: `
// Snow that comes down from heaven, and does not go back empty.
half4 main(float2 p) {
  float x = (p.x / u_size.x - 0.5) * 2.0; float4 c = float4(0.0); float l = 0.0;
  for (int k = 0; k < 3; k++) {
    if (p.y > u_horizon + 24.0) { break; }
    float i = float(k); float cell = (38.0 + i * 17.0) * max(1.0, u_size.x / 600.0); float2 q = p + float2(sin(u_t * 0.16 + p.y * 0.008 + i * 2.0) * 9.0, -u_t * (7.0 + i * 4.0));
    float2 id = floor(q / cell); float2 rnd = fract(sin(float2(dot(id, float2(127.1, 311.7)), dot(id, float2(269.5, 183.3))) + i) * 43758.5453);
    float2 v = q - (id + 0.22 + 0.56 * rnd) * cell; float r = length(v); float size = mix(1.6, 5.6, i / 2.0) * mix(0.6, 1.0, rnd.y);
    float on = smoothstep(0.0, 0.4, u_told * 1.4 - rnd.x) * (0.5 + 0.5 * rnd.y);
    if (k == 0) { l += (within(r - size * 0.6) * 0.6 + exp(-r * r / 6.0) * 0.2) * on; continue; }
    if (r > size + 2.0) { continue; }
    // Six arms, each with its two small ones: no two turned the same.
    float a = atan(v.y, v.x) + rnd.x * 6.0 + u_t * 0.09 * (rnd.y - 0.5); float part = 1.04719755; a = abs(mod(a + part * 0.5, part) - part * 0.5);
    float2 b = r * float2(cos(a), sin(a));
    float arm = ink(abs(b.y), 0.8) * step(b.x, size); float twig = ink(abs(dot(b - float2(size * 0.52, 0.0), float2(-0.8660254, 0.5))), 0.7) * step(size * 0.52, b.x) * step(b.x, size * 0.84);
    l += (max(arm, twig) * 0.85 + exp(-r * r / (size * 3.0)) * 0.14) * on;
  }
  float land = clamp((u_horizon - 20.0 * u_tall - p.y) / 60.0, 0.0, 1.0);
  c = shine(c, min(l, 1.0) * 0.64 * u_sky * (0.3 + 0.7 * land));
  // Deep drifts, and firs that stand in them.
  for (int k = 0; k < 4; k++) {
    float i = float(k); float n = i / 3.0; float a = x * (1.7 + n * 0.8) + i * 2.3;
    float y = u_horizon + mix(-34.0 * u_tall, u_deep * 0.55, n) + sin(a) * mix(15.0, 6.0, n) * u_tall;
    float unit = min(1.4, u_size.x / 393.0) * mix(0.45, 1.0, u_tall) * mix(0.62, 1.0, n);
    if (k < 3 && p.y > u_horizon - 100.0) {
      float gap = 46.0 * unit; float at = floor(p.x / gap + 0.5);
      for (int j = -1; j < 2; j++) {
        float t = at + float(j); float own = fract(sin(t * 12.9898 + i * 3.0) * 43758.5453); float tx = (t + (own - 0.5) * 0.5) * gap; float xx = (tx / u_size.x - 0.5) * 2.0;
        if (abs(xx) < 0.34 + 0.12 * own || own < 0.25) { continue; }
        float ty = u_horizon + mix(-34.0 * u_tall, u_deep * 0.55, n) + sin(xx * (1.7 + n * 0.8) + i * 2.3) * mix(15.0, 6.0, n) * u_tall + 3.0;
        float2 q = float2(abs(p.x - tx), ty - p.y) / unit; float high = 30.0 + own * 18.0; float u = q.y / high; if (u < 0.0 || u > 1.05) { continue; }
        float tier = fract(u * 4.0); float w = (1.0 - u) * 13.0 * (0.66 + 0.46 * (1.0 - tier));
        float d = q.x - w; float lit = come(n * 0.6 + 0.1);
        c = solid(c, dim((0.05 + 0.16 * u) * lit), within(d * unit * 0.9));
        c = shine(c, max(ink(abs(d) * unit * 0.88, 0.9) * 0.62, ink(tier * high / 4.0 * unit, 1.2) * step(q.x, (1.0 - u) * 14.6) * 0.45) * lit * u_lit);
      }
    }
    c = ground(c, p, y, cos(a) * (1.7 + n * 0.8) * mix(15.0, 6.0, n) * u_tall * 2.0 / u_size.x, come(n * 0.6) * 1.2, i);
  }
  return gone(c, p);
}
`,
};
