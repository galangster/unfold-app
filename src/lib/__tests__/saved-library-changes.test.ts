/**
 * Saving only what changed must never cost a reader a word: not when the app is
 * killed between two writes, not after an update, and not after going back to
 * an older version, which knows only the whole library.
 */
import { createDebouncedJSONStorage } from '../debounced-persist-storage';

type Library = { notes: { id: string; content: string }[]; series: { id: string; days: { text: string }[] }[]; theme: string };
const WHOLE = 'library';
const CHANGES = 'library-changes';
const VERSION = 44;

class Killed extends Error {}

/** A disk that a kill can reach before any write. What was written stays. */
function makeDisk(start: Record<string, string> = {}) {
  const data = new Map(Object.entries(start));
  let writesLeft = Number.POSITIVE_INFINITY;
  const written: { key: string; size: number }[] = [];
  const spend = () => {
    if (writesLeft <= 0) throw new Killed();
    writesLeft -= 1;
  };
  return {
    data,
    written,
    killAfter: (writes: number) => { writesLeft = writes; },
    storage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, text: string) => { spend(); data.set(key, text); written.push({ key, size: text.length }); },
      removeItem: (key: string) => { spend(); data.delete(key); },
      contains: (key: string) => data.has(key),
    },
  };
}
type Disk = ReturnType<typeof makeDisk>;

const open = (disk: Disk, onChangesLost?: () => void) => (
  createDebouncedJSONStorage<Library>(disk.storage, { changesKey: CHANGES, onChangesLost })
);
const load = (disk: Disk, onChangesLost?: () => void) => (
  open(disk, onChangesLost).getItem(WHOLE) as { state: Library; version: number } | null
);
/** What a version of the app from before this change reads. */
const loadWithOldApp = (disk: Disk) => createDebouncedJSONStorage<Library>(disk.storage).getItem(WHOLE) as { state: Library };

const start = (): Library => ({
  notes: Array.from({ length: 200 }, (_, index) => ({ id: `n${index}`, content: `Note ${index}. ${'word '.repeat(60)}` })),
  series: [{ id: 's', days: Array.from({ length: 14 }, () => ({ text: 'word '.repeat(300) })) }],
  theme: 'dark',
});
const write = (state: Library, id: string, content: string): Library => (
  { ...state, notes: state.notes.map((note) => (note.id === id ? { ...note, content } : note)) }
);
const at = (state: Library, version = VERSION) => ({ state, version });

function begun(state = start()) {
  const disk = makeDisk();
  const app = open(disk);
  app.getItem(WHOLE);
  app.setItem(WHOLE, at(state));
  app.flushPendingWrites();
  disk.written.length = 0;
  return { disk, app, state };
}

describe('saving only what changed in the library', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each(['a small save', 'a whole save'])('saves the words in the background after %s failed on a full disk', (kind) => {
    const { disk, app, state } = begun();
    const last = write(state, 'n3', 'Said once and never again');
    disk.killAfter(0);
    app.setItem(WHOLE, at(last));
    expect(() => (kind === 'a small save' ? app.flushPendingWrites() : app.writeWhole())).toThrow(Killed);
    expect(app.hasPendingWrites()).toBe(true);
    disk.killAfter(Number.POSITIVE_INFINITY);
    app.writeWhole();
    expect(load(disk)?.state).toEqual(last);
    expect(loadWithOldApp(disk).state).toEqual(last);
  });

  it('does not put a failed save over newer words', () => {
    const { disk, app, state } = begun();
    disk.killAfter(0);
    app.setItem(WHOLE, at(write(state, 'n3', 'First')));
    expect(() => app.flushPendingWrites()).toThrow(Killed);
    const newer = write(state, 'n3', 'Second');
    app.setItem(WHOLE, at(newer));
    disk.killAfter(Number.POSITIVE_INFINITY);
    app.flushPendingWrites();
    app.writeWhole();
    expect(load(disk)?.state).toEqual(newer);
  });

  it('saves a sentence without writing the library again', () => {
    const { disk, app, state } = begun();
    const next = write(state, 'n7', 'A sentence.');
    app.setItem(WHOLE, at(next));
    app.flushPendingWrites();

    expect(disk.written).toEqual([{ key: CHANGES, size: expect.any(Number) as number }]);
    expect(disk.written[0].size).toBeLessThan(200);
    expect(load(disk)).toEqual(at(next));
  });

  it('keeps every change of a long session, and what was taken back', () => {
    const { disk, app, state } = begun();
    let next = state;
    for (let index = 0; index < 20; index += 1) {
      next = write(next, `n${index}`, `Edit ${index}`);
      app.setItem(WHOLE, at(next));
      app.flushPendingWrites();
      expect(load(disk)).toEqual(at(next));
    }
    app.setItem(WHOLE, at(state));
    app.flushPendingWrites();
    expect(load(disk)).toEqual(at(state));
  });

  it('goes on from the changes after a restart', () => {
    const { disk, app, state } = begun();
    app.setItem(WHOLE, at(write(state, 'n1', 'Before the restart.')));
    app.flushPendingWrites();

    const again = open(disk);
    const loaded = again.getItem(WHOLE) as { state: Library };
    const next = write(loaded.state, 'n2', 'After the restart.');
    disk.written.length = 0;
    again.setItem(WHOLE, at(next));
    again.flushPendingWrites();
    expect(disk.written.map(({ key }) => key)).toEqual([CHANGES]);
    expect(load(disk)).toEqual(at(next));
  });

  it('writes nothing again after opening the app without a change', () => {
    const { disk, app, state } = begun();
    app.setItem(WHOLE, at(write(state, 'n1', 'Saved.')));
    app.flushPendingWrites();
    disk.written.length = 0;

    const again = open(disk);
    const loaded = again.getItem(WHOLE) as { state: Library };
    again.setItem(WHOLE, at({ ...loaded.state }));
    again.flushPendingWrites();
    expect(disk.written).toEqual([]);
  });

  it('writes the library whole once the changes are a good part of it', () => {
    const { disk, app, state } = begun();
    app.setItem(WHOLE, at({ ...state, notes: state.notes.map((note) => ({ ...note, content: `${note.content}!` })) }));
    app.flushPendingWrites();
    expect(disk.written.map(({ key }) => key)).toEqual([WHOLE]);
    expect(disk.data.has(CHANGES)).toBe(false);
  });

  it('writes the library whole in the background, and only when something changed', () => {
    const { disk, app, state } = begun();
    app.writeWhole();
    expect(disk.written).toEqual([]);

    const next = write(state, 'n3', 'On its way out.');
    app.setItem(WHOLE, at(next));
    app.flushPendingWrites();
    const last = write(next, 'n4', 'Still waiting.');
    app.setItem(WHOLE, at(last));
    app.writeWhole();
    expect(loadWithOldApp(disk).state).toEqual(last);
    expect(disk.data.has(CHANGES)).toBe(false);

    disk.written.length = 0;
    app.writeWhole();
    expect(disk.written).toEqual([]);
    jest.runAllTimers();
    expect(disk.written).toEqual([]);
  });

  it('loses no saved word when the app is killed before any one of its writes', () => {
    // Every save, a trip to the background, more saves, and a change too large to keep apart.
    const run = (disk: Disk, onSaved: (state: Library) => void) => {
      const app = open(disk);
      let state = (app.getItem(WHOLE) as { state: Library } | null)?.state ?? start();
      const save = (next: Library, whole = false) => {
        app.setItem(WHOLE, at(next));
        if (whole) app.writeWhole();
        else app.flushPendingWrites();
        state = next;
        onSaved(next);
      };
      save({ ...state });
      save(write(state, 'n1', 'One.'));
      save(write(state, 'n2', 'Two.'));
      save(write(state, 'n1', 'One again.'), true);
      save(write(state, 'n3', 'Three.'));
      save({ ...state, notes: state.notes.slice(1) });
      save({ ...state, series: [...state.series, { id: 't', days: start().series[0].days }] });
      save(write(state, 'n5', 'Five.'));
    };

    let killedRuns = 0;
    for (let writes = 0; ; writes += 1) {
      const disk = makeDisk();
      disk.killAfter(writes);
      let saved: Library | null = null;
      let isFinished = true;
      try {
        run(disk, (state) => { saved = state; });
      } catch (error) {
        if (!(error instanceof Killed)) throw error;
        isFinished = false;
        killedRuns += 1;
      }
      disk.killAfter(Number.POSITIVE_INFINITY);
      const found = load(disk)?.state ?? null;
      // What was saved is there. The write that was cut off may have made it too, never half of it.
      if (JSON.stringify(found) !== JSON.stringify(saved)) {
        const next: Library[] = [];
        const full = makeDisk();
        let reached = false;
        run(full, (state) => {
          if (reached && next.length === 0) next.push(state);
          if (JSON.stringify(state) === JSON.stringify(saved)) reached = true;
        });
        expect(found).toEqual(next[0]);
      }
      if (isFinished) break;
    }
    expect(killedRuns).toBeGreaterThan(8);
  });

  it('opens a library from before this change, and writes it whole once', () => {
    const state = start();
    const disk = makeDisk({ [WHOLE]: JSON.stringify(at(state)) });
    const app = open(disk);
    expect(app.getItem(WHOLE)).toEqual(at(state));
    const next = write(state, 'n1', 'First.');
    app.setItem(WHOLE, at(next));
    app.flushPendingWrites();
    const last = write(next, 'n1', 'Second.');
    app.setItem(WHOLE, at(last));
    app.flushPendingWrites();
    expect(disk.written.map(({ key }) => key)).toEqual([WHOLE, CHANGES]);
    expect(load(disk)).toEqual(at(last));
  });

  it('writes the library whole after an update moved it to a new version', () => {
    const { disk, app, state } = begun();
    app.setItem(WHOLE, at(write(state, 'n1', 'Before the update.')));
    app.flushPendingWrites();

    const updated = open(disk);
    const loaded = updated.getItem(WHOLE) as { state: Library; version: number };
    expect(loaded.version).toBe(VERSION);
    expect(loaded.state.notes[1].content).toBe('Before the update.');
    disk.written.length = 0;
    updated.setItem(WHOLE, at({ ...loaded.state, theme: 'light' }, VERSION + 1));
    updated.flushPendingWrites();
    expect(disk.written.map(({ key }) => key)).toEqual([WHOLE]);
    expect(load(disk)?.version).toBe(VERSION + 1);
  });

  it('never lays changes over what an older version of the app wrote since', () => {
    const { disk, app, state } = begun();
    app.setItem(WHOLE, at(write(state, 'n1', 'From the new version.')));
    app.flushPendingWrites();

    const old = createDebouncedJSONStorage<Library>(disk.storage);
    const seen = old.getItem(WHOLE) as { state: Library };
    const written = write(seen.state, 'n2', 'From the old version.');
    old.setItem(WHOLE, at(written));
    old.flushPendingWrites();

    const onLost = jest.fn();
    expect(load(disk, onLost)).toEqual(at(written));
    // What only the changes held has to come from the server.
    expect(onLost).toHaveBeenCalledTimes(1);
  });

  it('keeps the library when reading the changes throws', () => {
    const { disk, app, state } = begun();
    app.setItem(WHOLE, at(write(state, 'n1', 'Lost.')));
    app.flushPendingWrites();
    const { getItem } = disk.storage;
    disk.storage.getItem = (key) => { if (key === CHANGES) throw new Error('native'); return getItem(key); };

    const onLost = jest.fn();
    expect(load(disk, onLost)).toEqual(at(state));
    expect(onLost).toHaveBeenCalledTimes(1);
  });

  it('opens the library and says so when the changes cannot be read', () => {
    const { disk, app, state } = begun();
    app.setItem(WHOLE, at(write(state, 'n1', 'Lost.')));
    app.flushPendingWrites();
    disk.data.set(CHANGES, disk.data.get(CHANGES)!.slice(0, 60));

    const onLost = jest.fn();
    expect(load(disk, onLost)).toEqual(at(state));
    expect(onLost).toHaveBeenCalledTimes(1);
  });

  it('writes the library whole when it was removed behind its back', () => {
    const { disk, app, state } = begun();
    disk.data.clear();
    app.setItem(WHOLE, at(write(state, 'n1', 'After a reset.')));
    app.flushPendingWrites();
    expect(load(disk)?.state.notes[1].content).toBe('After a reset.');
  });

  it('removes the changes with the library', () => {
    const { disk, app, state } = begun();
    app.setItem(WHOLE, at(write(state, 'n1', 'x')));
    app.flushPendingWrites();
    app.removeItem(WHOLE);
    expect(disk.data.size).toBe(0);
  });

  it('writes the library whole after changes that could not be written', () => {
    const { disk, app, state } = begun();
    const next = write(state, 'n1', 'Disk full.');
    disk.killAfter(0);
    app.setItem(WHOLE, at(next));
    expect(() => app.flushPendingWrites()).toThrow(Killed);
    expect(load(disk)).toEqual(at(state));
    disk.killAfter(Number.POSITIVE_INFINITY);
    app.setItem(WHOLE, at(next));
    app.flushPendingWrites();
    expect(load(disk)).toEqual(at(next));
  });

  it('says so when a saved list was changed in place next to a real change', () => {
    const { app, state } = begun();
    state.series[0].days[0].text = 'Changed in place.';
    app.setItem(WHOLE, at(write(state, 'n1', 'A real change.')));
    expect(() => app.flushPendingWrites()).toThrow('changed in place');
  });
});
