import type { SceneSource } from './scene-kit';

/** Psalm 23:2. The day lies under moving water. Where a thumb rests, it clears. */
export const stillWaters: SceneSource = {
  helpers: `
uniform float3x3 u_drops;      // where the water was touched, and how long ago: 0 to 1
uniform float3x3 u_moreDrops;
// Light on the floor of clear water: bright threads that join, part and join again.
float threads(float2 p, float t) {
  p = float2x2(0.857, 0.515, -0.515, 0.857) * p;
  float2 i = p;
  float c = 1.0;
  for (int n = 0; n < 4; n++) {
    float k = t * (1.0 - 3.2 / float(n + 1));
    i = p + float2(cos(k - i.x) + sin(k + i.y), sin(k - i.y) + cos(k + i.x));
    c += 1.0 / length(float2(p.x / (sin(i.x + k) * 200.0 + 0.0001), p.y / (cos(i.y + k) * 200.0 + 0.0001)));
  }
  c = 1.17 - pow(c / 4.0, 1.4);
  return pow(abs(c), 8.0);
}
`,
  body: `
    float2 p = here;
    // How far the stillness has come from the thumb.
    float far = length(max(u_finger, u_size - u_finger)) + 240.0;
    float r = length(p - u_finger);
    float g = u_g * u_g * (3.0 - 2.0 * u_g) * 0.55 + u_g * 0.45;
    float e = g * far - r;
    float clear_ = smoothstep(-20.0, 150.0, e) * step(0.0005, u_g);
    clear_ = max(clear_, smoothstep(0.0, 0.5, u_open));
    float ro = 1.0 - clear_;
    // The surface: long swells crossing, and rings from every touch. How it leans, and how it bends.
    float2 q = p + float2(sin(p.y * 0.0071 + u_t * 0.21), sin(p.x * 0.0083 - u_t * 0.17)) * 22.0;
    float2 lean = float2(0.0);
    float hx = 0.0, hy = 0.0, hm = 0.0;
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float th = fi * 2.39996 + 0.4;
      float2 d = float2(cos(th), sin(th));
      float len = mix(236.0, 74.0, fi / 6.0);
      float k = 6.2831853 / len;
      float ph = dot(q, d) * k + u_t * sqrt(k) * 4.3 + fi * 1.9;
      float bend = mix(0.40, 0.29, fi / 6.0);
      float sn = sin(ph) * bend, cs = cos(ph) * bend / k;
      lean += d * cs;
      hx -= sn * d.x * d.x;
      hy -= sn * d.y * d.y;
      hm -= sn * d.x * d.y;
    }
    lean *= ro;
    hx *= ro;
    hy *= ro;
    hm *= ro;
    float ringing = 0.0, crest = 0.0;
    for (int i = 0; i < 6; i++) {
      float3 w = i < 3 ? u_drops[i] : u_moreDrops[i - 3];
      if (w.z >= 1.0) continue;
      float2 v = p - w.xy;
      float dr = length(v) + 0.001;
      float2 n = v / dr;
      float go = 330.0 * (1.0 - (1.0 - w.z) * (1.0 - w.z));
      float x = dr - go;
      float a = smoothstep(0.0, 0.06, w.z) * pow(1.0 - w.z, 2.2) * exp(-x * x / mix(500.0, 2600.0, w.z));
      float k = 0.155;
      float sn = sin(x * k) * a, cs = cos(x * k) * a;
      lean += n * cs * 6.5;
      hx -= sn * n.x * n.x * 1.15;
      hy -= sn * n.y * n.y * 1.15;
      hm -= sn * n.x * n.y * 1.15;
      ringing += abs(cs);
      crest = max(crest, a * (ink(abs(x), 1.2) * 0.85 + ink(abs(x + 20.0), 0.9) * 0.42 + ink(abs(x + 38.0), 0.8) * 0.22 + exp(-x * x / 70.0) * 0.20));
    }
    // Light bent by the surface gathers into bright threads on the floor.
    float det = (1.0 + hx * 0.55) * (1.0 + hy * 0.55) - hm * hm * 0.3;
    float focus = clamp(1.0 / (abs(det) + 0.35) - 0.55, 0.0, 1.8);
    float2 floor_ = (p + lean * 0.9) / 56.0 + float2(-251.0, -247.0);
    float web = clamp(threads(floor_, u_t * 0.42 + 9.0), 0.0, 1.0);
    float2 m0 = (p - float2(u_cx, u_size.y * 0.60)) / u_size;
    float moon = exp(-dot(m0, m0) * 3.4);
    float by = 1.0 - 0.70 * (1.0 - smoothstep(0.0, 0.07, abs(p.y / u_size.y - 0.905)));
    line = clamp(web * (0.22 + 0.95 * moon) * (0.55 + 0.5 * focus) + ringing * 0.12 * focus, 0.0, 1.0) * by * u_told * smoothstep(0.0, 0.8, ro);
    line = max(line, crest * u_told);
    glow = (pow(web, 0.45) * 0.16 + focus * 0.03) * (0.25 + moon) * by * u_told * ro + moon * 0.07 * u_told * ro + ringing * 0.05 * ro;
    float broad = focus * 0.6;
    // The rim of the still place: water standing up a little, and the light in it.
    float rim = e - 34.0;
    float live = smoothstep(0.0, 0.03, u_g) * (1.0 - smoothstep(0.80, 1.0, u_g)) * (1.0 - smoothstep(0.0, 0.3, u_open));
    lean += normalize(p - u_finger + 0.001) * exp(-rim * rim / 900.0) * sin(rim * 0.07) * 9.0 * live;
    float wob = sin(atan(p.y - u_finger.y, p.x - u_finger.x) * 5.0 + u_t * 0.8) * 3.0 * smoothstep(60.0, 240.0, e);
    line = max(line, (ink(abs(e - 30.0 + wob), 1.1) * 0.75 + exp(-square(e - 30.0 + wob) / 60.0) * 0.20) * live);
    for (int j = 1; j < 4; j++) {
      float jj = float(j);
      float d = abs(e - 30.0 - jj * (20.0 + g * 26.0) + wob * (1.0 - jj * 0.25));
      float run = comet(atan(p.x - u_finger.x, -(p.y - u_finger.y)) / 6.2831853 * (mod(jj, 2.0) < 1.0 ? 1.0 : -1.0) - u_t * 0.06 + jj * 0.31, 4.0);
      line = max(line, ink(d, 0.9) * (0.30 + run * 0.6) * (1.0 - jj * 0.24) * live);
    }
    glow += exp(-rim * rim / 2600.0) * 0.20 * live + exp(-r * r / 5200.0) * 0.24 * u_held * (1.0 - smoothstep(0.5, 1.0, u_g));
    // The words, seen through all of it.
    float2 bent = lean * 0.85;
    at = p + bent;
    ripple = bent * 0.46;
    float seen = smoothstep(0.35, 1.0, clear_);
    shown = (smoothstep(2.0, 56.0, at.y - u_title.y - u_title.w) * mix(0.13 + 0.16 * broad, 0.0, smoothstep(0.0, 0.35, clear_)) + seen) * smoothstep(0.3, 1.0, u_told);
    young = 1.0 - smoothstep(150.0, 420.0, e);
    young = mix(young, 0.0, smoothstep(0.0, 1.0, u_open));
    // Once it is all still, one long light goes out over it.
    float last = length(p - u_finger) - smoothstep(0.0, 1.0, u_open) * (far + 260.0) + 60.0;
    wave = exp(-last * last / 9000.0) * 0.26 * step(0.0001, u_open) * (1.0 - smoothstep(0.75, 1.0, u_open));
    quietly = 1.0 - smoothstep(0.0, 0.30, clear_);
    lit = mix(0.80, 1.0, clear_);
`,
};
