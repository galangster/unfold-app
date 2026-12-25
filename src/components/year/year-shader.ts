import { DUST_KIT, FIELD_KIT, lineEffect } from '@/components/light/light-lines';
import { DAYS_IN_RING } from '@/lib/church-year';
import { RING_LAMPS, type RingPlace } from '@/lib/church-year-ring';

/**
 * The year as a ring of 365 lines of light, taller where the days are higher.
 * From far it is a circle with today at its top; from near it is a horizon with
 * one day on it. The heights come in as a small picture, one column for each
 * day (`ringPixels`), and the great days as places, since each has a light at its
 * end that shines past its own line.
 */
export const YEAR_RING = `${FIELD_KIT}
${DUST_KIT}
uniform shader u_days;
uniform float2 u_c;       // the middle of the ring
uniform float u_R;
uniform float u_len;      // how tall a line of 1 stands
uniform float u_turn;     // the day at the top
uniform float u_near;     // 0 from far, 1 from near
uniform float u_up;       // how far the light has come round
uniform float u_live;     // how high the day at the top is
uniform float u_mix;      // from the first way of keeping the year to the second
uniform float u_half;     // from the middle of the ring to the side of its page
uniform float u_wide;     // how wide the page is against a phone
uniform float2 u_tips[${RING_LAMPS * 2}];  // where each great day's light stands: the first way's, then the second's

const float N = ${DAYS_IN_RING}.0;
const float TURN = 6.2831853;

float row(float at, float which) { return mix(u_days.eval(float2(at, which + 0.5)).r, u_days.eval(float2(at, which + 1.5)).r, u_mix); }
// Every line breathes a little, each in its own time. lampTips breathes the same way.
float breath(float day) { return 1.0 + 0.05 * sin(u_t * 0.7 + day * 0.31) + 0.03 * sin(u_t * 0.43 - day * 0.17); }
float tall(float day, float h) { return u_len * (0.06 + h * breath(day)); }

float2 lamp(float2 p, float2 tip, float size) {
  float2 to = p - tip;
  float d = dot(to, to) / (size * size);
  if (d > 260.0) { return float2(0.0); }
  return float2(exp(-d / 46.0) * 0.42, exp(-d) * 1.3 + exp(-d / 7.0) * 0.35);
}

half4 main(float2 p) {
  float2 e = p - u_c;
  float r = length(e);
  float inside = u_R - r;
  if (inside > 64.0) { return lay(p, 0.0, 0.0); }

  float an = atan(e.x, -e.y);
  float step_ = TURN / N;
  // Which day this place belongs to. u_turn stands at the top.
  float pos = an / step_ + u_turn;
  float id = floor(pos + 0.5);
  float slot = mod(id + N, N);
  float back = abs(id - u_turn);
  // Lit from the top outward as the page opens.
  float shown = smoothstep(0.0, 0.10, u_up * 1.12 - abs(an) / 3.1416);
  float far_ = e.x / (190.0 * u_wide);
  // From near it goes out toward the edges of its page, which can be the first of two.
  float page = 1.0 - smoothstep(0.88, 1.12, abs(e.x) / u_half) * u_near;
  float seen = page * mix(1.0, exp(-far_ * far_ * far_ * far_) * 0.9 + 0.1, u_near);

  float line = 0.0;
  float glow = 0.0;

  // The line of the day.
  float h = row(slot + 0.5, 0.0);
  float len = tall(id, h) * shown;
  float up = (r - u_R) / max(len, 0.001);
  if (up >= 0.0 && up < 1.0) {
    float side = abs(r * sin(an - (id - u_turn) * step_));
    float now = exp(-back * back / mix(1.2, 0.35, u_near));
    float body = 1.0 - smoothstep(0.96, 1.0, up);
    float fade = mix(0.62, 0.40, up) + 0.38 * h;
    float run = comet(an / TURN * 2.0 - u_t * 0.03, 3.0);
    line += ink(side, mix(0.95, 1.5, u_near) + now * 0.85) * body * (fade * (0.55 + 0.35 * run) + now * 0.5) * seen;
    line += ink(side, 1.4) * body * now * 0.75 * (1.0 - up * 0.4);
  }

  // The great days carry a light at their end.
  float size = mix(1.5, 2.6, u_near);
  float2 lit = float2(0.0);
  if (-inside < u_len * 1.2 + 44.0) {
    if (u_mix < 1.0) { for (int k = 0; k < ${RING_LAMPS}; k++) { lit += lamp(p, u_tips[k], size) * (1.0 - u_mix); } }
    if (u_mix > 0.0) { for (int k = 0; k < ${RING_LAMPS}; k++) { lit += lamp(p, u_tips[k + ${RING_LAMPS}], size) * u_mix; } }
  }
  glow += lit.x * shown * seen;
  line += lit.y * shown * seen;

  // Light gathers where the days are high.
  float hs = row(mod(pos + N, N) + 0.5, 2.0);
  float over = max(-inside, 0.0);
  glow += exp(-over / (u_len * (0.18 + hs * 0.9))) * hs * mix(0.62, 0.42, u_near) * smoothstep(-1.0, 1.0, -inside) * shown * seen;
  float2 top = float2(e.x, p.y - (u_c.y - u_R));
  glow += exp(-dot(top, top) / mix(700.0, 5200.0 * u_wide, u_near)) * mix(0.10, 0.30, u_near) * u_up * (0.45 + u_live) * step(0.0, -inside);

  // The ring itself, and its quiet companions inside.
  line += ink(abs(inside), 1.3) * (0.34 + 0.5 * exp(-e.x * e.x / mix(1500.0, 9000.0 * u_wide, u_near)) * step(e.y, 0.0) + comet(an / TURN - u_t * 0.04, 3.0) * 0.5) * shown * page;
  if (inside > 0.0) {
    for (int k = 1; k < 5; k++) {
      float i = float(k);
      float way = mod(i, 2.0) < 1.0 ? 1.0 : -1.0;
      float off = abs(inside - i * mix(5.0, 9.0, u_near) - i * i * 0.6);
      line += ink(off, 0.8) * (0.13 + comet(an / TURN * way - u_t * 0.03 + i * 0.3, 5.0) * 0.5) * (1.0 - i * 0.2) * shown * mix(1.0, exp(-e.x * e.x / (16000.0 * u_wide)), u_near);
    }
  } else {
    // A quiet sky past the lines.
    line += dust(p, 44.0, 3.0) * 0.42 * (1.0 - hs) * smoothstep(u_len * 0.8, u_len * 1.3, over) * u_up;
  }
  return lay(p, glow * mix(1.0, 1.7, u_paper), line);
}
`;

const TURN = Math.PI * 2;
const NOWHERE = -9999;

/** Where the lights of the great days stand now, worked out once a frame and not for every pixel. */
export function lampTips(lamps: readonly number[], { radius, top, length }: RingPlace, middle: number, turn: number, up: number, seconds: number): number[] {
  'worklet';
  const tips: number[] = [];
  for (let i = 0; i < lamps.length; i += 2) {
    const day = lamps[i];
    const height = lamps[i + 1];
    if (height < 0) {
      tips.push(NOWHERE, NOWHERE);
      continue;
    }
    const angle = ((day - turn) / DAYS_IN_RING) * TURN;
    // The light goes up its line as the line is lit.
    const off = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) / Math.PI;
    const lit = Math.max(0, Math.min(1, (up * 1.12 - off) / 0.1));
    const breath = 1 + 0.05 * Math.sin(seconds * 0.7 + day * 0.31) + 0.03 * Math.sin(seconds * 0.43 - day * 0.17);
    const out = radius + length * (0.06 + height * breath) * lit * lit * (3 - 2 * lit);
    tips.push(middle + Math.sin(angle) * out, top + radius - Math.cos(angle) * out);
  }
  return tips;
}

export const yearEffect = () => lineEffect('year', YEAR_RING);
