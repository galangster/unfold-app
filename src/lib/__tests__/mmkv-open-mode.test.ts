import { resolveMmkvOpenPlan } from '../mmkv-open-mode';
import type { MmkvOpenPlan, MmkvStoreProbeResult } from '../mmkv-open-mode';

type Marker = 'encrypted' | 'plain' | null;

const MARKERS: Marker[] = ['encrypted', 'plain', null];
const KEYS: boolean[] = [true, false];
const PROBES: MmkvStoreProbeResult[] = [
  'no-file',
  'plain-data',
  'no-plain-data',
  'probe-unavailable',
];

describe('resolveMmkvOpenPlan', () => {
  // ── Rows 1–4: marker is non-null; probeResult is irrelevant ────────────────
  it('row 1 - encrypted marker, key available → encrypted mode, no writeMarker, no recrypt', () => {
    const plan = resolveMmkvOpenPlan('encrypted', true);
    expect(plan).toEqual({ mode: 'encrypted', writeMarker: null, recrypt: false, clearOnOpen: false });
  });

  it('row 2 - encrypted marker, key unavailable → recovery mode, no writeMarker, no recrypt', () => {
    const plan = resolveMmkvOpenPlan('encrypted', false);
    expect(plan).toEqual({ mode: 'recovery', writeMarker: null, recrypt: false, clearOnOpen: true });
  });

  it('row 3 - plain marker, key available → plain mode, writeMarker encrypted, recrypt true', () => {
    const plan = resolveMmkvOpenPlan('plain', true);
    expect(plan).toEqual({ mode: 'plain', writeMarker: 'encrypted', recrypt: true, clearOnOpen: false });
  });

  it('row 4 - plain marker, key unavailable → plain mode, no writeMarker, no recrypt', () => {
    const plan = resolveMmkvOpenPlan('plain', false);
    expect(plan).toEqual({ mode: 'plain', writeMarker: null, recrypt: false, clearOnOpen: false });
  });

  // ── Rows 5–8: null marker + key available — differentiated by the probe ────
  it("row 5 - null marker, key available, probe='no-file' → encrypted (fresh install)", () => {
    const plan = resolveMmkvOpenPlan(null, true, 'no-file');
    expect(plan).toEqual({ mode: 'encrypted', writeMarker: 'encrypted', recrypt: false, clearOnOpen: false });
  });

  it("row 6 - null marker, key available, probe='plain-data' → plain+recrypt (218 legacy-plain rescue)", () => {
    // The disposable-copy probe POSITIVELY identified a plain file. Plain is
    // the only matching open mode; recrypt then upgrades it. Encrypted-open
    // would silently discard ALL content (RS3-1).
    const plan = resolveMmkvOpenPlan(null, true, 'plain-data');
    expect(plan).toEqual({ mode: 'plain', writeMarker: 'encrypted', recrypt: true, clearOnOpen: false });
  });

  it("row 7 - null marker, key available, probe='no-plain-data' → encrypted (218 majority)", () => {
    // The copy surfaced no plain data → the original is encrypted (correct to
    // open encrypted) or genuinely empty (encrypted-open harmless). This is
    // the MAJORITY 218 population — plain-opening it was the RS5-1/RS6-1 P0.
    const plan = resolveMmkvOpenPlan(null, true, 'no-plain-data');
    expect(plan).toEqual({ mode: 'encrypted', writeMarker: 'encrypted', recrypt: false, clearOnOpen: false });
  });

  it("row 8 - null marker, key available, probe='probe-unavailable' → encrypted (majority-safe fallback)", () => {
    // Probe could not run. Fall back to encrypted — correct for the majority;
    // documented caveat: a 218-legacy-plain file (tiny population) is
    // discarded. NEVER fall back to plain (that destroys the majority).
    const plan = resolveMmkvOpenPlan(null, true, 'probe-unavailable');
    expect(plan).toEqual({ mode: 'encrypted', writeMarker: 'encrypted', recrypt: false, clearOnOpen: false });
  });

  it.each(PROBES)('row 9 - null marker, key unavailable, probe=%s → plain (key unavailable wins)', (probe) => {
    const plan = resolveMmkvOpenPlan(null, false, probe);
    expect(plan).toEqual({ mode: 'plain', writeMarker: 'plain', recrypt: false, clearOnOpen: false });
  });

  // ── Invariant sweep over the ENTIRE input space (3 × 2 × 4 = 24 combos) ────
  // These are the formula-level safety properties; any regression that
  // re-introduces a wrong-mode open of the real store must violate one.
  describe('invariants over all 24 input combinations', () => {
    const combos: [Marker, boolean, MmkvStoreProbeResult, MmkvOpenPlan][] = [];
    for (const marker of MARKERS) {
      for (const keyAvailable of KEYS) {
        for (const probe of PROBES) {
          combos.push([marker, keyAvailable, probe, resolveMmkvOpenPlan(marker, keyAvailable, probe)]);
        }
      }
    }

    it('probe input only ever influences the marker=null + keyAvailable branch', () => {
      for (const marker of MARKERS) {
        for (const keyAvailable of KEYS) {
          if (marker === null && keyAvailable) continue;
          const reference = resolveMmkvOpenPlan(marker, keyAvailable, PROBES[0]);
          for (const probe of PROBES) {
            expect(resolveMmkvOpenPlan(marker, keyAvailable, probe)).toEqual(reference);
          }
        }
      }
    });
  });
});
