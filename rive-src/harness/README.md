# Rive filmstrip harness

Deterministic frames of any Today ambience `.riv` with the app's theme colors applied through `ViewModel1`. This is how new scenes get audited against `rive-src/DESIGN-REFERENCE.md`.

The app bundles no Rive scenes any more: Today draws its own moving lands (`DayLand`). The scenes it had are in the repository's history under `assets/rive/`.

1. `./setup.sh` (downloads the runtime and builds the scenes under `rive-src/`).
2. `python3 server.py`, open `http://localhost:8799/film.html`.

## In-house scenes

In-house Rive CLI scenes (`rive-src/today-clouds/`, `rive-src/scenes/*`) are not in the app bundle. Generate the binary from source, then load it from `riv/`.

```sh
# Clouds example — from rive-src/today-clouds
PYTHONPATH=../lib python3 gen.py
PATH="$HOME/.rive/bin:$PATH" rive . --once   # writes build/today-clouds.riv
cp build/today-clouds.riv ../harness/riv/
```

Then in the console: `await film('today-clouds.riv','#C8A55C','#0A0A0A',[0.5,1,2,3,5,8,12,20]); await save('clouds-dark')`. Same pattern for `rive-src/scenes/moon` → `today-moon.riv`, `rive-src/scenes/mountains` → `today-mountains.riv`.

`setup.sh` will also compile and copy those unbundled binaries into `riv/` when the Rive CLI is on `PATH` (or `~/.rive/bin`) or when `build/<name>.riv` already exists.

Headless clips still go through `render-clips.py`, which reads scene directories under `rive-src/` directly (including `today-clouds/`), not the deleted bundled file.

`film` steps the state machine at 1/60 s, so frames are exact and do not depend on the page being visible. The reference strips in `rive-src/reference/` were captured this way on 2026-09-11.
