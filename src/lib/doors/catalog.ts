/**
 * What stands behind each door: a word or a study to begin a series with, the
 * verse the door is built from, and who it is for. The words of a verse are the
 * Berean Standard Bible's.
 */
import type { DevotionalType, ThemeCategory } from '@/constants/devotional-types';
import type { DoorPlace } from './openings';

export interface Door {
  place: DoorPlace;
  name: string;
  reference: string;
  words: string;
  /** Who it is for, in one line. */
  line: string;
  /** A word, or a kind of study with what it is about. Never both. */
  theme?: ThemeCategory;
  type?: DevotionalType;
  subject?: string;
}

export const DOORS: readonly Door[] = [
  { place: 'ark', theme: 'trust', name: 'Trust', reference: 'Genesis 7:16', words: 'Then the LORD shut him in.', line: 'For when you can’t see how it turns out.' },
  { place: 'fold', theme: 'identity', name: 'Identity', reference: 'John 10:3', words: 'He calls his own sheep by name.', line: 'For remembering whose you are.' },
  { place: 'tent', theme: 'rest', name: 'Rest', reference: 'Genesis 18:1', words: 'He was sitting at the entrance of his tent.', line: 'For days that ask a lot of you.' },
  { place: 'narrow', theme: 'purpose', name: 'Purpose', reference: 'Matthew 7:14', words: 'Small is the gate and narrow the way that leads to life.', line: 'For finding the next right step.' },
  { place: 'beautiful', theme: 'healing', name: 'Healing', reference: 'Acts 3:8', words: 'He sprang to his feet and began to walk.', line: 'For what still hurts.' },
  { place: 'courts', theme: 'gratitude', name: 'Gratitude', reference: 'Psalm 100:4', words: 'Enter His gates with thanksgiving.', line: 'For noticing what is already here.' },
  { place: 'garden', theme: 'surrender', name: 'Surrender', reference: 'John 18:1', words: 'They entered a garden.', line: 'For what you can’t hold any longer.' },
  { place: 'sea', theme: 'courage', name: 'Courage', reference: 'Exodus 14:22', words: 'Walls of water on their right and on their left.', line: 'For the thing you keep putting off.' },
  { place: 'tomb', theme: 'hope', name: 'Hope', reference: 'Mark 16:4', words: 'The stone had been rolled away.', line: 'For when it is still dark.' },
  { place: 'veil', theme: 'presence', name: 'Presence', reference: 'Matthew 27:51', words: 'Torn in two from top to bottom.', line: 'For when God feels far off.' },
  { place: 'house', theme: 'conviction', name: 'Conviction', reference: 'Revelation 3:20', words: 'I stand at the door and knock.', line: 'For what you have been avoiding.' },
  { place: 'prison', theme: 'joy', name: 'Joy', reference: 'Acts 16:26', words: 'At once all the doors flew open.', line: 'For singing before anything changes.' },
  { place: 'ruin', theme: 'lament', name: 'Grief', reference: 'Nehemiah 2:17', words: 'Come, let us rebuild the wall.', line: 'For carrying a loss, slowly.' },
  { place: 'city', theme: 'justice', name: 'Justice', reference: 'Amos 5:15', words: 'Establish justice in the gate.', line: 'For a world that isn’t right yet.' },
  { place: 'pillars', theme: 'discipline', name: 'Discipline', reference: 'Proverbs 9:1', words: 'She has carved out her seven pillars.', line: 'For keeping at it, one day at a time.' },
  { place: 'heaven', theme: 'wonder', name: 'Wonder', reference: 'Revelation 4:1', words: 'A door standing open in heaven.', line: 'For looking up again.' },
  { place: 'ancient', type: 'psalm_journey', name: 'The Psalms', reference: 'Psalm 24:7', words: 'Be lifted up, O ancient doors.', line: 'For praying with someone else’s words.' },
  { place: 'cave', type: 'character_study', subject: 'Elijah', name: 'Elijah', reference: '1 Kings 19:13', words: 'Stood at the mouth of the cave.', line: 'For walking with someone who was worn out too.' },
  { place: 'book', type: 'book_study', subject: 'Ruth', name: 'The book of Ruth', reference: 'Psalm 119:130', words: 'The unfolding of Your words gives light.', line: 'For reading one book from start to end.' },
  { place: 'stable', type: 'seasons', subject: 'Christmas', name: 'Christmas', reference: 'Luke 2:7', words: 'No room for them in the inn.', line: 'For the days around His birth.' },
];

export const doorAt = (place: string | undefined): Door | undefined => DOORS.find((door) => door.place === place);
