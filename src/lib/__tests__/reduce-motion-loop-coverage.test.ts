import * as fs from 'fs';
import * as path from 'path';

const sourceRoot = path.join(__dirname, '../..');
const readSource = (relativePath: string) =>
  fs.readFileSync(path.join(sourceRoot, relativePath), 'utf-8');

// Recursively collect .ts/.tsx files under src/
function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      walk(full, out);
    } else if (/\.tsx?$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('reduce-motion loop coverage', () => {
  it('every src file that starts a withRepeat loop references reduce motion', () => {
    const offenders = walk(sourceRoot)
      .filter((f) => {
        const src = fs.readFileSync(f, 'utf-8');
        return src.includes('withRepeat(') && !/useReducedMotion|useAccessibleAnimation/.test(src);
      })
      .map((f) => path.relative(sourceRoot, f));
    expect(offenders).toEqual([]);
  });

  it('gates the welcome/how-it-works card animations at the CardAnimation dispatcher', () => {
    const src = readSource('app/how-it-works.tsx');
    const fnStart = src.indexOf('export function CardAnimation');
    expect(fnStart).toBeGreaterThan(-1);
    const gate = src.indexOf('if (reducedMotion) return null;', fnStart);
    const firstCase = src.indexOf("case 'pencil'", fnStart);
    expect(gate).toBeGreaterThan(fnStart);
    expect(gate).toBeLessThan(firstCase);
  });

  it('gates the breath of the streak sun and settles it when the streak resets', () => {
    expect(readSource('components/StreakDisplay.tsx')).toContain('<SunMark');
    const src = readSource('components/light/SunMark.tsx');
    expect(src).toContain('if (!breathes || !lit || !seen || reducedMotion) return;');
    expect(src).toContain('cancelAnimation(breath);');
    expect(src).toContain('breath.value = withTiming(0, LightMove.release);');
  });

  it('renders the designed EmberSystem still (a poster, not null) under reduce motion', () => {
    const src = readSource('components/EmberSystem.tsx');
    const fnStart = src.indexOf('export function EmberSystem');
    expect(fnStart).toBeGreaterThan(-1);
    // Particle loops never start under reduce motion…
    const particleGate = src.indexOf('if (reducedMotion) return [];', fnStart);
    expect(particleGate).toBeGreaterThan(fnStart);
    // …and the surface renders the designed still instead of disappearing.
    expect(src).toContain('<EmberStillPoster');
    expect(src).not.toContain('if (reducedMotion) return null;');
  });

  it('keeps the paywall Lottie bell and CTA glow static under reduce motion', () => {
    const src = readSource('components/onboarding/ThreeStepPaywall.tsx');
    expect(src).toContain('autoPlay={!reducedMotion}');
    expect(src).toContain('loop={!reducedMotion}');
    const ctaStart = src.indexOf('function GlowingCTA');
    const ctaGate = src.indexOf('if (reducedMotion) return;', ctaStart);
    const ctaLoop = src.indexOf('phase.value = withRepeat(', ctaStart);
    expect(ctaGate).toBeGreaterThan(ctaStart);
    expect(ctaGate).toBeLessThan(ctaLoop);
  });

  it('keeps the sky behind the recap from turning under reduce motion', () => {
    const src = readSource('app/unfolded.tsx');
    const sky = src.indexOf('function SkyBehind');
    const gate = src.indexOf('const moves = seen && shown && !reducedMotion;', sky);
    const rest = src.indexOf('if (!moves) return;', gate);
    const loop = src.indexOf('withRepeat(', sky);
    expect(sky).toBeGreaterThan(-1);
    expect(gate).toBeGreaterThan(sky);
    expect(rest).toBeGreaterThan(gate);
    expect(loop).toBeGreaterThan(rest);
    // The one loop on the page.
    expect(src.match(/withRepeat\(/g)).toHaveLength(1);
  });
});
