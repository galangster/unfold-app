/** The field Ruth and the disciples were shown, ripe to the edge of the page. */
export const HARVEST: Record<'field', string> = {
  field: `
// Furrows running to where the sun comes up, and ripe wheat standing on both sides of them, rank behind rank.
// A finger sends a breath of wind through it: the ears lean away and come back.
float breath(float2 at, float3 touch) {
  float2 v = at - touch.xy;
  return ring(length(v), touch.z) * clamp(v.x / 40.0, -1.0, 1.0) * (1.0 - u_hush);
}
float blown(float2 at) { return breath(at, u_touch0) + breath(at, u_touch1) + breath(at, u_touch2) + breath(at, u_touch3); }
// One grain in its husk, along x from its foot to its point: round, and lit on the side the sun is.
float4 grain(float4 c, float2 v, float size, float wide, float unit, float sun, float tone) {
  float u = v.x / size;
  if (u < 0.0 || u > 1.0) { return c; }
  float w = wide * 2.6 * sqrt(u) * (1.0 - u * u * 0.35 - u * 0.65);
  float d = (abs(v.y) - w) * 0.94 * unit; if (d > 1.5) { return c; }
  float k = clamp(v.y / max(w, 0.05), -1.0, 1.0); float day = round_(float2(k, u * 1.5 - 0.8) * 0.94, sun);
  c = solid(c, dim((0.07 + 0.80 * day) * tone), within(d));
  return shine(c, (ink(abs(d), 0.7) * (0.45 + 0.38 * k * sun) + ink(abs(v.y + wide * 0.18 * sun) * unit, 0.5) * step(d, 0.0) * 0.14 * u) * tone * u_lit);
}
// One stalk of wheat, bowed under its ear. q is from its foot, up; way is the side it bows to.
float4 wheat(float4 c, float2 q, float tall, float lean, float nod, float size, float way, float sun, float tone, float own, float unit) {
  q.x *= way; sun *= way;
  if (q.x < -20.0 * size - 4.0 || q.x > lean + 72.0 * size || q.y < 0.0 || q.y > tall + 66.0 * size) { return c; }
  // The stalk, up to its neck.
  float u = q.y / tall;
  if (u < 1.02) {
    float steep = 2.0 * lean * u / tall; float d = (q.x - lean * u * u) / sqrt(1.0 + steep * steep);
    float w = 0.95 * size * unit * mix(1.25, 0.8, u); float across = d * unit;
    float shown = within(abs(across) - w) * step(u, 1.01);
    c = solid(c, dim((0.16 + 0.42 * smoothstep(-w, w, across * sun)) * tone * smoothstep(0.0, 0.5, u)), shown);
    c = shine(c, (ink(abs(across - w * sun), 0.7) * 0.70 + exp(-across * across / 8.0) * comet(u * 0.6 - u_t * 0.07 + own, 4.0) * 0.40) * step(u, 1.01) * smoothstep(0.1, 0.6, u) * tone * u_lit);
  }
  // From the neck on everything lies along a bend: s is how far along it, d how far across.
  float turn = atan(2.0 * lean / tall); float R = 42.0 * size / nod;
  float2 T = float2(sin(turn), cos(turn)); float2 N = float2(T.y, -T.x);
  float2 v = q - float2(lean, tall) - N * R;
  float s = R * atan(dot(v, T), -dot(v, N)) / size; float d = (R - length(v)) / size;
  if (s < -3.0 || s > 78.0 || abs(d) > 17.0) { return c; }
  float real = size * unit;
  // The bend turns the ear over, and another side of it to the sun.
  float now = turn + s * size / R; sun = clamp(dot(float2(0.62 * sun, 0.78), float2(cos(now), -sin(now))) * 1.7, -1.0, 1.0);
  float e = abs(d); float side = d < 0.0 ? -1.0 : 1.0;
  // The beard: one long hair from the point of every husk.
  float m = (s - (e - 2.6) / 0.27 - 6.0) / 4.4; float id = clamp(floor(m + 0.5), 0.0, 9.0);
  float out_ = (e - 2.6) / 0.27; float reach = 25.0 + 5.0 * fract(id * 0.618 + own);
  c = shine(c, ink(abs(m - id) * 4.4 * 0.2607 * real, 0.7) * step(0.0, out_) * (1.0 - smoothstep(reach * 0.35, reach, out_)) * (0.46 + 0.16 * side * sun) * tone * u_lit);
  if (s > 50.0 || e > 7.5) { return c; }
  // The husks: one on each side of the ear and one in front, each lying over the foot of the next.
  float g = floor(s / 4.4 + 0.3);
  for (int k = 0; k < 3; k++) {
    // Those behind are drawn first, so it goes from the top down.
    float i = g - float(k); if (i < 0.0 || i > 9.0) { continue; }
    float full = 0.70 + 0.34 * sin((i + 1.6) * 0.285);
    float2 o = float2(s - i * 4.4, e - 1.5 * full); o = float2(o.x * 0.946 + o.y * 0.325, o.y * 0.946 - o.x * 0.325);
    c = grain(c, float2(o.x, o.y * side), 9.6 * full, 2.55 * full, real, sun, tone * (0.82 + 0.20 * side * sun));
  }
  float f = floor((s - 2.2) / 4.4);
  for (int k = 0; k < 3; k++) {
    float i = f - float(k); if (i < 0.0 || i > 9.0) { continue; }
    float full = 0.70 + 0.34 * sin((i + 1.6) * 0.285); float to = mod(i, 2.0) < 1.0 ? 0.5 : -0.5;
    c = grain(c, float2(s - 2.2 - i * 4.4, d - to), 9.0 * full, 2.35 * full, real, sun, tone);
  }
  return c;
}
half4 main(float2 p) {
  float mid = p.x - u_size.x * 0.5; float x = mid / u_size.x * 2.0;
  float unit = min(1.5, u_size.x / 393.0); float up = mix(0.12, 1.0, u_tall);
  float brow = u_horizon - 4.0 * u_tall - x * x * 12.0;
  bool asked = min(min(u_touch0.z, u_touch1.z), min(u_touch2.z, u_touch3.z)) < 1.0; float finger = asked ? touched(p) : 0.0; float air = airy(finger, p); float4 c = float4(u_light.rgb * air, air);
  if (brow - p.y > 118.0 * unit) { return half4(c); }
  float side = mid < 0.0 ? -1.0 : 1.0; float e = abs(x);
  float hand = 1.0 + finger * 1.2;
  // The far field: ears too small to tell apart, with the wind going over them.
  for (int k = 0; k < 4; k++) {
    float i = float(k); float cell = 2.6 + i * 0.9; float low = u_horizon - 4.0 * u_tall - x * x * 12.0 + i * i * 1.6 + i * 2.6 - p.y; if (low < -10.0 || low > 22.0) { continue; }
    // They all bend together, so the bend is taken off before an ear is looked for, and none is cut in two.
    float gust = 0.5 + 0.5 * sin(x * 5.0 - u_t * 0.55 + i * 0.9); float bend = (0.6 + gust) * sq(max(low, 0.0) / (9.0 + 1.6 * i)) * 1.0;
    float id = floor((mid - bend) / cell + 0.5); float own = fract(sin(id * 12.9898 + i * 4.1) * 43758.5453);
    float at = id * cell / u_size.x * 2.0; float foot = u_horizon - 4.0 * u_tall - at * at * 12.0 + i * i * 1.6 + i * 2.6;
    float tall = (4.0 + i * 1.6 + own * 5.0 + abs(at) * 6.0) * up; float h = foot - p.y;
    if (h > -9.0 && h < tall) {
      float sun = exp(-at * at * 3.0);
      c = solid(c, dim((0.05 + 0.24 * sun + 0.05 * gust) * exp(min(h, 0.0) / 6.0)), 1.0 - smoothstep(tall * 0.25, tall * 0.85, h));
      c = shine(c, ink(abs(mid - id * cell - bend), 0.7 + 0.6 * smoothstep(0.4, 0.7, h / tall) * (1.0 - smoothstep(0.8, 1.0, h / tall))) * smoothstep(-2.0, tall * 0.9, h) * (0.10 + 0.26 * sun + 0.26 * gust * (0.4 + sun)) * wake(0.1 * i) * hand * u_lit);
    }
  }
  float down = p.y - brow - 13.0;
  if (down > -2.0) {
    // How near the ground is here: 0 at the horizon.
    float near = max(down, 0.0) / (u_deep + 1.0);
    float open = 5.0 + near * 92.0; float at = mid / (open * unit) + 0.5; float row = floor(at + 0.5);
    float slope = (row - 0.5) * 92.0 * unit / (u_deep + 1.0);
    float d = abs(at - row) * open * unit / sqrt(1.0 + slope * slope);
    float run = comet(1.0 - near * 0.7 - u_t * 0.08 + row * 0.381, 3.0); float sun = exp(-x * x * 3.2);
    float felt_ = !asked ? 0.0 : ring(over(p, u_touch0.xy), u_touch0.z) + ring(over(p, u_touch1.xy), u_touch1.z) + ring(over(p, u_touch2.xy), u_touch2.z) + ring(over(p, u_touch3.xy), u_touch3.z);
    // Each furrow has a side to the sun and a side in shade.
    float ridge = 0.5 + 0.5 * cos((at - row) * 6.2831853);
    c = solid(c, dim((0.03 + 0.20 * sun) * (0.35 + 0.65 * ridge) * (1.0 - near * 0.6)), smoothstep(-1.0, 6.0, down));
    c = shine(c, (ink(d, 0.9) * (felt_ * 0.9 + 0.12 + 0.24 * sun + run * 0.6) + exp(-d * d / 7.0) * run * 0.16) * smoothstep(0.02, 0.22, near) * (1.0 - smoothstep(0.62, 1.0, near)) * u_lit);
  }
  // Two ranks further back, smaller and quieter, and then the nearest ears.
  for (int r = 0; r < 2; r++) {
    float i = float(r); float gap = (15.0 + 8.0 * i) * unit; float size = (0.42 + 0.20 * i) * unit * up; float id = floor(mid / gap + 0.5);
    float foot = u_horizon + u_deep * (0.30 + 0.34 * i);
    if (foot - p.y > 80.0 * unit + u_deep || p.y > foot) { continue; }
    for (int k = 0; k < 5; k++) {
      float j = id + (k == 0 ? -2.0 : k == 1 ? 2.0 : k == 2 ? -1.0 : k == 3 ? 1.0 : 0.0);
      float own = fract(sin(j * 12.9898 + i * 7.7) * 43758.5453); float two = fract(own * 7.31);
      float from = (j + (own - 0.5) * 0.7) * gap; float n = abs(from) / u_size.x * 2.0; if (n < 0.22 + 0.10 * i || n > 1.15) { continue; }
      if (abs(mid - from) > 95.0 * size + 6.0) { continue; }
      float tall = (20.0 + 22.0 * i + n * (22.0 + 6.0 * i) + two * 10.0) * unit * up + u_deep * (0.28 + 0.30 * i);
      if (foot - p.y > tall + 66.0 * size) { continue; }
      float gust = sin(u_t * 0.55 - from * 0.012 + own) + 0.4 * sin(u_t * 0.91 + own * 6.0);
      float way = two > 0.28 ? -sign(from) : sign(from); float push = asked ? blown(float2(u_size.x * 0.5 + from, foot - tall)) * way : 0.0;
      c = wheat(c, float2(mid - from, foot - p.y), tall, max(0.5, (5.0 + 7.0 * own + gust * 1.6 * way + push * 14.0) * size * 1.6), 0.55 + 0.7 * two + 0.05 * gust * way, size, way, -sign(from), (0.40 + 0.18 * i) * wake(0.15 + n * 0.4) * (0.75 + 0.25 * own), own, 1.0);
    }
  }
  for (int k = 0; k < 6; k++) {
    float i = float(k); float own = fract(i * 0.618 + (side > 0.0 ? 0.37 : 0.0)); float two = fract(i * 0.381 + (side > 0.0 ? 0.55 : 0.1));
    // The furthest out stands nearest and tallest.
    float n = i / 5.0; float from = side * (0.46 + 0.50 * n + (own - 0.5) * 0.10) * u_size.x * 0.5;
    float size = (0.74 + 0.30 * n + 0.10 * own) * unit * up; float foot = u_horizon + u_deep;
    float tall = (26.0 + 32.0 * n + two * 22.0) * unit * up + u_deep * 0.72;
    if (foot - p.y > tall + 66.0 * size || abs(mid - from) > 130.0 * unit) { continue; }
    float gust = sin(u_t * 0.6 - side * (0.4 + n) * 1.3 + own) + 0.45 * sin(u_t * 1.03 + own * 6.0);
    float way = k == 2 || k == 5 ? side : -side; float push = asked ? blown(float2(u_size.x * 0.5 + from, foot - tall)) * way : 0.0;
    float tone = (0.80 + 0.20 * own) * wake(n * 0.5 + 0.2); float2 q = float2(mid - from, foot - p.y);
    // One long leaf that rises off the stalk and falls over.
    float lw = own > 0.5 ? 1.0 : -1.0; float reach = (30.0 + 16.0 * two) * unit * up; float lx = q.x * lw / reach;
    if (lx > 0.0 && lx < 1.0) {
      float base = tall * (0.30 + 0.24 * two); float ly = base + reach * (1.9 * lx - 1.75 * lx * lx) + gust * 1.5 * lx; float st = 1.9 - 3.5 * lx;
      c = blade(c, (q.y - ly) / sqrt(1.0 + st * st), 2.7 * unit * up * sqrt(lx * 6.0 / (1.0 + lx * 5.0)) * (1.0 - lx * lx), lx, 1.0, tone * 0.72);
    }
    c = wheat(c, q, tall, max(1.0, (8.0 + 9.0 * two + gust * 2.4 * way + push * 26.0) * unit), 0.50 + 0.75 * own + 0.06 * gust * way, size, way, -side, tone, own, 1.0);
  }
  return gone(c, p);
}
`,
};
