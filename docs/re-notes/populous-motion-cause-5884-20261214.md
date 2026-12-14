# Populous motion cause 5884: exact discard predicate, cause unresolved

Completed one bounded **read-only** investigation of retained 5880. No new
original launch, calibration, menu attempt, guest execution, fixture, source
change or observer hook. Windows 98 game input compatibility is the sole
purpose of this inspection of the exact demo; no exploit, security work,
real-host input capture, guest patch, installer, license change or redistribution.
Evidence: `scratch/runs/populous-motion-cause-20261214T5884/`.

The retained evidence cannot identify the cause. The useful new result is an
exact **post-DI discard predicate**: after accepting buffered mouse records,
the game tries its mouse-object semaphore for **5 ms**. Failure skips the
coordinate update and the next successful read clears the accumulated deltas.
This is a falsifiable candidate, **not an observed timeout**. There is also
an earlier ambiguity: emulator mouse acquisition itself can set ring head to
tail without returning any record. Thus 5880 does not establish a successful
`GetDeviceData` return from `head=tail=2`.

## Identity and address derivation

All 230 entries in 5880's artifact manifest and all 385 original payload files
were rehashed successfully. The inspected 1,713,152-byte `popTBDemo.exe` SHA-256
is `d2559c8ba5fc47e8c2d7c383cf80c6909c1ede8491cb9d9c75f4e125521ffa18`;
the retained actual-read ledger records that same EXE and module
`7e13f829ff1a5c01b8b64212a365163d9ba2d643b23b640843106fa9ec903388`.
Relevant DirectInput WAT, renderer input, host-window and CLI sources match
5880's committed `a720ee63fd78ae418546259af742acea4f5453af` pins and current
physical bytes. The two empty late-event ledgers remain a limit.

The PE header supplies image base `0x400000`; live 5880 reads independently
report original and loaded bases both `0x400000`, so the VAs below need no
relocation adjustment. `.text` starts VA `0x401000`, raw `0x400`, virtual size
`0x13e6b4`; `.rdata` starts `0x549000`, raw `0x147400`, virtual size `0x72e8`;
`.data` starts `0x551000`, raw `0x14e800`, virtual size `0x3d1560`, raw size
only `0x23400`. Mouse object `0x91f754` is in the virtual-only part of `.data`:
its live fields cannot be recovered from EXE file bytes. Vtable `0x54af58`
is in `.rdata`. Full sections and raw mappings are in `static-layout.json`.
No WASM base was guessed; retained state code obtains DI placement from
compiler facts and uses `va`/`g2w` for guest fields.

## Exact mouse path

The constructor `0x4fb8f0` installs the vtable, zeroes coordinates, and stores
thread entry `0x4fb9e0` at object `+0x18`. `0x4fc1d0` passes that same object
as `CreateThread`'s parameter. This supports the object identification; it
does not prove initialization or activity at the calibration instant.

| Stage | Exact original code / predicate |
| --- | --- |
| Device | `0x4fba6c`: CreateDevice with GUID at `0x549d88`, bytes `602b1d6fa0d5cf11bfc7444553540000` (system mouse); device kept in `[ebp-0x10]`. |
| Format | `0x4fba9b`: SetDataFormat(`0x53ec40`). Header `[24,16,2,16,7,0x53ebd0]`; relative axes, X/Y/Z offsets 0/4/8 and buttons 12–15. Exact object descriptors retained. |
| Setup | `0x4fbaa8`: cooperative `(NULL,10)`; `0x4fbab5`: event notification (checked for zero); `0x4fbb11`: buffer-size property 1, header `[20,16,0,0]`, value 32. No axis-mode property in this setup. Format/cooperative/property/initial Acquire results are not checked here. |
| Acquire | `0x4fbb2a`: initial Acquire; `0x4fbb36` checks object `+0x0c` (stop flag), not menu readiness. |
| Read | Event wait `0x4fbb55` must return zero. `0x4fbb8d`: GetDeviceData(device,16,`ebp-0x110`,&`[ebp-0x30]`,0), input count 10. This inspected mouse loop uses buffered data, not GetDeviceState. |
| Status/count | At `0x4fbb90`, `0x8007001e` reacquires and skips this iteration. Only EAX 0 or 1 is processed (`0x4fbba5..ac`). Returned count must be positive (`0x4fbbce`). |
| Axis selection | `0x4fbbe1..0x4fbc1f`: record offset 0 adds signed DWORD data to X sum `[ebp-0x38]`; offset 4 adds to Y `[ebp-0x34]`. Either selects motion pointer `[ebp-0x2c]`; other offsets cannot substitute for X/Y. Records advance by 16. |
| **Discard gate** | `0x4fbd2a` requires a motion pointer. Wrapper `0x4fc340` obtains semaphore from object `+4`. `0x4fbd58` calls `0x4fc370(0)`, whose zero-argument branch calls WaitForSingleObject(handle,5) at `0x4fc39b`. Helper returns 1 only for actual wait result 0. `0x4fbd5f` skips to `0x4fbd6d` on helper result 0. No motion update or retry occurs on that path. |
| Commit | Successful gate calls `0x4fbe30` at `0x4fbd68`: adds sums to object `+0x20/+0x24` and accumulated `+0x28/+0x2c`, clamps via `0x4fbec0`, then stores coordinates at `0x4fbe72/74`. With unchanged bounds, `(320,240)+(16,-16)` would become `(336,224)` absent intervening changes. |

The next accepted read zeros the motion pointer and both sums at
`0x4fbbb2..c7`, so an already-read pair can be lost at the semaphore gate.
The semaphore is created with initial/max count 1 (`0x4fc310`); release is
`0x4fc3d6`. Competing synchronized setters use the same object semaphore.
No direct main-menu/game-phase predicate occurs in the motion commit branch.
Calling this an observed "startup discards input until menu" would overstate
what the binary and retained trace establish.

Other bounded writer paths: `0x4fbe80` assigns/clamps coordinates and clears
accumulated deltas; public game wrapper `0x4f6a00` reaches it at `0x4f6a72`.
`0x4fc050` changes bounds then calls that setter. Known callers include
`0x4f6c72` and `0x4f6e1c`. Constructor initialization and intervening setters
could also hide a transient move between samples. These are identified paths,
not an exhaustive alias analysis or evidence that a different instance was active.

## What 5880 actually observes

The fresh scalar read at batch 9685 shows `(320,240)` and initialized bounds.
The public move reply records scheduling/injection at 9686, service ms
1,943,590. At batch 9787, service ms 2,034,149, the ring is 2/2 with the two
packed motion words, and coordinates remain `(320,240)` through sample 16797.
Capture batch 9684 precedes its state read at 9685; captures and reads are not
atomic. Loading is captured at 10234 and world/no HUD at 11664; there is no
matched main-menu capture. None identifies the event-time cursor branch.

The only detailed input lines concern WM_MOUSEMOVE dequeue/dispatch at batch
9782. That Win32 message path is separate from DirectInput counts and from
the game's software cursor. The log has **zero API trace entries** and no
named DI return lines. Its final mouse-thread EIP `0x4fbb4c` is an end-of-run
observation, not event-time evidence. A public command reply acknowledges the
producer action; a cached last reply cannot supply live DI return scalars.
The coordinate samples read live shared guest memory; they are not Win32
GetCursorPos values, returned DI buffers, or sprite displacement proof.

In the matching source, successful mouse Acquire sets DI head to tail and
clears motion accumulators. GetDeviceData also removes ring words before
format selection/output; omitted objects and NULL discard reads can consume
without usable records. GetDeviceState consumes independent accumulators.
Existing mouse reacquire, custom-format, discard, buffer and public-control
tests were inspected, not rerun. No independently reproducible API defect was
established, so no speculative fixture/fix or Windows behavior claim was added.

## Next diagnostic, not launched

A separately authorized bounded observation must correlate one motion with
**actual mouse-thread API exits and the following guest branch**, not a later
ring/state poll. First use existing API return tracing, with cooperative
instance/thread identity, to retain CreateDevice's returned `this`, setup
results, initial/re-Acquire time, and GetDeviceData return PC `0x4fbb90`, EAX,
output count at `ebp-0x30`, and at most ten 16-byte output records at
`ebp-0x110`. Capture before the caller overwrites them. Entry-only
`--trace-api-mem` cannot establish these output bytes; main-only `--trace-at`
cannot establish execution in the mouse's cooperative instance.

For the same read, observe `0x4fbd5d/5f` (helper return/taken branch), its
actual WaitForSingleObject(handle,5) result/handle, and object parameter.
Bound observations of `0x4fbe30`/`0x4fbe72/74` and setter `0x4fbe80` with
before/after coordinates and deltas. A first Acquire after injection proves
the acquisition-discard alternative; correct returned `(0,+16),(4,-16)` plus
failed semaphore gate proves the post-read discard candidate; successful
commit followed by setter proves overwrite. Missing records prove none of
these. Only if existing tracing cannot supply these scalars should a narrow,
default-off, bounded return observer be considered. No hook was authored here.

Validation was notes diff-check plus retained evidence/hash/static checks;
no full build or runtime tests were needed or claimed. No remote box was
created: ID/state/expiry/stop receipt/watchdog all null. All production and
game assets remained read-only; parked, frozen and rejected scopes untouched.
