import { LINE_KIT, lineEffect } from './light-lines';

/**
 * The main button: solid gold with a sun coming up under its lower edge, and
 * thin rings of light going out from it. Lengths are in points. `u_soft` and
 * `u_thin` hold the light back behind the words on paper, where they are the
 * pale part; below them it shines in full.
 */
export const FIRST_LIGHT = `
uniform float2 u_size;     // the drawing, which reaches past the button on every side
uniform float2 u_half;     // half of the button
uniform float u_round;     // its corner
uniform float u_px;        // one pixel, in points
uniform float u_t;         // seconds
uniform float3 u_fill;
uniform float3 u_light;    // the light it gives the page around it
uniform float3 u_white;
uniform float u_soft;
uniform float u_thin;
uniform float u_halo;
uniform float2 u_touch;    // the finger, from the middle of the button
uniform float u_press;     // 1 while it is held
uniform float u_gone;      // the ring that goes out when it lifts: 0 to 1
${LINE_KIT}
// How far outside the button a place is, and below 0 inside it.
float edge(float2 p) {
  float2 q = abs(p) - u_half + u_round;
  return length(max(q, float2(0.0))) + min(max(q.x, q.y), 0.0) - u_round;
}
half4 main(float2 at) {
  float2 p = at - u_size * 0.5;
  float d = edge(p);
  float inside = clamp(0.5 - d / u_px, 0.0, 1.0);
  float low = p.y / u_half.y;
  float breath = 0.5 + 0.5 * sin(u_t * 0.9);
  float rung = 0.0;
  if (u_gone < 1.0) {
    float left = (1.0 - u_gone) * (1.0 - u_gone);
    float away = length(p - u_touch) - (1.0 - left) * 250.0;
    rung = exp(-away * away / 1300.0) * smoothstep(0.0, 0.1, u_gone) * left;
  }
  // Its light on the page.
  float out_ = max(d, 0.0);
  float halo = exp(-out_ * out_ / 210.0) * (0.24 + breath * 0.06 + u_press * 0.16 + rung * 0.3) * u_halo * smoothstep(-1.5, 1.7, low) * (1.0 - inside);
  if (inside <= 0.0) {
    float a = clamp(halo, 0.0, 1.0);
    return half4(half3(clamp(u_light * a + grain(at) * a, float3(0.0), float3(a))), a);
  }
  // On paper the ring that goes out is seen around the button, not behind the words.
  rung *= u_soft;
  // The sun, and the finger draws it along.
  float2 v = p - float2(u_touch.x * u_press * 0.8, u_half.y + 7.0);
  float q = length(v);
  float near = length(v * float2(0.55, 1.0));
  float soft = exp(-near * near / mix(1300.0, 3800.0, u_press)) * mix(0.62, 0.74, u_press) + rung * 0.18;
  float deep = smoothstep(26.0, 100.0, near) * 0.24;
  // Rings, further apart the further they have gone, always setting out.
  float grow = sqrt(q / 5.2) * 1.45 - u_t * 0.16;
  float id = floor(grow + 0.5);
  float some = fract(sin(id * 12.9898) * 43758.5453);
  float run = comet((atan(v.x, -v.y) / 3.14159 + 0.5) * 0.7 + u_t * (0.07 + some * 0.05) + some, 3.0);
  float thin = ink(abs(grow - id) * 2.0 * sqrt(q * 5.2) / 1.45, 0.9)
    * (0.16 + run * 0.40 + rung * 0.45 + u_press * 0.10) * exp(-q * q / mix(11000.0, 17000.0, u_press));
  // A lit rim, brightest above.
  float rim = ink(abs(d + 0.5), 1.0) * mix(0.55, 0.12, smoothstep(-1.0, 1.0, low));
  float3 col = mix(u_fill, u_fill * 0.62, deep);
  // Below the words, which keep to the padding, the sun is free to shine.
  float under = max(9.0, u_half.y - 17.0);
  float free = smoothstep(under, max(under + 1.0, u_half.y - 2.0), p.y);
  // A short button has the sun close behind its words.
  float room = min(u_half.y / 28.0, 1.0);
  float2 held = float2(u_soft, u_thin);
  held *= mix(float2(room * room), float2(1.0), held);
  float3 sun = mix(u_white, float3(1.0), free * exp(-near * near / 420.0) * 0.5);
  col = mix(col, sun, clamp(soft * mix(held.x, 1.0, free) + thin * mix(held.y, 1.0, free) + rim, 0.0, 0.92));
  float a = inside + halo;
  return half4(half3(clamp(col * inside + u_light * halo + grain(at) * a, float3(0.0), float3(a))), a);
}
`;

export const firstLightEffect = () => lineEffect('FirstLight', FIRST_LIGHT);
