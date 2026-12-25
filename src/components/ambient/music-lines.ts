import { FIELD_KIT, lineEffect } from '@/components/light/light-lines';

/** How many parts of a song the lines are shaped by. The shader takes them four at a time. */
export const SONG_PARTS = 16;

/**
 * A song as strings of light. They lie close where it is quiet and open where
 * it is loud, all the way along, and turn slowly round each other while it
 * plays. The part that has been heard is lit, and the light at its front lifts
 * the strings as the music does. Exported to be drawn in a test.
 */
export const MUSIC_SOURCE = `${FIELD_KIT}
uniform float4 u_loud0;   // how loud the song is in each of its sixteen parts
uniform float4 u_loud1;
uniform float4 u_loud2;
uniform float4 u_loud3;
uniform float u_side;     // the room at each end, for the light to fall in
uniform float u_at;       // how much has been heard, 0 to 1
uniform float u_now;      // how loud it is this moment
uniform float u_on;       // 1 while it plays, 0 while it waits
uniform float u_held;     // 1 under a finger
uniform float u_shape;    // every song has its own
float sq(float x) { return x * x; }
// How loud the song is at s, with its parts run into one another so no string has a corner. What four of them add, and their say in it.
float2 part(float s, float first, float4 loud) {
  float4 off = float4(s * 16.0 - 0.5) - float4(first, first + 1.0, first + 2.0, first + 3.0);
  float4 say = exp(-off * off * 0.55);
  return float2(dot(say, loud), dot(say, float4(1.0)));
}
float loudAt(float s) {
  float2 all = part(s, 0.0, u_loud0) + part(s, 4.0, u_loud1) + part(s, 8.0, u_loud2) + part(s, 12.0, u_loud3);
  return all.x / all.y;
}
// How far the strings may stand from the middle.
float room(float s, float wide) {
  float x = clamp(min(s, 1.0 - s) / 0.24, 0.0, 1.0); float tied = x * x * x * (x * (x * 6.0 - 15.0) + 10.0);
  float here = exp(-sq((s - u_at) * wide / 44.0));
  return tied * (mix(0.42, 1.0, u_on) * (3.0 + 29.0 * loudAt(s)) + here * (8.0 * u_now * u_on + 4.0 * u_held));
}
// String n, from -1 to 1. The middle one is 0, and the light rides on it.
float string(float s, float n) {
  return 0.46 * sin(s * 9.0 - u_t * 0.55 + u_shape) + n * (0.30 + 0.62 * sin(s * 7.0 + u_t * 0.32 + u_shape * 2.0 + n * 0.5));
}
half4 main(float2 p) {
  float wide = u_size.x - u_side * 2.0; float middle = u_size.y * 0.5;
  float s = (p.x - u_side) / wide; float s2 = s + 1.0 / wide;
  float open = room(s, wide); float open2 = room(s2, wide); float up = p.y - middle;
  float heard = 1.0 - smoothstep(u_at - 5.0 / wide, u_at + 5.0 / wide, s);
  // The light it casts turns over more softly than the strings.
  float spill = (1.0 - smoothstep(u_at - 36.0 / wide, u_at + 14.0 / wide, s)) * smoothstep(0.0, 0.06, s); float apart = smoothstep(0.0, 0.10, s) * (1.0 - smoothstep(0.90, 1.0, s));
  float line = 0.0; float ahead = 0.0; float glow = 0.0;
  // Both ends go out softly, and the light has faded before its place ends.
  float open3 = room(u_at, wide);
  float2 v = float2(p.x - u_side - u_at * wide, up - open3 * string(u_at, 0.0)); float r = length(v);
  float tips = max(smoothstep(0.0, 10.0, min(p.x - u_side, u_size.x - u_side - p.x)), 1.0 - smoothstep(4.0, 12.0, r));
  if (s > 0.0 && s < 1.0 && abs(up) < open * 1.5 + 12.0) {
    for (int k = 0; k < 7; k++) {
      float n = float(k) / 3.0 - 1.0; float first = k == 3 ? 1.0 : 0.0;
      float y = open * string(s, n); float steep = open2 * string(s2, n) - y;
      float d = abs(up - y) / sqrt(1.0 + steep * steep);
      float runs = comet(s * 1.1 - u_t * (0.10 + 0.012 * float(k)) + float(k) * 0.381, 4.0) * u_on;
      // Paper takes more ink. Where strings meet, what is still to come gets no brighter.
      float one = ink(d, 0.9 + 0.6 * first) * max(first, apart) * tips;
      ahead = max(ahead, one * mix(0.18 + 0.13 * first, 0.30 + 0.18 * first, u_paper));
      line += one * (mix(0.34 + 0.40 * first, 0.50 + 0.40 * first, u_paper) + runs * 0.6);
      glow += exp(-d * d / 9.0) * (runs * 0.16 * apart + first * 0.10) * spill;
    }
    line = mix(ahead, line, heard);
    // Light lies between the strings that have been heard.
    glow += exp(-sq(up / (open * 0.8 + 3.0))) * 0.09 * spill;
  }
  // The light at the front of it.
  float size = 1.0 + 0.5 * u_held + 0.22 * u_now * u_on;
  glow += exp(-r * r / (190.0 * size * size)) * 0.46;
  line = max(line, clamp((3.6 * size - r) / u_px + 0.5, 0.0, 1.0));
  // Nothing of it is cut off at the sides.
  float edge = smoothstep(0.0, 9.0, min(p.x, u_size.x - p.x)) * smoothstep(0.0, 12.0, min(p.y, u_size.y - p.y));
  return lay(p, glow * edge, line);
}
`;

export const musicEffect = () => lineEffect('music', MUSIC_SOURCE);
