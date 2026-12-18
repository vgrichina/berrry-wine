# Might and Magic local compatibility corpus

Run `20261217-mm-corpus` verified 18 original media files against their Archive.org
SHA-1 digests. These are retail compatibility fixtures. Keep all media and
extracted files under the ignored `test/binaries/candidates/<id>/` directory.
Each entry in `test/candidate-corpus/manifest.json` lists the original filenames
under `manualMedia`. Supply those files in `source/` before preparation.

| ID | Source | What was verified |
| --- | --- | --- |
| might-magic-classics | [Classics](https://archive.org/details/might-magic-classics) | English DOS I–V and Swords of Xeen extracted from SETUP/data1.cab |
| heroes-1 | [Original CD](https://archive.org/details/HOMMCDROM) | DOS and Windows executables, Windows CD check passed with ISO |
| heroes-4 | [Two discs](https://archive.org/details/heroes-iv-cd-1) | Program Files group spans both discs |
| might-magic-6 | [The Mandate of Heaven](https://archive.org/details/might_and_magic_vi_202209) | Minimum and SpritesHI groups, mixed-mode play disc |
| might-magic-7 | [For Blood and Honor](https://archive.org/details/mmvii) | MODE2 data tracks and split InstallShield files |
| might-magic-8 | [Day of the Destroyer](https://archive.org/details/might-magic-viii-day-destroyer-iso) | CloneCD media, data files spanning multiple cabinets |
| might-magic-9 | [IX](https://archive.org/details/migh-and-magic-ix-2002) | Program Files group across two discs, including WORLDS.REZ |

## Reproduction

```sh
ids=heroes-1,heroes-4,might-magic-6,might-magic-7,might-magic-8,might-magic-9
node tools/fetch-candidate-corpus.js --prepare --id=might-magic-classics,$ids
node tools/toyvm-dos-corpus.js --only=might-magic-1,might-magic-2,might-magic-3,might-magic-4,might-magic-5,might-magic-swords,heroes-1-dos --check
node test/test-cli-candidate-corpus.js --id=$ids
```

The DOS entries follow each group's LAUNCHER.BAT. Run GRAPHSET for I and
Install for III, IV, V and Swords before attempting gameplay. III starts via
Mm3.com. Keep the two Xeen groups separate. Heroes I DOS uses DOS/4GW and
has conflicting basenames in separate directories. DOS checks were static.

## Windows status (run `20261218-mm-corpus-resume`)

| Game | Reached | Stops at |
| --- | --- | --- |
| Heroes I, IV | 500 batches, no crash marker | gameplay not attempted |
| MM6 | DLL loading | Shrinker 3.3 pager in MSS32.DLL |
| MM7 | Emerald Island, 3D view | nothing found yet |
| MM8 | SafeDisc window, batch 4 | SIDT in the SafeDisc loader (0x00426295) |
| MM9 | launcher, then LITHTECH.EXE | SafeDisc loader ~df394b.tmp, batch 794 |

**MM7.** Escape skips the intros, then click New (537,188) and OK (605,450)
on the party screen. More Escapes after loading open the options menu; Return
is at (340,284). Three matched headless runs had the same frame at batch 2500.
By 2900 Up had walked the party off the dock into the guide's welcome text,
and Left had turned the view. Sound, combat, saving and speed are untested.

**MM6.** With the default Windows version Shrinker writes a VxD and opens it
through `\\.\`, which fails with error 2. With `--winver=nt4` it
marks the code pages PAGE_NOACCESS and installs an unhandled exception filter,
apparently to unpack pages on the first access fault. The emulator executes the
zeroed page instead (log 0xCA002E20).

**MM8 and MM9.** SafeDisc is the same class of blocker as the retail install in
[gta3.md](gta3.md). The MM9 corpus check reports STUCK because the launcher is
waiting for a click on Launch (394,47), which runs LITHTECH.EXE.

MM9's second disc has 579 entirely zero-filled sectors between sectors 812 and
10027. They are preserved as zeroes. The second cabinet begins at sector 17023.
The raw images remain unchanged.
