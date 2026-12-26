import { DUST_KIT, FIELD_KIT, lineEffect } from '@/components/light/light-lines';

/**
 * The sky behind a reader's library: stars at three depths, and one river of
 * light that goes through all of it, so the pictures stand along something. The
 * nearer a thing is, the more it moves with the finger.
 */
const SOURCE = `${FIELD_KIT}
${DUST_KIT}
uniform float u_x;        // how far the sky has been moved
uniform float u_told;     // how far the light has come: 0 to 1
uniform float2 u_ends;    // over how much of each side it fades, where the page goes on past it

float river(float x) { return 0.50 + 0.105 * sin(x * 0.0061 + 0.8) + 0.045 * sin(x * 0.0139 + 2.1); }

half4 main(float2 p) {
  float line = 0.0;
  float glow = 0.0;
  line += dust(p + float2(u_x * 0.12, 0.0), 34.0, 1.0) * 0.6;
  line += dust(p + float2(u_x * 0.26, 0.0), 58.0, 9.0) * 0.95;

  // The river: strands that part and close again.
  float x = p.x + u_x * 0.55;
  float mid = river(x) * u_size.y;
  float wide = 26.0 + 15.0 * sin(x * 0.0083 + 1.7);
  float off = p.y - mid;
  if (abs(off) < 190.0) {
    glow += exp(-off * off / 4600.0) * 0.15;
    for (int j = 0; j < 11; j++) {
      float m = float(j) - 5.0;
      float y = m * wide * 0.26 * sin(x * 0.0047 + m * 0.42 + u_t * 0.05) + 5.0 * sin(x * 0.017 + m * 1.9 + u_t * 0.16);
      float light = comet(x * 0.00135 - u_t * 0.018 + m * 0.37, 5.0);
      line += ink(abs(off - y), 0.65) * (0.17 + 0.62 * light) * (1.0 - abs(m) * 0.1);
    }
  }
  // It is quiet at the foot, where the words of the page begin.
  float foot = 1.0 - smoothstep(u_size.y - 46.0, u_size.y - 4.0, p.y);
  float head = smoothstep(0.0, 30.0, p.y);
  // It comes from the left, with a brighter stretch in front.
  float x01 = p.x / u_size.x;
  float sides = smoothstep(-1.0, u_ends.x, p.x) * smoothstep(-1.0, u_ends.y, u_size.x - p.x);
  float come = reached(x01, u_told) * foot * head * sides;
  float crest = (x01 - u_told * 1.9 + 0.35) / 0.2;
  float bright = 1.0 + 1.3 * exp(-crest * crest) * (1.0 - u_told);
  return lay(p, glow * come * bright * mix(1.0, 1.7, u_paper), line * come * bright);
}
`;

export const librarySkyEffect = () => lineEffect('library-sky', SOURCE);
