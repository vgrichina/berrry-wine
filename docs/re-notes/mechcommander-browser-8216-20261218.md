# Original MechCommander demo: browser installation and modal input (2026-12-18)

**Installation/gameplay UNREADY.** The normal headful browser opens the original
installer wizard within seconds and passes its dependency screens. A generic
native-modal input bug discarded clicks on buttons other than the focused one;
the correction passes a baseline-failing input regression and the locked build.
The repaired ordinary mouse click advances copying, which then requests an
absent source filename. No mission, owned-mech movement/fire, normal game Quit,
gameplay WASNAP, WARP or performance result was earned.

Evidence: `scratch/runs/mechcommander-browser-8216-20261218/`. This is Win98
emulator compatibility work; guest inspection and input establish behavior the
emulated Windows APIs must implement. No guest patch, source-name alias,
registry success fabrication, CPU/clock override, alternative edition, Wine
reference, public deployment or subworker was used.

## Normal original route

Read AGENTS/CLAUDE, the [predecessor](mechcommander-original-8200-20261218.md)
and relevant browser/CLI/API/input/tracing/build/lifecycle docs; pulled
`origin/main` on `main`. Reused the verified 110187888-byte `MCDEMO.zip`:
SHA-256 `14004331be21c44a0a1d586bd0d30c708fb8280b8d0b07eea72f486f6217a519`.
All 91 members / 121191664 uncompressed bytes were CRC checked and hashed
again. The local HTTP view inflates members on demand, retaining exact names
and bytes; no full expanded source copy was made. Runtime-only app registration
starts `C:\MCSOURCE\AUTORUN.EXE` with its real path/CWD and all original files.
No DESKTOP_APPS or deployed/public asset changed.

Headful Chrome 151.0.7922.108 used the ordinary page, trusted DOM mouse/keys,
default Auto slicing and enabled Threads. Original AUTORUN shows Install
enabled and Play disabled. Install launches unchanged NE SETUP, then original
`C:\WINDOWS\TEMP\_ins0432._mp`. The wizard reached Welcome, license,
System Information (OS, 65536 KB memory, default CPU and sound all passed),
Full Install, default `C:\Program Files\FasaInteractive\MechCmdrDemo`,
then the original README Yes/No question. This disproves applying the earlier
CLI bootstrap deadline result to the normal browser; no clock research or
capacity override was repeated.

## Causal input defect and correction

The README MessageBox is a WAT-native class-16 common modal on guest thread 1.
Yes (`0x3005c`) has focus; No is `0x3005d`. The host dequeues the trusted No
mouse down/up, but native BUTTON state remains unpressed and focus stays Yes.
`$modal_pump_step` polls hardware input and enters `$modal_native_key`, whose
unconditional target-equals-focus check returns before dispatching No's
`WM_LBUTTONDOWN`. The BUTTON procedure never gets the press that would itself
take focus. Ordinary Tab followed by Space selects No and advances the same
original installer, providing a positive control without injecting a result.

The correction in `src/09c3a-dialog-runtime.wat` applies that focus requirement
to keyboard messages. Mouse input can dispatch to the hit native child while
retaining owning-modal actor, live window generation, target-thread, top-level,
native-procedure, token and invocation/root/depth checks. BUTTON handles focus,
press/release and the actual dialog result; no synthetic completion is added.
An anchored callback-census review records the same continuation lifetime.

`test/test-native-modal-mouse-queue.js` loads an authored PE, parks an actual
MessageBox call, delivers input through the host hardware queue and runs its
interpreter pump. Unfocused keyboard input remains rejected. Queued mouse down
must press/focus No; release must retire the modal, return IDNO to the caller
and consume exactly its API stack frame. Baseline fails at the actual press
assertion (`0 !== 1`); fixed passes. The test is discovered in the unit tier.
Existing native-modal command tests (nested dialogs, stale release, keyboard,
API continuation), dialog callback ownership (45 modeled cases / six mutation
negatives), and the locked full build also pass. The first fixed build correctly
stopped at the changed census hash; the reviewed build passes without weakening
the gate.

## Remaining copy failure

In the original baseline browser, Tab/Space No starts real copying. The
installed-prefix inventory contains **60 files / 40072727 bytes** in memory,
including root files, art, movies, sound and `DATA\SPRITES\LEFTARMS.PAK`.
The next live source buffer is `C:\MCSOURCE\DATA\SPRITES\RIGHTARMS.PAK`.
Original SETUP.RUL's StatusUpdate 35 calls XCopyFile for `rightarms.pak` and
labels every nonzero result “There isn't enough space in the Directory selected
to install MechCommander.” The final rerun confirms FindFirstFile failure at
that path. The archive contains no such path: its literal members are
`RIGHTA~1.PAK` and `RIGHTA~2.PAK`. No replacement mapping was used in this run.
Raw local/central headers agree; there is no Unicode-path extra or comment
carrying a lost long name. The coordinator independently confirmed those raw
headers in `scratch/runs/coordinator-mc-zip-names-20261218T1635Z/`.

The error text therefore is not evidence for relaxing disk capacity or changing
GetDiskFreeSpace. Source-name repair and a completed install are unearned.
No installed payload was persisted and no executable was launched from this
incomplete prefix. Enter acknowledged the error; the installer exited 0.
That is an installer-error exit, not successful setup or normal game Quit.

## Build, lifecycle and recovery

Scope1 used canonical Git `5118b425206fb4ff5292dadbc0bf73fb8257079a`, module
2873657 B / SHA-256 `5220d223a6de48abcc85f67b5872d4ac1947369965a7deceae0657ec7296f5ed`.
Its diagnostic observer incorrectly treated the thread Map as an array; the
TypeError closed that scope (native exit 1), with no leaked processes or stale
endpoint reuse. This was an observer failure, not a game/emulator crash.
Fresh scope2 used canonical `588ee72502bb4cf47bad86ac857c9edae6477dac`,
2875007-byte module (SHA-256
`657b65eb067b3ff4f68ebdb75da329aaf2a57b2fd5a757f489140003be0a9c4a`); it earned the route/copy failure above, then naturally
closed (native exit 0). All three process hosts released memory and retired
their guest workers without force, every tracked PID was absent and the Chrome
profile was removed. Source-view manifests exclude unrelated shared-tree WIP.

The fixed build is the same canonical base plus the owned patch, 2875021 bytes,
SHA-256 `70d2fa5f9a76b0abcabf99a8371e3a57601509eb16ec470fd302613bd53b1442`.
After the fair two-slot queue, fresh fixed scope3 repeated the original wizard
and **the same ordinary No mouse click now advances actual copying**. Passive filesystem tracing records
`FindFirstFile("C:\mcsource\data\sprites\rightarms.pak") → FAIL` immediately
before the original Severe error. This is the first actual failed filesystem
operation, rather than a demonstrated disk-capacity defect. No source path was
renamed or aliased. Error OK naturally exits the installer 0; native supervision
returns 0/noLeaks, all 25 tracked PIDs are absent, all three host memories/guest
workers retire without force, and the Chrome profile is removed. Scope3 disk
minimum is 1571172352 bytes. Scope2’s outer tool session separately reported
143 while its fsynced native receipt and wrapper log report 0; sender/cause are
unknown and both observations are retained. No stale endpoint was contacted.

Two weighted slots cover installer parent/child; RAM admission is at least
2.5 GiB and finite independent native supervision retains the ordinary
1550000000-byte disk guard. Scope2 minimum free space was 1637838848 bytes.
Selected named screenshots, JSON actions, logs, module identities and closure
receipts are retained; redundant command screenshots were removed. Recover the
original ZIP as documented by the predecessor, verify hashes/CRCs, build from
Git plus the recorded owned patch, and use fresh controls/directories. All
closed endpoints stay closed. The perf-suite entry remains an UNREADY
preparation (0 validated recipes / 1 preparation). No external box was created;
box ID/state/expiry/stop receipt are all null.
