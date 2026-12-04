# MDK2 bounded current startup — 2026-12-04

**Current original startup and first compatibility boundary: UNKNOWN.** The
single launch attempt failed in host orchestration before spawning the runner.
There is no guest lookup, NULL return, trap, window, context, worker-resume or
PNG observation. This does not reinstate the historical GL-name rejection
claim. The [current static inventory](mdk2-current-gl-startup-gaps-20261204.md)
remains source evidence, with original startup still unobserved by this task.

Evidence: `scratch/runs/20261204-mdk2-bounded-current-startup/`.
This was original Windows game emulator compatibility work, using guest API
tracing only. All existing source, host, manifests and media were read-only;
no input, snapshot, download, remote box or additional game route ran.

## Pairing established before the attempt

The existing canonical module was admitted under `/tmp/wine-build.lock` and
copied to immutable run-owned `current.wasm` before releasing that lock:

- SHA-256 `6de09a65ae03c73a6230e7e5a8f3bed4a115efe9ab235bc04e80f3e2b2668103`,
  2,629,457 bytes, canonical tail-call artifact.
- Its copied `watx-facts.json` names all 152 WAT/WATX source inputs; all matched
  at admission. Its recorded compiler and byte-producing build fingerprints
  also matched the current compiler/build files. This task did not build.
- Recovery anchor: Git `21b81dcffc7c991d4a3348da72192ead7c662fe8` plus
  `source-host.patch`, including relevant foreign WIP and untracked library
  additions as evidence only. None was staged or adopted.
- `pins.json` records 1,889 source/build/host recovery paths. Reconstruction
  using an isolated temporary Git index, the anchor and binary patch reproduced
  every pinned byte hash (`recovery-verification.json`). No checkout, clone,
  worktree or source-tree snapshot was created. The temporary index was removed.

These are the inputs recorded as producing the retained module and the host
bytes prepared for consumption. **No runner consumed this module or host
pairing.** The intended preload would check actual synchronous file/CommonJS
reads and actual WebAssembly compilation against the admitted pins, but it
never executed. No runtime consumption record exists. Subsequent unrelated
source edits do not change the retained module identity; its source recipe
is the recorded anchor plus patch, rather than a requirement that the shared
tree stay frozen. `host.js` remained available to its H3 integration owner.

`media-pins.json` records the manifest, its 27 local companion paths and the
separate registered executable, including sizes and full SHA-256 identities.
The executable is 761,856 bytes, SHA-256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`;
`scripts.zip` is
`cfdae6e7d02b1823a59d0b85aa8eaca2f057dbb27e7b86d9a7199fc069f642d8`.
The existing launcher-origin config was retained unchanged. No media was copied
or written. Recover original local media using the canonical
[MDK2 source/install recipe](mdk2-demo.md#source) and verify these pins; this
task performed no acquisition.

## Intended bounded scope and actual launch failure

The admitted runner supports the options retained literally in `command.json`:
registered `mdk2_demo`, direct `mdk2Main.exe`, guest cwd `c:\mdk2demo`,
`--no-build --wasm=<retained-current.wasm> --no-threads`, software GL,
100000-block batches, 200 ms ticks, ten batches / 90 seconds maximum.
Only LoadLibraryA, GetProcAddress, SuspendThread, ResumeThread,
wglCreateContext and wglMakeCurrent were selected for API tracing, with bounded
lookup/library strings through batch ten and one requested final PNG.
`observe.cjs` was prepared to retain named authoritative API returns and stop
synchronously on the first selected failure. It did not execute.

`launch.cjs` acquired one nonblocking weighted slot (default 512 MiB;
no `bigMemory` registration) and requested native supervision with independent
100-second runtime / 110-second cleanup deadlines, three-second termination
grace and a 6,000,000,000-byte disk floor sampled every 250 ms.

The invocation returned status **1** before the supervised wrapper spawned:
`The argument 'stdio' is invalid. Received WriteStream { fd: null, ... }`.
The launcher created log streams and passed them to `native-supervise.cjs`
before their asynchronous file opens completed. Node rejected the stdio
vector while preparing `cp.spawn`. `launch-error.json` retains the exact stack.
There is no supervisor receipt, pipe receipt, observer exit, WebAssembly
compilation receipt or API log. Both output files are zero bytes. An earlier
media-pin preparation path-key error was corrected before this sole launch
attempt; it did not invoke the runner either.

This setup failure closes the scope. It was not retried. Actual guest exit,
stdout EOF and stderr EOF are **null**, because no guest runner existed;
empty files are not EOF or guest-execution proof. The lock holder PID 632877
exited and was absent on closure; `lock-released.json` records release of
slot 1. There was no supervised process tree to clean up. Recorded free disk
was above 10 GB at admission and closure; no runtime monitoring samples exist.
Box ID, state, expiry and stop receipt are all **null**.

## Concrete prerequisite

Before a separately authorized observation, correct the launcher to open its
log descriptors synchronously (or await both stream opens) before calling the
native supervisor, and verify that stdio/exit/both-EOF cleanup path with a
finite non-game child. Preserve the same current module/source recovery and
record the host bytes actually consumed by that future runner. This task made
no source or supervisor repair and did not open a second original scope.

Lookup completion, first failed guest API/arguments, window creation, context
creation/bind and suspended file-worker resume are all **UNKNOWN**. No current
GL semantic defect or gameplay conclusion follows from this orchestration
failure; the screenshot was unavailable.
