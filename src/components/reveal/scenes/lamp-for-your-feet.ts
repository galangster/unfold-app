import type { SceneSource } from './scene-kit';

/** Psalm 119:105. A light carried up a path. The land, and the words of the title, are only there where it falls. */
export const lampForYourFeet: SceneSource = {
  helpers: `
uniform float4x4 u_chunks;  // the pieces of the title, where they are set: left, top, right, foot
uniform float4x4 u_places;  // how far off each one lies, and whether it is found
// How far up the path a height is: 0 at the thumb, 1 at the far edge.
float along(float y) {
  return clamp((u_size.y * 0.80 - y) / (u_size.y * 0.40), -0.3, 1.0);
}
// The path itself. "wayX" in reveal-touch.ts is the same line, for the thumb.
float wayX(float y) {
  float z = along(y);
  return u_cx + sin(z * z * 1.2 + z * 5.3 + 0.5) * mix(112.0, 10.0, pow(max(z, 0.0), 0.9)) - sin(0.5) * 112.0 * (1.0 - z) * (1.0 - z) * (1.0 - z);
}
float wayW(float z) {
  return z < 0.0 ? 40.0 - z * 70.0 : mix(40.0, 2.2, pow(z, 0.72));
}
float hill(float y, float x, float i) {
  return sin(x * 0.011 + i * 0.9) * 0.6 + sin(x * 0.023 - i * 0.55 + 1.0) * 0.4;
}
`,
  body: `
    float2 p = here;
    float hz = u_size.y * 0.40, near = u_size.y * 0.80;
    float o = u_open;
    float ly = mix(near - 14.0, hz + 3.0, u_g);
    float2 lamp = float2(wayX(ly), ly);
    float lz = along(ly);
    float small = mix(1.0, 0.40, lz);
    float flick = 1.0 + 0.035 * sin(u_t * 5.1) + 0.025 * sin(u_t * 8.3 + 1.0);
    float2 v = p - lamp;
    float r = length(v * float2(1.0, 1.25));
    float reach = mix(128.0, 74.0, lz) * flick * (1.0 + u_held * 0.10);
    float by = exp(-r * r / (reach * reach));
    float z = along(p.y);
    float cx = wayX(p.y);
    float sl = (wayX(p.y + 1.0) - wayX(p.y - 1.0)) * 0.5;
    float n = 1.0 / sqrt(1.0 + sl * sl);
    float w = wayW(z);
    float s = (p.x - cx) / w;
    float land = smoothstep(hz - 2.0, hz + 2.0, p.y) * (1.0 - smoothstep(near - 34.0, near + 44.0, p.y));
    // The part already walked.
    float done = smoothstep(ly - 6.0, ly + 34.0 * small, p.y);
    float day = smoothstep(0.55, 1.0, u_g);
    glow = by * 0.40 * land * u_told + exp(-r * r / (reach * reach * 3.2)) * 0.13 * u_told;
    // Far edge of the land, with the morning it leads to.
    float2 e = p - float2(u_cx, hz);
    float dawn = exp(-e.x * e.x / mix(5200.0, 30000.0, day) - e.y * e.y / mix(700.0, e.y < 0.0 ? 16000.0 : 1800.0, day)) * mix(0.10, 0.58, day);
    glow = both(glow, dawn * u_told);
    line = ink(abs(e.y), 1.0) * exp(-e.x * e.x / mix(9000.0, 26000.0, day)) * mix(0.40, 1.0, day) * u_told;
    line += stars(p, hz) * u_told * (1.0 - day * 0.8);
    // The land: long lines, closer together far away, broken by the path.
    float off = smoothstep(1.0, 1.25, abs(s));
    for (int k = 1; k < 15; k++) {
      float i = float(k);
      float q = i / 14.0;
      float y = hz + (near - hz) * (q * q * 0.86 + q * 0.14);
      float a = mix(2.0, 17.0, q);
      float f = y + hill(y, p.x - u_cx, i) * a;
      float ds = (hill(y, p.x - u_cx + 1.0, i) - hill(y, p.x - u_cx - 1.0, i)) * 0.5 * a;
      float d = abs(p.y - f) / sqrt(1.0 + ds * ds);
      float run = comet(p.x / u_size.x * 0.5 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.045 + i * 0.381, 6.0);
      line += (ink(d, mix(0.7, 1.1, q)) * (by * 1.05 + 0.05 + run * 0.20 + day * 0.12) + exp(-d * d / 9.0) * by * 0.12) * off * u_told * ends(p.x / u_size.x) * (1.0 - smoothstep(0.78, 1.0, q) * 0.6);
    }
    // The path: two edges and what flows between them.
    float d = abs(abs(s) - 1.0) * w * n;
    float lead = smoothstep(ly - 150.0 * small - 20.0, ly - 6.0, p.y) * 0.34;
    float walk = both(done * mix(0.62, 0.30, smoothstep(0.0, 1.0, z * 0.4)), max(lead, by * 0.9));
    walk = max(walk, 0.10);
    line += (ink(d, mix(1.3, 0.8, z)) * walk * 1.1 + exp(-d * d / 10.0) * done * 0.12) * land * u_told;
    for (int j = 0; j < 3; j++) {
      float jj = float(j) - 1.0;
      float dd = abs(s - jj * 0.5) * w * n;
      float run = comet(z * 1.5 - u_t * 0.13 + jj * 0.31 + 0.4, 5.0);
      line += ink(dd, 0.8) * done * (0.10 + run * 0.85) * land * u_told * (1.0 - smoothstep(0.72, 0.95, z));
    }
    glow = both(glow, step(abs(s), 1.0) * done * 0.15 * land * u_told);
    float c = length(v);
    float body = mix(1.0, 0.62, lz);
    core = (exp(-c * c / (46.0 * body)) * 1.2 + exp(-c * c / (260.0 * body)) * 0.42) * u_told * flick;
    line += exp(-c * c / (900.0 * body)) * 0.34 * u_told;
    float ringd = abs(c - 24.0 * body - u_held * 5.0);
    line += ink(ringd, 1.0) * (0.34 + u_held * 0.35) * u_told;
    // The day is open: it goes up to the title, then down over the reading like a hand along a page.
    float go1 = smoothstep(0.0, 0.27, o), go2 = smoothstep(0.20, 0.97, o);
    float2 over = float2(u_cx + sin(go2 * 9.4 + 0.4) * u_size.x * 0.27 * (1.0 - go2 * 0.3), mix(u_size.y * 0.10, u_size.y * 1.12, go2));
    float2 l2 = mix(lamp, over, go1);
    if (o > 0.0) {
      float left = 1.0 - smoothstep(0.02, 0.26, o);
      glow *= left;
      line *= left;
      core *= left;
      float2 e2 = p - l2;
      float r2 = length(e2);
      float big = mix(70.0, 190.0, go1) * flick;
      wave = (exp(-r2 * r2 / (big * big)) * 0.40 + exp(-r2 * r2 / (big * big * 5.0)) * 0.10) * (1.0 - smoothstep(0.93, 1.0, o)) * smoothstep(0.0, 0.05, o);
      core = max(core, exp(-r2 * r2 / 46.0) * 1.2 + exp(-r2 * r2 / 260.0) * 0.42) * (1.0 - smoothstep(0.86, 0.97, o));
      line += ink(abs(r2 - 24.0), 1.0) * 0.34 * (1.0 - smoothstep(0.86, 0.97, o));
      float past = l2.y - p.y;
      shown = smoothstep(-70.0, 110.0, past + big * 0.45 * exp(-square((p.x - l2.x) / (big * 1.1)))) * smoothstep(0.20, 0.30, o);
      young = 1.0 - smoothstep(60.0, 380.0, past);
    }
    lampAt = o > 0.0 ? l2 : lamp;
    lampReach = reach;
    lit = 1.0;
`,
  scattered: true,
};
