import { FIELD_KIT } from '@/components/light/light-lines';

/** One way a day opens, as the graphics chip draws it. */
export interface SceneSource {
  /** Its own uniforms and functions. */
  helpers: string;
  /**
   * What it does to the light at `here`. It sets the values of `LOOK`; the kit
   * turns them into a color and puts the words in it.
   */
  body: string;
  /** The words of the title lie about the scene until they are found. */
  scattered?: boolean;
}

/**
 * What every scene is told. Lists travel as matrices, one entry a column.
 */
const TOLD = `
uniform shader words;      // a picture of the title and the quiet words around it
uniform shader page;       // a picture of the reading
uniform float2 u_has;      // whether each picture is there yet
uniform float3 u_ink;      // the color words are set in
uniform float u_cx;        // the middle of the scene
uniform float u_told;      // how far the light has come in, 0 to 1
uniform float u_g;         // how far the touch has brought it, 0 to 1
uniform float u_open;      // the day opening, 0 to 1
uniform float u_fade;      // the finished reading over all of it, 0 to 1
uniform float2 u_from;     // where it opens from
uniform float2 u_finger;
uniform float u_held;      // a finger is down
uniform float2 u_rise;     // how far the title has come from where it waits
uniform float2 u_lands;    // how far that is once it lies where it is read
uniform float4 u_title;    // where the title and its quiet words stand: middle, half size
uniform float4 u_name;     // the title alone: left, top, right, foot
uniform float2 u_pair;     // two hands' worth: the leaves of the door, or the two sides of the page
uniform float u_lean;      // how far the thumb has drifted to a side
uniform float u_beat;      // a knock: 1, then gone
`;

const HELPERS = `
float square(float x) { return x * x; }
// Two lights on one place, with no seam where they meet.
float both(float a, float b) { return 1.0 - (1.0 - clamp(a, 0.0, 1.0)) * (1.0 - clamp(b, 0.0, 1.0)); }
float scatter(float2 p) { return fract(52.9829189 * fract(dot(p, float2(0.06711056, 0.00583715)))); }
// Stars, few and small, down to \`foot\`.
float stars(float2 p, float foot) {
  float2 c = floor(p / 46.0);
  float2 o = float2(scatter(c * 7.13 + 3.0), scatter(c * 3.71 + 11.0)) * 0.8 + 0.1;
  float on = step(0.60, scatter(c * 5.3 + 1.7));
  float d = length(p - (c + o) * 46.0);
  return on * (ink(d, 1.4) * 0.6 + exp(-d * d / 6.0) * 0.10) * (0.45 + 0.4 * sin(u_t * 0.6 + scatter(c) * 30.0)) * (1.0 - smoothstep(foot - 120.0, foot, p.y));
}
// 1 inside a box: left, top, right, foot.
float within(float2 p, float4 box) { return step(box.x, p.x) * step(p.x, box.z) * step(box.y, p.y) * step(p.y, box.w); }
// What is set on a picture of the page: its color, and how much of it covers the page.
float4 setOn(float3 picture) {
  float3 off = picture - u_page;
  float cover = clamp(length(off) / length(u_ink - u_page), 0.0, 1.0);
  return cover < 0.012 ? float4(u_ink, 0.0) : float4(u_page + off / cover, cover);
}
// At its very edge a picture runs out into black, so that is left off.
float pictured(float2 p) { return within(p, float4(1.0, 1.0, u_size - 1.0)); }
float4 waiting(float2 p) { return setOn(words.eval(p).rgb) * float4(1.0, 1.0, 1.0, u_has.x * pictured(p)); }
// The title is left out here, where it will lie and where it is now: it goes to its place by itself.
float4 reading(float2 p) {
  float title = max(within(p - u_lands, u_name), within(p - u_rise, u_name));
  return setOn(page.eval(p).rgb) * float4(1.0, 1.0, 1.0, u_has.y * pictured(p) * (1.0 - title));
}
// 1 while the title is still on its way, 0 once it lies where it is read.
float toGo() { return smoothstep(0.0, 4.0, length(u_lands - u_rise)); }
`;

const LOOK = `
  float glow = 0.0;            // light in the air
  float line = 0.0;            // light in the lines
  float core = 0.0;            // white at the heart of it
  float wave = 0.0;            // the light the reading comes in
  float keep = 1.0;            // what is left of the scene
  float shown = 0.0;           // how much of the reading is here
  float young = 0.0;           // how new it is: gold first
  float2 at = here;            // where it is read from
  float lit = 0.62;            // light on the title
  float2 ripple = float2(0.0); // the words, moved by water
  float quietly = 1.0;         // the quiet words
`;

/** Only where the title lies about: the light that finds it, and how far it falls. */
const LIGHT_CARRIED = `
  float2 lampAt = here;
  float lampReach = 1.0;
`;

const TITLE_STANDS = `
  float apart = toGo();
  float2 on = here - u_rise + ripple;
  float4 title = waiting(on);
  title.a *= within(on, u_name) * mix(clamp(lit, 0.0, 1.0), 1.0, smoothstep(0.0, 0.5, u_open));
  title.a *= reached(clamp((on.x - u_name.x) / max(u_name.z - u_name.x, 1.0), 0.0, 1.0), u_told);
`;

const TITLE_LIES_ABOUT = `
  float4 title = float4(u_ink, 0.0);
  float home = smoothstep(0.0, 0.30, u_open);
  float apart = max(toGo(), 1.0 - home);
  for (int i = 0; i < 4; i++) {
    float4 box = u_chunks[i];
    if (box.z <= box.x) continue;
    float4 lies = u_places[i];
    float2 on = here - mix(lies.xy, u_rise, home);
    if (within(on, box) < 0.5) continue;
    float close = exp(-square(length((here - lampAt) * float2(1.0, 1.2)) / lampReach) * 0.85);
    float4 piece = waiting(on);
    piece.a *= mix(max(close * 0.95, 0.05), 1.0, lies.z) * u_told;
    if (piece.a > title.a) title = piece;
  }
`;

const finish = (hush: string) => `
  // Whatever the size of the page, all of it stands at the end, and nothing else does.
  float stands = smoothstep(0.86, 1.0, u_open);
  shown = mix(shown, 1.0, stands);
  at = mix(at, here, stands);
  young *= 1.0 - stands;
  wave *= 1.0 - stands;
  keep *= 1.0 - stands;
  line *= 1.0 - stands;
  // The lines step back from the title.
  float2 beside = max(abs(here - u_rise - u_title.xy) - u_title.zw, 0.0);
  line *= 1.0 - ${hush} * exp(-dot(beside, beside) / 420.0);
  float3 color = mix(u_page, u_light, clamp(both(glow * keep, wave), 0.0, 1.0));
  color = mix(color, u_line, clamp(line, 0.0, 1.0));
  float hot = clamp(core * keep, 0.0, 1.0);
  color = mix(color, mix(u_light * 1.06, float3(1.0, 0.985, 0.95), hot), hot);
  // Words come up in the light, gold first.
  float4 day = reading(at);
  color = mix(color, mix(day.rgb, u_line, clamp(young, 0.0, 1.0) * 0.6), day.a * clamp(shown, 0.0, 1.0));
  // A title that is still on its way when the reading fades up is gone, with its quiet words, before the one on the page comes.
  // Crossing over would show it in two places.
  apart *= u_has.y;
  float leaves = 1.0 - apart * smoothstep(0.0, 0.5, u_fade);
  color = mix(color, title.rgb, title.a * leaves);
  float4 small = waiting(here + ripple);
  small.a *= (1.0 - within(here + ripple, u_name)) * quietly * (1.0 - smoothstep(0.0, 0.22, u_open)) * smoothstep(0.45, 0.9, u_told);
  color = mix(color, small.rgb, small.a * leaves);
  // Or the reading comes up in place over a scene that stays as it is.
  float comes = 1.0 - apart * within(here - u_lands, u_name) * (1.0 - smoothstep(0.5, 1.0, u_fade));
  color = mix(color, mix(u_page, page.eval(here).rgb, pictured(here) * comes), u_fade * u_has.y);
  return half4(half3(color + grain(here)), 1.0);
`;

/** The whole shader of one scene. Its values are locals of \`main\`: a phone's graphics chip has no globals of its own to share. */
export const sceneSource = ({ helpers, body, scattered }: SceneSource) => `
${FIELD_KIT}${TOLD}${HELPERS}${helpers}
half4 main(float2 here) {${LOOK}${scattered ? LIGHT_CARRIED : ''}  {${body}  }
${scattered ? TITLE_LIES_ABOUT : TITLE_STANDS}${finish(scattered ? '0.0' : '0.66')}}
`;
