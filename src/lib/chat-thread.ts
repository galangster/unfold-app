import { FontSize } from '@/constants/fonts';
import { Size, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { getFullConversationTitle, type DrawerListItem } from '@/lib/companion-drawer-model';

/**
 * The thread of light down the list of chats: a new chat at the top, then every
 * chat there has been, older and fainter. The shader and the rows both read
 * their places from here, so a title always stands beside its own light.
 * Lengths are in points.
 */

/** The middle of the thread, from the left edge. */
export const THREAD_X = 32;
/** From the left edge to the end of its light. */
export const THREAD_BREADTH = 112;
/** Where the words beside it start. */
export const THREAD_WORDS = 60;

/** One drawn piece of the thread. Only the ones near the screen are drawn. */
export const PIECE = 480;
/** Lights of one piece: more than ever fit, so its shader can count to a fixed number. */
export const PIECE_LIGHTS = 12;

/** The line that starts a new chat, over all the others. */
export type ThreadItem = { type: 'new' } | DrawerListItem;

export const THREAD_ROW = {
  new: Size.rowTall,
  header: Type.block.strong.xs.lineHeight + Spacing['4'] + Spacing['2'],
  /** Without its title. */
  chat: Type.block.text.xs.lineHeight + Spacing['0.5'] + 2 * Spacing['3'],
  titleLine: Type.block.title.lg.lineHeight,
  /** Two lines of a message, where a search found its words. */
  excerpt: 2 * Type.block.text.xs.lineHeight + Spacing['0.5'],
} as const;

/** A letter of a title is rarely wider than this, as a share of its size. */
const LETTER = 0.43;
/** Room for the options button and the edge of the page. */
const BESIDE = Size.touch + Spacing['2'];

export interface ThreadRow {
  top: number;
  height: number;
}

export interface ThreadPlan {
  rows: ThreadRow[];
  height: number;
  /** The light that starts a new chat, or null in a search. */
  sun: number | null;
  /** The light of each chat, from the top down. */
  lights: { id: string; y: number }[];
}

/** Lays out the rows of a list this `width`. `scale` is the reader's text size. */
export function planChatThread(items: readonly ThreadItem[], width: number, scale: number): ThreadPlan {
  const grown = Math.max(1, scale);
  const letters = (width - THREAD_WORDS - BESIDE) / (FontSize.lg * LETTER * grown);
  const plan: ThreadPlan = { rows: [], height: 0, sun: null, lights: [] };
  for (const item of items) {
    let height: number = THREAD_ROW.header;
    if (item.type === 'new') height = THREAD_ROW.new;
    if (item.type === 'conversation') {
      const lines = getFullConversationTitle(item.conversation).length > letters ? 2 : 1;
      height = THREAD_ROW.chat + lines * THREAD_ROW.titleLine + (item.excerpt ? THREAD_ROW.excerpt : 0);
    }
    height = Math.round(height * grown);
    const middle = plan.height + height / 2;
    if (item.type === 'new') plan.sun = middle;
    if (item.type === 'conversation') plan.lights.push({ id: item.conversation.id, y: middle });
    plan.rows.push({ top: plan.height, height });
    plan.height += height;
  }
  return plan;
}

/** The lights a piece has to know of: its own, and the next one each way, since its strands run between them. */
export function lightsNear(plan: ThreadPlan, top: number): number[] {
  const all = [...(plan.sun === null ? [] : [plan.sun]), ...plan.lights.map((light) => light.y)];
  const before = all.filter((y) => y < top).slice(-1);
  const inside = all.filter((y) => y >= top && y < top + PIECE);
  const after = all.filter((y) => y >= top + PIECE).slice(0, 1);
  return [...before, ...inside, ...after];
}

/** The pieces on the page and up to half a piece past it each way, as `[first, last]`. */
export function threadPiecesNear(scroll: number, room: number, height: number): [number, number] {
  const last = Math.max(0, Math.ceil(height / PIECE) - 1);
  const at = (y: number) => Math.max(0, Math.min(last, Math.floor(y / PIECE)));
  return [at(scroll - PIECE / 2), at(scroll + room + PIECE / 2)];
}
