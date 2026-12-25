import { PIECE_DAYS, ROAD_WAY } from '@/lib/day-road';
import { FIELD_KIT, lineEffect } from './light-lines';

const { from, wide, fine } = ROAD_WAY;
const float = (value: number) => (Number.isInteger(value) ? `${value}.0` : `${value}`);

/** One piece of the road through a series. y runs down the whole road, not the piece. */
const SOURCE = `${FIELD_KIT}
uniform float u_top;      // where this piece begins
uniform float u_sun;      // the middle of the sun
uniform float u_middle;   // and how far across it stands
uniform float u_end;      // the days end here, and the road goes on into the sun
uniform float u_rest;     // the stretch below that for days not written yet
uniform float u_seeds;    // and how many lights it has
uniform float u_row;
uniform float u_first;    // day 1
uniform float u_days;
uniform float u_from;     // the lowest day near this piece
uniform float u_day[${PIECE_DAYS}];  // the days from there up: 0 closed, 1 open, 2 read
uniform float u_here;     // the day being read
uniform float u_open;     // the road is lit up to here
uniform float u_told;     // how far the light has come: 0 to 1
uniform float2 u_press;   // a day under a finger, and how much
uniform float2 u_fades;   // the left and right edges are on the page, so the light has to end softly there

float way(float up) {
  return ${float(from)} + ${float(wide.by)} * sin(up * ${float(wide.turns)} + ${float(wide.start)}) + ${float(fine.by)} * sin(up * ${float(fine.turns)} + ${float(fine.start)});
}
// The road to the sun leaves its own way and bends to the middle of the page.
float to_sun(float y) { return 1.0 - smoothstep(u_sun + 10.0, u_end, y); }

half4 main(float2 at) {
  float2 p = float2(at.x, at.y + u_top);
  float glow = 0.0;
  float line = 0.0;
  float up = u_first - p.y;
  // The light comes from the day being read, up and down the road.
  // Far days count for less and less, so the light has reached every one of them in the end.
  float told = smoothstep(0.0, 0.5, u_told * 1.5 - (1.0 - exp(-abs(p.y - u_here) / 620.0)));
  float breath = 0.5 + 0.5 * sin(u_t * 1.1);

  // The sun over the last day. It is brighter once the road reaches it.
  float whole = 1.0 - step(u_sun + 1.0, u_open);
  float2 sv = p - float2(u_middle, u_sun);
  float sr = length(sv);
  float risen = smoothstep(0.1, 1.0, u_told);
  glow += (exp(-sr * sr / 21000.0) * mix(0.30, 0.46, whole) + exp(-sr * sr / 1500.0) * (0.16 + 0.05 * breath)) * risen;
  // On paper the sun is the light itself, not ink.
  float heart = (exp(-sr * sr / 300.0) * 0.9 + exp(-sr * sr / 70.0)) * risen;
  line += heart * (1.0 - u_paper * 0.86);
  glow += heart * u_paper;
  for (int j = 0; j < 3; j++) {
    float m = float(j);
    line += ink(abs(sr - 30.0 - m * 13.0 - 1.6 * sin(u_t * 0.7 - m * 0.9)), 0.8) * (0.34 - m * 0.09) * risen;
  }

  float bend = to_sun(p.y);
  float x = mix(way(up), u_middle, bend);
  // Lines close up where the road leans, so they keep an even width.
  float slope = (mix(way(up + 0.5), u_middle, to_sun(p.y - 0.5)) - mix(way(up - 0.5), u_middle, to_sun(p.y + 0.5)));
  float even = 1.0 / sqrt(1.0 + slope * slope);
  float lit = smoothstep(u_open - 26.0, u_open + 6.0, p.y);
  float foot = 1.0 - smoothstep(u_first + 6.0, u_first + 108.0, p.y);
  float into = smoothstep(u_sun + 22.0, u_sun + 62.0, p.y);
  float shown = foot * into * told;
  if (abs(p.x - x) < 90.0 && shown > 0.0) {
    for (int j = 0; j < 9; j++) {
      float m = float(j) - 4.0;
      float w = m * (mix(3.1, 1.3, bend) + (1.0 - foot) * 7.0) + sin(up * 0.021 - m * 0.8 - u_t * 0.35) * 1.3 * (1.0 - bend * 0.6);
      float run = comet(u_t * 0.05 - up * 0.0021 + m * 0.23, 5.0);
      float edge = abs(m) > 3.5 ? 1.6 : 1.0;
      line += ink(abs(p.x - x - w) * even, 0.85) * (mix(0.13, 0.40, lit) * edge + run * mix(0.16, 0.75, lit)) * shown;
    }
  }
  float side = (p.x - x) * even;
  glow += exp(-side * side / 900.0) * mix(0.02, 0.12, lit) * shown;

  // Days not written yet: small seeds up the road.
  if (u_seeds > 0.5) {
    float gap = u_rest / u_seeds;
    float k = clamp(floor((u_end + u_rest - p.y) / gap), 0.0, u_seeds - 1.0);
    float sy = u_end + u_rest - (k + 0.5) * gap;
    float2 v = float2(p.x - mix(way(u_first - sy), u_middle, to_sun(sy)), p.y - sy);
    line += exp(-dot(v, v) / 2.4) * 0.6 * told;
  }

  // The light around the day being read. It reaches past its own row.
  float2 hv = p - float2(way(u_first - u_here), u_here);
  float hr = length(hv);
  glow += smoothstep(9.0, 13.0, hr) * exp(-hr * hr / (1000.0 + breath * 420.0)) * 0.5 * told;

  // The day this height belongs to.
  float k = floor(up / u_row + 0.5);
  if (k > -0.5 && k < u_days - 0.5) {
    float dy = u_first - k * u_row;
    float2 v = float2(p.x - way(k * u_row), p.y - dy);
    float r = length(v);
    float state = 0.0;
    for (int j = 0; j < ${PIECE_DAYS}; j++) { if (abs(k + 1.0 - u_from - float(j)) < 0.5) { state = u_day[j]; } }
    float open = step(0.5, state);
    float read = step(1.5, state);
    float now = 1.0 - step(0.5, abs(dy - u_here));
    float held = u_press.y * (1.0 - step(0.5, abs(dy - u_press.x)));
    float size = mix(8.5, 10.0, now) + held * 2.0;
    float clear = ink(r, (size + 0.5) * 2.0) * told;
    line *= 1.0 - clear;
    glow *= 1.0 - clear;
    float core = max(read, now * open);
    line += core * exp(-r * r / mix(13.0, 24.0, max(now, held))) * 1.2 * told;
    line += ink(abs(r - size), 1.0) * mix(0.34, mix(0.8, 0.6, read), open) * told;
    line += ink(abs(r - size), 1.0) * now * 0.5 * told;
    glow += core * exp(-r * r / 180.0) * 0.24 * told;
    glow += held * exp(-r * r / 700.0) * 0.4 * told;
  }
  float ends_ = mix(1.0, smoothstep(0.0, 34.0, at.x), u_fades.x) * mix(1.0, 1.0 - smoothstep(u_size.x - 34.0, u_size.x, at.x), u_fades.y);
  return lay(p, glow, line) * ends_;
}
`;

export const dayRoadEffect = () => lineEffect('day-road', SOURCE);
