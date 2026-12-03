# Original Civ II Win16: selected procedure entry observed

**One ordinary Enter positively reached original `64:70a4` with both matching
key-message tuples. The next unresolved boundary is GetWindowLong(HWND,4)'s
P. Turn advancement remains UNKNOWN.** This is original Windows guest inspection
solely to determine what the Windows 98 WebAssembly emulator must implement.
No input or emulator implementation change follows from this observation.

Evidence: `scratch/runs/20261202-civ2-win16-selected-procedure-entry-observation/`.
Only this note and that ignored directory were authored. One fresh registered
original TUTORIAL → Washington → Barracks route was run, followed by one
balanced ordinary Enter13 at the earned prompt. No character parameter,
WM_CHAR injection, alternate/repeated Enter, guest write, forced call/repaint,
callback replacement, shared observer change, snapshot, WARP/replay, browser,
download, performance run, box or worker was used. Historical closed endpoints
were never contacted. Runtime occurred on December3 UTC; the assigned run/note
ID retains December2.

## Original and loaded identity

Original `test/binaries/candidates/civilization-2-win16/cd/CIV2/CIV2.EXE` is
1,741,824 bytes, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`.
All350 installed media files matched the retained fixture inventory before
and after. These establish local identity, not external authenticity. Original
media stays at its existing path; recovery uses the maintained Win16 fixture
recipe, without substituting MGE or copying media into evidence.

The actual task map has157 original NE segments. At batch2280, original
segment64 has base `0x4f0000`, limit `0xa1d4`; therefore offset `0x70a4`
resolves anew to guest linear `0x4f70a4`. This agrees with the historical value
but was not inherited from it. Original segment numbers are decimal; offsets
and selectors are hexadecimal. `reply-14.json` and `reply-15.json` retain the
full actual map and loaded-byte checks before and after the observation.

Original entry file offset `0x1456a4` contains
`8cd09045558bec1e8ed883ec6c56578b`; all16 bytes matched loaded memory through
this instance's `g2w`, twice. The original `11:17ef` and `11:143e` prologue
spans also matched, without arming callback/interior probes. These are file,
guest linear and far-pointer domains, not WASM backing offsets. The entry
starts `8cd090`, so the maintained thunk's specific `1e5890` skip predicate
does not apply.

The source-derived parked handle-table read used the compiled facts' process
arena region and current source constants, without invoking an allocator.
At2280 and2380 it read guest handle `0x011f` → host HWND `0x1000b`, also the
sampled focus. `wnd_get_proc_export(0x1000b)` returned `0x020770a4`:
selector `0x0207`, index `0x40`, offset `0x70a4`, the same resolved entry.
These are table samples, not invocation-time selection records.

## Entry tuple and its limit

The single existing value probe was armed only during2280→2380:

```text
0x4f70a4@w[esp+12]|w[esp+10]|w[esp+8]|[esp+4]
```

The fields are HWND, message, wParam and lParam at far callable entry.
There were exactly two positive main-instance hits, one per tuple:

| Entry tuple (hexadecimal) | Hits | Bounded Win16 USER114 observation |
| --- | ---: | --- |
| `011f,0100,000d,001c0001` | 1 | DispatchMessage: HWND011f, WM_KEYDOWN, wParam13, lParam001c0001. |
| `011f,0101,000d,c01c0001` | 1 | DispatchMessage: HWND011f, WM_KEYUP, wParam13, lParamc01c0001. |

USER113 had the same respective tuples. Win16 API logging covered only
2280→2281 and2290→2291. `message-excerpts.json` records actual stdout line
numbers; `observation.json`, original request/reply files and `commands.ndjson`
retain the probe result and exact operations. Keydown13 occurred at2280,
then1+9 batches, keyup13 at2290, then1+9 and80 more batches. Splitting the
ordinary ten-batch intervals bounded logging; no added input was supplied.

This establishes actual selected-procedure entry with the matching arguments,
advancing beyond the previous unresolved dispatch-to-entry boundary. Histogram
keys are unordered and are not immutable enqueue/dispatch correlation IDs.
No wndproc return, GetWindowLong result P, callback field/argument, taken
branch or release store was sampled. The next question is precisely P from
GetWindowLong(HWND,4); this task stopped before that boundary. The prior
callback zero counts remain limited observations, not absence proof. No
interior-probe absence inference or routing-failure claim is made.

I personally viewed all16 retained named captures at640×480. They verify the
documented tutorial load, Washington founding, Barracks selection/acceptance
and earned “End of Turn (Press ENTER)” prompt. Final `after-end-turn-2380.png`
is byte-identical to `map-after-city-2280.png`: 4000 B.C.,50Gold and that prompt
remain. Neither changed turn state nor production completion was observed;
both remain UNKNOWN. The positive entry is not turn success.

## Build, command and actual closure

Tested HEAD `b64272fb0074c70febd7b65c2b244e115588b829` plus retained relevant
binary diff/new-file patches. The ordinary full build passed under the full
`wine-build.lock`, held through actual child closure, postflight and watcher
join. Strict provenance passed before/after with152 compiler inputs and build
fingerprint `12c56c26fba47f674019cdcaa000290b9fee54347062b9b4156aa34b3f30c8d8`.
The retained/current loaded module SHA-256 is
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
facts SHA-256 is
`2c2708c214fec9eafe9dcc72bb39d31ab010aa690060f2dbc6b8553aa10fed25`.
All6091 preflight source pins and350 media identities remained unchanged.
Git plus the retained patches is the source archive; no source tree was copied.

Exact outer command from the repository:

```sh
flock -w 120 /tmp/wine-build.lock node scratch/runs/20261202-civ2-win16-selected-procedure-entry-observation/locked.cjs
```

That helper runs `bash tools/build.sh`, strict checks and maintained
`tools/route-scope.cjs launch` with the task-owned config. `command.json`
records the exact Node20.20.2 CLI vector: registered `--app=civ2_win16`,
`--batch-size=100000 --control-stdin --frozen --max-seconds=350
--max-batches=10000 --quiet-api --quiet-blocks --no-close
--repaint-every=1000000 --no-build`, task-owned `--wasm`,
`--trace-win16 --input=0:set-win16-trace:0 --trace-input-dispatch --value-probe`,
`--clock=batch --tick-ms-per-batch=20`, with
`WA_SKIP_EXE_COMPAT_PATCHES=1`. Weighted slot1 was acquired; no bigMemory flag.

Deadlines were finite and declared before launch: CLI350s/10000batches;
native game370s/cleanup384s; outer375s/cleanup389s, sharing the same absolute
scope bounds. The controller admitted ordinary commands only before315s,
with each ACK allowance clipped to min(60s, remaining absolute action scope).
Quit had at most15s within330s, leaving cleanup reserve. No inherited longer
outer deadline, timeout retry or closed-endpoint contact occurred.

All158 sends received158 ACKs; final batch2380 has no held input.
Explicit quit ACK at00:08:34.239Z was followed by stdin END and an actual
stdin finish event. CLI PID2709506 exited0 with no signal and both EOFs.
Controller, slot, both native scopes, route wrapper, locked wrapper and actual
outer exec all exited0; native receipts report noLeaks. All seven recorded
route/watcher PIDs and both outer shell/flock PIDs were absent. The board
watcher was terminated/joined; the slot and build-lock free probes passed.
No nested failure was suppressed.

The synthetic production-parser tuple control and original/loaded-byte,
command-balance, closure, pin and artifact readback checks are retained.
Native disk guards sampled a minimum8,218,255,360 free bytes, above6GB;
new evidence is below60MB. Only this note is committed with its run ID and
immediately strict pulled/pushed on main. Publication and global/own evidence
check details live in the run; `result.json` is written last. No automatic
review rejection occurred. Box ID/state/expiry/create/delete/stop receipt
are all null. No performance or promotion claim.
