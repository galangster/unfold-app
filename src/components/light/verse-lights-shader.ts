import { FIELD_KIT, TOUCH_KIT, lineEffect } from './light-lines';
import { VERSE_COUNT } from './verse-lights';

/** The reader's own lights, at most this many at once. */
export const OWN_LIGHTS = 8;
/** Places the field goes quiet, so words can stand there: three for the page coming, three for the one going. */
export const QUIET_PLACES = 6;

/**
 * Every verse of the Bible as one light, set the way a sunflower sets its
 * seeds: verse n stands n turns of the golden angle around and the square root
 * of n out, so Genesis is the heart and Revelation the rim. The few lights near
 * a point are worked out from the Fibonacci numbers, so the cost is the same
 * however many there are. `verse-lights.ts` has the same places for touch.
 */
export const VERSE_LIGHTS_SHADER = `
${FIELD_KIT}
${TOUCH_KIT}
uniform float4 u_view;       // points between lights, tilt, turn, how far out the lights have come: 0 to 1
uniform float4 u_middle;     // its middle on the page, and which place of the field stands there
uniform float4 u_mood;       // the one light before it opens, the day it ends in, the thread between the reader's lights, how strong the field is
uniform float2 u_dawn;       // where the day comes from
uniform float4 u_own[${OWN_LIGHTS}];     // the reader's lights: place, strength, size
uniform float4 u_quiet[${QUIET_PLACES}];   // where words stand: middle, half size
uniform float u_still[${QUIET_PLACES}];    // and how quiet it is there

const float GOLDEN = 1.6180339887;
const float COUNT = ${VERSE_COUNT}.0;
const float EDGE = 176.3;    // the square root of COUNT
const float DEEP = 620.0;    // how far away the eye is
const float ROUND = 6.2831853;

// A number from 0 to 1 for each verse, the same on every phone: no sine of a large number, which phones round their own way.
float chance(float n) { float q = fract(n * 0.1031); q *= q + 33.33; q *= q + q; return fract(q); }
// The part of a turn verse n stands at. Taken in two steps, since n turns at once is more than a phone's numbers hold.
float turnOf(float n) {
  float high = floor(n / 256.0);
  return fract(high * 0.2167011 + (n - high * 256.0) * 0.6180339887);
}
float words(float2 p) {
  float k = 0.0;
  for (int i = 0; i < ${QUIET_PLACES}; i++) {
    float2 d = max(abs(p - u_quiet[i].xy) - u_quiet[i].zw, 0.0);
    k = max(k, u_still[i] * exp(-dot(d, d) / 2600.0));
  }
  return k;
}
// Rings of light going out from a place. The steps between them grow, as they do on water.
float rings(float2 v, float gap, float steps) {
  float d = length(v);
  float at = sqrt(d / gap) * steps - u_t * 0.125;
  float id = floor(at + 0.5);
  float own = chance(id);
  float along = (atan(v.x, -v.y) / 3.14159 + 0.5) * 0.7 + u_t * (0.05 + own * 0.045) + own;
  return ink(abs(at - id) * 2.0 * sqrt(d * gap) / steps, 0.8) * (0.06 + 0.5 * comet(along, 3.0));
}

// How far the field is still wound up at this distance from its heart: it unwinds as it opens.
float wound(float r) { float shut = 1.0 - u_view.w; return shut * shut * 1.9 * log(1.0 + r * 0.09); }

// What the field gives here: soft light in x, line in y, the white heart of the greatest lights in z.
float3 field(float2 v, float touched) {
  float s = u_view.x;
  float ct = cos(u_view.y); float st = sin(u_view.y);
  float depth = DEEP * ct + v.y * st;
  if (depth <= 1.0 || s <= 0.012) { return float3(0.0); }
  // From the page back to the field.
  float y = v.y * DEEP / depth;
  float near = DEEP / (DEEP - y * st);
  float2 w = float2(v.x / near, y) / s + u_middle.zw;
  float n0 = dot(w, w);
  float r = sqrt(n0);
  if (n0 > COUNT + 400.0) { return float3(0.0); }
  float turn = u_view.z + wound(r);
  float ca = cos(turn); float sa = sin(turn);
  w = float2(w.x * ca + w.y * sa, w.y * ca - w.x * sa);

  // Two long arms wound around a bright heart, thinner toward the rim: a sky, and no disc.
  float around = n0 > 0.0001 ? atan(w.y, w.x) : 0.0;
  float arm = 0.5 + 0.5 * sin(around * 2.0 + log(r + 9.0) * 4.2);
  float other = 0.5 + 0.5 * sin(around * 5.0 - log(r + 5.0) * 7.3 + 1.7);
  float cloud = 0.16 + 0.84 * arm * arm * (0.62 + 0.38 * other);
  float close = exp(-r * r / 3400.0);
  cloud = mix(cloud, 1.0, close * 0.75);
  float rim = 1.0 - smoothstep(96.0 + 44.0 * arm, 176.6, r);
  float shown = smoothstep(0.0, 1.0, (u_view.w * 1.35 - r / EDGE) / 0.35) * smoothstep(0.0, 0.35, depth / DEEP) * rim * u_mood.w;
  float crowd = clamp(0.115 / (s * s * near * near * max(ct, 0.05)), 0.0, 1.0);
  float3 lit = float3(shown * cloud * (0.05 + 1.25 * crowd) * (0.45 + 1.9 * exp(-r * r / 2600.0)), 0.0, 0.0);
  float size = s * near;
  if (size <= 0.28) { return lit; }

  // The four lights around this place: neighbors in the seed head are Fibonacci numbers apart.
  float k = max(2.0, floor(log2(5.30 * sqrt(max(n0, 1.0))) * 1.44042));
  float f1 = floor(pow(GOLDEN, k) / 2.2360679775 + 0.5);
  float f2 = floor(pow(GOLDEN, k + 1.0) / 2.2360679775 + 0.5);
  float e = pow(1.0 / GOLDEN, k);
  float side = mod(k, 2.0) < 0.5 ? 1.0 : -1.0;
  float d1 = -side * e; float d2 = side * e / GOLDEN;
  float det = f1 * d2 - f2 * d1;
  float turned = around / ROUND; turned = turned < 0.0 ? turned + 1.0 : turned;
  float2 corner = floor(float2(n0 * d2 - turned * f2, f1 * turned - d1 * n0) / det);
  float clear = smoothstep(0.28, 0.8, size);
  // Close together, even rows would weave a cloth with the screen's own. So each light stands a little out of its row there.
  float loose = 0.44 * (1.0 - smoothstep(2.6, 8.0, s));
  // The closer they stand, the fewer of them are great.
  float rare = mix(0.985, 0.945, smoothstep(1.0, 7.0, s));
  for (int i = 0; i < 4; i++) {
    float2 o = corner + float2(mod(float(i), 2.0), floor(float(i) * 0.5));
    float n = floor(o.x * f1 + o.y * f2 + 0.5);
    if (n >= 0.0 && n < COUNT) {
      float at = ROUND * turnOf(n);
      float own = chance(n + 1.0);
      float2 q = sqrt(n) * float2(cos(at), sin(at)) + loose * (float2(own, chance(n + 7919.0)) * 2.0 - 1.0);
      // A light is only known to the places right around it, so its glow is over before they end.
      float whole = 1.0 - smoothstep(0.45, 1.0, length(q - w));
      q = (float2(q.x * ca - q.y * sa, q.x * sa + q.y * ca) - u_middle.zw) * s;
      float nq = DEEP / (DEEP - q.y * st);
      float d = length(v - float2(q.x, q.y * ct) * nq);
      // Most are faint, some are bright, and a few in a hundred are great.
      float bright = own * own * own; float great = smoothstep(rare, 1.0, own);
      float wide = clamp(s * nq * 0.36, 0.62, 2.1) * (0.62 + bright * 0.8 + great * 0.7);
      float alive = 0.70 + 0.30 * sin(u_t * (0.5 + own * 0.9) + own * 40.0);
      float b = (0.36 + 1.0 * bright) * (0.10 + 1.15 * cloud) * alive * shown;
      b = b * (1.0 + touched * 2.2) + touched * 0.14 * shown;
      float spot = ink(d, wide);
      lit += float3(exp(-d * d / (wide * wide * 5.0)) * 0.26 * whole, spot * 1.25, 0.0) * b * clear;
      lit.z += (spot * 0.85 + exp(-d * d / (wide * wide * 1.6)) * 0.35) * great * alive * clear * shown * (0.15 + 0.85 * cloud);
      lit.x += exp(-d * d / (wide * wide * 14.0)) * whole * great * alive * clear * shown * 0.30;
    }
  }
  return lit;
}

half4 main(float2 p) {
  float touched = ring(length(p - u_touch0.xy), u_touch0.z) + ring(length(p - u_touch1.xy), u_touch1.z)
    + ring(length(p - u_touch2.xy), u_touch2.z) + ring(length(p - u_touch3.xy), u_touch3.z);
  float2 v = p - u_middle.xy;
  float3 lit = field(v, touched);
  // Gathered into the one light, the field leaves the glow to it.
  float glow = lit.x * (1.0 - 0.65 * u_mood.x) + touched * 0.05; float line = lit.y; float core = lit.z;

  // The reader's own lights, and the thread between them.
  float2 last = float2(0.0); float held = 0.0;
  for (int i = 0; i < ${OWN_LIGHTS}; i++) {
    float4 q = u_own[i];
    if (q.z > 0.001) {
      float d = length(p - q.xy); float z = q.w; float order = float(i);
      float breath = 0.92 + 0.08 * sin(u_t * 1.1 + order * 2.0);
      core += (ink(d, 3.0 * z) + exp(-d * d / (5.0 * z * z)) * 0.5) * q.z;
      line += exp(-d * d / (26.0 * z * z)) * 0.75 * q.z * breath + ink(abs(d - (13.0 + 2.0 * sin(u_t * 0.8 + order)) * z), 0.8) * 0.30 * q.z * u_mood.z;
      glow += (exp(-d / (15.0 * z)) * 0.62 + exp(-d * d / (5200.0 * z)) * 0.16) * q.z * breath;
      float2 way = q.xy - last; float far = length(way);
      if (held > 0.001 && u_mood.z > 0.001 && far > 1.0) {
        way /= far;
        float al = dot(p - last, way);
        if (al > 0.0 && al < far * clamp(u_mood.z * 8.0 - order + 1.0, 0.0, 1.0)) {
          float bow = sin(al / far * 3.14159);
          float close = smoothstep(0.0, 14.0, al) * smoothstep(0.0, 14.0, far - al) * min(q.z, held);
          for (int j = 0; j < 3; j++) {
            float m = float(j) - 1.0;
            float off = dot(p - last, float2(-way.y, way.x)) - bow * (far * 0.06 + m * 3.2 * (1.0 + 0.4 * sin(u_t * 0.6 + m)));
            line += ink(abs(off), 0.8) * close * (0.24 + 0.6 * comet(al / far * 0.8 - u_t * 0.11 + m * 0.2, 4.0));
          }
        }
      }
      last = q.xy; held = q.z;
    }
  }

  // All of it in one light, before it opens.
  if (u_mood.x > 0.001) {
    float d = length(v);
    core += (ink(d, 5.0) + exp(-d * d / 16.0)) * u_mood.x;
    line += (exp(-d * d / 90.0) * 0.9 + rings(v, 7.0, 1.5) * exp(-d * d / 16000.0) * smoothstep(8.0, 22.0, d)) * u_mood.x;
    glow += (exp(-d / 26.0) * 0.85 + exp(-d * d / 16000.0) * 0.30 * (0.94 + 0.06 * sin(u_t * 0.9))) * u_mood.x;
  }
  // Day: the chosen light fills the page from where it is.
  if (u_mood.y > 0.001) {
    float2 z = (p - u_dawn) * float2(0.86, 1.0); float d = length(z);
    core += (exp(-d * d / 60.0) + ink(d, 9.0)) * u_mood.y;
    line += rings(z, 6.0, 1.45) * exp(-d * d / 60000.0) * smoothstep(10.0, 30.0, d) * u_mood.y;
    glow += (exp(-d * d / 52000.0) * 0.62 + exp(-d / 70.0) * 0.30) * u_mood.y;
  }

  float quiet = words(p);
  // Where much light meets, it rises ever more slowly, so no glow ends in a flat plate.
  glow *= 1.0 - 0.45 * quiet;
  glow = glow > 0.5 ? 0.5 + 0.44 * (1.0 - exp((0.5 - glow) / 0.44)) : glow;
  half4 col = lay(p, glow, line * (1.0 - 0.82 * quiet));
  // The heart of a light is nearly white on a dark page, and the line's own color on a light one.
  float3 heart = mix(float3(1.0, 0.965, 0.89), u_line, u_paper);
  return half4(half3(mix(float3(col.rgb), heart, clamp(core * (1.0 - 0.7 * quiet), 0.0, 1.0))), 1.0);
}
`;

export const verseLightsEffect = () => lineEffect('verse lights', VERSE_LIGHTS_SHADER);
