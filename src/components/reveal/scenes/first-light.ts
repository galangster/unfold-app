import type { SceneSource } from './scene-kit';

/** Lamentations 3:23. Hills, and a sun that goes where the thumb takes it. Morning then comes down the page. */
export const firstLight: SceneSource = {
  helpers: `
float ridge(float x, float i) {
  float d = i / 7.0;
  float v = abs(x);
  v = v * v * (1.9 - 0.9 * v);
  float sway = sin(x * (2.2 + d * 0.5) + i * 0.62 + u_t * (0.13 + d * 0.05)) + 0.42 * sin(x * (4.3 - d) - i * 0.8 - u_t * (0.19 + d * 0.05));
  float big = u_size.x > u_size.y ? 1.35 : 1.0;
  return u_size.y * 0.665 - mix(60.0, -58.0, pow(d, 0.86)) - v * mix(78.0, 24.0, d) * big - sway * mix(7.0, 9.5, d) * big * (0.45 + 0.55 * sqrt(x * x + 0.05));
}
`,
  body: `
    float2 p = here;
    float up = smoothstep(0.0, 1.0, u_g);
    float o = u_open;
    float2 sun = float2(u_cx + u_lean * up, mix(u_size.y * 0.665 + 58.0, u_size.y * 0.445, u_g) - smoothstep(0.0, 1.0, o) * u_size.y * 0.16);
    float x = (p.x - u_cx) / u_size.x * 2.0;
    x *= min(1.0, u_size.x / 560.0 + 0.28);
    float2 v = p - sun;
    float r = length(v);
    float day = u_told * mix(0.66, 1.0, up);
    glow = exp(-r * r / mix(24000.0, 52000.0, up)) * mix(0.50, 0.46, up) * u_told + exp(-r / mix(120.0, 220.0, up)) * mix(0.26, 0.34, up) * u_told;
    core = exp(-r * r / 210.0) * 1.15 * u_told + exp(-r * r / 900.0) * 0.36 * u_told;
    float gap = 42.0;
    float m = r / gap - u_t * 0.10;
    float id = floor(m + 0.5);
    float d = abs(m - id) * gap;
    float dir = mod(id, 2.0) < 1.0 ? 1.0 : -1.0;
    float run = comet(atan(v.x, -v.y) / 6.2831853 * dir - u_t * 0.05 + id * 0.381, 4.0);
    float away = smoothstep(34.0, 70.0, r) * exp(-r / mix(120.0, 300.0, up));
    line = (ink(d, 1.0) * (0.26 + run * 1.5) + exp(-d * d / 12.0) * run * 0.30) * away * day * mix(0.9, 1.15, up);
    line += stars(p, u_size.y * 0.56) * u_told * (1.0 - up * 0.75);
    for (int k = 0; k < 8; k++) {
      float i = float(k);
      float n0 = i / 7.0;
      float f = ridge(x, i);
      float sl = (ridge(x + 0.01, i) - ridge(x - 0.01, i)) / (0.01 * u_size.x);
      float n = 1.0 / sqrt(1.0 + sl * sl);
      float turned = 1.0 + clamp(-sl * (sun.x - p.x) / u_size.x * 7.0, -0.55, 0.9) * up;
      float under = (p.y - f) * n;
      if (under < -9.0) continue;
      float body = clamp(under / u_px + 0.5, 0.0, 1.0);
      float near = exp(-square(length((p - sun) * float2(1.0, 0.8))) / mix(24000.0, 68000.0, up));
      float fall = exp(-max(under, 0.0) / mix(26.0, 44.0, n0));
      glow = mix(glow, fall * mix(0.34, 0.15, n0) * (0.10 + near * 1.05) * turned * day, body);
      line *= 1.0 - body;
      core *= 1.0 - body;
      float s = p.x / u_size.x * 0.62 * (mod(i, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * mix(0.045, 0.08, n0) + i * 0.37;
      float go = comet(s, 5.0);
      line += ink(abs(under), mix(0.8, 1.25, n0)) * (mix(0.30, 0.42, n0) * (0.22 + near) * turned + go * 0.95) * day + exp(-under * under / 14.0) * go * 0.20 * day;
      for (int j = 1; j < 3; j++) {
        float jj = float(j);
        float o = jj * mix(6.0, 9.5, n0) + jj * jj * 0.8;
        line += ink(abs(under - o), 0.7) * (0.11 * (0.25 + near) + comet(s - jj * 0.045, 7.0) * 0.40) * (1.0 - jj * 0.24) * day;
      }
    }
    float gone = 1.0 - smoothstep(u_size.y * 0.70, u_size.y * 0.80, p.y);
    glow *= gone;
    line *= gone;
    lit = mix(0.66, 1.0, up);
    // Morning comes down a hillside from the top: so do the words.
    float edge = mix(-150.0, u_size.y + 330.0, o) + (p.x - u_cx) * 0.16 * (u_lean < 0.0 ? -1.0 : 1.0) + sin(p.x * 0.012 + 1.0) * 10.0;
    float down = edge - p.y;
    shown = smoothstep(0.0, 190.0, down) * step(0.0001, o);
    young = 1.0 - smoothstep(120.0, 420.0, down);
    wave = (exp(-square((down - 70.0) / 120.0)) * 0.36 + exp(-square((down - 150.0) / 330.0)) * 0.12) * step(0.0001, o) * smoothstep(0.0, 0.12, o) * (1.0 - smoothstep(0.86, 1.0, o));
    keep = (1.0 - smoothstep(20.0, 230.0, down * step(0.0001, o))) * (1.0 - smoothstep(0.8, 1.0, o));
    line *= keep;
    core *= 1.0 - smoothstep(0.0, 0.45, o);
`,
};
