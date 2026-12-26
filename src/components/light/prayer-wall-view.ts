import { GIVES_WAY, NICHE, nearMiddle, RAISED, type WallLayout } from '@/lib/prayer-wall';
import type { WallLight } from './PrayerWallLight';
import { between, share } from './sunrise';

/** Further apart than this the way is not walked: the light goes down here and comes up there. */
const WALK = 3;

/** How the page looks at the wall right now: this place on it (`eye`, in the wall's units) stands there on the page, this large. */
export const wallView = ({ columns, scale, near, stands, top, middle, cell }: WallLayout, light: WallLight) => {
  'worklet';
  const at = light.near.value;
  const cur = light.current.value;
  const before = light.before.value;
  const raised = light.raised.value;
  const rowOf = Math.floor(cur / columns);
  const beforeRow = Math.floor(before / columns);
  const far = Math.abs(rowOf - beforeRow) > WALK;
  // Along the wall from one lamp to the next.
  const on = far ? (light.turned.value < 0.5 ? 0 : 1) : light.turned.value;
  const across = (index: number, row: number) => {
    'worklet';
    return (index - row * columns - (columns - 1) / 2) * NICHE.width;
  };
  const eyeX = between(across(before, beforeRow), across(cur, rowOf), on);
  const eyeY = (between(beforeRow, rowOf, on) * cell.height) / scale + NICHE.middle;
  const zoom = Math.exp(between(Math.log(scale), Math.log(near * between(1, RAISED, raised)), at));
  // It goes in a straight line from its place on the wall to where it stands when it is near.
  const x = between(middle + eyeX * scale, middle, at);
  const y = between(top + eyeY * scale - light.scroll.value, nearMiddle({ stands, top, near }, raised), at);
  return { eyeX, eyeY, zoom, x, y, far };
};

/** How far the words in the wall have grown with it, and where that takes them, for a part as wide as the page that begins at the wall's top. */
export const wordsView = (layout: WallLayout, light: WallLight) => {
  'worklet';
  const { eyeX, eyeY, zoom, x, y } = wallView(layout, light);
  const grown = zoom / layout.scale;
  return {
    grown,
    // A part grows from its own middle, which is not the wall's beside a menu.
    x: x - eyeX * zoom - layout.middle * grown - (layout.width / 2) * (1 - grown),
    y: y - eyeY * zoom - layout.top,
  };
};

/** How much of what belongs to the whole wall is there: its words, and the page's own title. */
export const wallStays = (light: WallLight) => {
  'worklet';
  return 1 - share(light.near.value, 0, GIVES_WAY);
};
