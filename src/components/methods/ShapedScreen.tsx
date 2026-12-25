import type { ComponentType, RefObject } from 'react';
import type { AnyShaped, Shaped, ShapedMethod, Verse } from '@/lib/method-shapes';
import type { SoapResponses } from '@/lib/store';
import type { MethodScreenProps } from './MethodChrome';
import { BreathScreen } from './screens/BreathScreen';
import { CharacterScreen } from './screens/CharacterScreen';
import { ComparativeScreen } from './screens/ComparativeScreen';
import { CovenantScreen } from './screens/CovenantScreen';
import { CrossReferenceScreen } from './screens/CrossReferenceScreen';
import { DiscoveryScreen } from './screens/DiscoveryScreen';
import { EpistleScreen } from './screens/EpistleScreen';
import { ExamenScreen } from './screens/ExamenScreen';
import { ExpositoryScreen } from './screens/ExpositoryScreen';
import { HistoricalScreen } from './screens/HistoricalScreen';
import { IgnatianScreen } from './screens/IgnatianScreen';
import { InductiveScreen } from './screens/InductiveScreen';
import { LamentScreen } from './screens/LamentScreen';
import { ManuscriptScreen } from './screens/ManuscriptScreen';
import { MemoryScreen } from './screens/MemoryScreen';
import { ParableScreen } from './screens/ParableScreen';
import { PrayingScreen } from './screens/PrayingScreen';
import { PropheticScreen } from './screens/PropheticScreen';
import { RedemptiveScreen } from './screens/RedemptiveScreen';
import { RhetoricalScreen } from './screens/RhetoricalScreen';
import { SoapScreen } from './screens/SoapScreen';
import { StorytellingScreen } from './screens/StorytellingScreen';
import { SwedishScreen } from './screens/SwedishScreen';
import { ThreadScreen } from './screens/ThreadScreen';
import { TopicalScreen } from './screens/TopicalScreen';
import { TypologicalScreen } from './screens/TypologicalScreen';
import { VerseMapScreen } from './screens/VerseMapScreen';
import { WisdomScreen } from './screens/WisdomScreen';
import { WordScreen } from './screens/WordScreen';

export interface ShapedScreenProps<M extends ShapedMethod> extends MethodScreenProps {
  experience: Shaped<M>;
  /** The day's passage, such as "Daniel 6:16-23". */
  reference: string;
  /** The same passage verse by verse. */
  verses: readonly Verse[];
  /** Puts what was written into the day's journal. Missing where there is no day to write it in. */
  onKeep?: (page: SoapResponses) => void;
  /** What was written so far, which outlives the screen while the page is open, also behind the plain page. */
  draft?: RefObject<readonly string[] | null>;
}

const SCREENS: { [M in ShapedMethod]: ComponentType<ShapedScreenProps<M>> } = {
  breath_prayer: BreathScreen,
  scripture_meditation: MemoryScreen,
  praying_psalms: PrayingScreen,
  lament_study: LamentScreen,
  examen_with_scripture: ExamenScreen,
  covenant_study: CovenantScreen,
  soap_journal: SoapScreen,
  swedish_method: SwedishScreen,
  ignatian_contemplation: IgnatianScreen,
  storytelling_renarration: StorytellingScreen,
  character_study: CharacterScreen,
  parable_study: ParableScreen,
  historical_cultural: HistoricalScreen,
  expository: ExpositoryScreen,
  inductive_oia: InductiveScreen,
  word_study: WordScreen,
  rhetorical_analysis: RhetoricalScreen,
  manuscript: ManuscriptScreen,
  verse_mapping: VerseMapScreen,
  comparative_translation: ComparativeScreen,
  epistle_study: EpistleScreen,
  typological: TypologicalScreen,
  cross_reference: CrossReferenceScreen,
  topical: TopicalScreen,
  thematic_thread: ThreadScreen,
  redemptive_historical: RedemptiveScreen,
  prophetic_study: PropheticScreen,
  wisdom_study: WisdomScreen,
  discovery_bible_study: DiscoveryScreen,
};

/** The screen of any method whose page is described in `method-shapes`. */
export function ShapedScreen({ experience, ...screen }: Omit<ShapedScreenProps<ShapedMethod>, 'experience'> & { experience: AnyShaped }) {
  const Screen = SCREENS[experience.method] as ComponentType<Omit<ShapedScreenProps<ShapedMethod>, 'experience'> & { experience: AnyShaped }>;
  return <Screen experience={experience} {...screen} />;
}
