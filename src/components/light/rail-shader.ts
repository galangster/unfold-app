import { VISIBLE_TAB_COUNT } from '@/lib/visible-tabs';
import { PLACE_SIGNS } from './lamp-shader';
import { FIELD_KIT, lineEffect } from './light-lines';

/** The signs of the places under each other, and the small light they fold into. Only what it draws is solid. */
export const RAIL_SOURCE = `${FIELD_KIT}
uniform float2 u_first;     // the middle of the first sign
uniform float u_row;        // from one sign to the next
uniform float u_scale;
uniform float u_folded;     // 1 draws the small light in place of the signs
uniform float u_near[${VISIBLE_TAB_COUNT}];    // how lit each sign is
uniform float u_since[${VISIBLE_TAB_COUNT}];   // for how many seconds the light has been at each; below 0 the signs hold still
${PLACE_SIGNS}
half4 main(float2 p) {
  float glow = 0.0;
  float line = 0.0;
  if (u_folded > 0.5) {
    // The lamp at rest, small: a light in its ring. The ring goes as it opens.
    float r = length(p - u_first);
    float open = u_near[0];
    line = exp(-r * r / mix(7.0, 12.0, open)) * 1.2 + ink(abs(r - 11.0 - open * 4.0), 0.9) * (0.6 - open * 0.4);
    glow = exp(-r * r / mix(110.0, 220.0, open)) * mix(0.34, 0.5, open) * (1.0 - smoothstep(12.0, 23.0, r));
  } else {
    for (int k = 0; k < ${VISIBLE_TAB_COUNT}; k++) {
      float near = u_near[k];
      float2 q = float2(p.x - u_first.x, u_first.y + u_row * float(k) - p.y) / u_scale;
      // It ends before the row does, so no edge cuts it.
      glow += exp(-dot(q, q) / 190.0) * near * 0.34 * (1.0 - smoothstep(11.0, 20.5, length(q)));
      if (abs(q.x) < 20.0 && abs(q.y) < 18.0) {
        // The companion looks to the page beside it.
        line += sign_of(k, q, u_since[k] < 0.0 ? 0.0 : near, max(u_since[k], 0.0), float2(-30.0, 8.0)) * (0.82 + u_paper * 0.1 + near * 0.3);
      }
    }
  }
  glow = clamp(glow * (1.0 + u_paper * 0.25), 0.0, 1.0);
  line = clamp(line, 0.0, 1.0);
  float3 col = u_light * glow;
  col = col * (1.0 - line) + u_line * line;
  float a = 1.0 - (1.0 - glow) * (1.0 - line);
  return half4(half3(clamp(col + grain(p) * a, 0.0, a)), a);
}
`;

export const railEffect = () => lineEffect('rail', RAIL_SOURCE);
