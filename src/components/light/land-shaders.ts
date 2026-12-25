import type { LandName, PlaceName, PromiseName, SignName, WonderName } from '@/lib/day-lands';
import { LINE_KIT, TOUCH_KIT, lineEffect } from './light-lines';
import { LAND_KIT } from './lands/land-kit';
import { PLACES } from './lands/places';
import { PROMISES } from './lands/promises';
import { SIGNS } from './lands/signs';
import { WONDERS } from './lands/wonders';

/**
 * The lands a day's sun comes up over, drawn by the graphics chip. Every line is
 * worked out anew for every pixel and frame, so it is always whole, always one
 * width, and can keep moving without a drawing being made for it. A land leaves
 * the pixels it has nothing for at once, which is most of the page.
 */
const COMMON = `
uniform float2 u_size;     // the page, in points
uniform float u_horizon;
uniform float u_deep;      // from the horizon down to where the page's words begin
uniform float2 u_sun;
uniform float u_t;         // seconds
uniform float u_px;        // one pixel, in points
uniform float u_lit;       // light on the land
uniform float u_sky;       // light in the lines of the sky
uniform float u_tall;      // how much of its height a land may use under a low sky
uniform float u_told;      // how far the scene has told its story
uniform float3 u_door;     // the middle, foot and half width of the first arch
layout(color) uniform float4 u_light;
layout(color) uniform float4 u_page;

${LINE_KIT}${TOUCH_KIT}
// How much of the day's light has come to a place in this land.
float come(float at) { return reached(at, u_told); }
// All that touches give a place in the sky, or on anything upright.
float touched(float2 p) {
  return ring(length(p - u_touch0.xy), u_touch0.z) + ring(length(p - u_touch1.xy), u_touch1.z)
    + ring(length(p - u_touch2.xy), u_touch2.z) + ring(length(p - u_touch3.xy), u_touch3.z);
}
// The empty sky takes a little of their light too, so a finger is answered wherever it lands.
// Light this thin is less than one step of color in places, so it is scattered, or its edge would show as a dark ring.
// On paper it would only look like a stain, so there the lines answer alone.
float airy(float hand, float2 p) {
  if (hand < 0.004 || u_page.r > 0.5) { return 0.0; }
  return max(0.0, clamp(hand, 0.0, 1.0) * 0.11 * u_lit + grain(p).x);
}
// How far off a touch is over flat ground or water, which is seen from low down.
float over(float2 p, float2 touch) { return length((p - touch) * float2(1.0, 3.1)); }
`;

type KitName = PlaceName | SignName | WonderName | PromiseName;
/** Drawn with the land kit, which the lands below do without. */
const KIT_LANDS: Record<KitName, string> = { ...PLACES, ...SIGNS, ...WONDERS, ...PROMISES };

const LANDS: Record<Exclude<LandName, KitName>, string> = {
  hills: `
// Slopes one behind another, lightest along their crests.
// How high each stands, and how steep it is there.
float2 ridge(float x, float i) {
  float d = i / 7.0;
  float e = abs(x); float to = x < 0.0 ? -1.0 : 1.0;
  float one = 2.2 + d * 0.5; float two = 4.3 - d;
  float s1 = x * one + i * 0.62 + u_t * (0.13 + d * 0.05);
  float s2 = x * two - i * 0.8 - u_t * (0.19 + d * 0.05);
  float sway = sin(s1) + 0.42 * sin(s2);
  float swing = one * cos(s1) + 0.42 * two * cos(s2);
  float side = mix(78.0, 24.0, d) * u_tall; float wave = mix(7.0, 9.5, d); float out_ = 0.45 + 0.55 * e;
  return float2(
    u_horizon - mix(60.0 * u_tall, 12.0 - u_deep, pow(d, 0.86)) - e * e * (1.9 - 0.9 * e) * side - sway * wave * out_,
    -to * (3.8 * e - 2.7 * e * e) * side - wave * (swing * out_ + sway * 0.55 * to));
}
half4 main(float2 p) {
  float x = p.x / u_size.x * 2.0 - 1.0;
  if (u_horizon - p.y > 175.0) { return half4(0.0); }
  float3 col = float3(0.0); float a = 0.0;
  float far = length((p - u_sun) * float2(1.0, 0.85));
  float near = exp(-far * far / (u_size.x * u_size.x * 0.34));
  for (int k = 0; k < 8; k++) {
    float i = float(k); float d = i / 7.0;
    float2 crest = ridge(x, i); float f = crest.x;
    // Not down to this one yet.
    if (p.y < f - 14.0) { continue; }
    float slope = crest.y * 2.0 / u_size.x;
    float n = 1.0 / sqrt(1.0 + slope * slope);
    // The furthest is lit first.
    float lit = u_lit * come(d);
    float under = (p.y - f) * n;
    float body = clamp(under / u_px + 0.5, 0.0, 1.0);
    // The slope: lightest along its crest, gone at its foot.
    float fall = exp(-max(under, 0.0) / mix(26.0, 44.0, d));
    float tone = fall * mix(0.34, 0.15, d) * (0.25 + near * 0.95) * lit;
    float3 slopeColor = mix(u_page.rgb, u_light.rgb, tone);
    col = mix(col, slopeColor, body); a = mix(a, 1.0, body);
    if (under > 36.0) { continue; }
    // Crest, and the lines that follow it down.
    float run = comet(p.x / u_size.x * 0.62 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * mix(0.055, 0.10, d) + i * 0.37, 5.0);
    float shine = (mix(0.30, 0.42, d) * (0.35 + near) + run * 1.05) * lit;
    float l = ink(abs(under), mix(0.8, 1.25, d)) * shine;
    l += exp(-under * under / 14.0) * run * 0.22 * lit;
    for (int j = 1; j < 3; j++) {
      float o = float(j) * mix(6.0, 9.5, d) + float(j * j) * 0.8;
      float g = comet(p.x / u_size.x * 0.62 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * mix(0.055, 0.10, d) + i * 0.37 - float(j) * 0.045, 7.0);
      l += ink(abs(under - o), 0.7) * (0.11 * (0.3 + near) + g * 0.42) * (1.0 - float(j) * 0.24) * lit;
    }
    l = clamp(l, 0.0, 1.0); col = mix(col, u_light.rgb, l); a = mix(a, 1.0, l);
  }
  // The nearest slope goes into the page before the words begin.
  float stays = (1.0 - smoothstep(u_horizon + u_deep * 0.3, u_horizon + u_deep, p.y));
  col = mix(u_page.rgb * a, col, stays);
  return half4(half3(col), half(a));
}
`,
  lake: `
// Rings going out from the sun, over still water. A finger sends its own: across the water, or through the sky.
float2 wake(float2 p, float3 touch, float water) {
  if (touch.z >= 1.0 || touch.y < water) { return float2(0.0); }
  float r = over(p, touch.xy);
  return float2(ring(r, touch.z), swelling(r, touch.z));
}
// In the sky it is a ring like the sun's, and a fainter one behind it.
float2 above(float2 p, float3 touch, float water) {
  if (touch.z >= 1.0 || touch.y >= water) { return float2(0.0); }
  float r = length(p - touch.xy);
  float d = past(r, touch.z);
  float drawn = ink(abs(d), 1.0) + (ink(abs(d + 30.0), 1.0) * 0.45 + ink(abs(d + 60.0), 1.0) * 0.2) * step(30.0, r);
  return float2(ring(r, touch.z), drawn * felt(touch.z) * smoothstep(6.0, 40.0, r) * (1.0 - u_hush));
}
half4 main(float2 p) {
  float water = u_horizon + 2.0;
  float deep = p.y - water;
  float mid = p.x - u_size.x * 0.5;
  float x = mid / u_size.x;
  // Rings go out from the sun, each with its own light running round it.
  float2 v = p - u_sun;
  float r = length(v);
  float gap = 38.0;
  float m = r / gap - u_t * 0.16;
  float id = floor(m + 0.5);
  float d = abs(m - id) * gap;
  float dir = mod(id, 2.0) < 1.0 ? 1.0 : -1.0;
  float run = comet(atan(v.y, v.x) / 6.2831853 * dir - u_t * 0.07 + id * 0.381, 4.0);
  float far = smoothstep(30.0, 60.0, r) * exp(-r / (u_size.x * 0.52));
  float l = (ink(d, 1.0) * (0.30 + run * 1.7) + exp(-d * d / 10.0) * run * 0.4) * far * u_sky * step(deep, 0.0);
  if (deep < 0.0) {
    float2 hand = above(p, u_touch0, water) + above(p, u_touch1, water) + above(p, u_touch2, water) + above(p, u_touch3, water);
    l = l * (1.0 + hand.x * 5.0) + hand.y * 0.85 * u_lit + airy(hand.x, p);
  }
  float a = clamp(l, 0.0, 1.0);
  float3 col = u_light.rgb;
  if (deep > 0.0) {
    // Still water: one long swell after another, wider apart as they come near.
    float glow = exp(-deep / 34.0) * (1.0 - smoothstep(u_deep * 0.4, u_deep, deep)) * exp(-x * x * 9.0) * 0.20 * u_lit;
    float s = glow;
    float2 hand = wake(p, u_touch0, water) + wake(p, u_touch1, water) + wake(p, u_touch2, water) + wake(p, u_touch3, water);
    s += hand.x * 0.10 * u_lit;
    for (int k = 1; k < 13; k++) {
      float i = float(k); float n = i / 12.0;
      float base = (2.6 * i + 0.34 * i * i) * u_deep / 74.0;
      float swell = sin(x * (13.0 - n * 7.0) + u_t * (0.55 - n * 0.15) + i * 0.5) * 0.6 + sin(x * (7.0 - n * 3.0) - u_t * 0.42 + i * 0.8) * 0.4;
      float h = mix(0.5, 2.6, n);
      float f = base + swell * h + hand.y * mix(0.8, 3.0, n);
      float dd = abs(deep - f) * 0.985;
      // The sun lies in the middle of them, and widens toward the reader.
      float wide = mix(0.045, 0.20, n) * (1.0 + 0.35 * sin(i * 2.4 + u_t * 0.9));
      float sun = exp(-x * x / (wide * wide));
      float run2 = comet(p.x / u_size.x * 0.55 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.06 + i * 0.381, 6.0);
      float fade = 1.0 - smoothstep(0.5, 1.0, n);
      s += (ink(dd, mix(0.7, 1.2, n) + sun * 0.9) * (0.13 + sun * 0.85 + run2 * 0.75 + hand.x * 1.1) + exp(-dd * dd / 9.0) * (sun * 0.22 + run2 * 0.12)) * fade * u_lit * ends(p.x / u_size.x);
    }
    a = 1.0; col = mix(u_page.rgb, u_light.rgb, clamp(s, 0.0, 1.0));
  }
  float shore = ink(abs(deep), 1.0) * ends(p.x / u_size.x) * (0.35 + 0.65 * exp(-abs(mid) / 90.0)) * u_lit;
  col = mix(col, u_light.rgb, shore); a = max(a, shore);
  return half4(half3(col * a), half(a));
}
`,
  city: `
// The light that opens around a gate.
half4 main(float2 p) {
  float2 q = float2(p.x - u_door.x, p.y - (u_door.y - u_door.z * 2.1));
  // An arch, and every arch around it.
  float r = q.y < 0.0 ? length(q) : abs(q.x);
  float s = q.y < 0.0 ? atan(q.x, -q.y) / 1.5708 : sign(q.x) * (1.0 + q.y / 120.0);
  float gap = 27.0;
  float m = (r - u_door.z) / gap - u_t * 0.15;
  float id = floor(m + 0.5);
  float d = abs(m - id) * gap;
  float dir = mod(id, 2.0) < 1.0 ? 1.0 : -1.0;
  float run = comet(s * 0.30 * dir - u_t * 0.075 + id * 0.381, 4.0);
  float far = smoothstep(u_door.z, u_door.z + 26.0, r) * exp(-r / (u_size.x * 0.40));
  float l = ink(d, 1.0) * (0.30 + run * 1.8) * far + exp(-d * d / 10.0) * run * far * 0.4;
  l *= u_sky * (1.0 - smoothstep(u_horizon - 20.0, u_horizon + u_deep, p.y));
  float a = clamp(l, 0.0, 1.0);
  return half4(half3(u_light.rgb * a), half(a));
}
`,
  sea: `
// The sea stands on either side, drawn out toward a point under the sun. The walls never move: the light comes along them.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5;
  float dir = mid < 0.0 ? -1.0 : 1.0;
  float dx = max(abs(mid), 0.5);
  float base = u_horizon + 4.0;
  // How near the wall is here, and how high up it.
  float near = dx / (u_size.x * 0.5);
  float z = log(near + 0.012);
  float up = (base - p.y) / dx;
  float swell = (0.034 * sin(z * 3.4 + u_t * 0.8 + dir) + 0.014 * sin(z * 7.0 + u_t * 1.2 + dir * 2.0)) * smoothstep(0.0, 0.35, near);
  float top = 0.60 + swell * 1.6;
  float foot = -0.23;
  float px = u_px / dx;
  float inside = clamp((top - up) / px + 0.5, 0.0, 1.0) * clamp((up - foot) / px + 0.5, 0.0, 1.0);
  float tall = clamp((up - foot) / (top - foot), 0.0, 1.0);
  float lines = 15.0;
  float m = tall * lines + sin(z * 4.0 + u_t * 0.75 + tall * 5.0 + dir) * 0.55 * (1.0 - tall) * tall * 4.0;
  float id = floor(m + 0.5);
  float step_ = (top - foot) * dx / lines;
  float lean = 1.0 / sqrt(1.0 + up * up);
  float d = abs(m - id) * step_ * lean;
  float room = smoothstep(2.2, 6.5, step_);
  float run = comet(z * 0.24 * (mod(id, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.085 + id * 0.381 + dir * 0.2, 4.0);
  float sun = exp(-dx * dx / (u_size.x * u_size.x * 0.10));
  float l = ink(d, mix(0.7, 1.15, near)) * (0.16 + 0.34 * sun + run * 0.95) * room + exp(-d * d / 10.0) * run * 0.2 * room;
  float crest = ink(abs(up - top) * dx * lean, 1.3) * (0.55 + 0.45 * sun);
  float lit = u_lit * come(min(near, 1.0));
  l = max(l, crest) * lit;
  float tone = (0.05 + 0.30 * sun * (1.0 - tall * 0.5) + 0.12 * pow(tall, 4.0)) * lit;
  l = clamp(l, 0.0, 1.0);
  float3 col = mix(mix(u_page.rgb, u_light.rgb, tone), u_light.rgb, l) * inside;
  float a = inside;
  // Dry ground between them, with the light lying along it.
  if (p.y > base) {
    float down = (p.y - base) / u_deep;
    float lane = exp(-mid * mid / pow(12.0 + down * 60.0, 2.0)) * (0.42 - 0.2 * down) * u_lit;
    float3 ground = mix(u_page.rgb, u_light.rgb, lane);
    col = col + ground * (1.0 - a); a = 1.0;
  }
  float stays = (1.0 - smoothstep(u_horizon + u_deep * 0.25, u_horizon + u_deep, p.y));
  col = mix(u_page.rgb * a, col, stays);
  return half4(half3(col), half(a));
}
`,
  ladder: `
// Lines between the earth and the sky, with lights going up and coming down.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5;
  float h = (u_door.y - p.y) / u_door.y;
  if (h < 0.0) { return half4(0.0); }
  float spread = u_door.z * (1.0 + h * h * 5.2);
  float v = mid / spread;
  float lines = 4.0;
  float m = v * lines;
  float id = floor(m + 0.5);
  float l = 0.0;
  if (abs(id) <= 10.0) {
    float lean = v * u_door.z * 10.4 * h / u_door.y;
    float d = abs(m - id) * spread / lines / sqrt(1.0 + lean * lean);
    // Every other one comes down.
    float goes = mod(id + 20.0, 2.0) < 1.0 ? -1.0 : 1.0;
    float run = comet(goes * (u_t * 0.10 - h * 0.9) + id * 0.381, 5.0);
    float far = exp(-abs(id) * 0.20);
    l = (ink(d, 1.0) * (0.16 + run * 1.5) + exp(-d * d / 9.0) * run * 0.5) * far;
  }
  float a = clamp(l * u_sky * smoothstep(0.0, 0.08, h) * (1.0 - h * 0.75), 0.0, 1.0);
  return half4(half3(u_light.rgb * a), half(a));
}
`,
  pillar: `
// Strands of light turning round one another, from the ground up out of sight.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5;
  float foot = u_horizon + u_deep * 0.35;
  float h = (foot - p.y) / u_size.x;
  float waist = 0.050 + 0.20 * pow(clamp(h * 0.72, 0.0, 1.0), 1.7) + 0.16 * exp(-max(h, 0.0) * 15.0);
  float l = 0.0;
  // Nothing of it is out here.
  if (abs(mid) > (waist * 1.06 + 0.02) * u_size.x && p.y < u_horizon - 76.0) { return half4(0.0); }
  for (int k = 0; k < 14; k++) {
    float i = float(k);
    float turn = i * 0.4488 + h * (4.6 - h * 1.6) - u_t * 0.26;
    float w = waist * (1.0 + 0.05 * sin(h * 6.0 - u_t * 0.6));
    float x = cos(turn) * w * u_size.x;
    if (abs(mid - x) > 22.0) { continue; }
    float slope = -sin(turn) * (4.6 - h * 3.2) * w - cos(turn) * 0.1;
    float front = 0.5 - 0.5 * sin(turn);
    float d = abs(mid - x) / sqrt(1.0 + slope * slope);
    float run = comet(h * 0.55 - u_t * 0.13 + i * 0.381, 4.0);
    l += (ink(d, mix(0.6, 1.2, front)) * (0.10 + 0.42 * front + run * 0.85) + exp(-d * d / 12.0) * (run * 0.30 + front * 0.05)) * 0.9;
  }
  l *= smoothstep(-0.005, 0.03, h) * mix(1.0, 0.22, smoothstep(0.35, 1.0, h));
  float core = exp(-mid * mid / pow(waist * u_size.x * 0.8, 2.0)) * 0.20 * smoothstep(0.0, 0.05, h) * exp(-h * 1.6);
  float a = clamp((l + core) * mix(u_sky, u_lit, exp(-max(h, 0.0) * 4.5)) * come(clamp(h * 0.8, 0.0, 1.0)), 0.0, 1.0);
  float3 col = u_light.rgb * a;
  if (p.y < u_horizon - 26.0) { return half4(half3(col), half(a)); }
  // The ground it goes over, still lit where it stands.
  for (int k = 0; k < 4; k++) {
    float i = float(k);
    float x = mid / u_size.x;
    float g = u_horizon + u_deep * (0.05 + i * 0.22) - x * x * mix(70.0, 14.0, i / 3.0) + sin(x * (5.0 + i) + i * 1.3 + u_t * 0.12) * 3.0;
    float under = p.y - g;
    float body = clamp(under / u_px + 0.5, 0.0, 1.0);
    float near = exp(-x * x * 14.0);
    float3 land = mix(u_page.rgb, u_light.rgb, exp(-max(under, 0.0) / 16.0) * (0.08 + near * 0.34) * u_lit);
    // Behind the pillar's foot, never over it.
    float keep = 1.0 - clamp(l * u_lit, 0.0, 1.0) * step(i, 0.5) * step(p.y, foot);
    col = mix(col, land, body * keep); a = mix(a, 1.0, body * keep);
    float run = comet(p.x / u_size.x * 0.6 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.07 + i * 0.381, 5.0);
    float s = ink(abs(under), 1.0) * (0.24 + near * 0.6 + run * 0.7) * u_lit * keep;
    s = clamp(s, 0.0, 1.0);
    col = mix(col, u_light.rgb, s); a = mix(a, 1.0, s);
  }
  float stays = (1.0 - smoothstep(u_horizon + u_deep * 0.35, u_horizon + u_deep, p.y));
  col = mix(u_page.rgb * a, col, stays);
  return half4(half3(col), half(a));
}
`,
  stars: `
float draw(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
// More stars than anyone can count, each leaving its own arc round one point.
// Under a finger they shine, and the light goes out from star to star.
half4 main(float2 p) {
  float2 v = p - float2(u_size.x * 0.5, u_horizon - u_size.x * 0.13);
  float r = length(v);
  float gap = 8.5;
  float id = floor(r / gap);
  float shade = 0.0;
  float hand = touched(p);
  float turn = atan(v.y, v.x) / 6.2831853;
  for (int k = 0; k < 2; k++) {
    float n = id * 2.0 + float(k);
    float at = (id + 0.25 + 0.5 * float(k) + (draw(n) - 0.5) * 0.2) * gap;
    float d = abs(r - at);
    float s = fract(turn * -1.0 + draw(n + 31.0) - u_t * 0.0085);
    // Two stars to an arc's circle. They come out one by one, and draw out a little further as the night goes on.
    float part = fract(s * 2.0);
    float which = n * 2.0 + floor(s * 2.0);
    float reach = mix(0.10, 0.55, draw(which + 7.0)) * mix(0.8, 1.0, u_told) * (1.0 + hand * 0.8 * (1.0 - u_hush));
    float tail = 1.0 - (1.0 - part) / max(reach, 0.001);
    float along = clamp(tail, 0.0, 1.0);
    float bright = mix(0.22, 1.0, pow(draw(which + 3.0), 3.0)) * come(draw(which + 5.0));
    float head = min(part, 1.0 - part) * 3.14159 * at;
    shade += ink(d, 0.9) * along * along * bright * 0.75;
    shade += exp(-(d * d + head * head) / 2.2) * bright * 1.1 + exp(-(d * d + head * head) / 22.0) * bright * 0.30;
  }
  float far = smoothstep(18.0, 60.0, r) * exp(-r / (u_size.x * 0.62));
  float a = clamp(shade * far * (1.5 + hand * 12.0) * u_sky + airy(hand, p), 0.0, 1.0);
  float3 col = u_light.rgb * a;
  if (p.y < u_horizon - 58.0) { return half4(half3(col), half(a)); }
  // Low ground, so the whole of it is sky.
  float x = (p.x / u_size.x - 0.5) * 2.0;
  for (int k = 0; k < 4; k++) {
    float i = float(k); float n = i / 3.0;
    float g = u_horizon + mix(-14.0, u_deep * 0.62, n) - x * x * mix(34.0, 8.0, n) - sin(x * (2.4 + n) + i * 1.1 + u_t * 0.10) * 4.5;
    float under = p.y - g;
    float body = clamp(under / u_px + 0.5, 0.0, 1.0);
    float near = exp(-x * x * 2.2);
    col = mix(col, mix(u_page.rgb, u_light.rgb, exp(-max(under, 0.0) / 20.0) * (0.05 + 0.2 * near) * u_lit), body); a = mix(a, 1.0, body);
    float run = comet(p.x / u_size.x * 0.6 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.06 + i * 0.381, 5.0);
    float s = clamp(ink(abs(under), 1.0) * (0.22 + 0.3 * near + run * 0.8 + hand * 0.7) * u_lit, 0.0, 1.0);
    col = mix(col, u_light.rgb, s); a = mix(a, 1.0, s);
  }
  float stays = (1.0 - smoothstep(u_horizon + u_deep * 0.3, u_horizon + u_deep, p.y));
  col = mix(u_page.rgb * a, col, stays);
  return half4(half3(col), half(a));
}
`,
  tree: `
// One tree, lit from the water up: every line is a root, then trunk, then branch.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5;
  float water = u_horizon + u_deep * 0.30;
  float unit = u_size.x / 393.0;
  if (water - p.y > 98.0 * unit) { return half4(0.0); }
  float l = 0.0;
  float h = water - p.y;
  float dir = mid < 0.0 ? -1.0 : 1.0;
  for (int k = 0; k < 15; k++) {
    float n = float(k) / 14.0;
    // Where the branch ends: on a wide low crown.
    float angle = mix(0.0, 1.45, n);
    float whole = mod(float(k), 2.0) < 1.0 ? 1.0 : 0.72;
    float wide = sin(angle) * 128.0 * unit * mix(whole, 1.0, 0.25) * mix(0.4, 1.0, u_tall);
    float high = (30.0 + cos(angle) * 58.0) * mix(whole, 1.0, 0.3) * min(1.0, unit) * u_tall;
    float sway = sin(u_t * 0.7 + n * 3.0 + dir * 0.6) * 2.2 * n;
    if (h > high + 14.0 || abs(mid) > wide + 16.0) { continue; }
    float u = clamp(h / high, 0.0, 1.0);
    float v = clamp((h - 13.0 * u_tall) / (high - 13.0 * u_tall), 0.0, 1.0);
    float trunk = n * 6.0 * unit * (1.0 + 0.9 * exp(-u * 16.0));
    // A quarter turn out from the trunk to the tip.
    float bend = 1.0 - sqrt(max(0.0, 1.0 - pow(v, 2.2)));
    float x = trunk + (wide - trunk) * bend + sway * u * u;
    float dv = v + 0.02;
    float bend2 = 1.0 - sqrt(max(0.0, 1.0 - pow(min(1.0, dv), 2.2)));
    float slope = min(24.0, abs((wide - trunk) * (bend2 - bend) / (0.02 * high)));
    float d = abs(abs(mid) - x) / sqrt(1.0 + slope * slope);
    float drawn = (1.0 - smoothstep(u_told * 1.7 - 0.7, u_told * 1.7, u));
    float on = step(0.0, h) * step(h, high) * step(abs(mid), wide + sway + 0.5) * drawn;
    float run = comet(u * 0.55 - u_t * 0.13 + n * 2.7 + dir * 0.21, 4.0);
    l += (ink(d, mix(0.7, 0.9, u)) * (mix(0.16, 0.46, min(1.0, u * 2.5)) + run * 0.8) + exp(-d * d / 10.0) * run * 0.26) * on;
    // The leaf, or the fruit, at the end of it.
    float2 tip = float2(abs(mid) - (wide + sway), h - high);
    float dd = dot(tip, tip);
    float ripe = smoothstep(0.50 + n * 0.15, 0.85 + n * 0.15, u_told) * (0.65 + 0.35 * sin(u_t * 0.9 + n * 9.0 + dir));
    l += (clamp((1.7 - sqrt(dd)) / u_px + 0.5, 0.0, 1.0) * 0.95 + exp(-dd / 26.0) * 0.42) * ripe;
  }
  l = l * u_lit;
  float a = clamp(l, 0.0, 1.0);
  float3 col = u_light.rgb;
  if (h < 0.0) {
    // The stream it stands by, and the tree again in it.
    float deep = -h; float x = mid / u_size.x; float s = 0.0;
    for (int k = 0; k < 9; k++) {
      float i = float(k); float n = i / 8.0;
      float f = (1.0 + 3.0 * i + 0.30 * i * i) * u_deep / 74.0 + sin(x * (12.0 - n * 6.0) + u_t * 0.8 + i * 0.6) * mix(0.3, 2.0, n);
      float dd = abs(deep - f);
      float sun = exp(-x * x / pow(mix(0.05, 0.20, n), 2.0));
      float run = comet(p.x / u_size.x * 0.55 - u_t * 0.09 + i * 0.381, 5.0);
      s += (ink(dd, 0.8 + sun * 0.7) * (0.14 + sun * 0.55 + run * 0.85) + exp(-dd * dd / 9.0) * run * 0.14) * (1.0 - smoothstep(0.5, 1.0, n));
    }
    a = 1.0; col = mix(u_page.rgb, u_light.rgb, clamp(s * ends(p.x / u_size.x) * u_lit, 0.0, 1.0));
  }
  return half4(half3(col * a), half(a));
}
`,
  field: `
// Furrows running to where the sun comes up, and the ripe ears nearest to us.
// A finger sends a breath of wind through it: the ears lean away and come back.
float breath(float2 ear, float3 touch) {
  float2 v = ear - touch.xy;
  return ring(length(v), touch.z) * clamp(v.x / 40.0, -1.0, 1.0) * (1.0 - u_hush);
}
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5;
  float x = mid / u_size.x * 2.0;
  float unit = min(1.5, u_size.x / 393.0);
  float brow = u_horizon - 4.0 * u_tall - x * x * 12.0;
  float air = airy(touched(p), p);
  if (brow - p.y > 112.0 * unit) { return half4(half3(u_light.rgb * air), half(air)); }
  float down = p.y - brow;
  float3 col = u_light.rgb * air; float a = air;
  if (down > -2.0) {
    // How near the ground is here: 0 at the horizon.
    float near = max(down, 0.0) / (u_deep + 14.0);
    float open = 5.0 + near * 92.0;
    float at = mid / (open * unit) + 0.5;
    float row = floor(at + 0.5);
    float slope = (row - 0.5) * 92.0 * unit / (u_deep + 14.0);
    float d = abs(at - row) * open * unit / sqrt(1.0 + slope * slope);
    float gust = 0.5 + 0.5 * sin(near * 7.0 - x * 2.4 - u_t * 0.9);
    float run = comet(1.0 - near * 0.7 - u_t * 0.10 + row * 0.381, 3.0);
    float sun = exp(-x * x * 3.2);
    float hand = ring(over(p, u_touch0.xy), u_touch0.z) + ring(over(p, u_touch1.xy), u_touch1.z) + ring(over(p, u_touch2.xy), u_touch2.z) + ring(over(p, u_touch3.xy), u_touch3.z);
    float l = ink(d, 0.9) * (hand * 0.9 + 0.10 + 0.24 * sun + gust * 0.16 + run * 0.6) + exp(-d * d / 7.0) * run * 0.16;
    l *= smoothstep(0.02, 0.22, near) * (1.0 - smoothstep(0.62, 1.0, near));
    l += exp(-max(down, 0.0) / 9.0) * (0.05 + 0.26 * sun);
    l += ink(abs(down), 0.9) * (0.22 + 0.6 * sun);
    float body = clamp(down / u_px + 0.5, 0.0, 1.0);
    a = body; col = mix(u_page.rgb, u_light.rgb, clamp(l * u_lit, 0.0, 1.0)) * body;
  }
  float side = mid < 0.0 ? -1.0 : 1.0;
  float ears = 0.0;
  for (int k = 0; k < 6; k++) {
    float n = float(k) / 5.0;
    float own = fract(float(k) * 0.618 + (side > 0.0 ? 0.37 : 0.0));
    float foot = u_horizon + u_deep;
    float tall = (62.0 + n * 58.0 + own * 16.0) * unit * mix(0.6, 1.0, u_tall) + u_deep * 0.5;
    float h = foot - p.y;
    float u = h / tall;
    if (u > 1.16 || u < 0.0) { continue; }
    float gust = sin(u_t * 0.8 - side * (0.4 + n) * 1.3 + own) + 0.45 * sin(u_t * 1.37 + own * 6.0);
    float from = (0.40 + n * 0.56 + (own - 0.5) * 0.05) * u_size.x * 0.5 * side;
    float2 head = float2(u_size.x * 0.5 + from, foot - tall * 0.8);
    float blown = breath(head, u_touch0) + breath(head, u_touch1) + breath(head, u_touch2) + breath(head, u_touch3);
    float lean = (gust * 5.0 + 7.0 - side * 5.0 + blown * 34.0) * unit;
    float along = lean * u * u;
    float slope = 2.0 * lean * u / tall;
    float dx = (mid - from - along) / sqrt(1.0 + slope * slope);
    float lit = (0.42 + 0.30 * own + 0.28 * smoothstep(0.2, 1.4, gust)) * smoothstep(0.02, 0.30, u) * come(n * 0.6 + u * 0.3);
    lit *= 1.0 + touched(head) * 1.6;
    float stalk = ink(abs(dx), 1.0) * step(u, 0.98) * 0.62;
    // The ear: grains in pairs, each leaning out and up, smaller toward the tip.
    float size = 5.4 * unit;
    float ear = 0.0;
    float start = tall - size * 8.0;
    float up = (h - start) / size;
    if (up > -1.0 && up < 9.0) {
      for (int j = 0; j < 2; j++) {
        float g = floor(up) - float(j);
        if (g < 0.0 || g > 7.0) { continue; }
        float shrink = 1.0 - 0.055 * g;
        float2 q = float2(abs(dx) - 2.7 * unit * shrink, (up - g - 0.9) * size);
        // The last one stands alone, on top.
        if (g > 6.5) { q = float2(dx, (up - g - 0.5) * size); shrink = 0.9; }
        else { q = float2(q.x * 0.93 - q.y * 0.37, q.x * 0.37 + q.y * 0.93); }
        float grain = (length(q / float2(1.55, 3.7)) - 1.0) * 1.55 * unit * shrink;
        ear = max(ear, clamp(-grain / u_px + 0.5, 0.0, 1.0) * (0.60 + 0.40 * clamp(up / 8.0, 0.0, 1.0)));
      }
    }
    float mine = max(stalk, ear) * lit;
    ears = max(ears, mine);
  }
  ears *= (1.0 - smoothstep(u_horizon + u_deep * 0.35, u_horizon + u_deep, p.y));
  ears = clamp(ears * u_lit * 1.15, 0.0, 1.0);
  col = mix(col, u_light.rgb, ears); a = mix(a, 1.0, ears);
  return half4(half3(col), half(a));
}
`,
  storm: `
// A sea that is told to be still, and is.
float sea(float x, float i, float wild) {
  float n = i / 8.0;
  float t = u_t;
  float rough = sin(x * 3.1 + i * 1.1 + t * 0.75) + 0.45 * sin(x * 5.6 - i * 1.6 - t * 0.95);
  float calm = sin(x * (5.0 - n * 2.0) + i * 0.7 + t * 0.5) * mix(0.5, 2.2, n);
  float base = mix(-12.0, u_deep * 0.80, pow(n, 1.15));
  return u_horizon + base - rough * mix(9.0, 14.0, n) * wild * u_tall - calm - wild * 8.0 * u_tall * (1.0 - n);
}
half4 main(float2 p) {
  float x = (p.x / u_size.x - 0.5) * 2.0;
  if (u_horizon - p.y > 110.0) { return half4(0.0); }
  float wild = 1.0 - smoothstep(0.0, 1.0, u_told);
  float3 col = float3(0.0); float a = 0.0;
  float near = exp(-x * x * 5.0);
  float unit = u_size.x / 393.0;
  for (int k = 0; k < 9; k++) {
    float i = float(k); float n = i / 8.0;
    float f = sea(x, i, wild);
    // Not down to this one yet, and not where the boat is.
    if (k != 4 && p.y < f - 14.0) { continue; }
    float slope = (sea(x + 0.01, i, wild) - f) / (0.005 * u_size.x);
    float under = (p.y - f) / sqrt(1.0 + slope * slope);
    float body = clamp(under / u_px + 0.5, 0.0, 1.0);
    float tone = exp(-max(under, 0.0) / mix(9.0, 18.0, n)) * mix(0.22, 0.10, n) * (0.2 + near) * u_lit;
    col = mix(col, mix(u_page.rgb, u_light.rgb, tone), body); a = mix(a, 1.0, body);
    float run = comet(p.x / u_size.x * 0.6 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.08 + i * 0.381, 5.0);
    float wide = mix(0.09, 0.34, n);
    float sun = exp(-x * x / (wide * wide)) * (1.0 - wild);
    float s = ink(abs(under), mix(0.8, 1.2, n) + sun * 0.8) * (0.26 + near * 0.2 + sun * 0.6 + run * 0.8 + wild * 0.16) + exp(-under * under / 12.0) * (run + sun) * 0.18;
    s = clamp(s * u_lit, 0.0, 1.0);
    col = mix(col, u_light.rgb, s); a = mix(a, 1.0, s);
    // The boat rides between two of them.
    if (k == 4) {
      float bx = -0.30;
      float by = sea(bx, 5.0, wild);
      float tilt = (sea(bx + 0.07, 5.0, wild) - sea(bx - 0.07, 5.0, wild)) / (0.07 * u_size.x) * 0.8;
      float2 q = (p - float2((bx * 0.5 + 0.5) * u_size.x, by - 1.0 * unit)) / (unit * 1.25);
      q = float2(q.x + q.y * tilt, q.y - q.x * tilt);
      // A hull between two circles, a mast and a sail.
      float hull = max(length(q - float2(0.0, -20.0)) - 25.0, -4.0 - q.x * q.x * 0.012 - q.y);
      float sail = max(max(-q.x + 0.4, q.y + 7.5), dot(q - float2(1.6, -33.0), float2(0.857, -0.515)));
      float jib = max(max(q.x + 0.4, q.y + 7.5), dot(q - float2(-1.2, -26.0), float2(-0.86, -0.51)));
      float shape = min(hull, min(sail, jib)) * unit * 1.25;
      float fill = clamp(-shape / u_px + 0.5, 0.0, 1.0);
      float lit_ = clamp(0.62 + q.y * 0.012, 0.0, 1.0) * (hull < 0.0 ? 0.55 : 1.0);
      float3 boat = mix(u_page.rgb, u_light.rgb, lit_ * (0.2 + 0.8 * u_lit));
      col = mix(col, boat, fill); a = mix(a, 1.0, fill);
      float mast = clamp((0.6 - abs(q.x) * unit) / u_px + 0.5, 0.0, 1.0) * step(-35.0, q.y) * step(q.y, -4.0) * u_lit;
      col = mix(col, u_light.rgb, mast); a = mix(a, 1.0, mast);
    }
  }
  float stays = (1.0 - smoothstep(u_horizon + u_deep * 0.3, u_horizon + u_deep, p.y));
  col = mix(u_page.rgb * a, col, stays);
  return half4(half3(col), half(a));
}
`,
  wings: `
// Two open wings, a feather behind a feather. The light runs out along them, and they breathe.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5;
  float dir = mid < 0.0 ? -1.0 : 1.0;
  float unit = u_size.x / 393.0;
  float2 q = float2(abs(mid), u_horizon + u_deep * 0.45 - p.y) / unit;
  if (q.y > 170.0) { return half4(0.0); }
  float beat = sin(u_t * 0.55) * 0.045;
  float3 col = float3(0.0); float a = 0.0;
  for (int k = 0; k < 13; k++) {
    float n = float(k) / 12.0;
    // Each feather is an arc of its own circle, from the shoulder out.
    float lift = mix(0.47, 0.02, n) + beat * 0.7 * (1.0 - n * 0.5);
    float c = cos(lift); float s = sin(lift);
    float2 f = float2(q.x * c + q.y * s, -q.x * s + q.y * c);
    float reach = mix(226.0, 132.0, n);
    float u = f.x / reach;
    if (u < 0.0 || u > 1.0 || f.y < -24.0 || f.y > 44.0) { continue; }
    float lit = u_lit * come(u);
    float bow = 24.0 * sin(clamp(u, 0.0, 1.0) * 3.14159 * 0.62) * mix(1.0, 0.6, n);
    float broad = 13.0 * sqrt(clamp(u * 1.7, 0.0, 1.0)) * sqrt(clamp(1.0 - pow(clamp(u, 0.0, 1.0), 7.0), 0.0, 1.0));
    float edge = f.y - bow;
    float in_ = max(edge - broad * 0.35, -edge - broad);
    float body = clamp(-in_ * unit / u_px + 0.5, 0.0, 1.0) * step(0.0, u) * step(u, 1.0);
    float tone = (0.05 + 0.30 * exp(-abs(edge - broad * 0.35) / 5.0)) * mix(1.0, 0.75, n) * (0.35 + 0.65 * exp(-u * 1.2)) * lit;
    col = mix(col, mix(u_page.rgb, u_light.rgb, tone), body); a = mix(a, 1.0, body);
    float run = comet(u * 0.5 - u_t * 0.11 + n * 4.7 + dir * 0.13, 5.0);
    float top = ink(abs(edge - broad * 0.35) * unit, 1.0) * (0.30 + run * 0.95) + exp(-(edge - broad * 0.35) * (edge - broad * 0.35) / 9.0) * run * 0.2;
    float shaft = ink(abs(edge + broad * 0.2) * unit, 0.6) * 0.20;
    float l = clamp((top + shaft) * step(0.0, u) * (1.0 - smoothstep(0.97, 1.0, u)) * lit, 0.0, 1.0);
    col = mix(col, u_light.rgb, l); a = mix(a, 1.0, l);
  }
  float stays = (1.0 - smoothstep(u_horizon + u_deep * 0.2, u_horizon + u_deep, p.y));
  col *= stays; a *= stays;
  float ground = smoothstep(u_horizon, u_horizon + u_deep * 0.9, p.y);
  col = col + u_page.rgb * ground * (1.0 - a); a = a + ground * (1.0 - a);
  return half4(half3(col), half(a));
}
`,
  river: `
// A river that comes down out of the light, wider as it comes near.
// A line that leans is nearer than it is straight across.
float across(float slope) { return 1.0 / sqrt(1.0 + slope * slope); }
// Where the middle of it is, and half its width, that far down.
float2 course(float n) {
  float near = pow(n, 1.35);
  return float2(sin(0.42 / (near + 0.045) + 2.74) * 118.0 * sqrt(near + 0.002) * smoothstep(0.0, 0.10, n), 3.0 + 92.0 * near);
}
half4 main(float2 p) {
  float top = u_horizon - 34.0 * u_tall;
  float length_ = u_horizon + u_deep - top;
  float down = p.y - top;
  if (down < 0.0) { return half4(0.0); }
  float n = clamp(down / length_, 0.0, 1.0);
  // As far as the eye goes at the top, at the reader's feet at the bottom.
  float near = pow(n, 1.35);
  float far = 1.0 / (near + 0.045);
  float mid = p.x - u_size.x * 0.5;
  float2 here = course(n); float2 next = (course(n + 0.004) - here) / (0.004 * length_);
  float bend = here.x; float half_ = here.y;
  float v = (mid - bend) / half_;
  float3 land = mix(u_page.rgb, u_light.rgb, exp(-n * 5.0) * exp(-mid * mid / (u_size.x * u_size.x * 0.1024)) * 0.30 * u_lit);
  float s = 0.0;
  float inside = clamp((1.0 - abs(v)) * half_ * across(next.x + v * next.y) / u_px + 0.5, 0.0, 1.0);
  float3 col = mix(land, mix(u_page.rgb, u_light.rgb, (0.12 + 0.55 * exp(-n * 3.2)) * u_lit), inside);
  for (int k = 0; k < 9; k++) {
    float i = float(k); float at = i / 4.0 - 1.0;
    float wave = sin(far * 1.9 + u_t * 1.1 + i * 0.9) * 0.05 * (1.0 - at * at);
    float d = abs(v - at - wave) * half_ * across(next.x + at * next.y);
    float bank = i < 0.5 || i > 7.5 ? 1.0 : 0.0;
    float run = comet(far * 0.085 + u_t * 0.16 + i * 0.381, 3.0);
    float room = max(bank, smoothstep(6.0, 22.0, half_));
    s += (ink(d, 0.9 + near * 0.5) * (0.26 + bank * 0.42 + run * 0.9) + exp(-d * d / 10.0) * run * 0.22) * room;
  }
  // Meadow on both banks: the river's bends, spreading out and fading.
  for (int k = 1; k < 5; k++) {
    float i = float(k);
    float out_ = 1.0 + i * 0.62 + i * i * 0.10;
    float d = abs(abs(v) - out_) * half_ * across(next.x + (v < 0.0 ? -out_ : out_) * next.y);
    float run = comet(far * 0.06 + u_t * 0.07 + i * 0.27 + (v < 0.0 ? 0.5 : 0.0), 5.0);
    s += (ink(d, 0.8) * (0.20 + run * 0.7)) * (1.0 - i * 0.17) * smoothstep(3.0, 12.0, half_);
  }
  float x = p.x / u_size.x;
  col = mix(col, u_light.rgb, clamp(s * ends(x) * u_lit, 0.0, 1.0));
  float shore = ink(abs(down), 1.0) * ends(x) * (0.25 + 0.75 * exp(-abs(mid) / 80.0)) * u_lit;
  col = mix(col, u_light.rgb, shore);
  col = mix(u_page.rgb, col, (1.0 - smoothstep(0.62, 1.0, n)));
  float a = clamp(down / u_px + 0.5, 0.0, 1.0);
  return half4(half3(col * a), half(a));
}
`,
  veil: `
// A curtain, torn from the top to the bottom. The light comes down through it.
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5;
  float dir = mid < 0.0 ? -1.0 : 1.0;
  float foot = u_horizon + u_deep * 0.42;
  float h = clamp(p.y / foot, 0.0, 1.0);
  float half_ = u_size.x * 0.5;
  float torn = come(h);
  float gap = half_ * (0.66 + 0.20 * pow(1.0 - h, 2.0) - 0.10 * sin(h * 3.0)) + sin(h * 5.0 - u_t * 0.6 + dir) * 3.0;
  float cloth = (abs(mid) - gap) / max(half_ + 8.0 - gap, 1.0);
  float width = max(half_ + 8.0 - gap, 1.0);
  float folds = 11.0;
  float sway = sin(h * 3.6 - u_t * 0.55 + cloth * 2.0 + dir * 0.7) * 0.30 + sin(h * 7.0 + u_t * 0.4 + cloth * 5.0) * 0.12;
  float m = cloth * folds + sway * smoothstep(0.0, 0.12, cloth);
  float id = floor(m + 0.5);
  float d = abs(m - id) * width / folds;
  float part = fract(m);
  float inside = clamp((abs(mid) - gap) / u_px + 0.5, 0.0, 1.0);
  float light_ = exp(-(abs(mid) - gap) / 46.0) * torn;
  // Each fold is lit on the side that faces the gap.
  float tone = (0.03 + 0.05 * (1.0 - part) + light_ * (0.10 + 0.24 * pow(1.0 - part, 2.0))) * mix(u_sky, u_lit, 0.35);
  float run = comet(h * 0.5 + u_t * 0.10 + id * 0.381 + dir * 0.17, 4.0);
  float l = ink(d, 0.9) * (0.13 + light_ * 0.35 + run * 0.75) + exp(-d * d / 9.0) * run * 0.16;
  float hem = ink(abs(abs(mid) - gap), 1.3) * (0.35 + 0.65 * torn);
  l = max(l, hem) * mix(u_sky, u_lit, 0.35);
  float hung = (1.0 - smoothstep(foot - 26.0, foot, p.y)) * smoothstep(0.0, 0.16, h);
  float a = clamp(tone + l, 0.0, 1.0) * inside * hung;
  float3 col = u_light.rgb * a;
  // The threshold, and what falls across it.
  if (p.y > u_horizon) {
    float down = (p.y - u_horizon) / u_deep;
    float s = 0.0;
    for (int k = 0; k < 7; k++) {
      float i = float(k); float n = i / 6.0;
      float f = n * n * 0.8 + n * 0.12 + sin(mid / half_ * 4.0 + u_t * 0.6 + i) * 0.012 * n;
      float dd = abs(down - f) * u_deep;
      float wide = 60.0 + n * 90.0;
      float runs = comet(p.x / u_size.x * 0.6 - u_t * 0.07 + i * 0.381, 5.0);
      s += ink(dd, 0.9) * (exp(-mid * mid / (wide * wide)) * 0.6 * torn + runs * 0.6 * ends(p.x / u_size.x) + 0.08) * (1.0 - n * 0.8);
    }
    s = clamp((s + exp(-down * 2.6) * exp(-mid * mid / 9000.0) * 0.30 * torn) * u_lit, 0.0, 1.0) * (1.0 - smoothstep(0.4, 1.0, down));
    float ground = smoothstep(0.0, 0.10, down);
    col = mix(col, u_page.rgb, ground * 0.75); a = mix(a, 1.0, ground * 0.75);
    col = mix(col, u_light.rgb, s); a = mix(a, 1.0, s);
    float last = smoothstep(0.3, 1.0, down);
    col = mix(col, u_page.rgb, last); a = mix(a, 1.0, last);
  }
  return half4(half3(col), half(a));
}
`,
  path: `
// Light going out in every direction, further and brighter as the day goes on.
half4 main(float2 p) {
  float2 v = p - u_sun;
  float r = length(v);
  float lines = 72.0;
  float m = atan(v.y, v.x) / 6.2831853 * lines + u_t * 0.10;
  float id = floor(m + 0.5);
  float who = fract(sin((mod(id + lines, lines)) * 12.9898) * 43758.5453);
  float d = abs(m - id) * 6.2831853 / lines * r;
  float run = comet(r / u_size.x * 0.75 - u_t * mix(0.10, 0.17, who) + who * 7.0, 4.0);
  float far = smoothstep(34.0, 80.0, r) * exp(-r / (u_size.x * 0.42)) * mix(1.0, 1.4, who);
  float l = (ink(d, 0.9) * (0.13 + run * 1.7) + exp(-d * d / 8.0) * run * 0.35) * far;
  // They leave with the sun, or they would stand round an empty place.
  l *= u_sky * smoothstep(0.32, 0.9, u_sky);
  l *= (1.0 - smoothstep(u_horizon - 10.0, u_horizon + u_deep * 0.6, p.y));
  float a = clamp(l, 0.0, 1.0);
  return half4(half3(u_light.rgb * a), half(a));
}
`,
};

const usesKit = (name: LandName): name is KitName => name in KIT_LANDS;
export const landSource = (name: LandName) => COMMON + (usesKit(name) ? LAND_KIT + KIT_LANDS[name] : LANDS[name]);

/** Null where the phone can't make it: the sun then comes up over the plain horizon. */
export const landEffect = (name: LandName) => lineEffect(name, landSource(name));
