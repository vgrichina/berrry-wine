# Warcraft III Single Player receiver, 2 December 2026

T-121de89c / T-797f7d86; evidence:
`scratch/runs/20261202-warcraft3-singleplayer-receiver/`.
This investigates the Windows emulator behavior required by the original demo.
No emulator fix was justified or made. First mission and performance remain
**preparation only**.

## Reproduction and admission

All five fresh scopes independently checked the predecessor's clean base
`cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04`,
all 152 compiler inputs against current source, and all 12 original media pins
before execution. DirectX source remained committed `cce23b52…`; excluded
GetCaps modules and invalid post-failure S9500 were never executed. The startup
S7500 hash is in each admission. It is not ACR-qualified. Independently deriving
the snapshot twin produced
`3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e`.
Git identities, runtime hashes and binary source diffs accompany each command.
The newer maintained recorder/CLI changes are explicitly listed as drift from
the predecessor's earlier runtime pins.
The final scope's admission preceded another owner's edit to the snapshot
helper; prelaunch hashes and the later observed drift are retained separately.
No per-process loaded-source audit was installed, so these are admission pins,
not a claim that every lazily loaded host file was independently observed.

Use the retained `ordinary-command.json` with the admitted clean base and
startup S7500. Its ordinary input is:

```text
7500:mousemove:300:300,7520:mousemove:546:113,
7560:mousedown:546:113,7600:mouseup:546:113,
7900:keydown:83,7920:keyup:83
```

It uses cooperative threads, software GL/GPS, seed 12189, 20,000 blocks per
batch, default service-clock cadence zero, and bounds of batch 9000 / 300
seconds. Every scope acquired one common weighted slot under the finite native
supervisor. No control endpoint was created or contacted, including closed
18524/18536/18538. A monitor closed each observed null scope promptly instead
of continuing it for later captures or snapshots.

The fresh ordinary scope reproduced **batch 8638**, the same previous block
`0x005740a1`, return `0x005740b0`, and zero ECX/EDX/ESI. I viewed
`ordinary-end.png`: the original menu remains visible with disabled buttons;
this is a failed transition, not gameplay. The first helper trace was externally
SIGTERM-terminated before reaching the lookup; sender is unknown. That scope
was closed and never resumed. Separate fresh helper2, helper3 and helper4
scopes reproduced the failure at batches 8652, 8653 and 8653 respectively.
Batch shifts under instrumentation are not evidence of an optimizer defect.

## What actually supplies the zero

Detailed existing EIP tracing establishes this sequence:

1. Three observed registrations through original `0x6f00d680` name
   `SinglePlayerMenu`, `ProfilePanel`, and `SinglePlayerProfileText`. Heap
   strings were read directly in helper3/helper4, rather than inferred from
   guessed addresses. The registration stores each object at node offset +24.
2. Helper `0x6f00d840` receives `CancelPanel` at runtime `0x00ad5184`, context
   EDX=0. Its lookup `0x6f00d4d0` reaches the name-table miss with creation
   disabled and returns zero. This happens before the final CancelButton miss.
3. The next helper call receives `CancelButton` at runtime `0x00ad4f20`, also
   EDX=0. The lookup reaches original `0x6f00d605`, sees creation disabled,
   and returns EAX=0 at `0x6f00d666`; `0x6f00d84f` tests that zero and
   `0x6f00d85a` returns zero. This is an actual lookup miss, not a nonzero
   lookup node whose object slot is zero.
4. The already identified caller `0x6f2e94ec` retains that result in ESI and
   calls `0x6f013090` with ECX=ESI. The final virtual call at
   `0x6f0130ad` (`call [edx+12]`) reaches EIP zero, as before.

The live name table and the missing-name return path are retained in the
trace. This establishes the origin of the null receiver. It does **not**
establish why construction stopped before later frame registrations, a freed
receiver, or a failing Win32 allocation.

Read-only extraction of the original MPQ's
`UI\FrameDef\Glue\SinglePlayerMenu.fdf` confirms that the first text frame
is followed by `ProfileMessage` and many other children, then `CancelPanel`
and `CancelButton`. Its template is `StandardTitleTextTemplate`, inheriting
`MasterFont` at size 0.015. Recovery commands, hashes and selected structural
facts are retained; extracted media text is recoverable and not duplicated
in the final bundle. The earliest observed construction shortfall is after
`SinglePlayerProfileText`; the first causally wrong emulator contract remains
unresolved. No Windows reference was run.

## API tracing limits and observations

Restoring this startup snapshot restores `api_log_on=0`. Merely specifying
`--trace-api` does not re-enable the WAT API log after restore; early allocator
lines in helper2/helper3 are bootstrap observations, not transition coverage.
Helper4 adds existing `--trace-api-counts`, which makes the current request
re-enable API logging on all instances after restoration. Its retained window
8500..8700 covers the failing transition. The final native scopes have no
performance interpretation.

The relevant reserve/commit calls return nonzero addresses, including reserves
at `0x0e470000`, `0x0e520000`, `0x0e550000`, `0x0e570000` and a commit at
`0x0e5d1000`. The text-frame path resolves `Human`, `Default`, and `MasterFont`
with `_strnicmp` equality. Final TLS reads return `0x0c7e00a8` and
GetLastError returns zero. These calls do not identify an allocator failure;
guest-internal allocator/factory behavior remains to be traced.

One suspicious formatter observation is retained, without a causal claim:
`_vsnprintf` formats `%s-%d-%f` for a font-cache key, returns 21, and the next
`strncmp` sees `Fonts\FRIZQT__.TTF-0-`. The shared formatter has no floating
conversion branch. No float argument/output-buffer boundary was captured here,
and this observation does not yet explain the missing child frames. No
speculative formatter repair was substituted for a demonstrated receiver fix.

## Closure and validation

All five receipts report native exit 143 and `leaked:false`; observed-null
scopes were deliberately stopped, and helper1's external interruption remains
explicitly unknown. Monitor events emitted through Node's signal event produce
`supervisor undefined` in some receipts; the accompanying failure-stop records
identify the actual intentional reason. All tracked PIDs were checked absent.
No failed-scope snapshot was saved. No guest patch, INI/registry edit, silent
success stub, second CRT repair, Wine, Python, worker, benchmark box or deployment
was used. Box ID/state/expiry/create/delete/stop receipt are all null.

The maintained controller's 13 tests pass. A full flock build was attempted;
its callback-census gate detected the concurrently owned
`lib/snapshot/wasm-state.js` change from perf-identity-names. The owner was
notified on the board; this task did not modify that file or its review. A
second full flock build passed after the review update. Both build logs and
the final validation record preserve the actual results. This task's
published change is documentation only, with no source/test ownership taken.

There is no first-mission input review, representative gameplay S+A/C/R,
complete-END strict FULL WARP, all-instance presentation denominator, quiet
benchmark queue, CPU measurement or FPS claim. The perf recipe and blocker
remain explicitly preparation only. `result.json` is written last.
