import { FIELD_KIT } from '@/components/light/light-lines';

/**
 * What every scene of a meditation is drawn with. A scene adds up light (`shed`),
 * lines (`ln`) and the heart of a light (`hot`) in `scene`, and `SCENE_MAIN` lays
 * them on the page. It can stand in a small box or fill the screen, and come out of
 * the place that was touched, so one sky or door turns into the next with no edge.
 */
export const SCENE_KIT = `${FIELD_KIT}
uniform float4 u_box;    // where it stands on the page
uniform float4 u_view;   // the corner of the scene that the box shows, and how many points one of its own is
uniform float2 u_area;   // the size of the whole scene, in its own points
uniform float2 u_c;      // the middle of a door, in its own points
uniform float3 u_quiet;  // the color of night and rain
uniform float u_told;    // how much of it has come: 0 to 1
uniform float u_calm;    // how far a sky has cleared
uniform float u_open;    // how far a door stands open
uniform float u_breath;  // 0 to 1 and back, with the breath
uniform float4 u_words;  // where words lie on it: the middle, and half the size. No words where the last is 0.
uniform float4 u_from;   // where it comes from on the page, how far it has reached, and how soft its edge is. All of it where the last is 0.
uniform float u_edge;    // how far in from the sides it fades out, in its own points

float px;     // one pixel, in the scene's own points
float2 area;
float shed = 0.0; float ln = 0.0; float hot = 0.0; float cool = 0.0;
// A line in the scene, as fine as one on the page however large the scene is drawn.
float mark(float d, float w) { return ink(d * u_view.z, w); }
float scatter(float2 p) { return fract(52.9829189 * fract(dot(p, float2(0.06711056, 0.00583715)))); }
float sq(float x) { return x * x; }
float h1(float n) { return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
float h2(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
float bell(float d, float w) { return exp(-d * d / (w * w)); }
float runs(float s, float i, float pace) {
  return comet(s * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * pace + i * 0.381, 5.0);
}
float noise(float2 p) {
  float2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + float2(1.0, 0.0)), f.x), mix(h2(i + float2(0.0, 1.0)), h2(i + float2(1.0, 1.0)), f.x),
             f.y);
}
float fbm(float2 p) {
  return noise(p) * 0.5 + noise(p * 2.03 + 7.1) * 0.27 + noise(p * 4.1 + 3.3) * 0.15 + noise(p * 8.3 + 1.7) * 0.08;
}
void put(float l) { ln = max(ln, l); }
void strand(float d, float w, float rest, float run, float lit) {
  ln = max(ln, mark(d, w) * clamp(rest + run, 0.0, 1.0) * lit);
  shed += exp(-d * d / 12.0) * run * 0.22 * lit;
}
void sun(float2 p, float2 at, float r, float k) {
  float d = length(p - at);
  hot += (exp(-sq(d / (r * 0.62))) * 1.05 + exp(-sq(d / (r * 1.5))) * 0.30) * k;
  shed += (exp(-sq(d / (r * 2.9))) * 0.52 + exp(-sq(d / (r * 6.5))) * 0.26 + exp(-sq(d / (r * 14.0))) * 0.07) * k;
}
float stars(float2 p, float foot) {
  float2 c = floor(p / 46.0);
  float2 o = float2(scatter(c * 7.13 + 3.0), scatter(c * 3.71 + 11.0)) * 0.8 + 0.1;
  float on = step(0.52, scatter(c * 5.3 + 1.7));
  float d = length(p - (c + o) * 46.0);
  return on * (mark(d, 1.5) * 0.62 + exp(-d * d / 6.0) * 0.10) * (0.45 + 0.4 * sin(u_t * 0.6 + scatter(c) * 30.0)) *
         (1.0 - smoothstep(foot - 120.0, foot, p.y));
}
float seg(float2 p, float2 a, float2 b) {
  float2 v = b - a;
  return length(p - a - v * clamp(dot(p - a, v) / max(dot(v, v), 0.0001), 0.0, 1.0));
}
float ring(float2 v, float2 r) {
  float2 q = v / r;
  float l = max(length(q), 0.0001);
  return abs(l - 1.0) / max(length(q / r) / l, 0.0001);
}
float meld(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
// Something with a body hides what is behind it.
void solid(float in_, float tone) {
  in_ = clamp(in_, 0.0, 1.0);
  shed = mix(shed, tone, in_);
  ln *= 1.0 - in_;
  hot *= 1.0 - in_;
}
float within(float d) { return clamp(0.5 - d / px, 0.0, 1.0); }
`;

export const SCENE_MAIN = `
half4 main(float2 at) {
  px = u_px / u_view.z; area = u_area;
  float2 p = (at - u_box.xy) / u_view.z + u_view.xy;
  scene(p);
  float2 off = max(abs(p - u_words.xy) - u_words.zw, 0.0);
  float under = exp(-dot(off, off) / 900.0) * step(1.0, u_words.w);
  ln *= 1.0 - 0.86 * under; shed *= 1.0 - 0.45 * under; hot *= 1.0 - 0.6 * under;
  float3 light = mix(u_light, u_quiet, clamp(cool, 0.0, 1.0));
  float3 line = mix(u_line, u_quiet, clamp(cool, 0.0, 1.0) * 0.8);
  float3 col = mix(u_page, light, (1.0 - exp(-max(shed, 0.0) * 1.12)) * mix(1.0, 0.62, u_paper));
  col = mix(col, line, clamp(ln, 0.0, 1.0));
  // The heart of the light is white at night. On paper it is the light itself.
  float heart = clamp(hot, 0.0, 1.0);
  col = mix(col, mix(mix(light * 1.06, float3(1.0, 0.985, 0.95), heart), u_light, u_paper), heart);
  float2 rim = min(at - u_box.xy, u_box.xy + u_box.zw - at) / u_view.z;
  float seen = u_told * (u_edge > 0.0 ? smoothstep(0.0, u_edge, min(rim.x, rim.y)) : 1.0);
  col = mix(u_page, col, seen);
  float part = u_from.w > 0.0 ? 1.0 - smoothstep(u_from.z - u_from.w, u_from.z, length(at - u_from.xy)) : 1.0;
  return half4(half3(col + grain(at)) * part, part);
}
`;
