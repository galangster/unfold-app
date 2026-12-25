import { LAMP_REACH, LAMP_SIGN, ROAD_BEND, SIGN_DROP } from '@/lib/lamp';
import { VISIBLE_TAB_COUNT } from '@/lib/visible-tabs';
import { FIELD_KIT, lineEffect } from './light-lines';

/** The sign of each place, for the lamp's roads and for the side rail. Goes after `FIELD_KIT`. */
export const PLACE_SIGNS = `
float calm(float x) { x = clamp(x, 0.0, 1.0); return x * x * x * (x * (x * 6.0 - 15.0) + 10.0); }
// One strand of a sign: thin, with the light that runs along the roads passing over it.
float strand(float d, float s, float n) {
  return ink(abs(d), 0.72) * (0.56 + 0.44 * comet(s - u_t * 0.13 + n * 0.17, 3.0));
}
float off(float d, float slope) { return d / sqrt(1.0 + slope * slope); }
// The sign of a place. q is from its middle: right, up. live: how near the
// light is, and t for how many seconds. look: the way to it.
// Each does one small thing of its own while the light stays with it.
float sign_of(int k, float2 q, float live, float t, float2 look) {
  float line = 0.0;
  float side = abs(q.x);
  if (k == 0) {
    // Today: the sun coming up, ring after ring, over the horizon.
    float lift = live * calm(t / 1.8) * 6.0;
    float2 c = q + float2(0.0, 6.0 - lift);
    float r = length(c);
    float over = smoothstep(-6.4, -5.4, q.y);
    float a = abs(atan(q.x, c.y)) / 3.14159;
    for (int j = 0; j < 4; j++) {
      float m = float(j);
      float wave = live * 0.8 * sin(t * 1.7 - m * 0.9) * smoothstep(0.6, 1.6, t);
      line += strand(r - 5.0 - m * (3.3 - lift * 0.09) - wave, atan(q.x, c.y) / 6.0, m) * over * (1.0 - m * 0.23 * (1.0 - live * 0.4));
    }
    line += ink(abs(q.y + 6.0), 0.75) * (1.0 - smoothstep(8.0, 18.0, side)) * 0.9;
  }
  if (k == 1) {
    // Devotional: a road that winds away and comes to a star.
    float s = clamp((q.y + 12.0) / 21.0, 0.0, 1.0);
    float near = 1.0 - s;
    float reach = 0.5 + 5.6 * near;
    float turn = 5.6 * s + 2.2;
    float way = sin(turn) * reach - 1.2 * near;
    float slope = (cos(turn) * 5.6 * reach - sin(turn) * 5.6 + 1.2) / 21.0;
    float on = smoothstep(-12.0, -8.5, q.y) * (1.0 - smoothstep(5.0, 9.0, q.y));
    for (int j = 0; j < 5; j++) {
      float m = float(j) - 2.0;
      line += strand(off(q.x - way - m * (0.35 + 3.4 * near * near), slope), s * 0.6, m) * on * (1.0 - abs(m) * 0.16);
    }
    // Someone walks it, and the star answers.
    float walk = calm(t / 1.7);
    float ws = walk * 0.86; float wn = 1.0 - ws;
    float2 foot = q - float2(sin(5.6 * ws + 2.2) * (0.5 + 5.6 * wn) - 1.2 * wn, ws * 21.0 - 12.0);
    line += exp(-dot(foot, foot) / 2.2) * live * 1.2 * (1.0 - smoothstep(0.92, 1.0, walk));
    float come = live * smoothstep(1.35, 2.3, t);
    float2 star = q - float2(0.0, 12.4);
    line += exp(-dot(star, star) / (1.8 + come * 1.4));
    float ray = (exp(-star.x * star.x / 0.16) * exp(-abs(star.y) / 1.9) + exp(-star.y * star.y / 0.16) * exp(-abs(star.x) / 1.9));
    line += ray * come * (0.72 + 0.28 * sin(t * 2.2));
  }
  if (k == 2) {
    // Bible: an open book, page over page from the fold.
    float u = side / 16.0;
    for (int j = 0; j < 5; j++) {
      float m = float(j);
      float rise = 0.6 + m * 1.05;
      float y = -8.0 + m * 0.9 + rise * 4.6 * sqrt(max(u, 0.0)) * (1.0 - u * 0.62);
      float slope = rise * 4.6 * (0.5 / sqrt(max(u, 0.02)) - 0.93 * sqrt(max(u, 0.0))) / 16.0;
      line += strand(off(q.y - y, slope), u * 0.5, m) * (1.0 - smoothstep(0.86, 1.0, u)) * (0.45 + m * 0.14);
    }
    // A page lifts from the right, bends as it goes over, and lies down on the left. Later another.
    float over = clamp((mod(t, 4.4) - 0.15) / 2.1, 0.0, 1.0);
    float turning = live * smoothstep(0.0, 0.10, over) * (1.0 - smoothstep(0.90, 1.0, over));
    if (turning > 0.002) {
      float angle = calm(over) * 3.14159;
      float high = sin(angle);
      float2 fold = float2(0.0, -4.4);
      float2 body = float2(2.0 * cos(angle) - 3.2 * high, 11.0 - 2.0 * high);
      float2 edge = float2(16.0 * cos(angle), 4.0 + 6.0 * high);
      float gap = 1000.0; float where = 0.0; float2 from = fold;
      for (int j = 1; j <= 14; j++) {
        float e = float(j) / 14.0;
        float2 next = fold * (1.0 - e) * (1.0 - e) + body * 2.0 * e * (1.0 - e) + edge * e * e;
        float2 step_ = next - from;
        float h = clamp(dot(q - from, step_) / dot(step_, step_), 0.0, 1.0);
        float d = length(q - from - step_ * h);
        if (d < gap) { gap = d; where = e - (1.0 - h) / 14.0; }
        from = next;
      }
      line += ink(gap, 0.8) * turning * (1.0 - smoothstep(0.86, 1.0, where));
    }
  }
  if (k == 3) {
    // The companion: a small round face with a halo. It looks to the light, and blinks.
    float2 eyes = clamp(look / 40.0, -1.0, 1.0) * live;
    float2 c = q + float2(0.0, 3.4) - eyes * 0.5;
    float r = length(c);
    float a = atan(c.x, c.y);
    for (int j = 0; j < 3; j++) {
      float m = float(j);
      line += strand(r - 7.0 - m * 1.15 - 0.32 * sin(a * 2.0 + m * 2.1 + u_t * 0.4), a / 6.28318, m) * (1.0 - m * 0.28);
    }
    float lift = live * (1.1 * calm(t / 0.9) + 0.35 * sin(t * 1.8));
    float lean = live * -0.14 * eyes.x;
    float2 h = q - float2(eyes.x * 0.7, 9.8 + lift); h.y -= h.x * lean;
    line += strand((length(h * float2(1.0, 3.3)) - 6.6) * 0.45, a / 6.28318, 1.0) * 0.95;
    float bt = mod(t + 2.35, 3.0);
    float shut = live * smoothstep(0.0, 0.09, bt) * (1.0 - smoothstep(0.13, 0.26, bt));
    float2 eye = float2(abs(c.x - eyes.x * 1.7) - 2.7, c.y - 0.4 - eyes.y * 1.1);
    line += exp(-dot(eye * float2(1.0, 0.7 + shut * 3.6), eye * float2(1.0, 0.7 + shut * 3.6)) / 0.55);
    // The start of a smile.
    float2 m_ = c - float2(eyes.x * 1.5, 0.2 + eyes.y * 0.7);
    line += ink(abs(length(m_) - 3.5), 0.75) * smoothstep(0.80, 0.95, -m_.y / max(length(m_), 0.01)) * live * smoothstep(0.35, 1.1, t) * 0.9;
  }
  if (k == 4) {
    // Journal: a quill, its barbs sweeping up from the shaft. It writes a line.
    float w = calm((t - 0.1) / 2.0);
    float busy = live * smoothstep(0.0, 0.3, t) * (1.0 - smoothstep(1.7, 2.2, t));
    float2 at = q - float2(live * (w * 9.0 - 4.0 * calm(t / 0.5)), busy * 0.4 * sin(t * 9.0));
    // It pivots at the nib.
    float2 nib = float2(-8.6, -12.3); float2 b = at - nib;
    float tilt = busy * 0.07 * sin(t * 6.5) - live * 0.05;
    b = float2(b.x * cos(tilt) - b.y * sin(tilt), b.x * sin(tilt) + b.y * cos(tilt));
    float2 z = b + nib;
    float2 v = float2(z.x * 0.819 - z.y * 0.574, z.x * 0.574 + z.y * 0.819);
    float s = clamp((v.y + 15.0) / 30.0, 0.0, 1.0);
    float bend = v.x - 2.2 * sin(s * 3.14159) + 1.0;
    float tips = smoothstep(-15.0, -13.0, v.y) * (1.0 - smoothstep(13.0, 15.0, v.y));
    float t2 = clamp((s - 0.3) / 0.7, 0.0, 1.0);
    float wide = (bend > 0.0 ? 4.2 : 5.6) * pow(max(sin(3.14159 * pow(t2, 0.62)), 0.0), 0.7);
    float from = abs(bend);
    float barb = (fract((v.y - from * 1.25) / 2.5) - 0.5) * 2.5;
    line += strand(bend, s * 0.6, 0.0) * tips;
    line += strand(off(barb, 1.25), from * 0.05 + s * 0.5, 0.0) * smoothstep(0.3, 0.42, s) * (1.0 - smoothstep(wide - 1.1, wide + 0.1, from)) * 0.8;
    // What it has written.
    float x0 = -12.8; float x1 = nib.x + 0.9 + live * (w * 9.0 - 4.0 * calm(t / 0.5));
    float wy = -12.4 + 0.7 * sin(q.x * 1.7);
    line += ink(abs(off(q.y - wy, 1.19 * cos(q.x * 1.7))), 0.75) * smoothstep(x0 - 0.4, x0 + 0.6, q.x) * (1.0 - smoothstep(x1 - 0.8, x1, q.x)) * live * smoothstep(0.2, 0.5, t) * 0.85;
  }
  if (k == 5) {
    // You: rings round the reader's own picture, which stands in the middle. They open, and one light goes round.
    float r = length(q);
    float a = atan(q.x, q.y);
    float wide = live * calm(t / 1.2);
    for (int j = 0; j < 3; j++) {
      float m = float(j);
      float sway = 0.45 * sin(a * 3.0 + m * 2.1 + u_t * 0.5) * (0.5 + m * 0.5);
      line += strand(r - 11.6 - m * (1.5 + wide * 0.7) - sway, a / 6.28318, m) * (1.0 - m * 0.24);
    }
    float go = 6.28318 * calm(t / 2.6);
    float2 spark = q - 13.0 * float2(sin(go), cos(go));
    line += exp(-dot(spark, spark) / 2.2) * live * 1.2 * smoothstep(0.0, 0.3, t) * (1.0 - smoothstep(2.3, 2.9, t));
  }
  return clamp(line, 0.0, 1.0);
}
`;

/**
 * The lamp and its roads, over whatever page is open. Only what it draws is
 * solid; the rest of the page shows through.
 */
export const LAMP_SOURCE = `${FIELD_KIT}
uniform float2 u_at;        // the middle of the lamp
uniform float u_open;       // how far the roads have opened
uniform float u_press;      // a finger is on it
uniform float u_quiet;      // it steps back while someone reads
uniform float u_tour;       // the tour of Today has veiled the page, and its light may come up to the lamp
uniform float u_read;       // how much of the page has been read, round the lamp
uniform float2 u_light_at;  // the light, from the lamp: right, up
uniform float2 u_to[${VISIBLE_TAB_COUNT}];     // the places, from the lamp: right, up
uniform float u_near[${VISIBLE_TAB_COUNT}];    // how lit each road is
uniform float u_since[${VISIBLE_TAB_COUNT}];   // for how many seconds the light has been near each place; below 0 the signs hold still
uniform float u_here;       // the place the reader is in, or -1
uniform float3 u_bloom;     // where a chosen place opens, and how far it has

${PLACE_SIGNS}
half4 main(float2 p) {
  float2 v = float2(p.x - u_at.x, u_at.y - p.y);
  float r = length(v);
  // The page steps back behind the roads, over the plain veil laid on all of it, and always under the lamp's own foot.
  float veil = min(1.0, u_open * 1.35) * 0.975 * smoothstep(u_at.y - ${LAMP_REACH.toFixed(1)}, u_at.y - ${(LAMP_REACH * 0.75).toFixed(1)}, p.y);
  float foot = mix(smoothstep(-44.0, -2.0, -v.y), smoothstep(10.0, 40.0, -v.y), u_tour) * 0.985 * (1.0 - u_quiet);
  // While someone reads, only the words right under it make room.
  float cover = max(max(veil, foot), exp(-r * r / 420.0) * 0.96 * u_quiet);
  float glow = 0.0;
  float line = 0.0;
  if (u_open > 0.002) {
    glow += exp(-r * r / 42000.0) * 0.17 * u_open;
    float any = 0.0;
    for (int k = 0; k < ${VISIBLE_TAB_COUNT}; k++) { any = max(any, u_near[k]); }
    for (int k = 0; k < ${VISIBLE_TAB_COUNT}; k++) {
      float2 to = u_to[k];
      // Each road runs into the sign of its place.
      float2 q = (v - to + float2(0.0, ${SIGN_DROP.toFixed(1)})) / (${LAMP_SIGN} + u_near[k] * 0.14);
      if (abs(q.x) < 20.0 && abs(q.y) < 18.0) {
        float here = 1.0 - smoothstep(0.0, 0.5, abs(u_here - float(k)));
        line += sign_of(k, q, u_since[k] < 0.0 ? 0.0 : u_near[k], max(u_since[k], 0.0), u_light_at - to + float2(0.0, ${SIGN_DROP.toFixed(1)})) * smoothstep(0.35, 0.95, u_open) * (0.8 + u_paper * 0.15 + 0.2 * max(here, u_near[k])) * (1.0 - (any - u_near[k]) * 0.45);
      }
      glow += exp(-dot(q, q) / 260.0) * u_near[k] * u_open * 0.16;
      float s = v.y / to.y;
      if (s < 0.0 || s > 1.0) { continue; }
      float bend = s * s * (${ROAD_BEND.toFixed(2)} - ${(ROAD_BEND - 1).toFixed(2)} * s);
      float slope = to.x * s * (${(2 * ROAD_BEND).toFixed(2)} - ${(3 * (ROAD_BEND - 1)).toFixed(2)} * s) / to.y;
      float d = (v.x - to.x * bend) / sqrt(1.0 + slope * slope);
      if (abs(d) > 40.0) { continue; }
      float near = u_near[k];
      float come = reached(s, u_open);
      float belly = sin(3.14159 * s);
      float gone = 1.0 - smoothstep(0.68, 0.88, s);
      glow += exp(-d * d / 300.0) * near * 0.17 * belly * gone * come;
      for (int j = 0; j < 5; j++) {
        float m = float(j) - 2.0;
        float w = m * (2.3 + near * 1.3) * belly + sin(s * 5.0 + u_t * 0.6 + m * 1.3 + float(k)) * 1.6 * belly;
        float run = comet(s * 0.55 - u_t * 0.13 + m * 0.21 + float(k) * 0.31, 4.0);
        line += ink(abs(d - w), 0.85) * (0.11 + near * 0.36 + run * (0.26 + near * 0.5)) * come * gone;
      }
    }
  }
  // The lamp. Its ring fills as the page is read, and goes out as the roads open.
  float breath = 0.5 + 0.5 * sin(u_t * 0.9);
  float awake = 1.0 - u_quiet * 0.5;
  float2 b = v - u_light_at;
  float away = clamp(length(u_light_at) / 60.0, 0.0, 1.0);
  float bb = dot(b, b);
  line += exp(-bb / mix(mix(16.0, 24.0, u_press), 6.0, u_quiet)) * 1.3 * awake;
  glow += exp(-bb / ((440.0 + breath * 110.0) * (1.0 - u_quiet * 0.7) + 520.0 * max(u_press, u_open))) * (0.42 + u_press * 0.12) * awake;
  line += exp(-r * r / 9.0) * away * 0.8;
  glow += exp(-r * r / 300.0) * away * 0.24;
  float ring = ink(abs(r - mix(17.0 + breath, 9.0, u_quiet)), 1.0) * (1.0 - u_open);
  float turn = atan(v.x, v.y) / 6.28318; turn = turn < 0.0 ? turn + 1.0 : turn;
  float told = u_read > 0.002 ? 1.0 - smoothstep(u_read - 0.006, u_read + 0.006, turn) : 0.0;
  line += ring * mix(0.30, 0.95, told);
  // Where a place was chosen, the light it was carried in on opens out over the page and is gone.
  if (u_bloom.z > 0.0 && u_bloom.z < 1.0) {
    float2 q = p - u_bloom.xy;
    float qq = dot(q, q);
    float left = 1.0 - u_bloom.z;
    float wide = 1.0 - left * left * left;
    glow += exp(-qq / mix(960.0, 70000.0, wide)) * 0.42 * left * left * smoothstep(0.0, 90.0, p.y);
    line += exp(-qq / 20.0) * (1.0 - smoothstep(0.0, 0.22, u_bloom.z));
  }
  glow = clamp(glow * (1.0 + u_paper * 0.25), 0.0, 1.0);
  line = clamp(line, 0.0, 1.0);
  float3 col = u_page * cover;
  col = col * (1.0 - glow) + u_light * glow;
  col = col * (1.0 - line) + u_line * line;
  float a = 1.0 - (1.0 - cover) * (1.0 - glow) * (1.0 - line);
  return half4(half3(clamp(col + grain(p) * a, 0.0, a)), a);
}
`;

export const lampEffect = () => lineEffect('lamp', LAMP_SOURCE);
