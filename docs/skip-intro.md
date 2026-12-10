## Skipping intros (`skipIntro`)

Logo movies and attract flybys cost minutes of wall clock per headless run,
and every one of them is something a Windows user skips without thinking:
a flag in a shortcut, an INI line, a keypress. An app's `skipIntro` entry in
`lib/apps.js` records how the game itself lets a user do that, and the hosts
apply it.

### Preference order

1. **The game's own option.** A command-line flag or map URL, an INI key
   (`files: [{ url, vfsPaths, iniSet }]`, an edit of the game's own INI that
   replaces the app's copy of that path), or a registry value
   (`startupRegistry`). Method `args` / `ini` / `registry`.
2. **A keypress the game honours**, timed to the video's frames rather than a
   guessed batch. Method `input`.
3. A missing video file the game silently skips -- only through the app's own
   manifest, never by deleting media. Not used by any entry yet.
4. Never a faster or faked guest clock: that changes gameplay, not the intro.

### The entry

```js
skipIntro: {
  method: 'input',                       // args | ini | registry | input
  why: 'Esc during the logo goes straight to the main menu',
  args: '...',                           // appended to the app's args
  startupRegistry: [...], startupIni: [...], files: [...],
  input: 'P40+0:keydown:27,P40+20:keyup:27',
}
```

`input` uses `--input` syntax with a trigger in place of the batch:
`P<n>+<d>` is `d` batches after the guest's `n`th presented frame, or a bare
batch number. A presented frame is a DirectDraw, Glide or GPU (GL/D3D)
present as `lib/host-imports.js` reports it; GDI flushes are not counted,
because a launcher, log or splash window flushes many times before any video
and would make `n` meaningless. The trigger line is logged:
`[skip-intro] present #40 at batch 1234: keydown:27 at batch 1234`.

`D<n>+<d>` is `d` batches after the main thread's `n`th DirectInput device
read (`GetDeviceState` or `GetDeviceData`, any result; WAT export
`get_di_device_reads`, read at the top of each batch). It is for a waiting
state that presents nothing but polls input every frame: GTA III's logo
states would show a DirectShow movie we do not have, so they present no
frame, yet read the DirectInput mouse once per frame, and the first read of
the run is the first logo frame. Logged as
`[skip-intro] dinput read #3 at batch 1102: keyup:13 at batch 1102`. Put a
press and its release on different reads, so the game sees the key down on
one poll and up on a later one.
`lib/apps.js` `resolveSkipIntro` validates the entry (both hosts call it);
`test/test-skip-intro.js` checks every entry and the runner's behaviour,
`test/test-skip-intro-dinput.js` the DirectInput-read trigger.

### Where it applies

- **`test/run.js`: on by default** for a registered `--app`, announced by one
  `[skip-intro] <app>: <method> -- <why>` line.
  - `--no-skip-intro` keeps the real intro (intro/cutscene workloads).
  - **An explicit `--input` turns the whole skip off** -- flags, INI and
    registry too -- because a scripted route is timed against the real boot.
    Every existing test route and every `tools/perf-release-workloads.json`
    workload carries one, so none of them changed. `--skip-intro` applies it
    beside `--input` anyway.
  - After `--snapshot-load` the presses never run (the restore is already past
    the intro); a snapshot fingerprints the command line, so load with the
    same skip flags you saved with.
  - An explicit `--args=` replaces both the app's and the skip's arguments.
- **Browser: on by default** (owner-approved 2026-12-10). Only the levers a
  player sets before launch apply in the page: arguments, INI and registry
  values. Scripted presses never do (lib/browser-shell.js `browserSkipIntro`
  drops them, so the Deus Ex demo's Esc-only entry is a no-op there and the
  player presses Esc). `?skip-intro=0` (or `false`/`off`/`no`) or
  `?no-skip-intro` keeps the intro for one page load; a bare `?skip-intro`
  forces it; otherwise the launcher's **Skip intro** checkbox (debug options
  row, stored as `wine-assembly.skip-intro` = `'0'` when unchecked) decides.
  `test/test-skip-intro.js` section 3b pins all of this.

### Measuring startup

`node tools/startup-phases.js --out=DIR [--every-ms=1000] -- <run.js args>`
runs one `test/run.js` launch, captures the canvas every wall second through
`--control-stdin`, and splits the wall clock at the loader's own log lines:

| phase | from -> to |
|---|---|
| node+compile | spawn -> `PE loaded` (node start, wasm compile/instantiate) |
| vfs | -> `[files] policy` (file mapping, VFS mount) |
| dll-load | -> `After patching` (DLL loads, relocs, imports) |
| dllmain | the first `Calling DllMain` burst |
| guest-init | -> first shown `[ShowWindow]` |
| window->frame | -> first non-blank capture after the window |

`DIR/phases.json` keeps every capture's md5, so the first menu frame is found
by looking only at the distinct-picture transitions.

### Per app (2026-12-10, box, `--no-threads`, wall s from spawn)

Evidence: `scratch/runs/20261210T1230Z-skip-intro/`. The game's re-note has
the detail.

| app | entry | before -> after |
|---|---|---|
| deus_ex_demo | `input`: Esc at present #8 | menu never (the 3D logo loops; still logo at 300 s) -> menu by 16 s |
| gta3 (local, laptop) | `input`: Enter down/up at DirectInput reads 1/3 and 5/7 | blank logo window forever (0 presents in 100000 batches) -> main menu by batch ~6000, 23 s run (2026-12-10, `scratch/runs/20261210T1945Z-gta3-skip/`) |
| unreal_special_demo | `args`: `Nyleve.unr?game=UnrealI.SinglePlayer` first | flyby + "Press ESC" from ~10 s -> Nyleve gameplay by 16-20 s, no flyby |
| diablo_shareware | none (measured) | Esc on the logo: menu 5.0 -> 4.0 s; too small to shift 5 perf tools' windows |
| heroes3_demo | none (measured) | menu ~8 s; `Show Intro=0` and early clicks changed nothing |
| quake3_demo | none | menu ~5 s; the gray span is engine init, Esc does nothing |
| ut2003_demo | none, blocked | crashes headless at ~13 s (software D3D9 `missing vertex input v3`) |

Already skipped by the base config: quake2_demo (`+menu_main`, menu ~1 s),
halflife_uplink (menu ~2 s), pirates_2004 (`SkipIntro = 1` in its
Config.ini), captain_claw_demo (`Skip Logo Movies`), starcraft_shareware
(`ophelia terran1` jumps past the videos), ut348_demo (`FirstRun`). No intro:
heroes2_demo, diablo_demo, diablo2_demo (title splash 2 s, auto-advances).
Not reached headless for reasons other than an intro: caesar3_demo (title
waits for a click), crusaders_mm_demo ("use the DLL?" prompt),
spelunky_classic (GM loader image for 60 s), spelunky_classic_hd (Direct3D
device creation fails).

Candidates with a game-side lever, not yet wired: thief2_demo and
system_shock2_demo (Dark engine `skip_intro` in `cam_ext.cfg`, a
sectionless config that the `files` INI lever cannot edit yet),
trespasser_demo (`NoVideo`), battlezone_demo (`IntroMovie`), and the
Bink/Smacker logo games (morrowind, arcanum, oni, pharaoh, starlancer,
homeworld, disciples2, heretic2, i76, expendable), which take Esc on a
present trigger once someone measures their present counts.
