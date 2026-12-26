import { GIVES_WAY, NICHE } from '@/lib/prayer-wall';
import { FIELD_KIT, lineEffect } from './light-lines';

/** A number of the wall, as a shader writes it. */
const unit = (of: number) => of.toFixed(1);

/** The brightest part of a flame or a morning, and how light, line and heart come together into one color. */
const LAY = `
half4 layLit(float2 p, float3 lit) {
  float3 col = mix(u_page, u_light, clamp(lit.x, 0.0, 1.0));
  col = mix(col, u_line, clamp(lit.y, 0.0, 1.0));
  col = mix(col, float3(1.0, 0.97, 0.90), clamp(lit.z, 0.0, 1.0));
  return half4(half3(col + grain(p)), 1.0);
}
`;

/** Everything is measured in the lamp's own units: a niche is 72 wide and 94 tall, however large it is drawn. `u_zoom` is points to a unit. */
const LAMP_KIT = `
uniform float u_zoom;
// The ink of a line, for a distance in those units.
float lineIn(float d, float w) { return clamp((w * 0.5 + u_px * 0.5 - d * u_zoom) / u_px, 0.0, 1.0); }
float arch(float2 l, float w, float h) {
  float y = l.y - (h - w);
  return y > 0.0 ? length(float2(l.x, y)) - w : max(abs(l.x) - w, -l.y);
}
// Narrow at the wick, full below its middle, gone at a point. x is the flame, y its heart.
float2 flame(float2 f, float tall, float wide, float seed) {
  float t = f.y / tall;
  if (t < -0.3 || t > 1.25) { return float2(0.0); }
  float up = clamp(t, 0.0, 1.0);
  float sway = (sin(u_t * 1.5 + seed) * 0.9 + sin(u_t * 2.7 + seed * 2.3) * 0.5) * up * up * wide * 0.38;
  float w = wide * pow(up, 0.42) * pow(1.0 - up, 0.82) * 1.62;
  float d = abs(f.x - sway) - w;
  float there = step(0.0, t) * step(t, 1.0);
  return float2(
    there * clamp(0.5 - d * u_zoom / 2.2, 0.0, 1.0),
    there * clamp(0.5 - (abs(f.x - sway) - w * 0.55 + max(0.0, up - 0.55) * wide) * u_zoom / 3.0, 0.0, 1.0)
  );
}
`;

/** `lit` is the light at this place: how much of it (x), how much line (y) and how much of its white heart (z). */
const wallShader = (places: number) => `${FIELD_KIT}${LAY}${LAMP_KIT}
uniform float4 u_lamps[${places}];  // flame, window, heat, and what tells one from another. All 0: no niche there
uniform float u_columns;
uniform float2 u_cell;      // one niche and the words under it
uniform float2 u_org;       // where the first niche given here begins
uniform float2 u_eye;       // this place on the wall
uniform float2 u_at;        // stands here on the page
uniform float u_cur;        // the lamp that is stood before, counted from the first one given
uniform float u_near;       // how near it is: 0 to 1
uniform float u_hold;       // someone is praying
uniform float u_lift;       // the lamp's light going up into the morning
uniform float u_wall;       // how far the light has come into the wall
uniform float4 u_edge;      // the light goes out toward the head of the page and its foot: from, to, from, to
uniform float4 u_side;      // and toward what stays clear at its sides, such as the menu: from, to, from, to
uniform float2 u_foot;      // and above the words of the one that is near

float hash(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }

// The morning behind the wall, in three kinds: hills, mountains, the sea.
void morning(float2 l, float open, float seed, float mine, inout float3 lit) {
  float level = 30.0;
  float2 sun = float2(sin(seed * 2.3) * 7.0 * (1.0 - mine * u_near), mix(18.0, 44.0 + 4.0 * sin(seed * 5.0), smoothstep(0.2, 1.0, open)));
  float r = length(l - sun);
  float kind = mod(floor(seed), 3.0);
  float land = 0.0;
  float sky1 = 1.0;
  if (kind < 1.0) {
    for (int j = 0; j < 3; j++) {
      float n = float(j);
      float f = 38.0 - n * 8.0 + sin(l.x * (0.085 + 0.03 * n) + seed * 3.0 + n * 2.0) * (5.0 - n) + sin(l.x * 0.21 + seed + n) * 1.2;
      float under = f - l.y;
      float a = clamp(under * u_zoom / u_px + 0.5, 0.0, 1.0);
      land = mix(land, lineIn(abs(under), 1.0) * 0.9, a) + lineIn(abs(under), 1.0) * 0.5 * (1.0 - a);
      sky1 = min(sky1, 1.0 - a);
    }
  } else if (kind < 2.0) {
    for (int j = 0; j < 2; j++) {
      float n = float(j);
      float peak = 1.0 - abs(fract(l.x * (0.021 + 0.012 * n) + seed * 0.31 + n * 0.4) * 2.0 - 1.0);
      float f = mix(30.0, 54.0 - n * 14.0, peak) - n * 6.0;
      float under = f - l.y;
      float a = clamp(under * u_zoom / u_px * 0.8 + 0.5, 0.0, 1.0);
      land = mix(land, lineIn(abs(under) * 0.8, 1.0) * 0.9, a) + lineIn(abs(under) * 0.8, 1.0) * 0.4 * (1.0 - a);
      sky1 = min(sky1, 1.0 - a);
    }
  }
  float sky = step(level, l.y);
  float g = (exp(-r * r / 1500.0) * 0.62 + exp(-r / 46.0) * 0.30 + 0.05) * sky;
  // Rings around the sun, each with a brighter stretch running round it.
  float m = r / 6.6 - u_t * 0.05;
  float id = floor(m + 0.5);
  float off = abs(m - id) * 6.6;
  float2 out1 = l - sun;
  float turned = r > 0.01 ? atan(out1.x, out1.y) / 6.28318 : 0.0;
  float run = comet(turned * (mod(id, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.04 + id * 0.381, 3.0);
  float ln = lineIn(off, 0.9) * (0.16 + 0.5 * run) * smoothstep(9.0, 15.0, r) * exp(-r / 44.0) * sky;
  float heart = (exp(-r * r / 22.0) * 1.25 + exp(-r * r / 110.0) * 0.55) * sky;
  // Water, with the light lying on it.
  float wet = 1.0 - sky;
  float deep = max(level - l.y, 0.0);
  float wave = sqrt(deep) * 2.3 + sin(l.x * 0.21 + u_t * 0.7) * 0.13;
  float shine = exp(-l.x * l.x / mix(30.0, 240.0, clamp(deep / 22.0, 0.0, 1.0)));
  g += wet * (0.06 + shine * 0.34);
  ln += wet * lineIn(abs(fract(wave) - 0.5) / 2.3 * 2.0 * sqrt(max(deep, 0.5)), 0.9) * (0.16 + shine * 0.65);
  ln += lineIn(abs(l.y - level), 1.0) * 0.6;
  if (kind < 2.0) {
    float ground = 1.0 - sky1;
    g = mix(g, 0.07 + 0.30 * exp(-r / 22.0), ground);
    ln = mix(ln, 0.0, ground) + land * (0.35 + 0.8 * exp(-r / 26.0));
    heart *= sky1;
  }
  lit += float3(g, ln, heart) * open;
}

// A small clay bowl with its wick at the lip.
void lamp(float2 l, float4 c, float there, float mine, float praying, inout float3 lit) {
  float2 q = l - float2(0.0, 18.0);
  float e = length(q / float2(17.0, 11.0));
  float bowl = step(q.y, 0.0) * clamp((1.0 - e) * 11.0 * u_zoom / u_px * 0.5 + 0.5, 0.0, 1.0);
  float foot = step(abs(l.x), 7.0) * step(l.y, 9.0) * step(5.0, l.y);
  float body = max(bowl, foot) * there;
  lit.x = mix(lit.x, (0.10 + 0.34 * exp(-abs(q.y) / 4.0) * (1.0 - min(abs(q.x) / 22.0, 1.0))) * c.x, body);
  lit.y *= 1.0 - body;
  lit.y += (lineIn(abs(e - 1.0) * 11.0, 1.1) * step(q.y, 0.0) * 0.62 + lineIn(abs(length(q / float2(17.0, 3.4)) - 1.0) * 3.4, 1.0) * 0.85) * c.x * there;
  float tall = mix(23.0, 31.0, c.z) * (1.0 + 0.05 * sin(u_t * 2.1 + c.w)) * (1.0 + praying * 0.45);
  float2 f = flame(l - float2(0.0, 18.0 + mine * u_lift * 18.0), tall * mix(0.35, 1.0, c.x), mix(4.6, 5.6, c.z) * (1.0 + praying * 0.25), c.w);
  lit.x = mix(lit.x, 0.95, f.x * c.x * there);
  lit.z += (f.y * 0.95 + f.x * 0.12) * c.x * there;
}

void niche(float2 l, float d0, float4 c, float mine, inout float3 lit) {
  float some = max(c.x * (0.72 + 0.28 * c.z), c.y);
  float praying = mine * u_hold;
  if (d0 >= 0.0) {
    // The stone around it: courses that each catch less.
    float up = clamp(l.y / ${unit(NICHE.tall)}, 0.0, 1.0);
    for (int k = 0; k < 4; k++) {
      float n = float(k);
      lit.y += lineIn(abs(d0 - n * 4.6), k == 0 ? 1.5 : 0.9) * (k == 0 ? 0.72 : 0.30 - 0.06 * n) * (0.22 + 0.78 * some) * mix(0.55, 1.0, up) * step(-1.0, l.y);
    }
    return;
  }
  lit = float3(lit.x * 0.25, lineIn(-d0, 1.5) * (0.72 * (0.22 + 0.78 * some) + 0.2), 0.0);
  float d1 = arch(l - float2(0.0, 9.0), 28.0, 79.0);
  float far = length(l - float2(0.0, 36.0 + c.z * 5.0));
  float rim = lineIn(abs(d1), 1.0) * (0.10 + 0.42 * some);
  lit.y += rim;
  if (d1 > 0.0) {
    lit.x += (exp(-far / 40.0) * 0.56 + 0.03) * some * (l.y < 9.0 ? 1.35 : mix(0.75, 1.0, min(abs(l.x) / ${unit(NICHE.wide / 2)}, 1.0)));
  } else {
    lit.x += (exp(-far * far / 900.0) * 0.34 + exp(-far / 26.0) * 0.24) * c.x * (1.0 - c.y) * (1.0 + 0.5 * c.z);
    // Rings the flame sends out while someone prays.
    if (praying > 0.001) {
      float m = far / 9.0 - u_t * 0.55;
      lit.y += lineIn(abs(fract(m) - 0.5) * 9.0, 1.0) * 0.5 * praying * exp(-far / 34.0) * smoothstep(8.0, 18.0, far);
    }
    if (c.y > 0.0) { morning(l, c.y, c.w, mine, lit); }
  }
  float there = 1.0 - smoothstep(0.15, 0.7, c.y);
  if (there > 0.0 && c.x > 0.0) { lamp(l, c, there, mine, praying, lit); }
  if (mine > 0.5 && u_lift > 0.0) {
    float a = sin(3.14159 * clamp(u_lift * 1.15, 0.0, 1.0));
    a *= a;
    lit.z += a * exp(-far * far / 800.0) * 1.1;
    lit.x += a * 0.6 * exp(-far / 60.0);
  }
}

half4 main(float2 p) {
  // Near a lamp the light may reach the head of the page, and what stands under the sill leaves room for the words.
  float head = mix(smoothstep(u_edge.x, u_edge.y, p.y), 1.0, smoothstep(${GIVES_WAY}, 1.0, u_near));
  float foot = mix(1.0 - smoothstep(u_edge.z, u_edge.w, p.y), 1.0 - smoothstep(u_foot.x, u_foot.y, p.y), smoothstep(0.0, ${GIVES_WAY}, u_near));
  float side = smoothstep(u_side.x, u_side.y, p.x) * (1.0 - smoothstep(u_side.z, u_side.w, p.x));
  float shown = u_wall * head * foot * side;
  if (shown < 0.002) { return layLit(p, float3(0.0)); }
  float2 q = (p - u_at) / u_zoom + u_eye;
  float2 id = floor((q - u_org) / u_cell);
  float place = id.x + id.y * u_columns;
  float within = step(0.0, id.x) * step(id.x, u_columns - 0.5) * step(0.0, id.y);
  // Light on the stone, from every lamp near by.
  float near = 0.0;
  float4 c = float4(0.0);
  float mine = 0.0;
  for (int i = 0; i < ${places}; i++) {
    float4 v = u_lamps[i];
    if (v.w <= 0.0) { continue; }
    float n = float(i);
    float row = floor((n + 0.5) / u_columns);
    if (abs(n - place) < 0.5) {
      c = v * within;
      mine = step(abs(n - u_cur), 0.5);
    }
    float2 e = q - u_org - (float2(n - row * u_columns + 0.5, row) * u_cell + float2(0.0, ${unit(NICHE.middle)}));
    float far = dot(e, e);
    if (far > 24000.0) { continue; }
    near += exp(-far / mix(3000.0, 4600.0, max(v.z, v.y))) * (v.x * (0.55 + 0.45 * v.z) * (1.0 + 0.05 * sin(u_t * 1.9 + v.w)) + v.y * 1.15);
  }
  if (near < 0.004 && c.w <= 0.0) { return layLit(p, float3(0.0)); }
  // Courses of cut stone, six to a niche.
  float high = u_cell.y / 6.0;
  float cy = q.y / high;
  float ci = floor(cy);
  float dy = abs(fract(cy + 0.5) - 0.5) * high;
  float cx = (q.x + mod(ci, 2.0) * 20.0 + hash(float2(ci, 3.0)) * 9.0) / 40.67;
  float dx = abs(fract(cx + 0.5) - 0.5) * 40.67;
  float3 lit = float3(near * 0.20 * (0.86 + 0.28 * hash(float2(ci, floor(cx)))), (lineIn(dy, 0.8) + lineIn(dx, 0.8) * step(1.0, dy)) * min(near, 1.0) * 0.30, 0.0);
  if (c.w > 0.0) {
    float2 l = float2(q.x - u_org.x - (id.x + 0.5) * u_cell.x, u_org.y + id.y * u_cell.y + ${unit(NICHE.sill)} - q.y);
    float d0 = arch(l, ${unit(NICHE.wide / 2)}, ${unit(NICHE.tall)});
    niche(l, d0, c, mine, lit);
    // A window lays its light on the sill and down the wall.
    if (l.y < 0.0) {
      float w = 30.0 - l.y * 0.55;
      lit.x += c.y * 0.20 * exp(l.y / 13.0) * (1.0 - smoothstep(w - 14.0, w, abs(l.x)));
    }
  }
  return layLit(p, lit * shown);
}
`;

/** A lamp the size of a word, or the window it became, beside a prayer on a page. */
const MARK = `${FIELD_KIT}${LAY}${LAMP_KIT}
uniform float u_lit;       // the lamp has taken its light: 0 to 1
uniform float u_window;    // 1 once it is answered
uniform float u_heat;
uniform float u_seed;
half4 main(float2 p) {
  float2 l = float2(p.x - u_size.x * 0.5, u_size.y * 0.5 + 10.0 - p.y);
  float r = length(l - float2(0.0, 9.0));
  float3 lit = float3(0.0);
  float lamp1 = (1.0 - u_window);
  if (lamp1 > 0.0) {
    float2 f = flame(l - float2(0.0, 3.0), mix(5.0, mix(15.0, 18.0, u_heat), u_lit), 3.6, u_seed);
    lit.x = (exp(-r * r / 160.0) * 0.40 * (0.8 + 0.5 * u_heat)) * u_lit * lamp1;
    lit.x = mix(lit.x, 0.95, f.x * u_lit * lamp1);
    lit.z = f.y * 0.9 * u_lit * lamp1;
    float e = length((l - float2(0.0, 3.0)) / float2(7.5, 5.0));
    lit.y = (ink(abs(e - 1.0) * 5.0, 1.0) * step(l.y, 3.0) + ink(abs(l.y - 3.0), 1.0) * step(abs(l.x), 7.5)) * 0.8 * lamp1;
  }
  if (u_window > 0.0) {
    float d = arch(l, 7.5, 21.0);
    lit.y += ink(abs(d), 1.1) * 0.9 * u_window;
    if (d < 0.0) {
      float s = length(l - float2(0.0, 10.5));
      float sky = step(6.0, l.y);
      lit += float3((exp(-s * s / 60.0) * 0.6 + 0.12) * sky, ink(abs(l.y - 6.0), 1.0) * 0.6, exp(-s * s / 5.0) * sky) * u_window;
    }
  }
  // Nothing of it reaches the edge of its small picture, and what is behind the row shows through.
  float2 rim = min(p, u_size - p);
  lit = clamp(lit * smoothstep(0.0, 5.0, min(rim.x, rim.y)), 0.0, 1.0);
  float4 col = float4(u_light, 1.0) * lit.x;
  col = mix(col, float4(u_line, 1.0), lit.y);
  col = mix(col, float4(1.0, 0.97, 0.90, 1.0), lit.z);
  return half4(col);
}
`;

export const prayerWallEffect = (places: number) => lineEffect('prayer-wall', wallShader(places));
export const prayerMarkEffect = () => lineEffect('prayer-mark', MARK);
