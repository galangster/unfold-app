import { FIELD_KIT, lineEffect } from '@/components/light/light-lines';
import type { Morning } from '@/lib/reveal-variant';

const COMMON = `
${FIELD_KIT}
uniform float u_told;     // how far the light has come in
uniform float u_lift;     // how far the curtain is lifted: 0 to 1
// What to do next is said down here, so the lines step back from it.
float asking(float2 p) {
  float2 v = (p - float2(u_size.x * 0.5, u_size.y - 74.0)) / float2(158.0, 62.0);
  return 1.0 - 0.72 * exp(-dot(v, v) * dot(v, v));
}
// And from the title.
float clearing(float2 p) {
  float y = p.y / u_size.y;
  return (1.0 - 0.72 * smoothstep(0.24, 0.40, y) * (1.0 - smoothstep(0.56, 0.68, y))) * asking(p);
}
// Two lights on one place, with no seam where they meet.
float both(float a, float b) { return 1.0 - (1.0 - a) * (1.0 - b); }
// Day behind the lower edge.
float dawning(float2 p) {
  float2 v = float2(p.x - u_size.x * 0.5, u_size.y - p.y) / u_size.x;
  return exp(-(v.x * v.x * 2.6 + v.y * v.y * mix(7.0, 2.6, u_lift))) * mix(0.24, 0.50, u_lift) * u_told;
}
`;

const SCENES: Record<Morning, string> = {
  dawn: `
// Rings from a sun that is still under the edge.
half4 main(float2 p) {
  float2 v = p - float2(u_size.x * 0.5, u_size.y + mix(96.0, 10.0, u_lift));
  float r = length(v);
  float gap = u_size.x / 9.0;
  float m = r / gap - u_t * 0.10;
  float id = floor(m + 0.5);
  float d = abs(m - id) * gap;
  float dir = mod(id, 2.0) < 1.0 ? 1.0 : -1.0;
  float run = comet(atan(v.x, -v.y) / 6.2831853 * 1.6 * dir - u_t * 0.045 + id * 0.381, 5.0);
  float far = exp(-r / (u_size.y * mix(0.34, 0.60, u_lift)));
  float here = reached(clamp(r / u_size.y, 0.0, 1.0), u_told) * clearing(p);
  float l = (ink(d, 1.0) * (0.42 + run * 1.5) + exp(-d * d / 14.0) * run * 0.36) * far * here * mix(1.2, 2.0, u_lift);
  return lay(p, dawning(p), l);
}
`,
  curtain: `
// Woven threads hanging to the floor. Where they part, light comes through.
half4 main(float2 p) {
  float y = p.y / u_size.y;
  float mid = p.x - u_size.x * 0.5;
  float side = mid < 0.0 ? -1.0 : 1.0;
  // The gap opens from the floor up, and lets the threads next to it lean aside.
  float down = smoothstep(mix(0.62, 0.10, u_lift), 1.0, y);
  float open = down * down * u_size.x * mix(0.07, 0.36, u_lift);
  float half_ = u_size.x * 0.5;
  float from = max(0.0, abs(mid) - open);
  float hang = from * half_ / max(half_ - open, 1.0);
  float gap = u_size.x / 27.0;
  float sway = sin(y * 3.1 + u_t * 0.45 + hang / u_size.x * 7.0) * 0.6 + sin(y * 5.3 - u_t * 0.31 + side) * 0.4;
  float m = (hang + sway * 5.0 * (0.25 + y)) / gap + 0.5;
  float id = floor(m + 0.5);
  float d = abs(m - id) * gap * (half_ - open) / half_;
  float own = fract(id * 0.618 + (side > 0.0 ? 0.31 : 0.0));
  float run = comet(-y * 0.8 - u_t * 0.05 + own, 4.0);
  // Folds: the threads turn toward the light and away from it.
  float fold = 0.5 + 0.5 * sin(hang / u_size.x * 24.0 + sway * 0.8);
  float near = exp(-from / (u_size.x * 0.16)) * down;
  float l = ink(d, 0.9) * step(0.5, id) * (0.10 + fold * 0.20 + run * 0.55 + near * 0.9);
  l += exp(-d * d / 9.0) * run * 0.14 * step(0.5, id);
  l *= smoothstep(0.0, 0.22, y) * mix(0.55, 1.0, y) * reached(1.0 - y, u_told) * clearing(p);
  float across = abs(mid) / (open + 10.0);
  float through = exp(-across * across * 1.4) * down * mix(0.20, 0.36, u_lift) * u_told;
  return lay(p, both(dawning(p) * 0.8, through), l * 1.15);
}
`,
  waters: `
// Open water before there was light on it, and the first of it on the far edge.
half4 main(float2 p) {
  float horizon = u_size.y * 0.665;
  float deep = p.y - horizon;
  float x = p.x / u_size.x - 0.5;
  float up = mix(0.6, 1.0, u_lift);
  float glow = exp(-abs(deep) / (deep < 0.0 ? mix(46.0, 130.0, u_lift) : mix(40.0, 80.0, u_lift))) * exp(-x * x * mix(9.0, 5.0, u_lift)) * mix(0.20, 0.42, u_lift) * u_told;
  float l = ink(abs(deep), 1.0) * ends(p.x / u_size.x) * (0.3 + 0.7 * exp(-x * x * 14.0)) * u_told * up;
  if (deep > 0.0) {
    float floor_ = u_size.y - horizon;
    for (int k = 1; k < 15; k++) {
      float i = float(k); float n = i / 14.0;
      float base = floor_ * (0.30 * n + 0.72 * n * n);
      float swell = sin(x * (12.0 - n * 7.0) + u_t * (0.50 - n * 0.18) + i * 0.7) * 0.6 + sin(x * (6.5 - n * 3.0) - u_t * 0.36 + i * 1.1) * 0.4;
      float d = abs(deep - base - swell * mix(0.8, 9.0, n)) * 0.98;
      float wide = mix(0.05, 0.26, n) * mix(1.0, 1.7, u_lift) * (1.0 + 0.3 * sin(i * 2.4 + u_t * 0.7));
      float sun = exp(-x * x / (wide * wide));
      float run = comet(p.x / u_size.x * 0.5 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.05 + i * 0.381, 6.0);
      float fade = 1.0 - 0.55 * smoothstep(0.35, 0.8, n);
      l += (ink(d, mix(0.7, 1.3, n)) * (0.12 + sun * 0.62 * up + run * 0.6) + exp(-d * d / 12.0) * (sun * 0.14 + run * 0.10)) * fade * reached(n, u_told) * ends(p.x / u_size.x);
    }
  } else {
    // Over it, one long breath after another.
    for (int k = 0; k < 7; k++) {
      float i = float(k); float n = i / 6.0;
      float at = u_size.y * mix(0.06, 0.30, n) + (sin(x * (3.0 + n) + u_t * (0.30 - n * 0.1) + i * 0.6) * 0.65 + sin(x * 5.6 - u_t * 0.22 + i) * 0.35) * 22.0;
      float slope = (cos(x * (3.0 + n) + u_t * (0.30 - n * 0.1) + i * 0.6) * 0.65 * (3.0 + n) + cos(x * 5.6 - u_t * 0.22 + i) * 0.35 * 5.6) * 22.0 / u_size.x;
      float d = abs(p.y - at) / sqrt(1.0 + slope * slope);
      float run = comet(p.x / u_size.x * 0.45 - u_t * 0.045 + i * 0.217, 4.0);
      l += (ink(d, 0.9) * (0.10 + run * 0.7) + exp(-d * d / 12.0) * run * 0.10) * reached(1.0 - n * 0.5, u_told) * ends(p.x / u_size.x);
    }
  }
  return lay(p, both(glow, dawning(p) * 0.4), l * asking(p));
}
`,
  rays: `
// Two wings of light, feather over feather, opening from under the edge.
half4 main(float2 p) {
  float2 v = float2(abs(p.x - u_size.x * 0.5), u_size.y + mix(60.0, 24.0, u_lift) - p.y) / u_size.x;
  float side = p.x < u_size.x * 0.5 ? 0.0 : 1.0;
  float r = length(v);
  float turn = atan(v.x, max(v.y, 0.0001));
  // Every feather sets off straight up and bends outward as it goes.
  float bend = r * r * mix(0.13, 0.20, u_lift) + sin(r * 3.0 - u_t * 0.42) * 0.018;
  float feathers = 13.0;
  float reach = 1.45;
  float m = (turn - bend * (0.4 + turn)) / reach * feathers + 0.5;
  float id = floor(m + 0.5);
  // How wide one is here, in points.
  float d = abs(m - id) * reach / feathers * r * u_size.x * 0.92;
  float own = fract(id * 0.618 + side * 0.13);
  float lasts = mix(1.3, 2.5, fract(id * 0.382 + 0.2)) * mix(0.8, 1.15, u_lift);
  float along = r / lasts;
  float run = comet(r * 0.62 - u_t * 0.055 + own, 5.0);
  float body = smoothstep(0.16, 0.42, r) * (1.0 - smoothstep(0.35, 1.0, along)) * step(0.5, id);
  float l = (ink(d, 1.0) * (0.24 + run * 1.0 + 0.35 * exp(-r * 2.0)) + exp(-d * d / 14.0) * run * 0.22) * body;
  l *= reached(clamp(r / 2.0, 0.0, 1.0), u_told) * clearing(p) * mix(1.0, 1.6, u_lift);
  return lay(p, dawning(p), l);
}
`,
};

export const morningSource = (name: Morning) => COMMON + SCENES[name];
export const morningEffect = (name: Morning) => lineEffect(name, morningSource(name));
