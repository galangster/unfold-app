import type { SceneSource } from './scene-kit';

/** Revelation 3:20. Light under a door, a knock, and it opens to your hand. The reading is the room inside. */
export const theKnock: SceneSource = {
  helpers: `
float arch(float2 a, float w, float spring) {
  return a.y < spring ? length(float2(a.x, a.y - spring)) - w : abs(a.x) - w;
}
`,
  body: `
    float o = u_open;
    float2 eye = float2(u_cx, u_size.y * 0.575);
    float need = max(u_size.x / 152.0, u_size.y / 250.0) * 1.75;
    float step_ = pow(need, smoothstep(0.0, 1.0, o) * 0.75 + o * 0.25);
    float2 p = eye + (here - eye) / step_;
    float w = 76.0, foot = u_size.y * 0.745, spring = u_size.y * 0.50;
    float2 a = float2(p.x - u_cx, p.y);
    float ax = abs(a.x);
    float gs = a.x < 0.0 ? u_pair.x : u_pair.y;
    float A = gs * 1.36;
    float ca = cos(A), sa = sin(A);
    float beat = u_beat;
    float D = 250.0;
    float u = (w - ax) / max(w * ca + ax * w * sa / D, 0.0001);
    float z = clamp(u, 0.0, 1.0) * w * sa;
    float s = 1.0 / (1.0 + z / D);
    float yy = eye.y + (p.y - eye.y) / s;
    float dx = w * (1.0 - u);
    float hole = -arch(a, w, spring);
    float inHole = clamp(hole / u_px + 0.5, 0.0, 1.0) * step(a.y, foot);
    float leaf = step(0.0, u) * step(u, 1.0) * step(yy, foot) * clamp(-arch(float2(dx, yy), w, spring) / u_px + 0.5, 0.0, 1.0) * inHole;
    float wide = w - w * ca / (1.0 + w * sa / D);
    // What is on the other side.
    float2 b = float2(a.x, p.y - eye.y);
    float beyond = mix(0.55, 0.80, u_g) * exp(-dot(b, b) / 60000.0);
    float br = length(b);
    float white = exp(-br * br / mix(900.0, 5200.0, u_g)) * u_g * 0.95;
    // The wall: arches round the door, one inside another, each with its light.
    float out_ = arch(a, w, spring);
    float gap = 19.0;
    float m = out_ / gap;
    float id = floor(m + 0.5);
    float d = abs(m - id) * gap;
    float turn = a.y < spring ? atan(a.x, -(a.y - spring)) * w / 200.0 : sign(a.x) * (1.5708 * w + (a.y - spring)) / 200.0;
    float dir = mod(id, 2.0) < 1.0 ? 1.0 : -1.0;
    float run = comet(turn * 0.55 * dir - u_t * 0.06 + id * 0.381, 4.0);
    float knock = exp(-square(out_ - (1.0 - beat) * 170.0) / 1500.0) * beat;
    float wall = step(0.5, id) * step(p.y, foot) * exp(-max(out_, 0.0) / mix(66.0, 120.0, u_g)) * u_told;
    line = (ink(d, 1.0) * (0.34 + run * 1.15 + knock * 0.9) + exp(-d * d / 12.0) * (run * 0.22 + knock * 0.22)) * wall;
    glow = exp(-max(out_, 0.0) / mix(34.0, 120.0, u_g)) * mix(0.10, 0.34, u_g) * u_told * step(p.y, foot) * (1.0 + beat * 0.7);
    line += stars(p, u_size.y * 0.5) * 0.7 * u_told * smoothstep(110.0, 190.0, out_);
    // The leaves: dark, with light at every edge of them.
    float seam = ax;
    float sill = foot - p.y;
    float shut = 1.0 - smoothstep(0.0, 0.10, gs);
    float breath = 0.75 + 0.25 * sin(u_t * 1.3) + beat * 1.3;
    float edgeLight = (exp(-seam * seam / 26.0) * 0.34 + exp(-sill / 9.0) * 0.42) * breath * shut;
    float inset = -arch(float2(dx, yy), w, spring);
    float pd = min(abs(inset - 13.0), abs(inset - 17.0));
    float bar = abs(dx - 10.0);
    float panel = max(ink(pd, 0.9) * step(9.0, dx), ink(bar, 0.9) * step(13.0, inset)) * step(yy, foot - 13.0) * 0.42;
    panel += ink(abs(yy - (foot - 13.0)), 0.9) * step(10.0, dx) * step(17.0, inset + 4.0) * 0.42;
    float2 kn = float2(dx - 20.0, yy - u_size.y * 0.632);
    float ring = ink(abs(length(kn) - 7.0), 1.3) * 0.8;
    float faceLit = (0.055 + 0.12 * gs * (1.0 - clamp(u, 0.0, 1.0) * 0.4)) * u_told;
    float inside = mix(beyond, faceLit + edgeLight * u_told, leaf);
    glow = mix(glow, inside * u_told, inHole);
    core = white * inHole * (1.0 - leaf);
    float slit = ink(seam, 1.3) * shut * breath * 0.95 + ink(abs(sill - 1.0), 1.6) * shut * breath * 0.9;
    float rim = ink(abs(u - 1.0) * w * ca * s, 1.4) * smoothstep(0.02, 0.12, gs) * step(spring - w, yy) * step(yy, foot);
    line = mix(line, ((panel + ring) * (0.55 + 0.45 * u_g) * (1.0 + beat * 0.6) * leaf + slit * leaf + rim) * u_told, inHole);
    line = max(line, ink(abs(out_), 1.4) * step(p.y, foot) * (0.75 + beat * 0.25) * u_told);
    // The floor: steps, and light let out over them.
    float dn = p.y - foot;
    if (dn > 0.0) {
      float reachF = mix(26.0, 190.0, u_g);
      float half_ = mix(w * 0.94 * (1.0 + dn / 90.0) * 0.9 * (1.0 - smoothstep(0.0, 0.12, u_g) * 0.9), wide * (1.0 + dn / 70.0) + 5.0, smoothstep(0.0, 0.18, gs));
      float soft = 8.0 + dn * 0.28;
      float beam = smoothstep(-soft, soft, half_ - ax) * exp(-dn / reachF);
      glow = beam * mix(0.22 * breath, 0.58, smoothstep(0.0, 0.5, u_g)) * u_told;
      line = 0.0;
      core = 0.0;
      for (int k = 0; k < 4; k++) {
        float i = float(k);
        float y = i * 13.0 + i * i * 3.2;
        float hw = w + 16.0 + i * 17.0;
        float dl = abs(dn - y);
        float across = 1.0 - smoothstep(hw - 26.0, hw, ax);
        line += ink(dl, 1.1) * across * (0.20 + 0.70 * beam * (1.0 + beat * 0.4) + comet(a.x / 260.0 - u_t * 0.05 + i * 0.3, 5.0) * 0.4) * (1.0 - i * 0.17) * u_told;
      }
      glow *= 1.0 - smoothstep(70.0, 120.0, dn);
    }
    lit = mix(0.68, 1.0, u_g);
    // The reading is what the room holds. It comes nearer as you walk in, and the brightness settles to a page.
    float room = inHole * (1.0 - leaf) * step(a.y, foot);
    float in_ = smoothstep(0.0, 1.0, o);
    float sr = mix(0.40, 1.0, in_ * in_ * (3.0 - 2.0 * in_));
    float2 eye2 = float2(u_cx, mix(u_size.y * 0.575, u_size.y * 0.5, in_));
    at = u_size * 0.5 + (here - eye2) / sr;
    float settle = smoothstep(0.18, 0.92, o);
    shown = room * smoothstep(0.16, 0.62, o);
    young = 1.0 - smoothstep(0.45, 0.95, o);
    glow = mix(glow, glow * (1.0 - settle), room);
    core *= 1.0 - smoothstep(0.05, 0.5, o);
    line *= mix(1.0 - smoothstep(0.55, 0.95, o), 1.0 - smoothstep(0.0, 0.3, o), room * (1.0 - leaf));
    if (o > 0.6) {
      float g2 = smoothstep(0.6, 0.86, o);
      glow *= 1.0 - g2;
    }
`,
};
