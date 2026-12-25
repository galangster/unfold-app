import { FIELD_KIT, lineEffect } from './light-lines';

/** When the light lands, as a share of `LightMove.guide`. The hand and the ear are told then too. */
export const TOUR_LANDS = 0.62;

/**
 * The tour of Today. The page steps back except around one thing. One light
 * carries the reader's eye from there to the next, trailing the same strands
 * the lamp's roads are made of, and where it lands it runs round the thing
 * until its two ends meet. At the end it goes out over the whole page.
 */
export const TOUR_SOURCE = `${FIELD_KIT}
uniform float4 u_from;    // the last place: middle, half its width and height
uniform float4 u_to;      // the next one
uniform float2 u_round;   // how round their corners are
uniform float2 u_ring;    // how much of a ring each has
uniform float2 u_star;    // 1 where the light comes to rest on a star
uniform float4 u_way;     // where the light sets out and where it lands
uniform float4 u_words;   // where the words stand: the page is gone behind them
uniform float u_go;       // from one to the other
uniform float u_kiss;     // the ring of light where it landed, going out: 1 is gone
uniform float u_show;     // the finger that shows the way up from the lamp: 0 is none
uniform float u_in;       // the tour itself, coming and going
uniform float u_dawn;     // the light going out over the page at the end

float away_from(float2 p, float4 box, float round_) {
  float2 q = abs(p - box.xy) - box.zw + round_;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - round_;
}
// The light's way: a little to the side of straight, as a hand would draw it.
float2 way(float s) {
  float2 d = u_way.zw - u_way.xy;
  return u_way.xy + d * s + float2(-d.y, d.x) * 0.16 * sin(3.14159 * s);
}
// How far round from where the light came in: 0 there, 1 on the far side.
float round_from(float2 from, float2 land) {
  // Its middle lies in no direction.
  if (dot(land, land) < 0.25) { return 0.0; }
  float turn = abs(atan(from.y, from.x) - atan(land.y, land.x));
  return min(turn, 6.28318 - turn) / 3.14159;
}
// Four strands round a place, drawn as far as \`told\`.
float strands(float d, float2 from, float2 land, float told) {
  if (d < 2.0 || d > 25.0) { return 0.0; }
  float turn = atan(from.x, -from.y) / 6.28318;
  float at = round_from(from, land);
  float end = told * 1.24;
  float drawn = 1.0 - smoothstep(end - 0.24, end, at);
  // Its two ends are the light itself, and brightest.
  float lead = (at - end + 0.10) * 9.0;
  float head = exp(-lead * lead) * (1.0 - smoothstep(0.7, 1.0, told));
  float line = 0.0;
  for (int j = 0; j < 4; j++) {
    float m = float(j);
    float sway = 0.9 * sin(turn * 12.56636 + m * 1.9 + u_t * 0.35);
    line += ink(abs(d - 7.0 - m * 3.6 - sway), 0.9) * (0.62 - m * 0.13) * ((0.5 + 0.5 * comet(turn + m * 0.27 - u_t * 0.05, 2.0)) * drawn + head);
  }
  return line;
}
// A thin ring of light going out from where something was lit.
float going_out(float r, float gone, float reach) {
  float left = (1.0 - gone) * (1.0 - gone);
  return (ink(abs(r - 8.0 - reach * gone), 1.0) * 0.5 + ink(abs(r - 8.0 - reach * gone * 0.72), 0.8) * 0.3) * left * smoothstep(0.0, 0.08, gone);
}

half4 main(float2 p) {
  float shut = smoothstep(0.0, 0.30, u_go);
  float opens = smoothstep(0.50, 0.96, u_go);
  float told = smoothstep(0.58, 1.0, u_go);
  float d0 = away_from(p, u_from, u_round.x);
  float d1 = away_from(p, u_to, u_round.y);
  // It opens from its middle out, and closes the same way.
  float clear = max((1.0 - smoothstep(-6.0, 30.0, d0 + 44.0 * shut)) * (1.0 - shut) * u_ring.x,
                    (1.0 - smoothstep(-6.0, 30.0, d1 + 44.0 * (1.0 - opens))) * opens * u_ring.y);
  float behind = (1.0 - smoothstep(16.0, 80.0, away_from(p, u_words, 28.0))) * smoothstep(0.25, 0.55, u_go);
  float veil = u_in * mix(0.945, 1.0, behind) * (1.0 - clear);

  float2 land = u_way.zw;
  float line = 0.0;
  if (u_ring.x > 0.0 && shut < 1.0) { line += strands(d0, p - u_from.xy, u_way.xy - u_from.xy, 1.0) * u_ring.x * (1.0 - shut); }
  if (u_ring.y > 0.0 && told > 0.0) { line += strands(d1, p - u_to.xy, land - u_to.xy, told) * u_ring.y; }
  // What it stands around is warm at its edge.
  // The middle of a light is paler than what it gives.
  float hot = 0.0;
  float glow = (exp(-abs(d1) / 26.0) * opens * u_ring.y + exp(-abs(d0) / 26.0) * (1.0 - shut) * u_ring.x) * 0.11;

  float2 e = p - land;
  float r = length(e);
  // The star the light rests on breathes while it is spoken of.
  float star = u_star.y * smoothstep(0.54, 0.72, u_go);
  glow += (exp(-r * r / 420.0) * 0.5 + exp(-r * r / 5200.0) * 0.10) * star * (0.88 + 0.12 * sin(u_t * 1.6));
  line += exp(-r * r / 9.0) * star * 1.2;
  hot += exp(-r * r / 5.0) * star;
  float2 e0 = p - u_way.xy;
  float r0 = length(e0);
  float old = u_star.x * (1.0 - shut);
  glow += exp(-r0 * r0 / 420.0) * 0.5 * old;
  line += exp(-r0 * r0 / 9.0) * old * 1.2;

  if (u_kiss < 1.0) {
    line += going_out(r, u_kiss, 84.0);
    glow += exp(-r * r / (900.0 + 5200.0 * u_kiss)) * (1.0 - u_kiss) * (1.0 - u_kiss) * 0.20;
  }

  float moving = smoothstep(0.02, 0.12, u_go) * (1.0 - smoothstep(0.62, 0.86, u_go));
  if (moving > 0.0) {
    float s = smoothstep(0.03, 0.62, u_go);
    float last = smoothstep(0.16, 0.82, u_go);
    float2 b = p - way(s);
    float bb = dot(b, b);
    float arriving = 1.0 - smoothstep(0.58, 0.72, u_go);
    float core = smoothstep(0.02, 0.12, u_go) * arriving;
    line += exp(-bb / 14.0) * core * 1.2;
    hot += exp(-bb / 8.0) * core;
    // It gives its light over to what it lands on.
    float gives = moving * (1.0 - 0.55 * smoothstep(0.54, 0.66, u_go));
    glow += (exp(-bb / 460.0) * 0.46 + exp(-bb / 9000.0) * 0.17) * gives;
    float2 low = min(u_way.xy, u_way.zw) - 150.0;
    float2 high = max(u_way.xy, u_way.zw) + 150.0;
    if (p.x > low.x && p.y > low.y && p.x < high.x && p.y < high.y) {
      // The nearest point of the trail, and which side of it this is.
      float best = 100000.0;
      float side = 0.0;
      float at = 0.0;
      float2 a = way(last);
      for (int j = 1; j < 19; j++) {
        float2 c = way(mix(last, s, float(j) / 18.0));
        float2 ac = c - a;
        float2 q = p - a;
        float h = clamp(dot(q, ac) / max(dot(ac, ac), 0.0001), 0.0, 1.0);
        float2 off = q - ac * h;
        float far = length(off);
        if (far < best) {
          best = far;
          side = ac.x * q.y - ac.y * q.x < 0.0 ? -far : far;
          at = (float(j) - 1.0 + h) / 18.0;
        }
        a = c;
      }
      float fade = at * at * moving;
      for (int j = 0; j < 4; j++) {
        float m = float(j);
        float lies = 7.5 * sin(at * (5.0 + m * 0.7) + m * 1.7 - u_t * 0.8) * (1.0 - at * at);
        line += ink(abs(side - lies), 1.0) * fade * (0.72 - m * 0.14);
      }
      glow += exp(-best * best / 420.0) * fade * (1.0 - at * 0.6) * 0.26;
    }
  }

  if (u_show > 0.0) {
    float lands = min(1.0, u_show / 0.16);
    float up = smoothstep(0.18, 0.96, u_show) * 160.0;
    float there = lands * (1.0 - smoothstep(0.74, 1.0, u_show));
    float rf = length(p - land + float2(0.0, up));
    float size = 22.0 * (1.35 - 0.35 * lands);
    line += ink(abs(rf - size), 1.4) * there * 0.8;
    glow += (1.0 - smoothstep(size - 1.0, size, rf)) * there * 0.2 + exp(-rf * rf / 1800.0) * there * 0.16;
    // What the finger leaves behind it is a road.
    float along = -e.y / max(up, 1.0);
    if (along > 0.0 && -e.y < up - size) {
      for (int j = 0; j < 3; j++) {
        float m = float(j);
        line += ink(abs(e.x - 3.4 * sin(along * 5.0 + m * 2.1) * (1.0 - along)), 0.9) * there * along * (0.6 - m * 0.14);
      }
    }
  }

  if (u_dawn > 0.0) {
    float reach = length(max(land, u_size - land)) + 190.0;
    float front = u_dawn * reach;
    veil *= smoothstep(front - 180.0, front, r);
    float left = (1.0 - u_dawn);
    float crest = (r - front + 90.0) / 80.0;
    glow = glow * left + exp(-crest * crest) * 0.34 * left;
    line *= left;
    float turn = r > 0.5 ? atan(e.x, -e.y) : 0.0;
    for (int j = 0; j < 4; j++) {
      float m = float(j);
      line += ink(abs(r - front + 60.0 + m * 16.0 - 3.0 * sin(turn * 3.0 + m * 1.7)), 1.0) * (0.6 - m * 0.13) * left * smoothstep(0.02, 0.2, u_dawn);
    }
  }
  glow = clamp(glow * u_in * (1.0 + u_paper * 0.4), 0.0, 1.0);
  line = clamp(line * u_in, 0.0, 1.0);
  float3 col = u_page * veil;
  col = col * (1.0 - glow) + u_light * glow;
  col = col * (1.0 - line) + u_line * line;
  // On paper the line is the darkest there is, and stays as it is.
  col = mix(col, float3(1.0, 0.965, 0.89), clamp(hot, 0.0, 1.0) * 0.8 * u_in * (1.0 - u_paper) * (1.0 - u_dawn));
  float a = 1.0 - (1.0 - veil) * (1.0 - glow) * (1.0 - line);
  return half4(half3(clamp(col + grain(p) * a, 0.0, a)), a);
}
`;

export const tourEffect = () => lineEffect('tour', TOUR_SOURCE);
