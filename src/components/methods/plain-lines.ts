import { bare, type AnyShaped, type Verse } from '@/lib/method-shapes';
import { chapterOf, verseList } from '@/lib/method-experience';
import { from, own, quote, type Line } from './kit/fit';
import { citedIn } from './kit/cited';
import { SIGNS, SOAP_PARTS, STORY_END, STORY_PARTS, counted, discoverySeats, ended, languageOf, otherOf, steadyLine, storyEnd, storyFrom } from './method-words';

/** Lines that belong together, set a step apart from the next ones. */
export type Group = readonly Line[];

/**
 * Everything a method's page says, in order, for the page with nothing to move.
 * A page by touch and this one hold the same words.
 */
export function plainLines(page: AnyShaped, reference: string, verses: readonly Verse[]): Group[] {
  const { verse, at } = citedIn(reference, page.translation);
  switch (page.method) {
    case 'breath_prayer':
      return [
        [own('Breathe in with the first line. Breathe out with the second.')],
        [quote(page.inhale.text), quote(page.exhale.text), from(verse(page.inhale.verse, page.exhale.verse))],
      ];
    case 'scripture_meditation':
      return [
        [own('Say it out loud three times. Then look away and say what you can.')],
        [...page.lines.map((line) => quote(line.text)), from(verse(...page.lines.map((line) => line.verse)))],
        [own(page.carry)],
      ];
    case 'praying_psalms':
      return [
        [own('Say this line to God. Then say it again with your own words in it.')],
        [quote(page.line.text), from(verse(page.line.verse))],
        ...page.swaps.map((swap) => [quote(swap.words), own(`${swap.ask} It could be ${swap.ideas.slice(0, -1).join(', ')} or ${swap.ideas[swap.ideas.length - 1]}.`)]),
      ];
    case 'lament_study':
      return [
        [own('Go through it slowly. You can stop at any line.')],
        ...[...page.dark, ...page.light].map(({ line, thought }) => [quote(line.text), from(verse(line.verse)), own(thought)]),
      ];
    case 'examen_with_scripture':
      return [
        [own('Go back through your day with God. Find one thing to thank Him for and one to hand to Him.')],
        ...page.asks.map((ask) => [own(ask)]),
        [quote(page.close.text), from(verse(page.close.verse))],
      ];
    case 'covenant_study':
      return [
        [quote(page.line.text), from(verse(page.line.verse)), own(page.meaning)],
        [own('God gave people signs of His promises.')],
        ...SIGNS.map((sign) => [quote(sign.name), from(sign.ref)]),
      ];
    case 'soap_journal':
      return [
        [own(SOAP_PARTS[0].ask), ...page.lines.map((line) => quote(line.text)), from(verse(...page.lines.map((line) => line.verse)))],
        ...[page.see, page.change, page.pray].map((ask, i) => [quote(SOAP_PARTS[i + 1].name), own(SOAP_PARTS[i + 1].ask), own(ask)]),
      ];
    case 'swedish_method':
      return [
        page.lines.flatMap((line) => [quote(line.text), from(verse(line.verse))]),
        [quote('What shines?'), own(page.shines)],
        [quote('What puzzles you?'), own(page.puzzles)],
        [quote('What will you do?'), own(page.act)],
      ];
    case 'ignatian_contemplation':
      return [
        [own('Picture yourself there. What is in the text and what is imagined are marked apart.')],
        ...page.spots.map((spot) => [quote(spot.text), from(spot.from === 'text' ? `In the text, ${verse(spot.verse)}` : 'Imagined, not in the text')]),
        [quote(page.stay.text), from(verse(page.stay.verse))],
      ];
    case 'storytelling_renarration':
      return [...page.lines.map((line) => [quote(line.text), from(storyFrom(line.from, line.verse, verse))]), [quote(page.ask)]];
    case 'character_study':
      return [
        ...page.scenes.map((scene) => [quote(scene.title), own(scene.line.text), from(at(scene.line.ref))]),
        [own(steadyLine(page.steady)), own(page.meaning)],
      ];
    case 'parable_study':
      return [
        ...page.figures.map((figure) => [quote(figure.name), own(ended(figure.did)), own(figure.line.text), from(verse(figure.line.verse))]),
        [quote(page.twist.text), from(verse(page.twist.verse))],
        [quote(page.question)],
      ];
    case 'historical_cultural':
      return [[quote(page.line.text), from(verse(page.line.verse))], ...page.spots.map((spot) => [quote(spot.title), own(spot.text)])];
    case 'expository':
      return page.lines.map(({ line, means }) => [quote(line.text), from(verse(line.verse)), own(means)]);
    case 'inductive_oia':
      return [
        [own(`One word keeps coming back: ${page.word}.`), ...page.lines.map((line) => quote(line.text)), from(verse(...page.lines.map((line) => line.verse)))],
        [quote('See'), own(page.see)],
        [quote('Ask'), own(page.ask)],
        [quote('Do'), own(page.act)],
      ];
    case 'word_study':
      return [
        [quote(page.word), from(`${languageOf(page.strong)}, one word in the first language`)],
        ...page.senses.map((sense) => [quote(sense.english), own(sense.line.text), from(at(sense.line.ref))]),
        [own(page.meaning)],
      ];
    case 'rhetorical_analysis':
      return [
        [own('The first line has a partner in the last, and so on to the middle.')],
        ...page.pairs.map((pair) => [quote(pair.first.text), quote(pair.last.text), from(verse(pair.first.verse, pair.last.verse))]),
        [own(page.point)],
      ];
    case 'manuscript':
      return [
        [own('The first readers had no verse numbers. Read it as one page.')],
        [own(verses.filter((held) => held.verse >= page.first && held.verse <= page.last).map((held) => held.text).join(' ')), from(at(`${verseList(chapterOf(reference), [page.first])}-${page.last}`))],
        [quote(page.question)],
      ];
    case 'verse_mapping':
      return [[quote(page.line.text), from(verse(page.line.verse))], ...page.roots.map((root) => [quote(root.words), own(root.means)])];
    case 'comparative_translation':
      return [
        [quote(page.line.text), from(verse(page.line.verse))],
        [quote(page.other.text), from(citedIn(reference, otherOf(page.translation)).verse(page.other.verse))],
        ...page.notes.map((note) => [quote(`${bare(note.here)}, ${bare(note.there)}`), own(note.note)]),
      ];
    case 'epistle_study':
      return [
        [own(`A letter from ${page.sender} to ${page.to}.`)],
        ...page.folds.map((fold, i) => [quote(fold.text), from(verse(fold.verse)), ...page.steps.filter((step) => step.fold === i + 1).map((step) => own(`${bare(step.words)}: ${step.note}`))]),
      ];
    case 'typological':
      return [[quote(page.before.text), from(verse(page.before.verse))], [quote(page.after.text), from(at(page.after.ref))], [own(page.meaning)]];
    case 'cross_reference':
      return [[own(page.thread)], ...page.stops.map((stop) => [quote(stop.text), from(at(stop.ref))]), [own(page.meaning)]];
    case 'topical':
      return [[own(`${counted(page.voices.length)} people on ${page.topic}.`)], ...page.voices.map((voice) => [from(voice.who), quote(voice.line.text), from(at(voice.line.ref)), own(voice.gives)]), [own(page.together)]];
    case 'thematic_thread':
      return [[own(page.thread)], ...page.beads.map((bead) => [quote(bead.text), from(at(bead.ref))]), [own(page.meaning)]];
    case 'redemptive_historical':
      return [
        [quote(page.line.text), from(verse(page.line.verse))],
        ...STORY_PARTS.map((part) => [quote(part.name), own(part.says), ...(part.id === page.part ? [own(page.why)] : [])]),
        [quote(storyEnd(page.translation)), from(at(STORY_END.ref))],
      ];
    case 'prophetic_study':
      return [
        [from('Back then'), quote(page.near.text), from(verse(page.near.verse)), own(page.nearNote)],
        [from('Where it came true'), quote(page.met.text), from(at(page.met.ref)), own(page.metNote)],
        [from('Still ahead'), quote(page.ahead.text), from(at(page.ahead.ref)), own(page.aheadNote)],
      ];
    case 'wisdom_study':
      return [
        [quote(page.left.text), from(at(page.left.ref))],
        [quote(page.right.text), from(at(page.right.ref))],
        ...page.cases.map((one) => [quote(one.when), own(one.why), from(`Here the ${one.heavier === 'left' ? 'first' : 'second'} one weighs more.`)]),
      ];
    case 'discovery_bible_study':
      return [[from(at(reference))], ...discoverySeats(page).map((seat) => [quote(seat.asks), own(seat.says)])];
  }
}
