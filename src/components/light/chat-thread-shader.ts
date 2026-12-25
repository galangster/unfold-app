import { PIECE_LIGHTS, THREAD_X } from '@/lib/chat-thread';
import { FIELD_KIT, lineEffect } from './light-lines';

/** One piece of the thread through the chats. y runs down the whole thread, not the piece. */
const SOURCE = `${FIELD_KIT}
uniform float u_top;      // where this piece begins
uniform float u_sun;      // the light that starts a new chat, or far above
uniform float u_from;     // the first light, where the thread begins
uniform float u_last;     // the oldest chat
uniform float u_here;     // the chat that is open, or far above
uniform float u_light_y[${PIECE_LIGHTS}];  // the lights of this piece and the next one each way, a new chat's too, or far above
uniform float u_told;     // how far the light has come: 0 to 1
uniform float u_there;    // 0 while the rows are on their way to new places
uniform float2 u_press;   // a chat under a finger, and how much

half4 main(float2 at) {
  float2 p = float2(at.x, at.y + u_top);
  float glow = 0.0;
  float line = 0.0;
  // The light comes from the top. Far chats count for less and less, so it has reached them all in the end.
  float told = smoothstep(0.0, 0.5, u_told * 1.5 - (1.0 - exp(-max(p.y - u_from, 0.0) / 460.0)));
  // Older is fainter, but never out.
  float age = mix(0.34, 1.0, exp(-max(p.y - u_from, 0.0) / 620.0));

  // The lights this height lies between.
  float above = -10000.0;
  float below = 10000000.0;
  for (int j = 0; j < ${PIECE_LIGHTS}; j++) {
    float y = u_light_y[j];
    if (y <= p.y) { above = max(above, y); }
    if (y > p.y) { below = min(below, y); }
  }
  float near = p.y - above < below - p.y ? p.y - above : p.y - below;
  float to_sun = p.y - u_sun;
  float x = p.x - ${THREAD_X.toFixed(1)};

  // Strands that part between two lights and meet in them. Under the oldest they spread and end.
  float shown = smoothstep(u_from - 1.0, u_from + 1.0, p.y) * (1.0 - smoothstep(u_last + 2.0, u_last + 32.0, p.y)) * told;
  if (abs(x) < 14.0 && shown > 0.0) {
    float gap = max(below - above, 1.0);
    float s = clamp((p.y - above) / gap, 0.0, 1.0);
    float past = max(p.y - u_last, 0.0);
    float open = p.y > u_last ? past * past * 0.003 : sin(3.14159 * s);
    float lean = p.y > u_last ? past * 0.006 : cos(3.14159 * s) * 3.14159 / gap;
    for (int j = 0; j < 5; j++) {
      float m = (float(j) - 2.0) * 2.3;
      line += ink(abs(x - m * open) / sqrt(1.0 + m * m * lean * lean), 0.85) * (0.42 - abs(m) * 0.045) * age * shown;
    }
  }
  glow += exp(-x * x / 130.0) * 0.07 * age * shown;

  // The chat this height belongs to.
  float r = length(float2(x, near));
  float now = 1.0 - step(0.5, abs(p.y - near - u_here));
  float held = u_press.y * (1.0 - step(0.5, abs(p.y - near - u_press.x))) * step(0.5, abs(p.y - near - u_sun));
  float size = 8.0 + held * 1.5;
  float ringed = max(now, held);
  float clear = ink(r, (size + 0.5) * 2.0) * ringed * told;
  line *= 1.0 - clear;
  glow *= 1.0 - clear;
  // The new chat's light has its own shape, below.
  float chat = step(0.5, abs(p.y - near - u_sun));
  line += exp(-r * r / mix(5.0, 11.0, ringed)) * mix(age, 1.0, ringed) * 1.2 * told * chat;
  line += ink(abs(r - size), 1.0) * ringed * 0.8 * told;
  glow += exp(-r * r / mix(120.0, 420.0, ringed)) * mix(0.34 * age, 0.5, ringed) * told * chat;

  // A new chat is a small sun over all of them.
  float s = length(float2(x, to_sun));
  float risen = smoothstep(0.0, 0.5, u_told);
  float dawn = 1.0 + 0.5 * u_press.y * (1.0 - step(0.5, abs(u_sun - u_press.x)));
  float inside = ink(s, 23.0) * risen;
  line *= 1.0 - inside;
  glow += exp(-s * s / 420.0) * 0.5 * risen * dawn;
  line += (exp(-s * s / 16.0) + ink(abs(s - 11.5), 1.0) * 0.75 + ink(abs(s - 17.5), 0.8) * 0.32 * dawn) * risen;

  // The page has no edge here, so the light ends softly.
  float ends_ = smoothstep(0.0, 14.0, at.x) * (1.0 - smoothstep(u_size.x - 40.0, u_size.x, at.x)) * smoothstep(0.0, 16.0, p.y) * u_there;
  return lay(p, glow * ends_, line * ends_);
}
`;

export const chatThreadEffect = () => lineEffect('chat-thread', SOURCE);
