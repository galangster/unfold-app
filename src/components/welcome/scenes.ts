import { FIELD_KIT, lineEffect } from '@/components/light/light-lines';
import type { Welcome } from '@/lib/welcome-back';
import { COLUMNS, STARS } from './welcome-touch';

/**
 * The four welcomes, for the graphics chip. `WelcomeScene` tells them where
 * Today's horizon and stars are, so each ends on the page it lies over. Every
 * scene adds up three things: soft light, lines, and the white heart of a flame.
 */
const NIGHT_KIT = `${FIELD_KIT}
uniform float3 u_hot;       // the heart of a light
uniform float u_told;       // the light coming into the scene
uniform float u_k;          // how far the reader has brought it
uniform float u_met;        // it has come all the way
uniform float u_home;       // the scene giving way to Today
uniform float u_gone;       // how long it was: 0 to 1
uniform float u_cx;         // the middle of Today's sky
uniform float2 u_fall;      // half its width, and how far its horizon falls to the sides
uniform float u_hz;
uniform float u_words;      // where the greeting ends
uniform float2 u_pole;
uniform float u_turn;
uniform float u_trail;
uniform float u_unit;
uniform float3 u_stars[${STARS}]; // x, y, how bright
float hash(float2 p) { return fract(52.9829189 * fract(dot(p, float2(0.06711056, 0.00583715)))); }
float hzAt(float x) {
  float d = abs(x - u_cx) / u_fall.x;
  return u_hz + u_fall.y * (d < 1.0 ? d * d : 2.0 * d - 1.0);
}
// The far stars. Each knows how far the night has carried it and how long a line it has drawn.
float night(float2 p) {
  float2 q = p - u_pole; float gap = 3.2; float ring = floor(length(q) / gap);
  if (ring < 2.0) { return 0.0; }
  float n = ring * gap < 70.0 ? 1.0 : (ring * gap < 190.0 ? 2.0 : 3.0);
  float h = hash(float2(ring, 1.3)); float h2 = hash(float2(ring, 7.7)); float rr = (ring + 0.34 + 0.32 * h) * gap;
  float a = (atan(q.y, q.x) - u_turn) / 6.28318 + h2; float cell = mod(floor(a * n), n); float f = fract(a * n);
  float k = hash(float2(ring * 1.7 + 3.0, cell * 5.1 + 2.0)); if (k < 0.16) { return 0.0; }
  float seg = 6.28318 * rr / n; float off = length(q) - rr;
  float ahead = (f - 1.0 + hash(float2(ring, cell + 31.0)) * 0.18) * seg;
  float len = min(u_trail * (0.72 + 0.4 * k), 1.62) * rr;
  float d = length(float2(max(ahead, 0.0) + max(-ahead - len, 0.0), off));
  float along = len < 1.0 ? 1.0 : clamp(1.0 + ahead / len, 0.0, 1.0);
  float big = k > 0.9 ? 1.7 : (k > 0.7 ? 1.25 : 0.9); float drawn = smoothstep(0.0, 0.12, u_trail); float own = fract(k * 7.3);
  float dim = mix(0.30 + 0.65 * own, 0.22 + 0.70 * own, drawn) * mix(step(0.42, k), 1.0, drawn) * mix(1.0, along * sqrt(along), drawn);
  float head = exp(-(ahead * ahead + off * off) / 3.0) * drawn * 0.55;
  return ink(d, mix(big, 1.05, drawn)) * dim * mix(0.8 + 0.2 * sin(u_t * 0.7 + k * 40.0), 1.0, drawn) + head * dim;
}
// It is quiet behind the words, and all there once they are gone.
float hush(float y) { return mix(smoothstep(u_words - 100.0, u_words, y) * 0.86 + 0.14, 1.0, u_home); }
// One light: soft light, line, heart. On paper its middle is a gold point, since white would not be seen.
float3 spark(float2 p, float2 at, float size, float lit) {
  float r = length(p - at); float dot_ = clamp((size - r) / u_px + 0.5, 0.0, 1.0) * lit;
  return float3(exp(-r * r / (size * size * 16.0)) * 0.42 * lit, dot_ * u_paper, dot_ * (1.0 - u_paper));
}
// The stars of the days that were read, in their places.
float3 kept(float2 p) {
  float3 all = float3(0.0);
  for (int i = 0; i < ${STARS}; i++) { if (u_stars[i].z > 0.003) { all += spark(p, u_stars[i].xy, 2.4 * u_unit, min(u_stars[i].z, 1.2)); } }
  return all;
}
half4 done(float2 p, float3 v) {
  v *= u_told;
  // Where lights meet they grow together instead of running into one flat patch.
  if (v.x > 0.5) { v.x = 0.5 + 0.5 * (1.0 - exp(-(v.x - 0.5) * 2.0)); }
  float3 col = mix(u_page, u_light, clamp(v.x * mix(1.0, 1.3, u_paper), 0.0, 1.0));
  col = mix(col, u_line, clamp(v.y, 0.0, 1.0));
  col = mix(col, u_hot, clamp(v.z, 0.0, 1.0));
  return half4(half3(col + grain(p)), 1.0);
}
`;

const SKY = `
uniform float4 u_turned[${STARS}]; // each star while the sky is turned: x, y, how far from the pole, and its angle
// The lines the reader's own stars drew while they were away. m is this place, or what the water shows there.
float3 homing(float2 m, float over) {
  float3 all = float3(0.0); float2 q = m - u_pole; float r = length(q); float a = atan(q.y, q.x);
  for (int i = 0; i < ${STARS}; i++) {
    if (u_stars[i].z < 0.003) { continue; }
    float2 at = u_turned[i].xy; float rr = u_turned[i].z;
    float seen = clamp((hzAt(at.x) - at.y) / 60.0, 0.0, 1.0) * mix(0.4, 1.0, smoothstep(u_words - 100.0, u_words, at.y)) * u_stars[i].z;
    all += spark(m, at, 2.5 * u_unit, seen);
    float back = mod(u_turned[i].w - a, 6.28318);
    if (u_trail > 0.01 && back < u_trail) {
      float f = 1.0 - back / u_trail;
      all.y += ink(abs(r - rr), mix(1.1, 2.1, f)) * f * sqrt(f) * 0.95;
      all.z += ink(abs(r - rr), 1.6) * f * f * f * 0.5 * (1.0 - u_paper);
    }
  }
  return all * clamp(over / 60.0, 0.0, 1.0);
}
half4 main(float2 p) {
  float top = hzAt(p.x); float up = top - p.y; float sky = clamp(up + 0.5, 0.0, 1.0); float deep = max(-up, 0.0); float wet = step(up, 0.0);
  float2 m = p;
  if (up < 0.0) { m.x += sin(deep * 0.045 - u_t * 0.55 + p.x * 0.008) * (0.4 + deep * 0.011); m.y = top - deep * 1.04; }
  float x = (p.x - u_cx) / u_fall.x; float side = max(1.0 - x * x * 0.5, 0.0);
  float low = mix(smoothstep(0.0, 110.0, up), smoothstep(0.0, 60.0, deep) * 0.42 * (1.0 - smoothstep(150.0, 400.0, deep) * 0.75) * (0.86 + 0.14 * sin(deep * 0.16 - u_t * 0.5)), wet);
  float s = night(m); float quiet = hush(p.y); float ends_ = 1.0 - u_home;
  float3 v = float3(0.0, s * low * quiet * mix(1.75, 0.72, u_home), max(s - 0.62, 0.0) * low * quiet * 0.9 * ends_ * (1.0 - u_paper));
  v.x += (exp(-max(up, 0.0) / 60.0) * (0.05 + 0.10 * u_met) + exp(-max(up, 0.0) / 190.0) * 0.07) * side * sky;
  v.y += ink(abs(up), 1.0) * (0.20 + 0.2 * u_met) * side;
  float r = length(p - u_pole); v.x += exp(-r * r / 26000.0) * 0.055 * sky * smoothstep(0.0, 0.4, u_trail);
  v.x += exp(-deep / 70.0) * 0.07 * wet * side * ends_;
  v += homing(m, wet > 0.5 ? deep * 1.04 : up) * mix(1.0, 0.27 * ends_, wet);
  return done(p, v);
}`;

const ROAD = `
uniform float2 u_way;       // how near the light is, and the reader: 0 at the foot of the page, 1 at the horizon
uniform float4 u_runner;    // the light: x, y, size, brightness
uniform float4 u_me;
float far() { return u_size.y - u_hz; }
float wayX(float z) { return u_cx + sin(z * z * 1.6 + z * 5.6 + 0.2) * mix(96.0, 3.0, pow(clamp(z, 0.0, 1.0), 0.7)) * u_unit; }
float ridge(float x, float i) {
  float d = i / 4.0; float roll = sin(x * (2.1 + d * 0.9) + i * 1.7 + 0.6) * 0.5 + sin(x * (4.6 - d) - i * 0.9) * 0.24;
  return u_hz + 6.0 - ((0.34 + 0.36 * roll + min(x * x, 2.0) * 0.60) * mix(104.0, 30.0, d) + mix(12.0, 0.0, d)) * u_unit;
}
float edge(float d, float s) { return clamp(0.5 - d * s / u_px, 0.0, 1.0); }
// The house: small, whole and lit, with its door standing open.
float3 house(float3 v, float2 p, float a) {
  float s = mix(1.25, 0.74, u_gone) * u_unit; float2 h = float2(p.x - u_cx - 9.0 * s, u_hz + 5.0 - p.y) / s;
  float2 lamp = h - float2(-7.0, 9.0); float3 lit = float3(exp(-dot(lamp, lamp) / 420.0) * (0.42 + 0.07 * sin(u_t * 1.3)), 0.0, 0.0);
  if (h.x > -30.0 && h.x < 40.0 && h.y > -1.0 && h.y < 50.0) {
    float eave = 46.0 - abs(h.x + 7.0) * 0.941;
    float front = edge(max(max(-24.0 - h.x, h.x - 10.0), max(h.y - eave, -h.y)), s);
    float flank = edge(max(max(10.0 - h.x, h.x - 34.0), max(h.y - 30.0, -h.y)), s);
    float down = 46.0 - h.y; float roof = edge(max(max(-7.0 + down * 1.0625 - h.x, h.x - 20.0 - down), max(h.y - 46.0, 30.0 - h.y)), s);
    float body = max(max(front, flank), roof);
    v = mix(v, float3(roof > 0.5 ? 0.07 : front > 0.5 ? mix(0.34, 0.18, h.y / 46.0) : mix(0.15, 0.07, (h.x - 10.0) / 24.0), 0.0, 0.0), body * a);
    float slope = 0.728; float lines = 0.0;
    lines += ink(abs(h.y - eave) * slope * s, 0.9) * step(-26.0, h.x) * step(h.x, 10.5) * 0.75;
    lines += ink(abs(h.x - 20.0 - down) * 0.707 * s, 0.9) * step(30.0, h.y) * step(h.y, 46.5) * 0.75;
    lines += (ink(abs(h.y - 46.5) * s, 0.9) * step(-7.0, h.x) * step(h.x, 20.0) + ink(abs(h.y - 30.0) * s, 0.9) * step(10.0, h.x) * step(h.x, 36.0)) * 0.75;
    lines += (ink(abs(h.x + 24.0) * s, 0.9) + ink(abs(h.x - 10.0) * s, 0.9) + ink(abs(h.x - 34.0) * s, 0.9)) * step(0.0, h.y) * step(h.y, 30.0) * 0.34;
    v.y = max(v.y, lines * a);
    float2 d = h - float2(-7.0, 14.0); float door = edge(max(d.y < 0.0 ? abs(d.x) - 6.0 : length(d) - 6.0, -h.y), s);
    float2 w = abs(float2(abs(h.x - 23.0) - 4.0, h.y - 15.5)) - float2(2.0, 3.5); float panes = edge(max(w.x, w.y), s);
    float open = max(door, panes * 0.8) * a;
    v = mix(v, float3(0.95, 0.0, mix(1.0, 0.75, clamp(h.y / 20.0, 0.0, 1.0)) * (door > 0.0 ? 1.0 : 0.4)), open);
  }
  return v + lit * a;
}
half4 main(float2 p) {
  float x = (p.x - u_cx) / u_size.x * 2.0; float keep = 1.0 - u_home; float2 door = float2(u_cx, u_hz - 6.0);
  float r = length(p - door) / u_unit; float warm = 0.55 + 0.45 * u_k;
  float3 v = float3((exp(-r * r / 9000.0) * 0.26 + exp(-r / 120.0) * 0.13) * warm * keep, 0.0, 0.0);
  v.y = night(p) * smoothstep(-10.0, 150.0, u_hz - p.y) * hush(p.y) * mix(1.25, 0.72, u_home);
  if (p.y < u_hz + 10.0) {
    for (int k = 0; k < 5; k++) {
      float i = float(k); float n0 = i / 4.0; float f = ridge(x, i);
      float sl = (ridge(x + 0.03, i) - ridge(x - 0.03, i)) / (0.03 * u_size.x); float under = (p.y - f) / sqrt(1.0 + sl * sl);
      if (under < -8.0) { continue; }
      float body = clamp(under / u_px + 0.5, 0.0, 1.0) * keep; float2 to = (p - door) / u_unit * float2(1.0, 0.8);
      float lit = exp(-dot(to, to) / mix(9000.0, 26000.0, u_k)); float turned = 1.0 + clamp(-sl * (door.x - p.x) / u_size.x * 3.0, -0.5, 0.8);
      v.x = mix(v.x, exp(-max(under, 0.0) / mix(22.0, 34.0, n0)) * mix(0.30, 0.14, n0) * (0.12 + lit) * turned, body); v.y *= 1.0 - body;
      float s = p.x / u_size.x * 0.6 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * mix(0.03, 0.05, n0) + i * 0.37; float go = comet(s, 5.0);
      v.y += (ink(abs(under), mix(0.8, 1.2, n0)) * (mix(0.30, 0.42, n0) * (0.34 + lit) * turned + go * 0.5) + exp(-under * under / 14.0) * go * 0.10) * keep;
      for (int j = 1; j < 4; j++) {
        float jj = float(j); float o = jj * mix(6.0, 9.0, n0) + jj * jj * 0.9;
        v.y += ink(abs(under - o), 0.7) * (0.13 * (0.3 + lit) * turned + comet(s - jj * 0.045, 7.0) * 0.2) * (1.0 - jj * 0.2) * keep;
      }
    }
    v = house(v, p, 1.0 - smoothstep(0.0, 0.6, u_home));
  }
  float g = smoothstep(u_hz - 1.0, u_hz + 7.0, p.y);
  if (g > 0.0) {
    float z = clamp((u_size.y - p.y) / far(), 0.0, 1.0); float dep = 1.0 - z; float persp = pow(dep, 1.25); float w = mix(2.6, 64.0, persp) * u_unit; float u = (p.x - wayX(z)) / w;
    float curve = (wayX(z + 0.004) - wayX(z - 0.004)) / (0.008 * far()); float lean = sqrt(1.0 + curve * curve);
    float m = max(abs(u), 0.5); float line = floor(m + 0.5); float d = abs(m - line) * w / lean; if (abs(u) < 0.5) { d = abs(abs(u) - 0.5) * w / lean; }
    float fades = exp(-(m - 0.5) * 0.23); float run = comet(z * 0.8 + u_t * 0.05 + line * 0.37 + (u < 0.0 ? 0.21 : 0.0), 5.0); float open = smoothstep(0.0, 0.07, dep);
    float path = 1.0 - smoothstep(0.5, 0.62, abs(u)); float lit = u_runner.w;
    float2 l = float2(wayX(u_way.x), u_size.y - u_way.x * far()); float2 q = (p - l) / float2(1.0, 0.55); float scale = mix(150.0, 34.0, u_way.x) * u_unit; float by = exp(-dot(q, q) / (scale * scale)) * lit;
    float2 own = float2(wayX(u_way.y), u_size.y - u_way.y * far()); float2 q2 = (p - own) / float2(1.0, 0.55) / u_unit; float mine = exp(-dot(q2, q2) / 7000.0);
    float been = smoothstep(u_way.x - 0.03, u_way.x + 0.03, z) * lit;
    float land = ink(d, mix(0.7, 1.1, dep)) * (0.10 + run * 0.34 + by * 0.75 + mine * 0.30) * fades * open;
    land += ink(abs(abs(u) - 0.5) * w / lean, mix(0.9, 1.6, dep)) * (0.26 + run * 0.45 + been * 0.55 + by * 0.6 + mine * 0.4) * open;
    float edge_ = abs(u) - 0.5;
    float light = path * (0.03 + been * 0.17 + by * 0.30 + mine * 0.10) * open + by * 0.17 + mine * 0.06 + exp(-edge_ * edge_ * 5.0) * 0.05 * been * open;
    land += path * been * comet(z * 1.7 + u_t * 0.16, 3.0) * ink(abs(abs(fract(u * 3.0 + 0.5) - 0.5) / 3.0) * w, 0.8) * 0.5;
    float low = 1.0 - smoothstep(u_size.y * 0.90, u_size.y, p.y) * 0.65; float3 ground = float3(light, land, 0.0) * low * keep;
    v = mix(v, ground, g * keep);
  }
  float2 b = (p - float2(wayX(u_way.x), u_size.y - u_way.x * far())) / u_unit; v.x += exp(-dot(b, b) / 60000.0) * 0.26 * u_met * keep;
  v += kept(p) + spark(p, u_me.xy, max(u_me.z, 0.1), u_me.w) + spark(p, u_runner.xy, max(u_runner.z, 0.1), u_runner.w);
  float2 e = p - u_runner.xy; float halo = mix(26.0, 96.0, 1.0 - u_way.x) * u_unit; v.x += exp(-dot(e, e) * 4.0 / (halo * halo)) * 0.5 * u_runner.w * (1.0 - u_home * 0.6);
  return done(p, v);
}`;

const WICK = `
uniform float u_breath;
float cent(float u, float h) { return (sin(u * 2.6 - u_t * 1.5) * 0.055 + sin(u * 5.1 - u_t * 2.5 + 1.0) * 0.022) * h * u * u * 1.2; }
float wide(float u0, float h) { float u = clamp(u0, 0.0, 1.0); return h * 0.50 * pow(u, 0.62) * pow(1.0 - u, 1.18) * (1.0 + 0.25 * u); }
float bowlAt(float x, float ww, float hh) { float ex = clamp(x / ww, -1.0, 1.0); return hh * pow(max(1.0 - ex * ex, 0.0), 0.62); }
half4 main(float2 p) {
  float K = u_k; float low_ = (u_gone - 0.2) / 0.8; float2 W = float2(u_cx, u_hz - 34.0 * u_unit);
  float2 q = (p - W) / u_unit; float h = mix(5.0, min(214.0, (W.y - u_words) / u_unit + 8.0), smoothstep(0.12, 1.0, K)) * (1.0 + 0.028 * sin(u_t * 3.1) + 0.018 * sin(u_t * 5.3 + 1.0));
  float r = length(q - float2(0.0, -h * 0.34)); float R = mix(50.0, 150.0, K);
  float3 v = float3(exp(-r * r / (R * R)) * mix(mix(0.21, 0.07, low_), 0.40, K) + exp(-r / (R * 1.5)) * mix(mix(0.10, 0.03, low_), 0.22, K), 0.0, 0.0);
  float stars = night(p) * 0.72 * smoothstep(0.0, 140.0, hzAt(p.x) - p.y); v.y = stars * hush(p.y) * (1.0 - 0.55 * K);
  float up = -q.y; float lit = smoothstep(0.08, 0.24, K);
  if (up > -6.0 && up < h * 1.12 && lit > 0.0) {
    // Softest at the edge, brightest low in the middle, darker just over the wick.
    float U = clamp(up / h, 0.0, 1.0); float X = q.x - cent(U, h); float w0 = wide(U, h) + 0.001; float e0 = clamp(1.0 - X * X / (w0 * w0), 0.0, 1.0);
    float body = smoothstep(0.0, 0.95, e0) * step(0.0, up) * (1.0 - smoothstep(0.55, 0.98, U)); float high = (U - 0.30) / 0.24;
    v.x += body * mix(0.60, 0.34, U) * lit * smoothstep(-0.02, 0.16, U); v.z += e0 * e0 * exp(-high * high) * 0.62 * lit * smoothstep(0.10, 0.6, K);
    // It is made of strands: each is a smaller flame inside the last.
    for (int j = 0; j < 4; j++) {
      float jj = float(j); float s = jj * 0.17; float hj = h * (1.0 - s * 0.82); float u = up / hj; if (u <= 0.0 || u >= 1.0) { continue; }
      float x = q.x - cent(u * hj / h, h); float w = wide(u, hj) * (1.0 - s * 0.25); float sl = (wide(u + 0.012, hj) - wide(max(u - 0.012, 0.0005), hj)) / (0.024 * hj);
      float d = abs(abs(x) - w) / sqrt(1.0 + sl * sl) * u_unit; float run = comet(-u * 0.6 + u_t * (0.17 + 0.03 * jj) + jj * 0.29 + (x < 0.0 ? 0.0 : 0.5), 3.0);
      v.y += (ink(d, 1.0) * (j == 0 ? 0.42 : 0.12) + ink(d, 1.2) * run * (0.75 - 0.12 * jj) + exp(-d * d / 18.0) * run * 0.22) * smoothstep(0.0, 0.12, u) * (1.0 - 0.75 * smoothstep(0.62, 1.0, u)) * lit;
    }
  }
  // The coal in the wick. It is never out.
  float e = length(q - float2(0.0, -1.0)); float live = (0.62 + 0.18 * sin(u_t * 1.7) + 0.5 * u_breath) * mix(mix(1.55, 0.72, low_), 1.0, smoothstep(0.05, 0.3, K));
  float coal = (exp(-e * e / 7.0) * 1.15 + exp(-e * e / 60.0) * 0.24) * live; v.x += exp(-e * e / mix(2600.0, 700.0, low_)) * 0.34 * live;
  // What it breathes out before it burns.
  float smoke = 1.0 - smoothstep(0.10, 0.42, K);
  if (smoke > 0.0 && up > 6.0) {
    for (int j = 0; j < 4; j++) {
      float jj = float(j); float f = clamp(up / mix(170.0, 350.0, low_), 0.0, 1.0);
      float x = q.x - (sin(up * 0.018 - u_t * 0.55 + jj * 0.55) * 26.0 + sin(up * 0.041 - u_t * 0.8 + jj * 0.9) * 9.0) * pow(f, 0.75) * (1.0 + jj * mix(0.34, 0.07, low_));
      float d = abs(x) * 0.9 * u_unit; float run = comet(-up / 360.0 + u_t * 0.13 + jj * 0.27, 3.0);
      v.y += (ink(d, 0.9) * (0.20 + run * 0.7) + exp(-d * d / 20.0) * run * 0.12) * pow(1.0 - f, 1.4) * smoothstep(6.0, 34.0, up) * smoke * (j == 0 ? 1.0 : mix(1.15, 0.35, low_));
    }
  }
  // The bowl of the lamp, in the same strands.
  float2 b = q - float2(0.0, 17.0); float bw = 92.0; float bowl = 0.0;
  if (b.y > -12.0 && b.y < 58.0 && abs(b.x) < bw + 3.0) {
    for (int j = 0; j < 6; j++) {
      float jj = float(j); float hh = 52.0 - jj * 8.5; float ww = bw - jj * 1.5; float y = bowlAt(b.x, ww, hh); float sl = bowlAt(b.x + 1.0, ww, hh) - y;
      float d = abs(b.y - y) / sqrt(1.0 + sl * sl) * u_unit; float run = comet(b.x / bw * 0.32 * (mod(jj, 2.0) < 1.0 ? 1.0 : -1.0) + u_t * 0.05 + jj * 0.31, 4.0);
      bowl += ink(d, j == 0 ? 1.3 : 0.8) * (j == 0 ? 0.55 : 0.22) * (1.0 + run * 1.4) * step(0.0, b.y) * step(abs(b.x), ww);
    }
    float shine = mix(0.35, 1.05, K); float face = step(0.0, b.y) * step(b.y, bowlAt(b.x, bw, 52.0)); float x1 = clamp(abs(b.x) / bw, 0.0, 1.0);
    v.x = mix(v.x, v.x * 0.25 + exp(-max(b.y, 0.0) / 20.0) * 0.13 * shine * (1.0 - x1 * 0.6), face); v.y = mix(v.y, 0.0, face * 0.9) + bowl * shine;
    float el = length(b / float2(bw, 8.0)); v.y += ink(abs(el - 1.0) * 8.0 * mix(1.0, 3.2, smoothstep(0.72, 1.0, x1)) * u_unit, 1.1) * 0.62 * shine;
    v.x = mix(v.x, 0.07 + 0.34 * K * exp(-b.x * b.x / 1500.0), (1.0 - smoothstep(0.9, 1.0, el)) * 0.85);
  }
  v.y += ink(abs(q.x + sin(q.y * 0.2) * 0.8) * u_unit, 2.6) * step(0.0, q.y) * step(q.y, 16.0) * 0.55 * (0.4 + 0.6 * K);
  v += float3(0.0, coal * u_paper, coal * (1.0 - u_paper));
  // The light goes down into the horizon, and the stars are left.
  float keep = 1.0 - smoothstep(0.0, 0.62, u_home); v *= keep; v.y += stars * 0.5 * (1.0 - keep);
  return done(p, v + kept(p));
}`;

/** The rows of grass in the picture the field is drawn from, in points: how tall the highest blade is, and where its row starts. */
export const GRASS = { width: 512, height: 1190, tall: [460, 300, 190, 110], from: [0, 516, 852, 1066] } as const;

const FIELD = `
uniform shader u_grass;     // red: a blade is here. green and blue: its right and its left edge, and both at once is seed
uniform float u_grown[${COLUMNS}];
uniform float u_push;
uniform float2 u_hand;
half4 main(float2 p) {
  float keep = 1.0 - u_home; float2 q = (p - float2(u_cx, u_hz + (mix(70.0, 26.0, u_k) - 24.0 * u_met) * u_unit)) / u_unit; float r = length(q);
  float3 v = float3((exp(-r * r / mix(16000.0, 52000.0, u_k)) * 0.40 + exp(-r / 200.0) * 0.26) * mix(0.22, 1.0, u_k), 0.0, 0.0);
  float m = r / 42.0 - u_t * 0.08; float id = floor(m + 0.5); float d = abs(m - id) * 42.0; float run = comet(atan(q.x, -q.y) / 6.28318 * (mod(id, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.04 + id * 0.381, 4.0);
  v.y = (ink(d, 1.0) * (0.12 + run * 0.9) + exp(-d * d / 12.0) * run * 0.18) * smoothstep(30.0, 80.0, r) * exp(-r / 190.0) * u_k * keep;
  v.x *= (1.0 - smoothstep(u_hz + 40.0, u_size.y * 0.93, p.y) * 0.92) * keep;
  v.y += night(p) * smoothstep(0.0, 150.0, u_hz - p.y) * hush(p.y) * mix(1.2 - 0.6 * u_k, 0.72, u_home);
  float stands = 1.0 - smoothstep(0.0, 0.8, u_home);
  if (p.y > u_hz - 420.0 * u_unit && stands > 0.0) {
    float at = p.x / u_size.x * ${(COLUMNS - 1).toFixed(1)}; float sum = 0.0; float all = 0.0001;
    for (int i = 0; i < ${COLUMNS}; i++) { float o = at - float(i); float w = exp(-o * o / 0.7); sum += u_grown[i] * w; all += w; }
    float g = sum / all; float eased = g * g * (3.0 - 2.0 * g); float tall = mix(0.56, 1.0, u_gone);
    float near = exp(-(p.x - u_hand.x) * (p.x - u_hand.x) / (34000.0 * u_unit * u_unit)) * u_push; float u = p.x / u_size.x;
    float3 grass = float3(0.0); float clear_ = 1.0;
    // From the nearest row back, until nothing behind can be seen.
    for (int k = 0; k < 10; k++) {
      if (clear_ < 0.02) { break; }
      float l = float(9 - k); float n = pow(l / 9.0, 1.1); float base = mix(u_hz + 58.0 * u_unit, u_size.y + 34.0, pow(n, 1.15)); float top = (mix(66.0, 430.0, pow(n, 1.25)) * tall + 18.0) * u_unit;
      float h = (base - p.y) / top / mix(0.52, 1.0, eased); if (h < 0.0 || h > 1.1) { continue; }
      float wind = sin(u_t * 0.8 + u * 3.4 + n * 2.0) * 0.10 + sin(u_t * 1.45 + u * 7.0 + l) * 0.03;
      float tile = top > 252.0 ? 0.0 : top > 150.0 ? 1.0 : top > 98.0 ? 2.0 : 3.0;
      float2 row = tile < 0.5 ? float2(${GRASS.tall[0]}.0, ${GRASS.from[0]}.0) : tile < 1.5 ? float2(${GRASS.tall[1]}.0, ${GRASS.from[1]}.0) : tile < 2.5 ? float2(${GRASS.tall[2]}.0, ${GRASS.from[2]}.0) : float2(${GRASS.tall[3]}.0, ${GRASS.from[3]}.0);
      float across = p.x - u_cx - (wind * 0.9 + near * 0.11) * h * h * top;
      float3 c = float3(u_grass.eval(float2(across * row.x / top + l * 137.0, row.y + (1.1 - h) * row.x)).rgb);
      // Each row is lost in the dark toward its foot, so none ends in a straight line.
      c *= smoothstep(0.0, 0.42, h);
      // The side that is turned to the light.
      float lit = mix(c.g, c.b, smoothstep(-0.1, 0.1, (p.x - u_cx) / u_size.x)); float seed = min(c.g, c.b);
      float sun = (p.x - u_cx) / u_size.x; sun = exp(-sun * sun / 0.16);
      float body = mix(0.02, mix(0.34, 0.05, n) * mix(0.5, 1.0, g) * mix(0.5, 1.0, sun), smoothstep(0.0, 0.62, h));
      float edge = lit * mix(0.80, 1.0, g) * mix(0.34, 1.0, sun) * mix(0.50, 0.66, n) * smoothstep(0.08, 0.6, h);
      grass += clear_ * float3(c.r * body + seed * g * 0.30, edge, (edge * g * sun * 0.35 + seed * g * mix(0.55, 0.9, sun)) * (1.0 - u_paper));
      clear_ *= 1.0 - c.r;
    }
    v = mix(v, v * clear_ + grass, stands);
    v *= 1.0 - smoothstep(u_size.y - 120.0, u_size.y, p.y) * 0.8 * stands;
  }
  return done(p, v + kept(p));
}`;

const SCENES: Record<Welcome, string> = { sky: SKY, road: ROAD, wick: WICK, field: FIELD };

export const welcomeSource = (welcome: Welcome) => NIGHT_KIT + SCENES[welcome];
/** The drawing of one welcome. Null on a phone that can't make it. */
export const welcomeEffect = (welcome: Welcome) => lineEffect(`welcome-${welcome}`, welcomeSource(welcome));
