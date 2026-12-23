import { useState } from 'react';
import { ChatDotsIcon, StackIcon, CompassIcon, HourglassIcon } from '@/components/icons';
import {
  useUnfoldStore,
  WritingTone,
  ContentDepth,
  FaithBackground,
  LifeStage,
} from '@/lib/store';
import { SettingsChoiceRow } from './SettingsRow';

export const TONE_OPTIONS: { value: WritingTone; label: string; description: string }[] = [
  { value: 'warm', label: 'Like a friend', description: 'Gentle, encouraging, and personal' },
  { value: 'direct', label: 'Straight to the point', description: 'Clear, practical, and actionable' },
  { value: 'poetic', label: 'With beauty', description: 'Lyrical, contemplative, and evocative' },
];

export const DEPTH_OPTIONS: { value: ContentDepth; label: string; description: string }[] = [
  { value: 'simple', label: 'Keep it simple', description: 'Clear truth without complexity' },
  { value: 'balanced', label: 'A good balance', description: 'Substance with accessibility' },
  { value: 'theological', label: 'Take me deeper', description: 'Rich study with historical context' },
];

const FAITH_OPTIONS: { value: FaithBackground; label: string; description: string }[] = [
  { value: 'new', label: "I'm exploring", description: 'New to faith or rediscovering it' },
  { value: 'growing', label: "I'm growing", description: 'Familiar with faith, deepening understanding' },
  { value: 'mature', label: "I'm grounded", description: 'Well-versed and seeking deeper study' },
];

const LIFE_STAGE_OPTIONS: { value: LifeStage; label: string; description: string }[] = [
  { value: 'student', label: "I'm a student", description: 'Figuring things out and finding my footing' },
  { value: 'building', label: "I'm building my life", description: 'Career, relationships, and big decisions' },
  { value: 'midlife', label: "I'm in the thick of it", description: 'Family, work, and a thousand responsibilities' },
  { value: 'reflective', label: "I'm in a reflective season", description: 'Looking back, looking forward, finding meaning' },
];

type Preference = 'tone' | 'depth' | 'faith' | 'lifeStage';

/** How new readings are written: four rows for the end of a settings card. */
export function WritingStyleRows() {
  const style = useUnfoldStore((s) => s.user?.writingStyle);
  const updateUser = useUnfoldStore((s) => s.updateUser);
  const [open, setOpen] = useState<Preference | null>(null);

  const current = {
    ...style,
    tone: style?.tone ?? 'warm',
    depth: style?.depth ?? 'balanced',
    faithBackground: style?.faithBackground ?? 'growing',
  } as const;
  const row = (preference: Preference) => ({
    open: open === preference,
    onToggle: () => setOpen(open === preference ? null : preference),
  });

  return (
    <>
      <SettingsChoiceRow {...row('tone')} icon={ChatDotsIcon} label="Tone" options={TONE_OPTIONS} value={current.tone}
        onChoose={(tone) => updateUser({ writingStyle: { ...current, tone } })} />
      <SettingsChoiceRow {...row('depth')} icon={StackIcon} label="Depth" options={DEPTH_OPTIONS} value={current.depth}
        onChoose={(depth) => updateUser({ writingStyle: { ...current, depth } })} />
      <SettingsChoiceRow {...row('faith')} icon={CompassIcon} label="Faith background" options={FAITH_OPTIONS} value={current.faithBackground}
        onChoose={(faithBackground) => updateUser({ writingStyle: { ...current, faithBackground } })} />
      <SettingsChoiceRow {...row('lifeStage')} last icon={HourglassIcon} label="Life stage" options={LIFE_STAGE_OPTIONS} value={current.lifeStage ?? 'building'}
        onChoose={(lifeStage) => updateUser({ writingStyle: { ...current, lifeStage } })} />
    </>
  );
}
