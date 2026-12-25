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
// A phone may draw nothing at all for a power of a number under zero, so nothing here is squared with pow.
float sq(float x) { return x * x; }
float seg(float2 p, float2 a, float2 b) {
  float2 v = b - a;
  return length(p - a - v * clamp(dot(p - a, v) / dot(v, v), 0.0, 1.0));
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
  c = solid(c, dim(exp(-max(under, 0.0) / 22.0) * (0.06 + 0.22 * near) * lit), within(-under));
  float l = strand(abs(under), 1.0, 0.20 + 0.34 * near, runs(p.x / u_size.x * 0.6, i, 0.06) * 0.8);
  l += ink(abs(under - 7.0), 0.7) * (0.07 + 0.12 * near + runs(p.x / u_size.x * 0.6 - 0.05, i, 0.06) * 0.35);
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
