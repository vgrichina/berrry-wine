# Claw current level gameplay capture — 2026-12-05

Run `scratch/runs/claw-current-level-gameplay-20261205T202844/` personally
verified useful La Roca movement, jumping, sword destruction of a crate,
coin pickup **score 0 → 100 → 300**, and pistol ammunition **10 → 09**.
Health remained **100**. No enemy defeat or level completion is claimed.
These are ordinary guest controls implementing Windows emulator compatibility;
they do not capture real-user input. No emulator or controller source changed.

The registered `captain_claw_demo` uses the original installed EXE/REZ/Miles
DLL, with all three SHA-256 pins verified before and after. The retained base
module is `15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`;
its snapshot twin is retained separately. The source identity, tracked binary
diffs, loaded runtime file hashes and new runtime file patch are retained.
Historical canonical recipe and media remain unchanged.

The historical normal snapshot refused the exact module identity check:
saved base `cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04`
differs from the tested base above. It was never edited. One ordinary startup
reached the menu at 500, clicked Single Player, then saved a quiet checkpoint
at **1700**, exactly aligned with WARP start. A second fresh game normally
restored this checkpoint: all **512 MiB** and **4,411 mutable globals in each
of two instances** matched the original start endpoint exactly. Both games
quit normally with exit 0 and both output streams drained; their native
supervisors reported no leaks. No failed game or identical startup retry.

The harmless actual CLI fixture ran first, saved normally, then restored in
a fresh process with identical start memory and globals. Every scope used a
persistent nonce, serialized ACKs and at most **five total guest steps per
ACK**. Input was balanced. In both fixture and game recordings, END and both
memory/global endpoint records were present and the WARP/globals writer file
descriptors were closed **before** ordinary quit. The games used finite
580-second CLI, 590-second runtime, 180-second admission and 775-second overall
guards, the global weighted flock slots, and a disk guard above the owner's
1.5 GB floor.

The gameplay WARP spans **1700–1800**, **10,000 guest milliseconds**, **100
actual DirectX presentation events** and **500 replay run calls**. Independent
V8 and SpiderMonkey strict FULL verification passed at **both endpoints**,
checking every memory byte and every mutable global in both instances, with
no settings, flush, loose matching or cross-build substitution. The strict
shell uses `now() => 0`; this is correctness evidence, not CPU measurement.

The isolated canonical entry is:

```text
scratch/perf-suite/claw-current-level-gameplay-20261205/captain_claw_demo/recipe.json
```

`loadRecipe`, `projectCapture` and `loadSuite` all passed. Recipe SHA-256:
`7e8d102a6ba1162f36c98a03fcdbd02386ac5b06b9ef7266b77b31b03cb2cb75`.
Its evidence paths are contained and hash-pinned; hardlink aliases retain
the unique artifacts without duplicating media or source trees. The existing
`scratch/perf-suite/captain_claw_demo/recipe.json` was not replaced. The new
`current-level-gameplay-20261205.json` points to the isolated capture.

Recovery uses the recorded Git identity plus `source.patch.gz` and
`new-runtime.patch.gz`, the three registered media paths/pins, the unique
`current.wasm` and `snapshot.wasm`, and `control.cjs`/`launch.cjs` in the run.
`strict.cjs` reproduces both engine checks against the retained recording;
`qualification.json`, `normal-restore-proof.json`, `control-audit.json`,
`boundaries.json` and the selected named PNGs carry the reviewed evidence.
The initial setup path error occurred before guest launch and was corrected;
it was not a guest failure. No shared supervision files or prior Disciples
rejected action/files were touched.

CPU remains **null**, pending a quiet-host benchmark. No quiet box or worker
was created; box ID/state/expiry/create time/stop receipt are all null.

Validation: the author ran both actual fixture scopes, both original game
scopes, both strict engine checks, input/exit/media/old-canonical audits,
canonical suite loading/projection, owned documentation whitespace checks,
and `flock -w 120 /tmp/wine-build.lock bash tools/build.sh` successfully.
Only these documentation files are committed; runtime evidence is ignored.
