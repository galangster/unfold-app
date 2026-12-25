import type { SceneSource } from './scene-kit';

/** Psalm 119:130. The reading itself, folded small, and opened by hand. */
export const unfolding: SceneSource = {
  helpers: `
uniform float2 u_sheet;    // the folded sheet: its top and its foot
// How open one pair of folds is. The ones at the seam go first.
float fold(float pair, float n, float g) {
  return mix(0.055, 1.0, smoothstep(0.0, 1.0, clamp(g * 1.7 - 0.7 * (1.0 - (pair * 2.0 + 1.0) / n), 0.0, 1.0)));
}
`,
  body: `
    float2 p = here;
    float o = smoothstep(0.0, 1.0, u_open);
    float x = p.x - u_cx;
    float ax = abs(x);
    float sd = x < 0.0 ? -1.0 : 1.0;
    float g = x < 0.0 ? u_pair.x : u_pair.y;
    float all = (u_pair.x + u_pair.y) * 0.5;
    float full = max(u_cx, u_size.x - u_cx) + 2.0;
    float n = u_size.x > 560.0 ? 6.0 : 4.0;
    float w = full / n;
    float top = mix(u_sheet.x, -30.0, o), foot = mix(u_sheet.y, u_size.y + 30.0, o);
    float mid = (top + foot) * 0.5;
    float half_ = (foot - top) * 0.5;
    // Which fold this is, counting out from the seam.
    float from = 0.0, k = -1.0, f = 0.0, cosA = 1.0;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      if (fi >= n) break;
      float ck = fold(floor(fi * 0.5), n, g);
      float wk = w * ck;
      if (ax >= from && ax < from + wk) {
        k = fi;
        f = (ax - from) / wk;
        cosA = ck;
      }
      from += wk;
    }
    float inX = step(0.0, k);
    if (k < 0.0) {
      k = n;
      f = 1.0;
      cosA = fold(floor((n - 1.0) * 0.5), n, g);
    }
    float wide = from;
    float sinA = sqrt(max(0.0, 1.0 - cosA * cosA));
    float up = mod(k, 2.0) < 1.0 ? f : 1.0 - f;
    float s = 1.0 + up * w * sinA * 0.00135;
    float y = mid + (p.y - mid) / s;
    float u = (k + f) * w;
    float inY = half_ - abs(y - mid);
    float on = inX * clamp(inY * s / u_px + 0.5, 0.0, 1.0);
    // Light behind the paper, and what gets past its sides.
    float out_ = max(ax - wide, 0.0);
    float oy = max(abs(p.y - mid) - half_, 0.0);
    glow = (exp(-(out_ * out_) / mix(2600.0, 9000.0, all) - oy * oy / 5200.0) * mix(0.30, 0.44, all) + exp(-(x * x) / (u_size.x * u_size.x * 0.10) - (p.y - mid) * (p.y - mid) / (u_size.y * u_size.y * 0.05)) * 0.14) * u_told;
    float yy = p.y - mid;
    float lift = 1.0 + out_ * out_ * 0.0000042;
    float m = yy / lift / 26.0;
    float id = floor(m + 0.5);
    float d = abs(m - id) * 26.0 * lift;
    float run = comet(-ax / u_size.x * 0.9 + u_t * 0.055 + id * 0.381 + (x < 0.0 ? 0.23 : 0.0), 5.0);
    float arr = exp(-yy * yy / (half_ * half_ * 0.8)) * (1.0 - smoothstep(half_ * 0.75, half_ * 1.05, abs(yy)));
    line = (ink(d, 0.8) * (0.06 + run * 0.85) * exp(-out_ / 150.0) + exp(-d * d / 10.0) * run * 0.10 * exp(-out_ / 120.0)) * arr * u_told * (1.0 - smoothstep(0.5, 1.0, g));
    // As the page grows, only its edge is still lit.
    float grow = smoothstep(0.0, 0.35, o);
    glow *= mix(1.0, exp(-oy / 54.0) * 0.62, grow) * (1.0 - smoothstep(0.35, 0.85, o));
    line *= 1.0 - smoothstep(0.0, 0.3, o);
    // The paper: every other side turned to the light, and light through the back of each fold.
    float turn = mod(k, 2.0) < 1.0 ? 1.0 : -1.0;
    float face = ((mix(0.045, 0.20, 0.5 + 0.5 * turn) + 0.05) * sinA + exp(-up * w * mix(0.05, 0.02, cosA)) * sinA * 0.36) * u_told * exp(-square((y - mid) / (half_ * 1.25)) * 0.8);
    float brim = exp(-max(inY, 0.0) / 60.0) * 0.26 * grow * (1.0 - smoothstep(0.35, 0.85, o));
    glow = mix(glow, face * (1.0 - o) + brim, on);
    float crease = min(f, 1.0 - f) * w * cosA;
    float which = f < 0.5 ? k : k + 1.0;
    float back = mod(which, 2.0) < 1.0 ? 1.0 : 0.0;
    float light = comet(y / u_size.y * 0.8 - u_t * 0.10 + which * 0.27 + sd * 0.13, 4.0);
    float cr = (ink(crease, mix(0.9, 1.2, back)) * mix(0.34, 0.80, back) + exp(-crease * crease / 7.0) * back * 0.20) * (1.0 + light * 1.1);
    line = mix(line, cr * max(sinA, 0.0) * u_told * (1.0 - o), on);
    float rim = ink(abs(inY) * s, 1.0) * 0.55 * inX + ink(abs(ax - wide), 1.0) * 0.5 * clamp(inY + 1.0, 0.0, 1.0);
    line = max(line, rim * u_told * (1.0 - smoothstep(0.0, 0.40, o)) * mix(1.0, 0.62, all));
    // Its own words, narrow while it is folded.
    at = float2(u_cx + sd * u, y);
    shown = on * mix(1.0, smoothstep(0.0, 64.0, inY), grow) * smoothstep(0.10, 0.60, (cosA - 0.055) / 0.945) * mix(0.55, 1.0, cosA) * (1.0 - sinA * 0.35 * (turn < 0.0 ? 1.0 : 0.0));
    young = 1.0 - smoothstep(0.55, 1.0, cosA) * smoothstep(-0.2, 0.5, o);
    wave = exp(-square((o - 0.45) / 0.3)) * 0.06 * (1.0 - smoothstep(0.8, 1.0, o)) * step(0.0001, o);
    keep = 1.0 - smoothstep(0.35, 1.0, o);
    lit = mix(0.72, 1.0, all);
`,
};
