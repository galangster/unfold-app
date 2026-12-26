import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { readingPaneWidth } from '@/lib/reading-margins';
import { resolveReadingPanes } from '@/lib/reading-pages';
import { widePageExtra } from '@/lib/reading-size';
import { useUnfoldStore } from '@/lib/store';

/** What a devotional opened in this window adds to the chosen text size, so the control names the size on the page. */
export function useWidePageExtra(): number {
  const layout = useAdaptiveLayout();
  const pages = useUnfoldStore((state) => state.readingPages);
  return widePageExtra(readingPaneWidth(layout, resolveReadingPanes(layout, pages)));
}
