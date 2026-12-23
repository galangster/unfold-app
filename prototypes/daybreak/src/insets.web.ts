/** A browser has no camera or clock to avoid, so a test names them: ?top=59&bottom=34&right=84 */
const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const n = (k: string) => Number(q.get(k) ?? 0);
const inset = { top: n('top'), bottom: n('bottom'), left: n('left'), right: n('right') };
export const useInsets = () => inset;
