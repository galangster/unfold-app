import type { VerseSight } from '@/components/light/VerseLights';

const FIELD: VerseSight = { spacing: 1.13, tilt: 0, turn: 0.5, y: 0.345, one: 0, out: 1, field: 1, thread: 0, day: 0, held: 0 };
const sight = (own: Partial<VerseSight>): VerseSight => ({ ...FIELD, ...own });

/** How far down the page the last light stands. */
export const LAST_LIGHT_Y = 0.8;

/** Before anything: the light is not there yet. */
export const DARK_SIGHT = sight({ spacing: 0.02, turn: -0.7, y: 0.335, one: 0, out: 0, field: 0 });
/** The first screen: all of it still in one light. */
export const WELCOME_SIGHT = sight({ spacing: 0.02, turn: -0.7, y: 0.335, one: 1, out: 0, field: 1 });

/**
 * How each page of the first run sees the field. Every question turns it a
 * little further, so the way to the first reading is one long slow turn. Under
 * the questions it lies low and faint, behind the answers.
 */
const asks = (turn: number) => sight({ spacing: 1.04, tilt: 0.86, turn, y: 0.72, field: 0.62 });
export const FIRST_RUN_SIGHTS: Record<string, { sight: VerseSight; lasts?: number; rests?: boolean }> = {
  hook: { sight: FIELD, lasts: 5200 },
  // In among the lights, until there is no telling where to begin.
  solution: { sight: sight({ spacing: 6.2, tilt: 1.02, turn: 1, y: 0.36 }), lasts: 4600 },
  unfoldIntro: { sight: sight({ spacing: 2.3, tilt: 0.62, turn: 1.35, y: 0.36 }) },
  name: { sight: asks(1.5), lasts: 3400 },
  aboutMe: { sight: asks(1.6), lasts: 3400 },
  stylePreferences1: { sight: asks(1.7), lasts: 3400 },
  lifeStage: { sight: asks(1.8), lasts: 3400 },
  obstacles: { sight: asks(1.9), lasts: 3400 },
  aspiration: { sight: asks(2), lasts: 3400 },
  // Everything they said, joined by one thread. The page works out its height.
  mirrorBack: { sight: sight({ spacing: 0.83, tilt: 0.8, turn: 2.2, y: 0.275, field: 0.55, thread: 1 }) },
  // Low, like a horizon: the choices above it stay clear.
  featureSummary: { sight: sight({ spacing: 1.04, tilt: 1.1, turn: 2.4, y: 0.87, field: 0.55 }), lasts: 3400 },
  // It is being written: slowly nearer. No verse is held yet, since none is known.
  devotionalSegue: { sight: sight({ spacing: 3.4, tilt: 0.5, turn: 2.9, y: 0.3, field: 0.9 }), lasts: 9000 },
  /** The reading is here: one verse fills the page with day. */
  ready: { sight: sight({ spacing: 46, turn: 3.1, y: 0.3, field: 0.7, day: 1, held: 1 }), lasts: 4600 },
  threeStepPaywall: { sight: sight({ spacing: 1.02, tilt: 0.98, turn: 3.35, y: 0.185, field: 0.9 }), lasts: 4600, rests: true },
  /** Premium is theirs: the whole field comes up to meet them. */
  purchaseConfirmation: { sight: sight({ spacing: 1.06, tilt: 0.62, turn: 3.9, y: 0.32 }), lasts: 5200 },
  /** The end of setup: one light, low over the middle of the page, where Today and a new series take it up. */
  leaving: { sight: sight({ spacing: 0.02, turn: 4.4, y: LAST_LIGHT_Y, one: 1, out: 0 }), lasts: 1700 },
};
