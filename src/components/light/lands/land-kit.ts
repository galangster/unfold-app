/** What the lands in this folder share: ground, still water, and light laid over what is already drawn. */
export const LAND_KIT = `
// How far a place is lit by the day, from the page's color to the light's.
float3 dim(float k) { return mix(u_page.rgb, u_light.rgb, clamp(k * u_lit, 0.0, 1.0)); }
// Laid over what is there: something solid, or light alone.
float4 solid(float4 c, float3 color, float part) { return mix(c, float4(color, 1.0), clamp(part, 0.0, 1.0)); }
float4 shine(float4 c, float l) { return mix(c, float4(u_light.rgb, 1.0), clamp(l, 0.0, 1.0)); }
// 1 inside a shape and 0 outside it, for a distance that is negative inside.
float within(float d) { return clamp(0.5 - d / u_px, 0.0, 1.0); }
// The smaller of two distances, run together where they meet.
float meld(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
// How large to draw something h points tall, so its top stays under the lowest star.
float fit(float h) {
  float w = min(1.35, u_size.x / 393.0);
  return u_tall < 1.0 || w < 1.2 ? min(w, u_tall * 90.0 / h) : w;
}
// As come, for things with a body: they are there from the first, dim and round, and never only black.
float wake(float at) { return 0.24 + 0.76 * come(at); }
// A phone may draw nothing at all for a power of a number under zero, so nothing here is squared with pow.
float sq(float x) { return x * x; }
float seg(float2 p, float2 a, float2 b) {
  float2 v = b - a;
  return length(p - a - v * clamp(dot(p - a, v) / dot(v, v), 0.0, 1.0));
}
// How lit a round thing is at n, from -1 to 1 across it, with the sun on that side of it.
float round_(float2 n, float sun) { return clamp(dot(float3(n, sqrt(max(0.0, 1.0 - dot(n, n)))), float3(0.62 * sun, 0.52, 0.42)), 0.0, 1.0); }
// A leaf along x from 0 to size. A fold runs down it, so one half takes the sun and the other lies in shade:
// sun says which, from -1 to 1, and may pass through 0 as the leaf turns.
float4 leaf(float4 c, float2 v, float size, float wide, float unit, float sun, float lit) {
  float h = size * 0.5;
  if (abs(v.x - h) > h + 2.0 || abs(v.y) > wide + 2.0) { return c; }
  float bow = (h * h - wide * wide) / (2.0 * wide);
  float d = (length(float2(v.x - h, abs(v.y) + bow)) - bow - wide) * unit;
  float u = clamp(v.x / size, 0.0, 1.0); float e = abs(v.y) / wide; float day = 0.5 + (v.y < 0.0 ? -0.5 : 0.5) * sun;
  float body = within(d);
  c = solid(c, dim(mix(0.07 + 0.12 * u + 0.05 * e, 0.30 + 0.26 * u + 0.20 * e, day) * lit), body);
  float vein = abs(fract((v.x - abs(v.y) * 1.1) / size * 6.0) - 0.5) * size / 6.0 * 0.67 * unit;
  float l = ink(abs(d), 0.9) * mix(0.42, 0.95, day) + ink(abs(v.y) * unit, 0.7) * body * 0.55;
  return shine(c, (l + ink(vein, 0.5) * body * 0.13 * smoothstep(8.0, 20.0, size * unit)) * lit * u_lit);
}
// A long blade, w to each side of its middle line, folded the same way. d is how far across it, u how far up.
float4 blade(float4 c, float d, float w, float u, float sun, float lit) {
  float part = within(abs(d) - w) * step(0.0, u) * step(u, 1.0);
  c = solid(c, dim((d * sun > 0.0 ? 0.20 + 0.34 * u : 0.05 + 0.12 * u) * lit), part);
  float l = ink(abs(d - w * sun), 0.8) * 0.85 + ink(abs(d + w * sun), 0.7) * 0.30 + ink(abs(d), 0.6) * 0.30;
  return shine(c, l * step(0.0, u) * step(u, 1.0) * lit * u_lit);
}
// The light along line i. Neighbours go opposite ways.
float runs(float s, float i, float pace) { return comet(s * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * pace + i * 0.381, 5.0); }
// A hairline with its light: how far off, how wide, how lit it always is, and what runs along it.
float strand(float d, float w, float rest, float run) { return ink(d, w) * (rest + run) + exp(-d * d / 10.0) * run * 0.24; }
// Ground with its crest at y, this steep there. The light is strongest under the sun.
float4 ground(float4 c, float2 p, float y, float steep, float lit, float i) {
  float under = (p.y - y) / sqrt(1.0 + steep * steep);
  if (under < -8.0) { return c; }
  float x = (p.x - u_size.x * 0.5) / u_size.x;
  float near = exp(-x * x * 9.0);
  // A slope that is turned to the sun is lighter than one turned away.
  lit *= 1.0 - 0.42 * clamp(steep * clamp(x * 8.0, -1.0, 1.0) * 2.6, -1.0, 1.0);
  c = solid(c, dim((exp(-max(under, 0.0) / 14.0) * (0.05 + 0.20 * near) + exp(-max(under, 0.0) / 52.0) * (0.03 + 0.09 * near)) * lit), within(-under));
  float l = strand(abs(under), 1.0, 0.20 + 0.34 * near, runs(p.x / u_size.x * 0.6, i, 0.06) * 0.8);
  l += ink(abs(under - 7.0), 0.7) * (0.07 + 0.12 * near + runs(p.x / u_size.x * 0.6 - 0.05, i, 0.06) * 0.35);
  l += ink(abs(under - 15.5), 0.6) * (0.03 + 0.06 * near + runs(p.x / u_size.x * 0.6 - 0.10, i, 0.06) * 0.22);
  return shine(c, l * lit * u_lit);
}
// Still water from top to low. The sun lies in the middle of it, as wide as broad says.
float4 water(float4 c, float2 p, float top, float low, float broad) {
  float down = p.y - top;
  if (down < -2.0) { return c; }
  float x = (p.x - u_size.x * 0.5) / u_size.x;
  float deep = low - top;
  float s = exp(-max(down, 0.0) / 26.0) * exp(-x * x * 9.0) * 0.18;
  for (int k = 1; k < 12; k++) {
    float i = float(k); float n = i / 11.0;
    float y = deep * (0.45 * n + 0.55 * n * n) + (sin(x * (13.0 - n * 7.0) + u_t * (0.50 - n * 0.14) + i * 0.5) * 0.6 + sin(x * (7.0 - n * 3.0) - u_t * 0.40 + i * 0.8) * 0.4) * mix(0.4, 2.2, n);
    float d = abs(down - y);
    if (d > 9.0) { continue; }
    float wide = mix(0.045, 0.19, n) * broad * (1.0 + 0.3 * sin(i * 2.4 + u_t * 0.8));
    float sun = exp(-x * x / (wide * wide));
    s += (ink(d, mix(0.7, 1.1, n) + sun * 0.8) * (0.12 + sun * 0.75 + runs(p.x / u_size.x * 0.55, i, 0.06) * 0.7) + exp(-d * d / 9.0) * sun * 0.18) * (1.0 - smoothstep(0.6, 1.0, n));
  }
  c = solid(c, dim(s * ends(p.x / u_size.x)), down / u_px + 0.5);
  return shine(c, ink(abs(down), 1.0) * ends(p.x / u_size.x) * (0.28 + 0.62 * exp(-x * x * 24.0)) * u_lit);
}
// Everything goes into the page before the words begin.
half4 gone(float4 c, float2 p) {
  float stays = 1.0 - smoothstep(u_horizon + u_deep * 0.25, u_horizon + u_deep, p.y);
  return half4(half3(mix(u_page.rgb * c.a, c.rgb, stays)), half(c.a));
}
`;
