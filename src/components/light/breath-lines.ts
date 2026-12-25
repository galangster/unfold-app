import { FIELD_KIT, lineEffect } from './light-lines';

/**
 * One breath as strands of light. Breathed out they lie together in a ring.
 * As a breath comes in they part into a wide woven one and fill with light, and
 * as it goes out they close and the light leaves them. The middle is left to
 * the words. Exported to be drawn in a test.
 */
export const BREATH_SOURCE = `${FIELD_KIT}
uniform float u_breath;   // 0 breathed out, 1 full
uniform float u_on;       // 1 while someone breathes with it, 0 while it waits
float sq(float x) { return x * x; }
half4 main(float2 p) {
  float2 v = p - u_size * 0.5; float r = length(v); float half_ = min(u_size.x, u_size.y) * 0.5;
  if (r >= half_) { return lay(p, 0.0, 0.0); }
  float turn = r > 0.5 ? atan(v.y, v.x) : 0.0;
  float full = u_breath;
  float middle = half_ * mix(0.55, 0.70, full); float apart = half_ * mix(0.052, 0.165, full);
  float line = 0.0; float glow = 0.0;
  if (abs(r - middle) < apart * 1.35 + 14.0) {
    for (int k = 0; k < 9; k++) {
      float n = float(k);
      // Each winds three times round the ring, and a longer wave they all share keeps it from being a pattern.
      float a = turn * 3.0 + n * 0.69813 + u_t * 0.24; float b = turn * 2.0 - u_t * 0.13 + n * 0.12;
      float d = r - middle - apart * (sin(a) + 0.05 * sin(b));
      float steep = apart * (3.0 * cos(a) + 0.10 * cos(b)) / max(r, 1.0);
      // The half of its winding that is nearer the eye is brighter.
      float near = 0.5 + 0.5 * cos(a);
      d = abs(d) / sqrt(1.0 + steep * steep);
      float runs = comet(turn / 6.28318 - u_t * 0.045 + n * 0.381, 3.0) * u_on;
      float one = ink(d, 0.8 + 0.35 * near * full) * mix(0.72, 0.30 + 0.70 * near, full);
      line = max(line, one * (mix(0.40, 0.54, u_paper) + 0.34 * full + runs * mix(0.30, 0.6, full)));
      glow += exp(-d * d / 10.0) * (0.04 + runs * 0.22) * mix(0.35, 1.0, full);
    }
  }
  // The light the breath holds: over the ring and softly inside it.
  float held = mix(0.05, 0.30, full) * mix(0.6, 1.0, u_on);
  glow += held * exp(-sq((r - middle) / (half_ * 0.17)));
  glow += held * 0.42 * (1.0 - smoothstep(0.0, middle, r));
  // It is drawn in from around as the breath comes, and goes out again with it.
  glow += 0.11 * u_on * 4.0 * full * (1.0 - full) * exp(-sq((r - half_ * mix(0.94, 0.66, full)) / (half_ * 0.17)));
  return lay(p, glow * (1.0 - smoothstep(half_ * 0.70, half_, r)), line);
}
`;

export const breathEffect = () => lineEffect('breath', BREATH_SOURCE);
