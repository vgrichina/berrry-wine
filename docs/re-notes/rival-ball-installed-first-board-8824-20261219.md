# Rival Ball genuine install / first board, bounded8824 — 2026-12-19

Evidence: `scratch/runs/rival-ball-installed-first-board-8824-20261219/`.
Parent authentication and retained recovery recipe:
[`rival-ball-demo-8800-20261219.md`](rival-ball-demo-8800-20261219.md).

**One genuine publisher installer ran. Installation did not complete.** The
first observed blocker is an incomplete **Choose Start Menu Folder** page:
its body was blank, then displayed stale destination-directory controls.
Clicking Install and pressing Enter did not advance it. Cancel produced no
observed completion before the emulator was stopped. No game executable ran.
The actual API cause is **UNKNOWN**; no speculative repair or second original
was attempted. This is runtime evidence, unlike parent8800's resource-only
blocker, but is not proof of actual Windows 98 compatibility or incompatibility.

## Protected fixture and scope

The single retained parent package, `Rival Ball Demo Install.exe`, was reused
without downloading, copying assets, extracting a replacement executable or
mounting the earlier inspection extraction:

- 6,144,240 bytes; SHA-256
  `451bd58080e4afa7e08fb02116cfd8d303777c3271864e6a876706228d01f5cf`.
- Parent's complete 41-member NSIS3 closure, archive integrity result,
  acquisition-body pins and README/licence hashes rechecked.
- Maintained classic publisher demo: README 1.5.7, January 2017; 1.5.6 history
  documents the Win9x SHFolder fix. That history is not execution proof.
- Licence prohibits reverse engineering code/data/levels. Observations here
  are ordinary UI and emulator host/API metadata solely for Win98 emulator
  compatibility. No guest disassembly, memory dump, patch or file-content
  inspection was used in this runtime investigation.

`app.json` mounts only that original installer at
`C:\Downloads\Rival Ball Demo Install.exe`, with `C:\Downloads` as the working
directory. There were no silent switches, settings/registry/save seeds,
borrowed game state, paid boards, accounts, online or multiplayer tests,
mods, ports, Wine reference runs or public deployment. Component selection,
desktop-shortcut choice and destination were left at their installer defaults.

## Build, admission and preparation failure

Main was pulled first. The pinned source was
`3bd4c55d4a7867b84104d1801a19d24834d3cc74`. The newly published Glide change
made the retained Fury module ineligible: its compiler inputs no longer all
matched. It was not used for a guest run.

An early browser preparation was mistakenly started before the pin check had
succeeded. It failed on the missing local app manifest, before any guest
launch. `preparation-closed/` preserves its native exit1/no-leak receipt and
normal Chrome exit0. No stale endpoint was contacted afterward. Separately,
invoking the parent verification helper regenerated only its `dedup-audit.json`
diagnostic timestamp/output; protected package/document/module pins remained
unchanged. No undo or further parent write followed.

A new canonical build then passed `flock /tmp/wine-build.lock bash
tools/build.sh` using Node 24.18.1 and the retained Git source-view preload.
All 163 compiler inputs, compiler/build provenance, module and facts verified
inside the lock; the generated-map gate passed. No foreign host, compiler or
Delphi-fold WIP was included. The retained baseline module is 2,914,717 bytes,
SHA-256 `5d2418d167cefbd06523f3e5efd500bbcb7e7aac11738f244a87ed782f81596b`.
`module.json`, `provenance.json`, build logs and served-byte receipts identify
the coherent wasm/map/facts and actual browser source view.

Material headroom had already been recovered independently by task8808.
This task performed no foreign cleanup or CAB action. The original fresh
queue started 01:37:22.674 UTC with an absolute 01:47:22.674 deadline; that
deadline was retained through the preparation correction, never extended.
The genuine run admitted at **01:39:10.903 UTC**, with **2,073,272,320 bytes**
free disk and **5,277,220 KiB** available RAM. All three existing emulator locks
were acquired in ascending, nonblocking order, as required below 2.2 GB.
The 1.95 GB start floor, 2.5 GiB RAM floor, 1.75 GB runtime guard and 1.5 GB
owner floor were preserved.

## Observed route and first failure

The browser used explicit `/opt/google/chrome/chrome`, a new disk-backed
profile/canvas, default rendering/settings, threaded guest execution and
balanced Puppeteer press/release calls. No controller supplied game state.

1. Genuine installer unpacking and Welcome appeared.
2. Next opened the licence; I Agree opened default components.
3. Default components led to the default destination,
   `C:\Program Files\LDA Games\Rival Ball`.
4. Next changed the header to Choose Start Menu Folder, but its body did not
   provide a usable default folder page. Retained named captures show blank
   and stale directory content.
5. Install, Enter and Cancel did not produce observed installation completion.

`host-installation-observation.json` records only host metadata: the guest VFS
contained the installer-extracted temporary `startmenu.dll`; the host loaded
module list contained `system.dll`, `riched20.dll` and `installoptions.dll`,
but no `startmenu.dll`. The sampled worker slice reported empty-message yield15.
No installed Rival Ball game files were observed. These observations locate
the blocked phase; they do not prove which API or plugin contract failed.

**Owner request:** run this exact pinned package on a real Windows VM,
preferably Windows 98, and record the ordinary default route from destination
through Start Menu Folder, Install, Finish and the generated shortcut. Capture
the page controls/default values and any error. That reference is needed
before choosing a narrow compatibility repair; do not infer it from Wine or
bypass the page with extracted files or silent setup.

The native scope exited0 with no tracked leaks. Chrome closed normally with
exit0 and drained streams. The installer required emulator-forced retirement;
its memory was released and guest worker retired. This is **not normal game
Quit**. All tracked child/supervisor PIDs were absent and the owned lock holders
closed. The authoritative runtime disk minimum was **1,964,957,696 bytes**;
the guard never triggered. The temporary profile was removed.

## Recovery and performance

Preserve the parent's package, member manifest, documents and extraction
recipe, and this run's module/map/facts, source-view/build helpers, logs and
named captures. `base.txt` plus `relevant-diff.patch` records the source state;
the foreign diff is diagnostic and was excluded by the canonical source view.
Reproduce preparation with Node24 and the retained preload under the build
lock, verify provenance/pins, then use a **new** bounded native scope and fresh
profile after ordinary resource admission. The closed runtime must not be
reopened or contacted. A second original is reserved for a tested causal
repair, not an unchanged retry.

Installation/Finish/shortcut, default offline board, owned paddle/launch/ball
return, brick/score consequence, normal Quit and actual Windows98 support are
all **UNTESTED**. Performance is **UNREADY**: the separate perf-suite
`game-preparation` entry has zero measurements and refuses measurement
admission. No snapshot, WARP, quiet-box CPU result or FPS claim exists. No
external box was created: ID, state, expiry and stop receipt are all null.
