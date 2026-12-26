import { FIELD_KIT, lineEffect, TOUCH_KIT } from './light-lines';

/**
 * The land a new series is made in (`lib/path-land`): hills or mountains
 * under a waking sky, and a path that runs from the reader's feet to the
 * horizon over furrows or still water. One light is carried along it, and it
 * lights what it passes: the ground around it, the path, the days that stand
 * on it. Lengths are in points. `along` is 0 at the foot of the page and 1 at
 * the horizon, as in `pathY` and `pathX`.
 */
export const PATH_LAND = `
${FIELD_KIT}
${TOUCH_KIT}
uniform float3 u_warm;     // the whitest the light gets
uniform float u_horizon;
uniform float u_scale;
uniform float u_near;      // where the days begin
uniform float u_told;      // how far the light has come into it
uniform float u_calm;
uniform float u_peak;
uniform float u_dawn;
uniform float u_sky;
uniform float u_rain;
uniform float u_sun;
uniform float u_quiet;     // someone is writing over it
uniform float u_foot;      // words and buttons stand on its foot
uniform float u_kept;      // how much of its light the path keeps once it is passed
uniform float u_days;
uniform float u_day;       // the day the light is at
uniform float u_way;       // 1 while the light is on the path
uniform float u_lamp;
uniform float2 u_at;       // where it is
uniform float2 u_from;     // where the first light comes from
uniform float4 u_give[12]; // what someone wrote, going into it: where, how big, how bright
uniform float u_gives;

float hash(float2 p) { return fract(52.9829189 * fract(dot(p, float2(0.06711056, 0.00583715)))); }
float way_x(float z) { return u_size.x * 0.5 + sin(z * z * 1.6 + z * 5.6 + 0.2) * mix(96.0, 3.0, pow(max(z, 0.0), 0.7)) * u_scale; }
// Before the first day it comes on evenly.
float day_z(float day) { return u_near + (0.9 - u_near) * (day < 1.0 ? 0.12993 * (0.4 + 0.6 * day) : pow(day / 30.0, 0.6)); }

// The top of one of the six rows of hills, the furthest first.
float ridge(float x, float i) {
  float d = i / 5.0;
  // Past a phone's width the sides stop climbing, so a wide page never cuts them off flat.
  float v = min(abs(x), 1.0) + 0.18 * (1.0 - exp(-max(abs(x) - 1.0, 0.0) / 0.18));
  float roll = sin(x * (2.1 + d * 0.9) + i * 1.7 + u_t * 0.05) * 0.5 + sin(x * (4.6 - d) - i * 0.9) * 0.24;
  float s1 = 1.0 - abs(fract(x * (0.56 + 0.13 * i) + i * 0.37 + 0.13) * 2.0 - 1.0);
  float s2 = 1.0 - abs(fract(x * (1.7 + 0.21 * i) + i * 0.61) * 2.0 - 1.0);
  float peaks = smoothstep(0.0, 1.0, s1) * 1.05 + s2 * s2 * 0.26;
  float low = mix(0.30 + 0.36 * roll + v * v * 0.55, peaks * 0.80 + v * 0.22, u_peak);
  return u_horizon + 6.0 - (low * mix(mix(96.0, 34.0, d), mix(178.0, 52.0, d), u_peak) * mix(1.0, 0.36, u_calm) + mix(14.0, 0.0, d)) * u_scale;
}

float stars(float2 p, float foot) {
  float2 c = floor(p / 46.0);
  float2 o = float2(hash(c * 7.13 + 3.0), hash(c * 3.71 + 11.0)) * 0.8 + 0.1;
  float on = step(0.60, hash(c * 5.3 + 1.7));
  float d = length(p - (c + o) * 46.0);
  return on * (ink(d, 1.4) * 0.6 + exp(-d * d / 6.0) * 0.10) * (0.45 + 0.4 * sin(u_t * 0.6 + hash(c) * 30.0)) * (1.0 - smoothstep(foot - 120.0, foot, p.y));
}

// A point of light: its small white middle, and what it gives around it.
float2 spark(float d, float size) {
  return float2(clamp((size - d) / u_px + 0.5, 0.0, 1.0), exp(-d * d / (size * size * 5.0)) * 0.55 + exp(-d * d / (size * size * 26.0)) * 0.22);
}

half4 main(float2 p) {
  float HY = u_horizon;
  float cx = u_size.x * 0.5;
  float x = (p.x - cx) / (402.0 * max(u_scale, 0.72)) * 2.0;
  float glow = 0.0; float line = 0.0; float core = 0.0;
  float2 sun = float2(cx, HY + mix(34.0, -64.0, u_sun) * u_scale);
  float2 q = (p - sun) / u_scale;
  float r = length(q);
  // It comes from the light outward.
  float day = reached(clamp(length((p - u_from) * float2(1.0, 0.8)) / u_size.y, 0.0, 1.0), u_told);

  if (p.y < HY + 10.0) {
    glow = exp(-r * r / mix(15000.0, 46000.0, u_dawn)) * mix(0.16, 0.52, u_dawn) + exp(-r / mix(90.0, 230.0, u_dawn)) * mix(0.10, 0.30, u_dawn);
    core = u_sun * (exp(-r * r / 300.0) * 1.25 + exp(-r * r / 1500.0) * 0.42);
    // Rings of the morning, further out all the time.
    float m = r / 40.0 - u_t * 0.09;
    float id = floor(m + 0.5);
    float d = abs(m - id) * 40.0;
    float run = comet(atan(q.x, -q.y) / 6.28318 * (mod(id, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.045 + id * 0.381, 4.0);
    line = (ink(d * u_scale, 1.0) * (0.16 + run * 1.2) + exp(-d * d / 12.0) * run * 0.24) * smoothstep(28.0, 70.0, r) * exp(-r / mix(80.0, 210.0, u_dawn)) * u_dawn;
    line += stars(p, HY - 10.0) * mix(0.55, 1.9, u_sky) * (1.0 - u_dawn * 0.6);
    if (u_rain > 0.004) {
      float c = floor(p.x / 13.0);
      float fall = comet(-p.y / 300.0 - hash(float2(c, 3.0)) * 7.0 + u_t * (0.10 + 0.06 * hash(float2(c, 9.0))), 6.0);
      line += ink(abs(p.x - (c + 0.5) * 13.0), 0.8) * fall * 0.42 * u_rain * smoothstep(40.0, 190.0, p.y);
    }
    // Nothing on the land is higher than this.
    if (p.y > HY - mix(150.0, 260.0, u_peak) * u_scale) {
      for (int k = 0; k < 6; k++) {
        float i = float(k);
        float near = i / 5.0;
        float top = ridge(x, i);
        if (p.y < top - 90.0) { continue; }
        float slope = (ridge(x + 0.03, i) - top) / (0.03 * 201.0 * max(u_scale, 0.72));
        float under = (p.y - top) / sqrt(1.0 + slope * slope);
        if (under < -8.0) { continue; }
        float body = clamp(under / u_px + 0.5, 0.0, 1.0);
        float2 to = q * float2(1.0, 0.8);
        float lit = exp(-dot(to, to) / mix(15000.0, 62000.0, u_dawn));
        float turned = 1.0 + clamp(-slope * (sun.x - p.x) / u_size.x * 3.0, -0.5, 0.8);
        glow = mix(glow, exp(-max(under, 0.0) / mix(22.0, 38.0, near)) * mix(0.32, 0.14, near) * (0.12 + lit) * turned, body);
        line *= 1.0 - body;
        core *= 1.0 - body;
        float s = x * 0.3 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * mix(0.035, 0.06, near) + i * 0.37;
        float go = comet(s, 5.0);
        line += ink(abs(under), mix(0.8, 1.2, near)) * (mix(0.30, 0.42, near) * (0.34 + lit) * turned + go * 0.72) + exp(-under * under / 14.0) * go * 0.15;
        for (int j = 1; j < 4; j++) {
          float n = float(j);
          line += ink(abs(under - n * mix(6.0, 9.0, near) - n * n * 0.9), 0.7) * (0.13 * (0.3 + lit) * turned + comet(s - n * 0.045, 7.0) * 0.28) * (1.0 - n * 0.2);
        }
      }
    }
  }

  // How far a place on the ground is from the light: it lies flat, so up the page counts for more.
  float2 lie = (p - u_at) * float2(1.0, 2.3);
  float by = exp(-dot(lie, lie) / (5200.0 * u_scale)) * u_lamp;
  float g = smoothstep(HY - 1.0, HY + 7.0, p.y);
  float beads = 0.0;
  if (g > 0.0) {
    float deep = u_size.y - HY;
    float z = clamp((u_size.y - p.y) / deep, 0.0, 1.0);
    float dep = 1.0 - z;
    float persp = pow(dep, 1.25);
    // Furrows that all run where the path runs.
    float w = mix(2.6, 64.0, persp) * u_scale;
    float mid = way_x(z);
    float u = (p.x - mid) / w;
    float bend = (way_x(z + 0.004) - mid) / (0.004 * deep);
    float lean = sqrt(1.0 + bend * bend);
    float m = max(abs(u), 0.5);
    float edge = floor(m + 0.5);
    float d = abs(m - edge) * w / lean;
    float run = comet(-z * 0.8 + u_t * 0.055 + edge * 0.37 + (u < 0.0 ? 0.21 : 0.0), 5.0);
    float open = smoothstep(0.0, 0.07, dep);
    float path = 1.0 - smoothstep(0.5, 0.62, abs(u));
    float side = abs(abs(u) - 0.5);
    float rim = side * w / lean;
    float land = ink(d, mix(0.7, 1.1, dep)) * (0.21 + run * 0.55 + by * 0.5) * exp(-(m - 0.5) * 0.19) * open;
    land += ink(rim, mix(0.9, 1.6, dep)) * (0.42 + run * 0.75 + by * 0.6) * open;
    float ground = path * (0.05 + 0.09 * u_dawn + u_sun * exp(-dep * 3.2) * 0.34) * open + exp(-side * side * 5.0) * 0.055 * open;
    // Still water: the same place lying flat, with the light in it.
    float k = pow(dep, 1.7) * 26.0;
    float yy = k + sin(p.x * 0.012 * (1.0 + z) + k * 1.7 + u_t * 0.34) * 0.16 + sin(p.x * 0.027 - u_t * 0.22 + k) * 0.07;
    float wave = floor(yy + 0.5);
    float gap = 44.2 * pow(max(dep, 0.02), 0.7) / deep;
    float across = abs(p.x - cx) / u_scale;
    float shine = exp(-across * across / mix(700.0, 9000.0, dep));
    float drift = comet(p.x / u_size.x * 0.5 * (mod(wave, 2.0) < 1.0 ? 1.0 : -1.0) + u_t * 0.05 + wave * 0.381, 4.0);
    float water = ink(abs(yy - wave) / gap, 1.0) * (0.12 + drift * 0.42 + shine * (0.30 + 0.5 * u_dawn) + by * 0.7) * smoothstep(0.006, 0.08, dep);
    float lane = ink(rim, 1.2) * (0.20 + run * 0.5 + by * 0.5) * open * (0.35 + 0.65 * u_way);
    land = mix(land, water + lane, u_calm);
    ground = mix(ground, shine * mix(0.30, 0.10, dep) * (0.5 + u_dawn), u_calm);
    // Lit as far as the light has been.
    float to = day_z(u_day);
    float been = (1.0 - smoothstep(to - 0.02, to + 0.05, z)) * u_kept * u_way;
    ground += path * been * 0.13;
    land += path * been * comet(-z * 1.7 + u_t * 0.12, 3.0) * ink(abs(abs(fract(u * 3.0 + 0.5) - 0.5) / 3.0) * w, 0.8) * 0.6;
    // The light lies on the ground, and a choice sends a ring of it out over everything.
    ground += by * mix(0.13, 0.17, u_calm);
    float send = 0.0;
    float2 wide = float2(1.0, 2.3);
    send += ring(length((p - u_touch0.xy) * wide), u_touch0.z);
    send += ring(length((p - u_touch1.xy) * wide), u_touch1.z);
    send += ring(length((p - u_touch2.xy) * wide), u_touch2.z);
    send += ring(length((p - u_touch3.xy) * wide), u_touch3.z);
    land *= 1.0 + send * 2.6;
    ground += send * 0.07;
    // The days, each a small light. Which of them are near is known from how far up this is.
    if (u_days > 0.0 && abs(p.x - mid) < 60.0 * u_scale) {
      float here = 30.0 * pow(max(z - u_near, 0.0) / (0.9 - u_near), 1.6667);
      float first = clamp(floor(here + 0.5), 3.0, 28.0);
      for (int j = -2; j < 3; j++) {
        float i = first + float(j);
        float zi = day_z(i);
        float2 to_day = p - float2(way_x(zi), u_size.y - zi * deep);
        float there = 1.0 - smoothstep(u_days + 0.2, u_days + 0.9, i);
        float passed = 1.0 - smoothstep(u_day + 0.1, u_day + 0.9, i);
        float off = (i - u_day) / 1.3;
        float lit = there * (0.20 + 0.42 * u_kept * passed + 0.80 * exp(-off * off));
        float2 s = spark(length(to_day), mix(3.6, 1.35, zi) * u_scale);
        beads += s.x * lit;
        ground += s.y * lit * lit * 0.8;
      }
    }
    float low = 1.0 - smoothstep(u_size.y * 0.90, u_size.y, p.y) * 0.65;
    float held = 1.0 - u_foot * smoothstep(0.0, 0.16, u_near + 0.02 - z) * 0.80;
    glow = mix(glow, ground * low * held, g);
    line = mix(line, land * low * held, g);
    core = mix(core, beads * held, g);
  }

  float dim = 1.0 - u_quiet;
  line *= dim * day;
  glow *= mix(1.0, 0.55, u_quiet) * day;
  core *= day;

  // The light itself, smaller the further off it is.
  float far = clamp((u_size.y - u_at.y) / (u_size.y - HY), 0.0, 1.0);
  float size = mix(6.4, 3.4, far) * mix(1.0, u_scale, 0.5);
  float2 lamp = spark(length(p - u_at), size);
  float breath = 1.0 + 0.06 * sin(u_t * 0.9);
  float reach = length(p - u_at) / (mix(34.0, 24.0, far) * u_scale);
  float lamplight = (lamp.y * 0.6 + exp(-reach * reach) * 0.30 * breath) * u_lamp * smoothstep(0.0, 0.25, u_told);
  // What was written, on its way.
  if (u_gives > 0.0) {
    for (int j = 0; j < 12; j++) {
      float2 away = p - u_give[j].xy;
      float d2 = dot(away, away);
      if (d2 < 900.0) {
        float2 s = spark(sqrt(d2), max(u_give[j].z, 0.1));
        core += s.x * u_give[j].w;
        lamplight += s.y * u_give[j].w * 0.8;
      }
    }
  }
  // Warmer the fainter it is, or a wide faint gold turns green.
  float3 col = mix(u_page, u_light * mix(float3(1.05, 0.96, 0.86), float3(1.0), clamp(glow, 0.0, 1.0)), clamp(glow, 0.0, 1.0));
  col = mix(col, u_line, clamp(line, 0.0, 1.0));
  col = mix(col, u_light, clamp(lamplight, 0.0, 0.9));
  col = mix(col, u_warm, clamp(core + lamp.x * u_lamp * smoothstep(0.0, 0.25, u_told), 0.0, 1.0));
  return half4(half3(col + grain(p)), 1.0);
}
`;

export const pathLandEffect = () => lineEffect('PathLand', PATH_LAND);
