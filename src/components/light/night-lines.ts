import { FIELD_KIT, lineEffect } from './light-lines';

/**
 * The stars turning over the place where the day's light went down, each with
 * the thread of its way behind it: "He determines the number of the stars and
 * calls them each by name" (Psalm 147:4). They stand on rings around that
 * place, so a point of the page only asks the three rings nearest to it.
 */
export const NIGHT = `${FIELD_KIT}
uniform float2 u_pole;    // where the light goes down, and what the stars turn around
uniform float3 u_star;    // the color of a star
uniform float2 u_words;   // the words: where they begin and end, from the top
uniform float u_sun;      // how far the light has gone down: 0 to 1
uniform float u_last;     // what is left of it then
uniform float u_out;      // how far the stars have come out, from the top: 0 to 1
uniform float u_way;      // how long the threads have grown: 0 to 1

float chance(float n) { return fract(sin(n * 127.1) * 4375.5453); }

half4 main(float2 p) {
  float2 v = p - u_pole;
  float r = length(v);
  float tall = u_size.y;

  // The light sinks under the foot of the page and leaves its color there.
  float wide = min(u_size.x, 620.0);
  float2 s = p - float2(u_pole.x, mix(tall * 0.72, tall * 1.06, u_sun));
  float day = exp(-dot(s, s) / (wide * wide * 0.42)) * mix(0.42, u_last, u_sun);

  // Behind the words no thread runs and a star is only a faint point. On paper that would be a speck beside a letter, so there is none.
  float words = smoothstep(u_words.x - 80.0, u_words.x - 8.0, p.y) * (1.0 - smoothstep(u_words.y + 8.0, u_words.y + 80.0, p.y));
  float high = 1.0 - smoothstep(tall * 0.62, tall * 0.92, p.y);
  float line = 0.0;
  float star = 0.0;
  float glow = day;
  if (high > 0.0 && r > 40.0) {
    float turn = atan(v.x, -v.y);
    float gap = 15.0;
    float ring = floor(r / gap);
    for (int j = -1; j < 2; j++) {
      float n = ring + float(j);
      if (n < 3.0) { continue; }
      float at = (n + 0.5 + (chance(n) - 0.5) * 0.7) * gap;
      float off = abs(r - at);
      // One star to each part of a ring, and more of them on the long rings.
      float parts = floor(2.0 + n * gap / 130.0);
      float part = 6.2831853 / parts;
      // Each ring turns at its own pace, a little apart from the next.
      float around = turn - u_t * (0.012 + 0.003 * chance(n + 7.0)) + chance(n + 3.0) * 6.2831853;
      float k = floor(around / part);
      float seed = n * 17.0 + mod(k, parts);
      float place = (0.62 + 0.3 * chance(seed)) * part;
      float along = (around - k * part) - place;
      float bright = 0.35 + 0.65 * chance(seed + 5.0);
      float mine = smoothstep(0.0, 0.25, u_out * 1.25 - 0.9 * clamp(p.y / (tall * 0.8), 0.0, 1.0) - 0.1 * chance(seed + 2.0));
      float shine = bright * (0.72 + 0.28 * sin(u_t * (0.5 + 0.7 * chance(seed + 1.0)) + seed)) * mine * high;
      // The star itself.
      float d = length(float2(off, along * r));
      float size = 0.55 + 0.85 * bright * bright;
      star += clamp((size + u_px * 0.5 - d) / u_px, 0.0, 1.0) * shine * mix(1.0, 0.3 * (1.0 - u_paper), words);
      glow += exp(-d * d / 26.0) * 0.20 * shine * bright * (1.0 - words);
      // Its thread, which thins out behind it.
      if (along < 0.0) {
        float back = -along * r;
        float trail = (110.0 + 170.0 * chance(seed + 4.0)) * u_way;
        float thread = exp(-back / max(1.0, trail * 0.42)) * (1.0 - smoothstep(0.55, 1.0, -along / place));
        line += ink(off, 0.8) * thread * (0.25 + 0.42 * bright) * mine * high * (1.0 - words);
      }
    }
  }
  float side = smoothstep(0.0, 0.05, p.x / u_size.x) * (1.0 - smoothstep(0.95, 1.0, p.x / u_size.x));
  float3 col = mix(u_page, u_light, clamp(glow, 0.0, 1.0));
  col = mix(col, u_line, clamp(line * side, 0.0, 1.0));
  col = mix(col, u_star, clamp(star, 0.0, 1.0));
  return half4(half3(col + grain(p)), 1.0);
}
`;

export const nightEffect = () => lineEffect('Night', NIGHT);
