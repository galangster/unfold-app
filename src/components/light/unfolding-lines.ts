import { FIELD_KIT, lineEffect } from './light-lines';

/** How many strands stand to a side. */
export const STRANDS = 14;

/**
 * Strands of light that stand folded over one light and open to both sides,
 * like the pages of a book: "The unfolding of your words gives light" (Psalm
 * 119:130). A strand is told by its angle from upright at each distance from
 * the light, so one pass finds them all.
 */
export const UNFOLDING = `${FIELD_KIT}
uniform float2 u_base;    // the light, where every strand begins
uniform float u_reach;    // how far the ones that lie down go
uniform float2 u_words;   // the words over it: half their width, and their foot
uniform float u_halo;    // the light on the page around it: 0 where something else gives it
uniform float u_open;     // 0 folded, 1 open
uniform float u_told;     // how far the light has come: 0 to 1

half4 main(float2 p) {
  float2 v = float2(abs(p.x - u_base.x), u_base.y - p.y);
  float left = step(p.x, u_base.x);
  float r = length(v);
  float far = r / u_reach;
  float breath = 0.5 + 0.5 * sin(u_t * 0.8);
  float glow = exp(-far * far * 0.86) * (0.19 + 0.04 * breath) * u_halo * smoothstep(0.0, 0.4, u_told);
  float line = 0.0;
  if (far < 2.5 && far > 0.02) {
    // Upright is 0, out to the side a quarter of a turn, and on past it.
    float turn = atan(v.x, v.y);
    // No line runs behind the words or comes out above them. It goes out below, and only beside them it stands.
    float over = 1.0 - smoothstep(u_words.y, u_words.y + 44.0, p.y);
    float clear = 1.0 - over * (1.0 - smoothstep(u_words.x, u_words.x + 26.0, v.x));
    // Nor where the words leave it no room, nor behind the clock at the top.
    clear *= smoothstep(0.3, 0.7, (u_base.y - u_words.y) / u_reach) * smoothstep(44.0, 130.0, p.y);
    float at = p.x / u_size.x;
    float all = reached(clamp(far * 0.42, 0.0, 1.0), u_told) * smoothstep(0.02, 0.14, far)
      * clear * smoothstep(0.0, 0.12, at) * (1.0 - smoothstep(0.88, 1.0, at));
    // None ever lies this far down.
    if (all > 0.0 && turn < 2.1) {
      // Folded they stand up together. Open, each lies down further than the one before it, and more the further out.
      float bend = 1.10 - 1.02 * exp(-far * 1.5);
      float opened = mix(0.12, 1.0, u_open);
      float tall = max(1.0, u_base.y - u_words.y);
      for (int j = 0; j < ${STRANDS}; j++) {
        float m = float(j);
        float k = (m + 0.5) / ${STRANDS}.0;
        float sway = sin(far * 1.4 + k * 4.0 + left * 0.9 - u_t * 0.20) * 0.026 + sin(far * 2.0 + m * 2.4 - u_t * 0.26) * 0.010;
        float d = abs(turn - k * 1.68 * opened * bend - sway * far * mix(0.4, 1.0, u_open)) * r;
        // The ones that rise beside the words are the longest.
        float till = 1.24 + 1.20 * exp(-(k - 0.28) * (k - 0.28) / 0.036) - 0.12 * k;
        float shown = all * (1.0 - smoothstep(till * 0.42, till, far));
        // One that comes up under the words ends there, and is not seen again above them.
        if (over > 0.0) {
          float lean = k * 1.68 * opened * (1.10 - 1.02 * exp(-tall / u_reach * 1.5));
          lean = k * 1.68 * opened * (1.10 - 1.02 * exp(-tall / (u_reach * max(0.2, cos(lean))) * 1.5));
          shown *= 1.0 - over * (1.0 - smoothstep(u_words.x + 14.0, u_words.x + 40.0, tall * sin(lean) / max(0.2, cos(lean))));
        }
        float run = comet(far * 0.36 - u_t * 0.05 + m * 0.37 + left * 0.2, 4.0);
        line += ink(d, 0.9) * (0.22 + 0.62 * run) * shown;
        glow += exp(-d * d / 70.0) * (0.010 + 0.050 * run) * shown;
      }
    }
  }
  return lay(p, glow, line);
}
`;

export const unfoldingEffect = () => lineEffect('Unfolding', UNFOLDING);
