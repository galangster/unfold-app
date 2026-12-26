import { FIELD_KIT, lineEffect } from '@/components/light/light-lines';

/**
 * The night the day is handed over to: every star runs on its own circle
 * around the one that stands still, over a dark land where the day's five
 * lights lie. A light that was lifted is a flame until it gets there, and draws
 * its own circle with the rest once it is a star. Lengths are in points.
 */
const KEPT_SKY = `
${FIELD_KIT}
uniform float3 u_cool;     // the sky once it is night
uniform float3 u_coolLine;
uniform float3 u_warm;     // the whitest a light gets
uniform float2 u_pole;
uniform float u_scale;
uniform float u_land;
uniform float u_middle;    // of the sky, where the land lies lowest
uniform float u_wide;      // how wide the sky is
uniform float u_told;
uniform float u_sleep;
uniform float u_late;
uniform float u_dark;
uniform float u_turn;
uniform float u_trail;
uniform float4 u_words;    // where words stand: middle and half size
uniform float u_hushed;
uniform float4 u_lights[5]; // where, how bright, how much of a star
uniform float4 u_ways[5];   // where it came from, its circle, its thread

float sq(float x) { return x * x; }
// Kept small: Metal may add a number before its whole part is taken off, and beside 43758 a star's place comes in blocks.
float h1(float n) { return fract(sin(n * 12.9898 + 3.7) * 91.7); }
float h2(float2 p) { return fract(sin(dot(p, float2(12.9898, 78.233))) * 91.7); }

half4 main(float2 p) {
  float glow = 0.0; float line = 0.0; float core = 0.0;
  float cool = 0.60 * u_dark;
  float2 v = p - u_pole;
  float r = length(v);
  float a = atan(v.y, v.x);
  float land = u_land + sq((p.x - u_middle) / u_wide) * 56.0;
  float above = 1.0 - smoothstep(land - 150.0, land - 20.0, p.y);
  glow += exp(-r * r / sq(u_wide * 0.55)) * (0.10 + 0.05 * u_dark) + exp(-r / 60.0) * 0.07 + exp(-max(land - p.y, 0.0) / 70.0) * step(p.y, land) * 0.055 * (1.0 - u_dark);

  if (above > 0.0) {
    float gap = 5.6 * u_scale;
    float m = r / gap;
    float middle = floor(m + 0.5);
    for (int j = -1; j < 2; j++) {
      float id = middle + float(j);
      if (id < 2.0) { continue; }
      float e = abs(m - id) * gap;
      if (e > 3.0) { continue; }
      float k = 1.0 + floor(id / 9.0);
      float an = (a - u_turn) / 6.28318 * k + h1(id) * k;
      float cell = mod(floor(an), k);
      float f = fract(an);
      float s = h2(float2(id, cell));
      if (s < 0.06) { continue; }
      float head = 0.86 - 0.30 * h2(float2(id + 9.0, cell));
      float back = (head - f) / k * 6.28318;
      float away = u_trail * (0.55 + 0.9 * h2(float2(id + 4.0, cell)));
      float big = s * s * s;
      float w = mix(0.9, 2.0, big);
      float tr = (back > 0.0 && back < away) ? pow(max(1.0 - back / max(away, 0.001), 0.0), 1.6) : 0.0;
      float star = length(float2(back * id * gap, e));
      float live = 0.75 + 0.25 * sin(u_t * (0.5 + s) + s * 40.0);
      float fade = above * exp(-r * r / sq(u_wide * 1.05));
      line += (ink(e, w) * tr * (0.26 + 0.66 * big) + (ink(star, w * 1.25) * 0.85 + exp(-star * star / 5.0) * 0.20) * (0.42 + 0.6 * big) * live) * fade * (0.55 + 0.55 * u_dark);
      glow += exp(-e * e / 9.0) * tr * big * 0.10 * fade;
    }
  }

  // The one that stands still.
  {
    float size = 1.7 + 0.1 * sin(u_t * 0.7);
    float much = 0.45 + 0.35 * u_dark;
    core += (ink(r, size * 2.0) + exp(-r * r / (size * size * 2.2)) * 0.6) * much;
    line += exp(-r * r / (size * size * 9.0)) * 0.8 * much;
    glow += (exp(-r / (size * 5.5)) * 0.60 + exp(-r * r / (size * size * 900.0)) * 0.15) * much;
  }

  // The dark land where the day's lights lie.
  {
    float d = p.y - land;
    float k = clamp(d / u_px + 0.5, 0.0, 1.0);
    if (k > 0.0) {
      glow = mix(glow, 0.010 + 0.05 * exp(-max(d, 0.0) / 22.0) * (1.0 - u_dark * 0.6), k);
      line *= 1.0 - k;
      core *= 1.0 - k;
      for (int i = 1; i < 5; i++) {
        float f = float(i);
        float to = mod(f, 2.0) < 1.0 ? 1.0 : -1.0;
        line += k * ink(abs(d - f * (7.0 + f * 1.6) - sin(p.x * 0.016 + f * 1.7 + u_t * 0.16) * 2.4), 0.75) * (0.12 - 0.02 * f + 0.34 * comet(p.x / u_wide * 0.6 * to - u_t * 0.04 + f * 0.31, 5.0)) * (1.0 - 0.5 * u_dark);
      }
    }
    line += ink(abs(d), 0.95) * (0.22 + 0.35 * comet(p.x / u_wide * 0.6 - u_t * 0.035, 5.0)) * (1.0 - 0.4 * u_dark);
  }

  // The day's: a small flame while it lies there, a star once it is kept.
  for (int i = 0; i < 5; i++) {
    float4 q = u_lights[i];
    float4 h = u_ways[i];
    float2 z = p - q.xy;
    float d = length(z);
    float up = q.w;
    float flame = 1.0 - up;
    float df = length(float2(z.x * (1.0 + 0.35 * flame), z.y * (z.y < 0.0 ? mix(1.0, 0.62, flame) : 1.0)));
    core += (ink(df, mix(6.0, 5.2, up)) + exp(-df * df / mix(16.0, 13.0, up)) * 0.65) * q.z;
    line += exp(-df * df / 70.0) * 0.8 * q.z;
    glow += (exp(-d / mix(12.0, 17.0, up)) * 0.72 + exp(-d * d / 2600.0) * 0.11 * (1.0 + 0.10 * sin(u_t * 1.1 + float(i) * 2.0))) * q.z;
    cool *= 1.0 - exp(-d * d / 1500.0) * min(q.z, 1.0);
    // The way it came: a thread that stays a while.
    if (h.w > 0.003) {
      float2 e = q.xy - h.xy;
      float far = max(length(e), 1.0);
      float2 u = e / far;
      float al = dot(p - h.xy, u);
      if (al > 0.0 && al < far) {
        float s = al / far;
        float bow = sin(s * 3.14159);
        float side = dot(p - h.xy, float2(-u.y, u.x));
        for (int j = 0; j < 3; j++) {
          float n = float(j) - 1.0;
          float off = side - bow * (8.0 * sin(u_t * 0.5 + n + float(i)) + n * 4.0);
          line += ink(abs(off), 0.85) * pow(s, 2.2) * h.w * (0.55 - 0.14 * abs(n));
        }
        glow += exp(-side * side / 90.0) * s * s * s * h.w * 0.16;
      }
    }
    // Kept, it draws its own circle with the rest.
    if (h.z > 0.003) {
      float ring = length(q.xy - u_pole);
      float ba = mod(atan(q.y - u_pole.y, q.x - u_pole.x) - a, 6.28318);
      float far = u_trail * 1.25 + 0.02;
      float e = abs(r - ring);
      if (ba < far) { line += (ink(e, 1.5) * 0.85 + exp(-e * e / 10.0) * 0.2) * pow(max(1.0 - ba / far, 0.0), 1.4) * h.z; }
    }
  }

  // Words stand in quiet: whatever is behind them steps back.
  float2 beside = max(abs(p - u_words.xy) - u_words.zw, float2(0.0));
  float hush = exp(-dot(beside, beside) / 3600.0) * u_hushed;
  line *= 1.0 - 0.88 * hush;
  core *= 1.0 - 0.80 * hush;
  glow *= 1.0 - 0.32 * hush;

  // Gold by day, and the later it is the lower and cooler.
  cool = clamp(cool, 0.0, 1.0);
  float3 page = u_page * (1.0 - u_sleep);
  float3 wide = mix(u_light * mix(float3(1.0), float3(0.85, 0.77, 0.77), u_late), u_cool, cool);
  float3 thin = mix(u_line * mix(float3(1.0), float3(0.90, 0.88, 0.95), u_late), u_coolLine, cool);
  float3 col = mix(page, wide, 1.0 - exp(-max(glow, 0.0) * 1.12));
  col = mix(col, thin, clamp(line, 0.0, 1.0));
  float heart = clamp(core, 0.0, 1.0);
  col = mix(col, mix(wide * 1.06, u_warm, heart), heart);
  col = mix(page, col, u_told);
  return half4(half3(col + grain(p) * (1.0 - u_sleep)), 1.0);
}
`;

/** Null on a phone that can't make it, where the evening is read on its plain page. */
export const keptSkyEffect = () => lineEffect('evening-kept', KEPT_SKY);
