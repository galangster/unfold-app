import * as fs from 'fs';
import * as path from 'path';

const sourceRoot = path.join(__dirname, '../..');
const readSource = (relativePath: string) => fs.readFileSync(path.join(sourceRoot, relativePath), 'utf-8');

describe('Today tab motion guardrails', () => {
  const todayLayoutSource = readSource('app/(tabs)/(today)/_layout.tsx');
  const todayPastDevotionalsSource = readSource('app/(tabs)/(today)/past-devotionals.tsx');
  const todaySeriesDetailSource = readSource('app/(tabs)/(today)/series-detail.tsx');
  const pastDevotionalsSource = readSource('app/(tabs)/(you)/past-devotionals.tsx');
  const boxesSource = readSource('components/home/TodayBoxes.tsx');
  const devotionalCardSource = readSource('components/home/DevotionalCard.tsx');
  const todayIndexSource = readSource('app/(tabs)/(today)/index.tsx');
  const todayCardStackSource = readSource('components/home/TodayCardStack.tsx');
  const crossTabBackSource = readSource('hooks/useCrossTabBack.ts');

  it('orders Today section entrances from hero to context to boxes', () => {
    expect(boxesSource).toContain('entering(Arrive.rise(Delay.md * Math.min(at, 3)))');
  });

  it('opens Today’s library screens inside the Today stack so iOS back-swipe previews Today, not the hidden You stack', () => {
    expect(todayLayoutSource).toContain('<Stack.Screen name="past-devotionals"');
    expect(todayLayoutSource).toContain('<Stack.Screen name="series-detail"');
    expect(todayPastDevotionalsSource).toContain("export { default } from '../(you)/past-devotionals';");
    expect(todaySeriesDetailSource).toContain('<SeriesArcScreen hostTab="(today)" />');
    expect(boxesSource).toContain("pathname: '/(tabs)/(today)/past-devotionals'");
    expect(boxesSource).toContain('savedHref()');
    expect(boxesSource).not.toContain("pathname: '/(tabs)/(you)/past-devotionals'");
    expect(crossTabBackSource).toContain("return currentTab !== sourceTab;");
  });

  it('keeps Today cards copy-first by omitting static decorative line-art layers', () => {
    expect(devotionalCardSource).not.toContain('HeroMotionGlyph');
    expect(devotionalCardSource).not.toContain('heroMotionGlyph');
    expect(devotionalCardSource).not.toContain('editorialStateArt');
    expect(devotionalCardSource).not.toContain('revealSealArt');
    expect(devotionalCardSource).not.toContain('preparingOrbitalArt');
    expect(devotionalCardSource).not.toContain('journeyCompleteArt');
    expect(todayIndexSource).not.toContain('day1ReviewArt');
  });

  it('passes live route focus to the completed-day ambient canvas on first paint', () => {
    expect(todayIndexSource).toMatch(/import\s*\{[^}]*useIsFocused[^}]*\}\s*from 'expo-router';/);
    expect(todayIndexSource).toContain('const isTodayFocused = useIsFocused();');
    expect(todayIndexSource).not.toContain('const [isTodayFocused, setIsTodayFocused] = useState(false);');
    expect(todayIndexSource).toContain('screenFocused={isTodayFocused}');
  });

  it('keeps the optional Today context stack under the hero instead of above it', () => {
    const heroZoneIndex = todayIndexSource.indexOf("/* Zone 3: Hero Devotional — Today's primary act */");
    const contextColumnIndex = todayIndexSource.indexOf('<View style={todayTrailColumnStyle}>', heroZoneIndex);
    const todayCardStackIndex = todayIndexSource.indexOf('<TodayCardStack', contextColumnIndex);
    const boxesIndex = todayIndexSource.indexOf('/* Zone 6: Boxes */', todayCardStackIndex);
    const revealStart = devotionalCardSource.indexOf('function RevealReadyState');
    const revealEnd = devotionalCardSource.indexOf('// ─── Preparing state', revealStart);
    const revealSource = devotionalCardSource.slice(revealStart, revealEnd);

    expect(todayIndexSource).toContain('<View style={todayColumnsStyle} onLayout={measureColumns}>');
    expect(heroZoneIndex).toBeGreaterThan(-1);
    expect(contextColumnIndex).toBeGreaterThan(heroZoneIndex);
    expect(todayCardStackIndex).toBeGreaterThan(contextColumnIndex);
    expect(boxesIndex).toBeGreaterThan(todayCardStackIndex);
    expect(todayIndexSource).toContain('hasOptionalTodayStack && (');
    expect(todayIndexSource).toContain('cards={todayStackCards}');
    expect(todayIndexSource).toContain('style={styles.todayStackWrapper}');
    expect(todayIndexSource).toContain('hasOptionalTodayStack ? styles.boxesAfterOptionalStack : styles.boxesAfterHero');

    expect(revealSource).toContain('<HeroSky');
    expect(revealSource).not.toContain('styles.revealCard');
    expect(devotionalCardSource).not.toContain('revealCard:');

    expect(todayCardStackSource).toContain('backgroundColor: alpha(colors.accent, fillOpacity)');
    expect(todayCardStackSource).toContain('borderColor: alpha(colors.accent, borderOpacity)');
    expect(todayCardStackSource).toContain('const fillOpacity = Math.max(isDark ? 0.1 : 0.065');
    expect(todayCardStackSource).not.toContain('backgroundColor: alpha(colors.backgroundPure');
  });

  it('keeps the open Today hero to one sky, one title and one button', () => {
    const mainCardStart = devotionalCardSource.indexOf('function MainCard');
    const mainCardEnd = devotionalCardSource.indexOf('// ─── DevotionalCard (root)', mainCardStart);
    const mainCardSource = devotionalCardSource.slice(mainCardStart, mainCardEnd);
    const revealStart = devotionalCardSource.indexOf('function RevealReadyState');
    const revealEnd = devotionalCardSource.indexOf('// ─── Preparing state', revealStart);
    const revealSource = devotionalCardSource.slice(revealStart, revealEnd);
    expect(mainCardStart).toBeGreaterThan(-1);
    expect(mainCardEnd).toBeGreaterThan(mainCardStart);
    // The passage stands on the line with the day, not in a row of its own.
    expect(mainCardSource).toContain('back && daysCompleted > 0, dayData.scriptureReference)');
    expect(mainCardSource).not.toContain('heroScriptureRow');
    expect(mainCardSource).not.toContain('heroScriptureRule');
    expect(mainCardSource).not.toContain('heroScripture');

    for (const source of [mainCardSource, revealSource]) {
      expect(source).toContain('<HeroSky');
      expect(source).toContain('styles.heroDayTitle');
      // The series name is spoken with the button, not shown over the day.
      expect(source).not.toContain('heroSeriesMeta');
    }
    expect(devotionalCardSource).not.toContain('Needs attention');
    expect(devotionalCardSource).not.toContain('Still with you');
  });

  it('keeps devotional detail navigation in the Today stack when My Devotionals was opened from Today', () => {
    expect(pastDevotionalsSource).toContain('const { handleBack, isFromHome } = useCrossTabBack();');
    // The detail screen opens in the stack the list was opened from. Generalised
    // from two tabs to three when the Study tab landed: the (today)/(you) arms
    // are still the fallback, and a Study mount resolves through the host table.
    expect(pastDevotionalsSource).toContain("resolveStackRoute(hostTab, 'series-detail')");
    expect(pastDevotionalsSource).toMatch(/isFromHome\s*\? '\/\(tabs\)\/\(today\)\/series-detail'\s*:\s*'\/\(tabs\)\/\(you\)\/series-detail'/);
    expect(pastDevotionalsSource).toContain('params: { id: series.id }');
  });

  it('respects reduced motion for the first-time Today title character reveal', () => {
    expect(devotionalCardSource).toContain('const { reducedMotion } = useAccessibleAnimation();');
    expect(devotionalCardSource).toContain('opacity.value = 1;');
    expect(devotionalCardSource).toContain('colorProgress.value = 1;');
    expect(devotionalCardSource).toContain('cancelAnimation(opacity);');
    expect(devotionalCardSource).toContain('cancelAnimation(colorProgress);');
  });
});
