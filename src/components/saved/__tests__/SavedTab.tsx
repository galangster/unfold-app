import { savedEntryKey } from '@/lib/saved-items';
import { EVERYTHING_SAVED, type SavedFrom, type SavedLink } from '@/lib/saved-link';
import { SavedEntryRow, SavedMoreHint, SavedSegment, useSavedList } from '../SavedSegment';

const noRemove = () => {};

/** Journal › Saved as the Journal puts it together, with every row drawn. */
export function SavedTab({ link = EVERYTHING_SAVED, open = true, from, onWentBack }: {
  link?: Pick<SavedLink, 'source' | 'type'>;
  open?: boolean;
  from?: SavedFrom;
  onWentBack?: () => void;
}) {
  const list = useSavedList(link, open);
  return (
    <>
      <SavedSegment list={list} from={from} onWentBack={onWentBack} />
      {list.visible.map((entry) => <SavedEntryRow key={savedEntryKey(entry)} entry={entry} onRemove={noRemove} />)}
      <SavedMoreHint list={list} />
    </>
  );
}
