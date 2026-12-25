import { DAY_FADE, PAGE_FADE } from '@/lib/series-plate';
import { lineEffect } from './light-lines';

/** The same steps the printed drawing fades by, for the graphics chip. */
const fade = (name: string, steps: readonly (readonly [number, number])[]) => {
  const n = (value: number) => value.toFixed(4);
  return `float ${name}(float x) {
  ${steps.slice(1).map(([at, much], i) => `if (x < ${n(at)}) { return mix(${n(steps[i][1])}, ${n(much)}, clamp((x - ${n(steps[i][0])}) / ${n(at - steps[i][0])}, 0.0, 1.0)); }`).join('\n  ')}
  return ${n(steps[steps.length - 1][1])};
}`;
};

/** The lines of the pages. Light goes out over them from the fold, and now and then a little more follows it. */
const PAGES = `
uniform float2 u_across;  // the edges of the book
uniform float3 u_ink;
uniform float u_open;     // how far the light has gone out: 0 to 1
uniform float u_t;
uniform float u_moves;
${fade('lies', PAGE_FADE)}
half4 main(float2 p) {
  float x = (p.x - u_across.x) / (u_across.y - u_across.x);
  float out1 = abs(x - 0.5) * 2.0;
  float come = 1.0 - smoothstep(u_open * 1.5 - 0.5, u_open * 1.5, out1);
  float at = (out1 - fract(u_t / 9.0) * 1.9 + 0.3) / 0.16;
  float a = min(1.0, lies(x) * (1.0 + 0.55 * u_moves * exp(-at * at)) ) * come;
  return half4(half3(u_ink * a), a);
}
`;

/** The lines of some of the days. A light leads each one up, and later small ones go the same way. */
const DAYS = `
uniform float2 u_climb;   // the heights of the fold and of the top of the picture
uniform float3 u_ink;
uniform float u_up;       // how far they have come: 0 to 1
uniform float u_t;        // one light goes up in each whole step of it
uniform float u_moves;
uniform float u_halo;     // 1 for the glow around the lights, without the lines
${fade('rests', DAY_FADE)}
// A small light at a height, with its tail below it.
float lamp(float h, float at, float tail) {
  float d = h - at;
  return d > 0.0 ? exp(-d * d / 0.00016) : exp(d / tail);
}
half4 main(float2 p) {
  float h = (p.y - u_climb.x) / (u_climb.y - u_climb.x);
  float front = u_up * 1.16;
  float come = 1.0 - smoothstep(front - 0.10, front, h);
  float leads = lamp(h, front - 0.05, 0.09) * smoothstep(0.0, 0.12, u_up) * (1.0 - smoothstep(0.8, 1.0, u_up));
  float at = fract(u_t) * 1.5;
  float later = lamp(h, at, 0.06) * smoothstep(0.03, 0.2, h) * (1.0 - smoothstep(1.0, 1.3, at)) * u_moves;
  float lights = max(leads, later * 0.85);
  float a = clamp(mix(rests(clamp(h, 0.0, 1.0)) + lights, lights * lights * 0.085, u_halo), 0.0, 1.0) * come;
  return half4(half3(u_ink * a), a);
}
`;

export const pagesEffect = () => lineEffect('plate-pages', PAGES);
export const daysEffect = () => lineEffect('plate-days', DAYS);
