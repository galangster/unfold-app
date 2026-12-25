import type { SkRuntimeEffect } from '@shopify/react-native-skia';
import { FIELD_KIT, lineEffect } from './light-lines';

/**
 * The days of a short series as a road that climbs into the sun: nine
 * hairlines, lit where the reader has walked, with a mark for each day.
 */
export const FIRST_DAYS_ROAD = `
${FIELD_KIT}
uniform float u_zero;
uniform float u_row;
uniform float u_rise;
uniform float u_mid;
uniform float u_bend;
uniform float u_days;
uniform float u_today;    // the day that comes next; past the last when all are read
uniform float u_scroll;   // how far the page above it has moved
uniform float u_told;     // how much of it has come up
float bell(float d, float w) { return exp(-d * d / (w * w)); }
float way(float y) { return u_mid + u_bend * sin(y * 0.0125 + 0.7) + u_bend * 0.27 * sin(y * 0.027 + 2.0); }
float lean(float y) { return u_bend * (0.0125 * cos(y * 0.0125 + 0.7) + 0.00729 * cos(y * 0.027 + 2.0)); }
half4 main(float2 p) {
  float y = p.y + u_scroll;
  float top = u_zero - (u_days - 1.0) * u_row;
  float here = u_zero - (u_today - 1.0) * u_row;
  float glow = 0.0;
  float line = 0.0;

  float2 sun = float2(u_size.x * 0.52, top - u_rise);
  float far = length(float2(p.x, y) - sun);
  float below = max(y - top, 0.0) / 900.0;
  glow += exp(-far * far / 26000.0) * 0.55 + exp(-below * below) * 0.05;
  line += exp(-far * far / 420.0) * 0.95 + exp(-far * far / 90.0);

  // From the last day the road goes on into the sun.
  float up = 1.0 - smoothstep(top - u_rise, top - 10.0, y);
  float slope = lean(y);
  float x = mix(way(y), sun.x, up * up * (3.0 - 2.0 * up));
  float across = mix(1.0 / sqrt(1.0 + slope * slope), 0.6, sin(3.14159 * up));
  float walked = smoothstep(here - 26.0, here + 6.0, y);
  float foot = 1.0 - smoothstep(u_zero + 4.0, u_zero + 58.0, y);
  float into = smoothstep(top - u_rise - 12.0, top - u_rise * 0.75, y);
  float told = smoothstep(0.0, 1.0, u_told * 2.0 - abs(y - here) / 900.0);
  if (abs(p.x - x) < 60.0 && foot > 0.0 && into > 0.0) {
    for (int j = 0; j < 9; j++) {
      float m = float(j) - 4.0;
      float wide = mix(3.1, 1.2, up) + (1.0 - foot) * 4.0;
      float aside = m * wide + sin(y * 0.021 + m * 0.8 + u_t * 0.35) * 1.3;
      float run = comet(y * 0.0021 + u_t * 0.05 + m * 0.23, 5.0);
      float edge = abs(m) > 3.5 ? 1.7 : 1.0;
      line += ink(abs(p.x - x - aside) * across, 0.85) * (mix(0.12, 0.40, walked) * edge + run * mix(0.18, 0.75, walked)) * foot * into * told;
    }
  }
  glow += bell(p.x - x, 30.0) * walked * 0.12 * foot * told;

  float solid = 0.0;
  float k = floor((u_zero - y) / u_row + 0.5);
  if (k >= 0.0 && k < u_days) {
    float dayY = u_zero - k * u_row;
    float r = length(float2(p.x - way(dayY), y - dayY));
    float day = k + 1.0;
    float past = step(day, u_today - 0.5);
    float now = 1.0 - step(0.5, abs(day - u_today));
    solid = ink(r, mix(17.0, 20.0, now));
    line *= 1.0 - solid;
    glow *= 1.0 - solid;
    line += (past * exp(-r * r / 14.0) * 1.05 + now * exp(-r * r / 26.0) * 1.3) * told;
    line += ink(abs(r - mix(8.5, 10.0, now)), 1.0) * (past * 0.55 + now * 0.9 + (1.0 - past) * (1.0 - now) * 0.34) * told;
    glow += past * exp(-r * r / 190.0) * 0.22 * told;
  }
  // The day that comes next breathes.
  if (u_today < u_days + 0.5) {
    float breath = 0.5 + 0.5 * sin(u_t * 1.1);
    float2 off = float2(p.x - way(here), y - here);
    float near = dot(off, off);
    glow += smoothstep(9.0, 13.0, sqrt(near)) * exp(-near / (1000.0 + breath * 460.0)) * 0.5 * told * (1.0 - solid);
  }
  return lay(p, glow * (1.0 + u_paper * 0.25), line);
}
`;

/** Null on a phone that can't draw it, where the page goes without. */
export function firstDaysRoadEffect(): SkRuntimeEffect | null {
  return lineEffect('first-days-road', FIRST_DAYS_ROAD);
}
