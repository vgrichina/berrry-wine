# Captain Claw: cleared-platform Left four inspection, 2026-12-03

One fresh original-game launch reproduced the reviewed **2198** scene, then
completed only **Left four batches, release Left, settle two**, captured
**2204**, and explicitly quit. Claw moved approximately **46 pixels left
relative to the visible platform** and remained upright on it. HP/lives/ammo/
score stayed **75 / 2 / 10 / 24,900**. No emulator repair was needed.

Run: `scratch/runs/20261203-claw-cleared-platform-left-four-inspection/`.
This is original Captain Claw gameplay and emulated DirectInput compatibility
engineering inside the Windows 98 WebAssembly emulator. It concerns guest
input, not collection of real user input.

## Personally inspected observations

| Batch | Capture and ordinary input | Observation |
| --- | --- | --- |
| 2198 | Unchanged 58-request non-capture prefix; `current2198.png` | Byte-identical to retained encounter-consequence `clear2198.png`. Claw near screen x330, feet y300, upright beside the small crate. Left platform edge near x154; two stacked crates at right. HUD75/2/10/24900. |
| 2204 | Left down at2198; step4 to2202; Left up; step2; `left2204.png` | Claw near screen x330, feet y300, upright on the same visible platform. Left platform edge now near x200; the small crate and other fixed scene details have shifted right about46 pixels relative to Claw. HUD75/2/10/24900. Quit immediately after personal inspection. |

The displacement is relative to the rendered platform, not a decoded world
coordinate. No new damage, death or life loss is visible in this six-batch
continuation. Earlier damage and respawn belong to the unchanged inherited
route; this does not establish a damage-free route from startup.
The current2198 image was personally inspected before authorizing Left.
The2204 image was personally inspected before quit. Both images are640×480.

This task ends at2204. It establishes a short leftward movement on the visible
platform, not a descent, safe shaft landing, checkpoint, exit or level
completion. The shaft floor remains offscreen and UNKNOWN. No world/camera
origin was inferred from static object candidates. Visible figure absence
does not establish enemy death; the prior static-floor correspondence gap
remains unresolved. No additional jump, attack, movement segment or sweep
followed2198 beyond the specified Left4/release/settle2.

## Configuration and actual identities

Absolute installed Node24.18.1 launched registered `captain_claw_demo` with
its maintained original installed-media manifest, startup registry and
cooperative-thread configuration. Arguments exactly match the retained
prepared configuration:640×480, batch10000, tick100, entropy42,
calendar946684800000, repaint1000000, frozen stdin control, `--no-build`,
`--max-seconds=1900`, `--max-batches=20000`, and the unchanged scheduled input.
The58-request prefix reaches2198 with49 balanced inherited key pairs.

Canonical `build/wine-assembly.wasm` is2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Retained encounter-consequence full ordinary locked-build log and native
receipt verify successful exit0, signal null and `leaked:false`; the log
reports unchanged combined WAT and the canonical module. Those records,
their hashes and the matching historical preflight module pin are retained
as references in `provenance.json`. No build was repeated for this unchanged,
note-only gameplay route. **The current source tree was not wholly rebuilt.**

The original installed EXE/REZ/Miles DLL match the maintained gameplay-test
pins respectively:

- `clawdemo.exe`: `16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376`
- `clawdemo.rez`: `7e9da15bfbeca783f638e2162d2f1184046d6ef0d9c2546f811f3c65089af97c`
- `mss32.dll`: `cc7e8d381b21049175ff25f2f628347718df7c8070661dfb31ec4c71fc47ab85`

The auxiliary comctl32 DLL also matches its prior pin. All four media pins
and the module match before/after hashes. CLI output independently reports
the original EXE entry, eager REZ mount and both DLL loads. No file-read
instrumentation was added; a complete runtime-read ledger is unavailable.

Current CLI frozen enqueue/step/quit behavior and DirectInput injection,
physical-state update and device wake paths were reviewed. Maintained
`test/test-control-session.js` and
`test/test-cli-tick-ms-input.js --source-only` PASS under Node24. These are
synthetic protocol/production-hook checks; the fresh original run supplies
the gameplay observation. Module validity/export inspection also passes.

`provenance.json`, `git-status.txt`, `source-before.json`, `source-after.json`,
`source.diff.gz` and `untracked-source.patch.gz` record actual Git identity,
runtime/WAT pins and relevant foreign WIP. Sampled source pins did not change
across the run; these observations are not a source lease or proof of every
runtime read. Foreign recorder/scanner, host, renderer keyboard and keyboard
fixture WIP remained read-only. No old controller or watcher was executed or
copied. Recovery uses the recorded Git commit plus diffs, existing canonical
module identified by hash, and original media at their recorded paths; no
source-tree, media, module, snapshot or WARP copy was made.

## Protocol, bounds and closure

All **65 requests** have exactly one matching successful raw ACK, including
both captures and explicit quit. The full58-request prefix is unchanged.
The input log matches every scheduled/live key edge: **50 balanced pairs**
total, comprising49 inherited pairs and one new Left pair. Left down executes
at2198 and Left up at2202; final step ACK is2204. A frozen key ACK establishes
queuing; the input log and completed step separately establish injection.

Explicit quit ACK is at06:58:09.804Z, stdin finish at06:58:09.805Z, both
output EOFs at06:58:09.844Z, and actual CLI PID3333956 closes0, signal null,
at06:58:09.845Z. These are distinct observations. Maintained native scope
and outer queue receipts separately exit0, signal null, `leaked:false`, with
no termination trigger. All recorded native descendants are independently
absent. Weighted slot1 was acquired immediately, then released and probed
free; no queue place was yielded.

Independent finite guards were action900s, per-request ACK180s, personal
inspection180s per capture, quit90s, emergency kill950s, native1000s plus30s
cleanup, and outer1100s plus30s cleanup. The CLI retains its1900s limit.
Raw logs are gzip streamed with a2MB raw-output guard; actual raw output was
13,292 bytes. Native disk guards sample every100ms and stop at6.02GB.
Admission observed6,163,369,984 bytes, reserving50MB (5MB evidence cap plus
45MB margin). Minimum native sampled free space was **6,157,783,040 bytes**,
above6GB; intervals between samples are not proved. Shared earlier floor
breaches reported by other workers are not this run's samples.

Only this tested note is published. Ignored evidence remains below5MB,
including exactly two PNG captures, bounded compressed logs, exact command/
ACK/input validation, identity/cleanup and publication receipts. Artifact
hashes are read back and `result.json` is written and hashed last. Historical
global evidence-check errors are reported separately without claiming a
repository-wide pass. Board watcher separately joined with exit143; its
termination sender is UNKNOWN and its process is absent. This does not
change the game's verified normal closure. No owned process, lock, slot or
temporary file is retained.

No second launch, production/test edit, guest patch/write, forced call,
descent, new attack, snapshot/replay, performance measurement, browser,
Boat box, download, foreign cleanup, worker, deployment or rejected-action
retry occurred. Box ID/state/expiry/creation/deletion/stop receipt are all null.
