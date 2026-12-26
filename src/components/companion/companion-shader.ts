/**
 * Draws the companion as `companion-life.ts` has it: one pass of the graphics
 * chip over one small canvas, body, eyes, halo and light together.
 *
 * Every shape is read from one prepared picture (`assets/companion`), so none
 * costs more than another. In the picture a distance is spread over red, green
 * and blue, which gives it three times as many steps as one of them has.
 */
import { Skia } from '@shopify/react-native-skia';
import { COMPANION_TONES } from '@/constants/palettes';
import { COMPANION_FORM_SHAPES, COMPANION_FORMS } from '@/lib/companion-forms';
import type { CompanionLife } from '@/lib/companion-life';
import { COMPANION_TONE_NAMES } from '@/lib/companion-look';

/** The picture of the shapes, in its own pixels. */
export const SHAPES_PICTURE = { width: 1536, height: 832 } as const;
/** How far its light reaches from the middle of the body, in pearl radii. */
export const COMPANION_REACH = 2.6;

export const COMPANION_SHADER = `
uniform shader u_shapes;
uniform vec2 u_c;                  // the middle of the body on the canvas
uniform float u_unit, u_dots;      // points, and pixels, in one radius
uniform float u_t, u_paper;
uniform vec3 u_form;               // from, to, how far
uniform vec4 u_middles;            // where each of them is measured from
uniform vec4 u_pose;               // x, y, turn, sway
uniform vec2 u_scale;
uniform vec4 u_face;               // x, y, scale, spread
uniform vec2 u_look;
uniform vec4 u_left, u_right;      // height, bend, lid, tilt
uniform vec4 u_eye;                // width, light in it, lower lid, tears
uniform vec2 u_sign;               // what stands in the eyes, how much of it
uniform vec2 u_gaze;
uniform vec3 u_skin;               // blush, how much of the face shows, how large it is
uniform vec3 u_handL, u_handR;     // x, y, size
uniform vec4 u_halo;               // light, height, turn, width
uniform float u_haloKind;
uniform vec3 u_light;              // glow, rings, flare
uniform vec3 u_burst;              // how far, seed, size
uniform vec3 u_edge, u_mid, u_core, u_glow;

const float PI = 3.14159265;
const float GAP = .69;
const float LINE = .04;
const vec3 WHITE = vec3(1., .985, .94);

float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float ease(float x) { x = clamp(x, 0., 1.); return x * x * x * (x * (x * 6. - 15.) + 10.); }
/** A line of width w, and a filled edge, each softened over one pixel. */
float ink(float d, float w) { return clamp((w * .5 - d) * u_dots + .5, 0., 1.) * min(1., w * u_dots + .25); }
float fil(float d) { return clamp(.5 - d * u_dots, 0., 1.); }
float comet(float s) { float p = fract(s); return p * p * p * (1. - smoothstep(.965, 1., p)); }
float blob(vec2 p, float r) { return exp(-dot(p, p) / (r * r)); }
vec2 turned(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x + s * p.y, c * p.y - s * p.x); }

// ── Shapes ───────────────────────────────────────────────────────────────
vec2 cellOf(float k, vec2 q) { return (vec2(mod(k, 4.), floor(k / 4.)) + q / 3.6 + .5) * 192.; }
/** The distance to a shape's edge, its height as a filled skin, its drawn lines. */
vec3 shapeAt(float k, vec2 q, float inner) {
  vec2 c = clamp(q, -1.76, 1.76);
  vec2 at = cellOf(k, c);
  // The pearl needs no picture, so it is there from the first moment.
  if (k < .5) { float r = length(q); return vec3(r - 1., max(1. - r * r, 0.), 0.); }
  float d = dot(u_shapes.eval(at).rgb, vec3(1.)) * .96667 - 1. + length(q - c);
  if (d > inner) return vec3(d, 0., 0.);
  vec2 more = u_shapes.eval(at + vec2(768., 0.)).rg;
  return vec3(d, more.r * more.r, more.g);
}
/** The one shape made of parts, with thin gaps between them. */
const float BOAT = 14.;
/** Only how far the edge is, a little out of focus, so that those gaps close and open softly. */
float softly(float k, vec2 q, float blur) {
  vec4 d;
  for (int i = 0; i < 4; i++) {
    vec2 o = i == 0 ? vec2(blur, blur * .5) : i == 1 ? vec2(-blur * .5, blur) : i == 2 ? vec2(-blur, -blur * .5) : vec2(blur * .5, -blur);
    vec2 c = clamp(q + o, -1.76, 1.76);
    d[i] = dot(u_shapes.eval(cellOf(k, c)).rgb, vec3(.96667)) - 1. + length(q + o - c);
  }
  return dot(d, vec4(.25));
}
/** How far the edge is from the middle at an angle, and how it slopes there. */
vec2 edgeAt(float k, float angle) {
  vec2 at = vec2(1. + fract(angle) * 128., 770. + k * 4.);
  return vec2(dot(u_shapes.eval(at).rgb, vec3(.8)), dot(u_shapes.eval(at + vec2(134., 0.)).rgb, vec3(2.66667)) - 4.);
}
/**
 * Between two shapes the outline itself travels: every point of the edge goes
 * to its place in the next one, and the light inside is carried along. The foot
 * goes first and the crown follows, as a flame would. Halfway it is one soft
 * body: gaps close, thin parts melt in, and the next shape opens out of it.
 */
vec3 bodyAt(vec2 q) {
  float up = max(0., q.y + .3);
  q.x -= u_pose.w * up * up * .16;
  if (u_form.z <= 0.) return shapeAt(u_form.x, q, .05);
  if (u_form.z >= 1.) return shapeAt(u_form.y, q, .05);
  vec2 z = q - mix(u_middles.xy, u_middles.zw, ease(u_form.z));
  float r = length(z);
  float m = ease(u_form.z * 1.28 - .28 * (.5 + .5 * z.y / (r + .35)));
  float angle = atan(z.x, z.y + 1e-5) / (2. * PI);
  vec2 A = edgeAt(u_form.x, angle), B = edgeAt(u_form.y, angle);
  float w = smoothstep(0., .30, m) * (1. - smoothstep(.70, 1., m));
  float rm = mix(mix(A.x, B.x, m), 1., .42 * w);
  float c = smoothstep(0., .45, r / rm);
  float ka = mix(1., A.x / rm, c), kb = mix(1., B.x / rm, c);
  vec3 a = shapeAt(u_form.x, u_middles.xy + z * ka, 9.), b = shapeAt(u_form.y, u_middles.zw + z * kb, 9.);
  float blur = .16 * (1. - (1. - w) * (1. - w) * (1. - w));
  if (blur > .001 && u_form.x == BOAT) a.x = softly(u_form.x, u_middles.xy + z * ka, blur);
  if (blur > .001 && u_form.y == BOAT) b.x = softly(u_form.y, u_middles.zw + z * kb, blur);
  a.x /= max(ka, .6);
  b.x /= max(kb, .6);
  vec3 body = mix(a, b, m);
  float slope = mix(A.y, B.y, m) * (1. - .42 * w) / rm;
  body.x = mix(body.x, (r - rm) / sqrt(1. + slope * slope * c), w);
  body.y = mix(body.y, max(1. - r * r / (rm * rm), 0.), w);
  body.z = a.z * (1. - smoothstep(0., .42, m)) + b.z * smoothstep(.58, 1., m);
  return body;
}

// ── Light ────────────────────────────────────────────────────────────────
vec3 ramp(float h) { return mix(mix(u_edge, u_mid, smoothstep(0., .52, h)), u_core, smoothstep(.42, .98, h)); }
void over(inout vec4 a, vec3 c, float k) { a = vec4(c * k, k) + a * (1. - k); }
/** Light laid on a dark page, or the same light as a tint on paper. */
void add(inout vec4 a, vec3 c, float k) {
  k = clamp(k, 0., 1.);
  vec3 g = mix(c, pow(c, vec3(1.4)), u_paper);
  a = vec4(g * k, k * u_paper) + a * (1. - k * u_paper);
}
float star(vec2 p, float s) {
  vec2 b = abs(p) + 1e-4;
  return pow(b.x, .6) + pow(b.y, .6) - pow(max(s, 0.), .6);
}

// ── Eyes ─────────────────────────────────────────────────────────────────
float heart(vec2 p) {
  p.x = abs(p.x);
  p.y += .5;
  if (p.y + p.x > 1.) return length(p - vec2(.25, .75)) - .35355;
  vec2 a = p - vec2(0., 1.), b = p - .5 * max(p.x + p.y, 0.);
  return sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y);
}
float line(vec2 p, vec2 a, vec2 b) {
  vec2 q = p - a, r = b - a;
  return length(q - r * clamp(dot(q, r) / dot(r, r), 0., 1.));
}
float cut(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25; }

/** Open it is an oval that lids close over; shut it is one drawn line; and for a moment it can hold a sign. */
float eyeAt(vec2 p, vec4 e, float side) {
  float w = u_eye.x, x = clamp(p.x / w, -1.2, 1.2), h = max(e.x, .03);
  float shut = 1. - smoothstep(.02, .1, e.x);
  float y = p.y - e.y * (1. - x * x) + e.y * .5;
  vec2 r = vec2(w, h), a = vec2(p.x, y) / r;
  float k = length(a);
  float d = k < .05 ? -min(w, h) : (k - 1.) / max(length(a / r) / k, .001);
  if (e.z + abs(e.w) > .001) d = cut(d, y - (e.x * (1. - 2. * e.z) + e.w * x * e.x - .18 * e.x * x * x), min(.05, h * .35));
  if (u_eye.z > .001) d = cut(d, -(y + e.x * (1. - 2. * u_eye.z) - 1.05 * e.x * u_eye.z * (1. - x * x)), min(clamp(u_eye.z * .7, .03, .10), h * .5));
  if (shut > 0.) {
    float slope = -2. * e.y * x / w;
    d = mix(d, length(vec2(max(abs(p.x) - w * 1.02, 0.), y / sqrt(1. + slope * slope))) - LINE, shut);
  }
  if (u_sign.y > .001) {
    float s = u_sign.x, R = clamp(w, .15, .175), held;
    if (s < 1.5) {
      float beat = R * 2.5 * (1. + .07 * sin(u_t * 7.));
      held = heart(p / beat) * beat;
    } else if (s < 2.5) {
      vec2 q = vec2(-p.x * side, p.y);
      held = min(line(q, vec2(-R * .8, R * .72), vec2(R * .72, 0.)), line(q, vec2(-R * .8, -R * .72), vec2(R * .72, 0.))) - LINE;
    } else if (s < 3.5) {
      float q = length(p), step_ = R * .52, winds = (atan(p.y, p.x + 1e-5) + u_t * 5. * side) / (2. * PI);
      held = max(abs(mod(q - winds * step_ + step_ * .5, step_) - step_ * .5) - LINE * .62, q - R * 1.35);
    } else {
      held = line(p, vec2(-R, 0.), vec2(R, 0.)) - LINE;
    }
    d = mix(d, held, u_sign.y);
  }
  return d;
}

/** Thin rings of light that travel round it. d is how far from its edge. */
float ringsAt(float d, float angle) {
  float lines = 0.;
  for (int i = 0; i < 5; i++) {
    float n = float(i);
    float w = .17 + n * .17 + n * n * .022 + .022 * sin(u_t * .7 - n * .8) + u_light.z * (.1 + n * .09) + .012 * sin(angle * 12.566 + n * 2. + u_t * .4);
    if (abs(d - w) < .03) lines += ink(abs(d - w), .012) * (.42 + .58 * comet(angle + n * .42 - u_t * .07)) * (.40 - n * .062) * exp(-u_light.z * .6);
  }
  return lines;
}

/** The halo's own light: one ring of three strands, two rings, stars, or leaves of laurel. */
vec2 haloAt(vec2 p) {
  float w = u_halo.w, e = length(p * vec2(1., 3.6)), angle = atan(p.x, p.y * 3.6 + 1e-5) / (2. * PI);
  float flat_ = max(length(vec2(p.x, p.y * 12.96)) / max(e, .001), .4), away = abs(e - w) / flat_, lines = 0.;
  if (u_haloKind < .5) {
    if (away < .12) for (int i = 0; i < 3; i++) {
      float n = float(i), r = w * (1. - n * .085) + .008 * sin(u_t * 1.1 + n * 2.);
      lines += ink(abs(e - r) / flat_, .026 - n * .007) * (.72 - n * .16 + .5 * comet(angle - u_t * .16 + n * .33));
    }
  } else if (u_haloKind < 1.5) {
    for (int i = 0; i < 2; i++) {
      float n = float(i), r = w * (1.06 - n * .36) + .008 * sin(u_t * 1.1 + n * 2.);
      lines += ink(abs(e - r) / flat_, .026) * (.74 + .5 * comet((angle - u_t * .16) * (1. - 2. * n) + n * .5));
    }
  } else {
    float isLaurel = step(2.5, u_haloKind), many = mix(7., 15., isLaurel), slow = u_t * mix(.03, .012, isLaurel);
    lines = ink(away, .012) * mix(.42, .6, isLaurel);
    float a = (floor((angle - slow) * many) + .5) / many + slow;
    vec2 z = p - w * vec2(sin(a * 2. * PI), cos(a * 2. * PI) / 3.6);
    float near = .5 - .5 * cos(a * 2. * PI);
    if (isLaurel < .5) {
      lines += clamp(.5 - star(z, .10 + .035 * near) * .13 * u_dots, 0., 1.) * (.75 + .25 * sin(u_t * 2. + a * 40.));
    } else {
      vec2 along = normalize(vec2(cos(a * 2. * PI), -sin(a * 2. * PI) / 3.6));
      vec2 leaf = turned(vec2(dot(z, along), dot(z, vec2(-along.y, along.x))), .5 * sign(fract(a * many * .5) - .5));
      lines += fil((length(leaf / vec2(.085, .032)) - 1.) * .032) * .95;
    }
  }
  return vec2(min(lines, 1.), exp(-away * 11.));
}

vec4 main(vec2 xy) {
  vec2 p = vec2(xy.x - u_c.x, u_c.y - xy.y) / u_unit;
  float px = 1. / u_dots;
  vec4 col = vec4(0.);
  vec2 v = p - u_pose.xy, foot = vec2(0., -u_skin.z);
  // It stands on its foot, so it squashes and leans from there.
  vec2 q = turned(v - foot, u_pose.z) / u_scale - vec2(0., 1.);
  float thin = min(u_scale.x, u_scale.y);
  vec3 body = bodyAt(q);
  float d = body.x * thin;
  float angle = atan(v.x, v.y + 1e-5) / (2. * PI);

  // ── The light around it ──
  if (d > -.05) {
    // Close to it, light keeps its shape. Farther out every shape becomes a circle again.
    float circle = length(v - vec2(0., .04)) - 1.12 * thin, soft = d * .70, h = max(.55 - abs(circle - soft), 0.) / .55;
    float out_ = d > 0. ? mix(d, max(circle, soft) + h * h * .1375, smoothstep(.10, 1., d)) : 0.;
    float glow = (exp(-out_ * 3.2) * .34 + exp(-out_ * 1.5) * .15 + exp(-max(d, 0.) * 11.) * .30) * u_light.x * (.97 + .03 * sin(u_t * .9));
    float inside = 1. - smoothstep(1.9, ${COMPANION_REACH.toFixed(2)}, length(p));
    add(col, u_glow, glow * inside);
    if (d > 0. && u_light.y > .01) add(col, mix(u_glow, u_core, .35), ringsAt(out_, angle) * u_light.y * inside);
  }

  // What is added to a shape draws in before the next one's comes out.
  float leaves = 1. - ease(u_form.z * 2.), comes = ease(u_form.z * 2. - 1.);
  float isSun = (u_form.x == 5. ? leaves : 0.) + (u_form.y == 5. ? comes : 0.);
  if (isSun > .01) {
    float step_ = PI / 7., a = atan(q.x, q.y + 1e-5) + u_t * .12, id = floor(a / step_ + .5), m = a - id * step_, r = length(q);
    float long_ = (mod(id, 2.) < .5 ? .3 : .18) * isSun * (1. + .1 * sin(u_t * 2. + mod(id, 14.)));
    vec2 z = vec2(sin(m), cos(m)) * r;
    float from = .86 + .16 * isSun;
    z.y -= clamp(z.y, from, from + long_);
    float ray = (length(z) - .045) * thin;
    over(col, u_mid, fil(ray) * min(1., isSun * 5.));
    add(col, u_glow, exp(-max(ray, 0.) * 9.) * .25 * isSun * step(0., ray));
  }
  float isSprout = (u_form.x == 6. ? leaves : 0.) + (u_form.y == 6. ? comes : 0.);
  if (isSprout > .01 && q.y > .3) {
    vec2 z = q - vec2(0., .6);
    z.x -= .07 * sin(u_t * 1.6) * z.y;
    float stem = length(vec2(z.x + .05 * sin(z.y * 4.), z.y - clamp(z.y, 0., .36 * isSprout))) - .035;
    over(col, mix(u_edge, u_mid, .4), fil(stem));
    for (int s = 0; s < 2; s++) {
      float side = s == 0 ? -1. : 1.;
      vec2 l = z - vec2(0., .34 * isSprout);
      l.x *= side;
      l = turned(l, .5 + .08 * sin(u_t * 2. + side)) / (isSprout * (s == 0 ? .86 : 1.));
      float x = l.x / .62, vein = l.y - .05 * sin(PI * x);
      float leaf = x < 0. || x > 1. ? 1. : (abs(vein) - .4 * sqrt(x * (1. - x))) * .8;
      over(col, mix(mix(u_edge, u_mid, .7), u_core, smoothstep(0., 1., x) * .7), fil(leaf) * min(1., isSprout * 5.));
      add(col, u_core, ink(abs(vein), .012) * step(leaf, 0.) * .6 * isSprout);
    }
  }

  // ── The far side of the halo ──
  // Its halo and its sparks go out before the edge of the canvas would cut them.
  float room = 1. - smoothstep(2.25, 2.55, max(abs(p.x), abs(p.y)));
  vec2 at = turned(v - vec2(0., u_halo.y), u_halo.z), halo = vec2(0.);
  float front = 1. - smoothstep(-.02, .02, at.y);
  if (u_halo.x > .01 && abs(at.y) < .75) {
    halo = haloAt(at) * u_halo.x * room;
    add(col, u_glow, halo.y * .34);
    over(col, mix(mix(u_mid, u_core, .45), u_mid * .82, u_paper * .8), halo.x * (1. - front * step(d, 0.)));
  }

  // ── The body: light held in a thin skin ──
  float solid = fil(d);
  if (solid > 0.) {
    float h = sqrt(max(body.y, 0.));
    vec2 heartOf = u_face.xy + vec2(u_look.x * .35, -.10 + u_look.y * .25);
    float flow = sin(q.x * 3.1 + u_t * .5 + 1.7 * sin(q.y * 2.3 - u_t * .37)) * sin(q.y * 2.7 - u_t * .43 + 1.3 * sin(q.x * 2.1 + u_t * .31));
    vec3 c = ramp(h * .92 + blob(q - heartOf, .85) * .26 + flow * .04 + u_light.z * .1);
    c = mix(c, mix(u_edge, u_mid, .5), smoothstep(.1, 1.2, -q.y) * .24 * (1. - h * .4));
    // Its own fingerprint: strands that follow whatever shape it has, deepest at the edge.
    float ph = -d / .074 - .10 * sin(angle * 18.85 + u_t * .4), id = floor(ph);
    float strand = ink(abs(fract(ph) - .5) * .074, .011) * (.35 + .65 * comet(angle * sign(.5 - mod(id, 2.)) - u_t * .06 + id * .37));
    c = mix(c, u_core, strand * exp(d * 4.2) * .62);
    // The faintest color of a soap film, where the skin turns away.
    float rim = exp(d * 7.);
    c += .5 * cos(6.283 * (vec3(0., .33, .67) + angle + rim * .55 - u_t * .03)) * rim * (1. - u_paper * .4) * vec3(.045, .006, .045);
    c = mix(c, mix(u_mid, u_core, .5), smoothstep(-.03, 0., d) * .55);
    c = mix(c, mix(u_edge, u_mid, .15), body.z * .62);
    over(col, c, solid);

    // ── The face, on the curve of it ──
    float shows = solid * u_skin.y, w = u_eye.x;
    vec2 f = (q - u_face.xy) / u_face.z;
    float lon0 = asin(clamp(GAP * .5 * u_face.w, 0., .9));
    vec3 deep = mix(u_edge * vec3(.17, .115, .075), vec3(.14, .075, .03), .5);
    if (shows > 0. && abs(f.y) < 1.1) for (int s = 0; s < 2; s++) {
      float side = s == 0 ? -1. : 1., lon = side * lon0 + u_look.x, lat = u_look.y, facing = cos(lon) * cos(lat);
      if (facing < .04) continue;
      vec2 z = (f - vec2(sin(lon) * cos(lat), sin(lat))) / vec2(max(cos(lon) / cos(lon0), .12), cos(lat));
      if (dot(z, z) > .6) continue;
      vec4 e = s == 0 ? u_left : u_right;
      e.w *= -side;
      float seen = smoothstep(.04, .3, facing) * shows, eye = eyeAt(z, e, side) * u_face.z;
      over(col, vec3(.96, .50, .30), blob((z - vec2(side * .13, -.12 - max(w * 1.15, .14))) * vec2(1., 1.5), .17) * .55 * u_skin.x * seen);
      if (eye > .3) continue;
      float open = smoothstep(.03, .12, e.x) * (1. - u_sign.y);
      over(col, mix(u_edge, vec3(.75, .42, .14), .4), exp(-max(eye, 0.) * 16.) * .20 * seen * open);
      float k = (1. - smoothstep(-px, px, eye)) * seen;
      if (k > 0.) {
        // Dark, with the last of the day low in it, and two lights.
        vec3 shut = u_sign.x < 1.5 ? mix(deep, vec3(.78, .27, .20), u_sign.y) : deep;
        float lids = e.z - u_eye.z * .6;
        vec2 r = vec2(w, max(e.x, .03) * (1. - .45 * (e.z + u_eye.z))), y = vec2(z.x, z.y + lids * e.x * .75);
        vec3 in_ = mix(deep, mix(u_edge, u_mid, .35) * .86, (1. - smoothstep(-1.05, .1, y.y / r.y)) * .62 * u_eye.y);
        vec2 glint = y - vec2(-r.x * .28 - u_gaze.x * r.x * .12, r.y * .40);
        in_ = mix(in_, WHITE, fil((length(glint * vec2(1., .80)) - min(r.x * .36, r.y * .30)) * u_face.z));
        in_ = mix(in_, vec3(1., .95, .84), clamp(fil((length(y - vec2(r.x * .36, -r.y * .36)) - min(r.x * .15, r.y * .12)) * u_face.z) * .8 * u_eye.y, 0., 1.));
        if (u_eye.w > .01) {
          // Tears gather along the lower lid.
          float brim = z.y + e.x * (1. - .75 * u_eye.w * (1. - z.x * z.x / (w * w) * .5));
          in_ = mix(in_, mix(u_core, vec3(.80, .90, 1.), .45), fil(brim) * .55 * min(1., u_eye.w * 2.));
          in_ = mix(in_, vec3(1.), ink(abs(brim), .012) * .9);
        }
        over(col, mix(shut, in_, open), k);
      }
      if (u_eye.w > .3) {
        float T = fract(u_t * .42 + (s == 0 ? 0. : .47)), r = .042 * smoothstep(0., .18, T) * (1. - smoothstep(.8, 1., T)), much = (u_eye.w - .3) * 1.43 * seen;
        vec2 t = z - vec2(side * w * .55, -e.x - .05 - T * T * .62);
        t.y *= t.y > 0. ? .62 : 1.;
        float tear = length(t) - r;
        over(col, u_edge, exp(-max(tear, 0.) * 40.) * .35 * much * step(.01, r));
        over(col, mix(vec3(.66, .80, .95), vec3(.93, .97, 1.), smoothstep(-.04, .02, t.y)), fil(tear) * much);
        over(col, vec3(1.), fil(length(t - vec2(-r * .3, r * .2)) - r * .28) * much);
      }
    }
  }

  // ── Its hands: two small lights of its own ──
  for (int s = 0; s < 2; s++) {
    vec3 hand = s == 0 ? u_handL : u_handR;
    if (hand.z < .02) continue;
    vec2 z = p - hand.xy;
    float dh = length(z) - hand.z;
    if (dh > .5) continue;
    // While it comes apart into three, the other two come out from behind it. Hands that were in front go there softly.
    float before = 1. - solid * smoothstep(0., .35, 1. - u_skin.z);
    add(col, u_glow, exp(-max(dh, 0.) * 9.) * .35 * step(0., dh) * step(0., d));
    over(col, mix(u_edge, u_mid, .25), exp(-max(dh, 0.) * 13.) * .42 * step(d, 0.) * before);
    vec3 c = ramp(sqrt(max(1. - dot(z, z) / (hand.z * hand.z), 0.)) * .72 + .22 * blob(z, hand.z));
    over(col, mix(c, u_core, exp(-abs(dh + .01) * 60.) * .5), fil(dh) * before);
  }
  if (halo.x > 0.) over(col, mix(u_mid, u_core, .5), halo.x * front * step(d, 0.));

  // ── Sparks that leave it when it is glad ──
  if (u_burst.x >= 0. && d > -.1) {
    float A = u_burst.x, B = 1. - A, far = 1. - B * B * B;
    for (int i = 0; i < 12; i++) {
      float n = float(i), r = hash(n + u_burst.y), a = (n + r * .7) / 12. * 2. * PI;
      vec2 z = v - vec2(cos(a), sin(a) * .94) * (1.05 + far * (.55 + r * .75) * u_burst.z) + vec2(0., A * A * .22);
      if (dot(z, z) > .06) continue;
      float s = (.035 + r * .05) * sin(PI * min(1., A * 1.1 + .1)), k = (1. - smoothstep(-.06, .02, star(z, s * 2.))) * B * B * room;
      vec3 spark = mix(u_mid, u_core, r);
      if (u_paper > .5) over(col, spark * .8, k); else col.rgb += spark * k;
      add(col, u_glow, blob(z, max(s, .001) * 2.2) * .4 * B * room);
    }
  }

  col.rgb += (hash(dot(xy * u_dots / u_unit, vec2(.9898, 7.233))) - .5) / 255. * step(.001, col.a + col.r);
  col.rgb = clamp(col.rgb, 0., 1.);
  // Light on a dark page covers as much as it shines, so every phone lays it down alike.
  return vec4(col.rgb, clamp(max(col.a, max(col.r, max(col.g, col.b))), 0., 1.));
}`;

const channels = (color: string) => Array.from(Skia.Color(color)).slice(0, 3);
const PALETTES = COMPANION_TONE_NAMES.map((name) => {
  const { edge, mid, core, glow } = COMPANION_TONES[name];
  return [channels(edge), channels(mid), channels(core), channels(glow)];
});
const MIDDLES = COMPANION_FORMS.map((form) => COMPANION_FORM_SHAPES[form].middle);

export type CompanionCanvas = { x: number; y: number; unit: number; dots: number; isPaper: boolean; tone: number; halo: number };

function lightOf(part: number, tone: number, tint: number, by: number): number[] {
  'worklet';
  const own = PALETTES[tone][part];
  if (by < 0.002) return own;
  const to = PALETTES[tint][part];
  return [own[0] + (to[0] - own[0]) * by, own[1] + (to[1] - own[1]) * by, own[2] + (to[2] - own[2]) * by];
}

/** What the shader is told each time it draws. */
export function companionUniforms(life: CompanionLife, canvas: CompanionCanvas) {
  'worklet';
  const { tone, halo } = canvas;
  const from = MIDDLES[life.from];
  const to = MIDDLES[life.form];
  const isChanging = life.change < 1;
  // Hands go where it goes. Pearls each float by themselves.
  const handsY = life.y * (1 - Math.min(1, life.split * 2.5));
  return {
    u_c: [canvas.x, canvas.y],
    u_unit: canvas.unit,
    u_dots: canvas.dots,
    u_t: life.time,
    u_paper: canvas.isPaper ? 1 : 0,
    u_form: [life.from, life.form, isChanging ? Math.max(0, life.change) : 1],
    u_middles: [from[0], from[1], to[0], to[1]],
    u_pose: [life.x, life.y, life.turn, life.sway],
    u_scale: [life.scaleX, life.scaleY],
    u_face: [life.face[0], life.face[1] - 0.05, life.face[2], life.face[3]],
    u_look: [life.yaw, life.pitch],
    u_left: life.drawnLeft.slice(),
    u_right: life.drawnRight.slice(),
    u_eye: [0.155 * life.eyeWidth, life.glint, life.lowerLid, life.tears],
    u_sign: [life.sign, life.signed],
    u_gaze: [life.gazeX, life.gazeY],
    u_skin: [life.blush, Math.max(0, 1 - life.split * 2.6), life.size],
    u_handL: [life.handLeft[0] + life.x, life.handLeft[1] + handsY, life.handLeft[2]],
    u_handR: [life.handRight[0] + life.x, life.handRight[1] + handsY, life.handRight[2]],
    u_halo: [life.halo, life.haloY, life.haloTurn, life.haloWidth],
    u_haloKind: halo,
    u_light: [life.glow, life.rings, life.flare],
    u_burst: [life.burst, life.burstSeed, life.burstSize],
    u_edge: lightOf(0, tone, life.tint, life.tintBy),
    u_mid: lightOf(1, tone, life.tint, life.tintBy),
    u_core: lightOf(2, tone, life.tint, life.tintBy),
    u_glow: lightOf(3, tone, life.tint, life.tintBy),
  };
}
