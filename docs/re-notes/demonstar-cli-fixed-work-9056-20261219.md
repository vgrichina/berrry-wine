# DemonStar CLI fixed-work preparation 9056 — 2026-12-19

**UNREADY: the one ordinary CLI discovery run crashed at batch 2656, before
gameplay, with `MIDI SysEx transport unsupported: internal TinySynth unavailable`.**
No gameplay snapshot or complete WARP was produced. This is new corpus
preparation for goal `T-797f7d86`, not acceptance of 9040 or a recorder framework.
Evidence: `scratch/runs/demonstar-cli-fixed-work-9056-20261219/`.

## Source, media and environment

Strict initial pull succeeded on main at
`c2579b2f80eefc7e0eb8a85a99424bb4efef0af9`. The source-view preload reads
tracked runtime/compiler/build/tool files from that exact Git commit, with
an **empty owned code overlay**; canonical callback-review enumeration excludes
foreign untracked reviews. No checkout copy, branch, worktree or foreign edits
were used. The existing CLI `getAssetFiles` already resolves and validates
`localFileManifest`; no loading change was needed.

The full Node **24.18.1** build ran under `/tmp/wine-build.lock` and passed.
The module, map and compiler facts were retained coherently while the lock was
held. `provenance.json` verifies all **163** compiler inputs and the module.
Module SHA-256:
`c76d9c9b05b41f13baa221800ddae04e9b6d66fe0803655d8ec469ba4212ed03`.
`module.json` retains exact sizes and hashes for all three artifacts; per-process
source logs retain the actual Git-backed reads. No interpreter or CPU lever
was changed.

`tools/recover-demonstar-shareware.cjs --check` rehashed the complete registered
**17-file, 17,291,763-byte** installed tree before and after the run. The original
installer also retained its recorded size and SHA-256. Original paths, bytes,
settings and evaluation deadline were preserved; no installer was replayed.
The calendar origin was explicitly the current launch date, epoch milliseconds
`1797654883560` (2026-12-19), rather than the CLI's default 1999 calendar. This
does not grant a new evaluation period. No saves, registry, clock/trial reset,
game configuration or audio/quality change was imported.

## The single route discovery

The [preparation recipe](../perf/recipes/demonstar_shareware/fixed-work-9056/README.md)
records the full command. It used the ordinary registered app, maintained
`tools/ctl.js`, `--branch-clock`, default service clock/cooperative scheduler,
20,000-block batches, `--frozen`, `--control=19056`, `--no-close`,
`--max-seconds=580` and finite outer native supervision of600 seconds.
The single ordinary guest reserved emulator slot1. No control lease or
snapshot session was armed; no fake callback or headless audio substitute
was installed.

The CLI reported the validated default3-eager/13-lazy companion policy,
correct working directory and successful IFC22.dll initialization. The entire
control plan was:

1. `step 100`, successful batch100; capture `route/start.png`.
2. `step 1000`, successful batch1100; capture `route/b1100.png`.
3. After personally inspecting both empty teal640×480 desktops, `step 10000`.
   This command failed with socket hangup. The immediately following PNG
   request refused with connection refused and wrote no image. No later
   endpoint contact occurred.

There were **zero guest keyboard/mouse inputs**. The first two PNGs are identical
empty desktops, not title/LEVEL01 or gameplay evidence. A public window-create
log then names `DemonStar v4.04 Shareware`; the host throws the MIDI error at
batch2656. The CLI's automatic crash diagnostics are retained verbatim but
were not used for guest disassembly, code/data analysis, targeted guest-memory
inspection or patching. This work concerns only Windows98 guest compatibility
and performance, not real-user capture or security research.

`route/native/receipt.json` reports normal process **exit1**, no signal,
no supervisor termination, no leaks, and no disk trigger. The sampled minimum
free disk was **1,841,946,624 bytes**, above the1.6GB run guard and1.5GB owner
floor. Available RAM exceeded2.5GB before launch. The terminal PID/token audit
and free-lock check are retained. The failed scope is closed. No unchanged
retry, second original route, snapshot capture or verifier branch followed.

## Precise blocker and qualification limits

The production host's `midi_header` operation3 calls `_midiOutEnsureTiny` and
explicitly throws if there is no internal TinySynth receiver. That helper needs
both a synth constructor and an audio context. The observed headless route
reached that explicit unsupported-backend case; no inference is made about
guest MIDI payload contents or an API implementation defect in the browser.
The existing authored public `test-midi-out-long-msg.js` deliberately verifies
that this case fails without falsely setting DONE. The real-receiver public
SysEx test, registration test and MIDI stop neighbor also passed under the
canonical Node24 source view. See `checks.json` and `checks/output.log`.

No code repair was attempted: adding a maintained CLI MIDI receiver with real
state/audio semantics requires its own implementation and baselineFAIL/fixedPASS
work. Merely swallowing SysEx, falsely completing the callback, disabling music,
changing audio settings or substituting a fake receiver would not qualify this
task. A later authorized fix must preserve defaults and re-establish the
ordinary CLI route before declaring useful capture boundaries.

Because discovery failed before gameplay, there is no feasible observed LEVEL01
start boundary or presentation denominator to declare. Snapshot attempts0,
WARP attempts0, verifier branches0, complete END/transport manifests0,
qualified replay recipes0. API/presents/PNG/full-memory/all-mutable-globals
equality is **not established**. No failed capture window was shortened, no
snapshot refusal was bypassed, and no snapshot codec defect is alleged.

The new maintained preparation validates as **one preparation, zero recipes,
targetMet:false**. No CPU/instruction measurement or performance claim was made.
No eligible multi-game batch was assembled; measurements remain pending.
Benchmark box ID, state, expiry, creation/deletion times and stop receipt are
all **null** because none was created.

All foreign WIP, Speedy9048 artifacts, frozen actions/media, recovery maps,
patches, RAW donors and root0358/0400/idle0408 archives were preserved. Only the
new named documentation/preparation files are published. Evidence stays ignored;
`result.json` is written last after publication, Telegram outcome and exact
ownership release.
