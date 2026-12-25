import type { SceneSource } from './scene-kit';

/** Genesis 1:3. Darkness, and one touch. */
export const letThereBeLight: SceneSource = {
  helpers: ``,
  body: `
    float2 p = here;
    float o = u_open;
    float wake = 0.5 + 0.5 * sin(u_t * 1.15);
    float2 v = p - u_from;
    float r = length(v);
    float ax = abs(v.x), ay = abs(v.y);
    float sy = v.y < 0.0 ? -1.0 : 1.0;
    float reachX = max(u_from.x, u_size.x - u_from.x), reachY = max(u_from.y, u_size.y - u_from.y);
    float seed = (1.0 - smoothstep(0.0, 0.10, u_g)) * u_told;
    // It waits, breathing.
    core = exp(-r * r / mix(9.0, 16.0, wake)) * 1.1 * u_told;
    glow = exp(-r * r / mix(500.0, 900.0, wake)) * 0.20 * seed;
    line = ink(abs(r - mix(17.0, 21.0, wake)), 1.0) * mix(0.50, 0.22, wake) * seed + ink(abs(r - mix(26.0, 36.0, wake)), 0.8) * 0.16 * (1.0 - wake) * seed;
    line += stars(p + float2(u_t * 1.2, 0.0), u_size.y) * 0.45 * u_told * (1.0 - smoothstep(0.0, 0.5, u_g));
    // The first line there ever was: out from the finger to both sides at once.
    float g = u_g;
    float len = g * g * (3.0 - 2.0 * g) * (reachX + 160.0);
    float nx = ax / max(len, 1.0);
    float body = 1.0 - smoothstep(0.55, 1.0, nx);
    // Then light goes from dark, above and below.
    float wideL = max(len, 1.0) * (1.0 + o * 1.6);
    float bow = max(1.0 - (ax / wideL) * (ax / wideL), 0.0);
    float gape = o * o * (reachY + 260.0) * (0.35 + 0.65 * o) * 1.25;
    float lid = gape * bow;
    float d = ay - lid;
    float n = 1.0 / sqrt(1.0 + square(2.0 * gape * ax / (wideL * wideL)));
    d *= n;
    float strong = smoothstep(0.0, 0.10, g);
    line += ink(abs(d), 1.5) * body * strong * (1.0 - smoothstep(0.8, 1.0, o));
    float under = exp(-abs(d) / mix(5.0, 16.0, g));
    // The dark draws back in long folds, each one lit along its edge.
    if (d > 0.0) {
      float spread = mix(9.0, 30.0, o) * mix(0.4, 1.0, g);
      float m = pow(d / spread, 0.80);
      float id = floor(m + 0.5);
      float yk = pow(id, 1.25) * spread;
      float dd = abs(d - yk);
      float dim = 1.0 - smoothstep(0.30, max(0.95 - id * 0.045, 0.34), nx);
      float run = comet(v.x / u_size.x * 0.55 * (mod(id, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.07 + id * 0.381 + (sy > 0.0 ? 0.5 : 0.0), 4.0);
      line += step(0.5, id) * step(id, 13.5) * (ink(dd, 0.95) * (0.26 + run) + exp(-dd * dd / 11.0) * run * 0.18) * exp(-id * 0.16) * dim * strong;
      glow += (exp(-d / mix(26.0, 130.0, g)) * mix(0.30, 0.56, g) + under * 0.35) * body * strong;
    } else {
      shown = smoothstep(0.0, 120.0, -d) * step(0.0001, o);
      young = 1.0 - smoothstep(60.0, 360.0, -d);
      wave = (exp(d / 70.0) * 0.50 + exp(d / 260.0) * 0.16) * (1.0 - smoothstep(0.75, 1.0, o));
      glow = 0.0;
      line *= 1.0 - smoothstep(0.0, 3.0, -d);
    }
    float bright = exp(-r * r / mix(20.0, 1500.0, g)) * g * (1.0 - smoothstep(0.0, 0.16, o));
    core = max(core * (1.0 - smoothstep(0.0, 0.10, o)), bright);
    core += exp(-d * d / 3.0) * body * strong * 0.55 * (1.0 - smoothstep(0.0, 0.7, o)) * step(ax, len);
    lit = mix(0.60, 1.0, smoothstep(0.1, 1.0, g));
`,
};
