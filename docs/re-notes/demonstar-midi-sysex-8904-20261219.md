# DemonStar / internal MIDI SysEx transport — 2026-12-19, worker 8904

Evidence: `scratch/runs/demonstar-midi-sysex-8904-20261219/`.

Implemented and tested the real internal TinySynth SysEx transport. The sole
repaired original scope was interrupted during genuine installation by an
unattributed incoming SIGTERM. Installation completion, original-game SysEx,
playable ship/shot consequence and normal game Quit are **not established**.
No next public Win32 API blocker was established in that interrupted scope.

## Transport and public contract

`lib/host-audio.js` previously threw at `midi_header` operation 3 even though
the bundled `lib/vendor/webaudio-tinysynth.js` has a real `send()` SysEx receiver.
The host now obtains the same per-handle internal synth used by short MIDI
messages and sends complete messages through that production receiver.
No WebMIDI, external hardware, permission request, replacement sound library,
game workaround or audio setting is involved.

The [period Microsoft midiOutLongMsg reference](https://learn.microsoft.com/en-us/previous-versions/ms711629%28v%3Dvs.85%29)
explicitly lists Windows 95 and later and permits driver-selected synchronous
or asynchronous delivery after header preparation. The
[MIDIHDR reference](https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/ns-mmeapi-midihdr)
defines buffer length, prepared/inqueue/done flags and the stream callback
offset; [MOM_DONE](https://learn.microsoft.com/en-us/windows/win32/multimedia/mom-done)
returns the original header pointer. The modern pages' minimum-client table
does not independently prove historical Win98 edge cases. Microsoft also
documents [messages split over multiple data blocks](https://learn.microsoft.com/en-us/windows/win32/multimedia/sending-system-exclusive-messages).

Output uses `dwBufferLength`; `dwBytesRecorded` and the stream callback's
`dwOffset` do not select a SysEx output subrange. The transport validates and
copies the complete payload, translating every mapped page independently.
Header validation also covers split fields, unmapped backing and address wrap.
Existing handle/preparation/foreign-header ownership and inqueue precedence
remain in force. Complete messages are delivered synchronously with the
header pending and INQUEUE. Only successful consumption calls the existing
idempotent completion helper, preserving the original guest header address,
callback instance and owning VM/Worker fences. A receiver exception returns
MMSYSERR_ERROR, restores the prior flags and removes pending ownership without
issuing DONE. A host without an internal receiver retains an explicit failure.

Incomplete messages are copied into per-device transport state, so a returned
WinMM block is no longer borrowed from guest memory. Subsequent blocks finish
the message; reset/close discard partial state. System realtime messages are
sent independently of SysEx framing. No fabricated completion timer was added.

The [upstream TinySynth source](https://github.com/g200kg/webaudio-tinysynth/blob/master/webaudio-tinysynth.js)
and the unchanged vendored receiver establish its supported state changes.
Public literal fixtures exercise universal coarse/fine tuning and GS rhythm
selection. A literal GM System On is delivered byte-for-byte, but this bundled
TinySynth version does not implement a GM-reset branch; this change does not
invent one. The public realtime Reset fixture executes its existing reset.
The transport therefore adds delivery, not new synthesis semantics or an
audibility claim.

## Verification

`test/test-midi-sysex-transport.js` is discovered in the **unit** tier. It uses
an authored PE and public DLL export resolution, actual x86/stdcall calls and
an authored x86 callback returning through the production continuation.
The published baseline fails at its unsupported SysEx exception; the repaired
test passes 63 public API calls. Checks include exact consumed messages,
observable production TinySynth state, INQUEUE during consumption, one DONE
with the five correct callback arguments, retained user/offset fields,
split buffers, independently fragmented header/payload pages, 32-bit original
guest-header identity, malformed spans/lengths/sizes/handles/preparation,
receiver failure, reset, close and owner replacement. Fake Web Audio nodes in
this Node test do not replace TinySynth's production implementation.

Production `guest-worker.js` and the synchronous broker also pass SysEx
state/DONE/failure and callback-return tests on native TIDs 1 and 4, together
with the existing lost-ACK, instance/endpoint/root/replacement and retirement
controls. These run-dependent extensions are retained in `worker-sysex.cjs`;
the existing tracked Worker test remains intact.

A fresh Chromium control uses a real AudioContext, bundled TinySynth and the
production guest Worker/broker/browser callback owner boundary. Coarse tuning
becomes 5, fine tuning becomes 0.5, literal GM bytes reach the receiver,
callbacks execute once with the correct ABI, transport failure produces no
DONE, and process-root replacement discards the queued stale completion.
The AudioContext is running; no external MIDI path is used. This authored
scope closes with native exit 0/no leaks, normal Chrome exit 0, acknowledged
close, drained output and removed profile.

The first authored Chromium preflight failed before guest execution because
the generic static server used physical-file Content-Length for canonical
Git-served JavaScript. That scope closed with native exit 1/no leaks and normal
Chrome exit 0. Its evidence is retained under `attempt1-*`. A fresh scope with
correct lengths for the same canonical bytes passed. No failed endpoint was
reused. This was a task-local serving fix, not an emulator change.

Focused MIDI neighbors pass: standalone no-receiver long-message controls,
MCI/real TinySynth, stream lifecycle, retired timer callback, service skip,
host-owned stream stop, guest RPC MIDI service, production Worker callback,
and mapped-header pipeline tests. One lifecycle assertion formerly required
SysEx to be unsupported for malformed stream bytes; it now expects
INVALPARAM and still asserts no queued/DONE flags. Its initial obsolete
expectation failure is preserved in `checks-run.log`; the corrected full
focused set and final affected checks pass.

Canonical Git plus explicitly owned files builds under Node 24.18.1 with
`flock /tmp/wine-build.lock bash tools/build.sh`. The runtime uses base
`492a8db0b4c8a4df601c4952b43af97d50edb9a3` plus this worker's owned changes;
its module SHA-256 is
`b59372cbd7f7279131713bb20012b28349b3f7ca6f7d151f144d40cff833a693`.
The transport is JavaScript-only and does not change that published WAT module.
Compiler facts, map, all compiler inputs, served source hashes and owned
patches are retained. The final publication build is checked against current
main `8bed1b951c38895ff19dd8dea54128846c1bdc3d` with the same owned overlay;
its module SHA-256 is
`531f5e997748738d8a097f5b1e9f845096a1d5fba9fe98f74a91263c81ef90a3`
after an unrelated published edit-control WAT change. All four affected MIDI
checks pass again on that base. The original-run module is retained separately. The new callback review anchors the actual
published host-audio predecessor and retains general ownership as pending.

## Sole repaired original: interrupted installation

The parent [8880 note](demonstar-original-shareware-8880-20261219.md) retains
the authenticated installer and 15-member closure. This task reads that same
3,476,080-byte `demonshr.exe`, SHA-256
`ce1d60a633211c29bf248af5e487073102f7ee3df0cf9e06d3d7288752e26337`.
It performs no download, media copy, extracted-executable substitution or
parent-helper rewrite. The publisher/2005 Memento identity and member checks
are inherited evidence, not newly claimed acquisition work.

After transport controls and the locked build passed, a fresh ordinary scope
was admitted at **02:46:32.897 UTC**, with 2,031,001,600 bytes free disk and
5,396,004 KiB available RAM. Its queue was bounded to 600 seconds. All three
emulator locks were held; start floors were 1.95 GB disk/2.5 GB RAM and the
runtime guard was 1.75 GB. The native supervisor and explicit Chrome used a
fresh disk-backed profile. Real child-process spawning was enabled through
the existing application policy, and the genuine installer spawned its child.

The licence was scrolled through its final page and reviewed again before
acceptance. Clause 1(b)'s no-reverse-engineering restriction was respected:
only normal UI and public emulator host APIs were used. No guest disassembly,
code/data inspection, memory dump, patch, seed, unlock, Wine reference,
clock/renderer/audio/settings change or borrowed installed state was used.
The 30-day shareware limit remains applicable. The normal destination was
`C:\Program Files\DemonStar_Shareware`; installation proceeded through the
genuine Install button and was extracting files.

At **02:48:46 UTC** the native supervisor recorded an incoming SIGTERM; the
sender is **UNKNOWN**. Its deadline had not expired and the disk guard did not
trigger. Chrome was killed with SIGKILL and did not close normally. Native
supervision returns 143 with no leaks; all 28 tracked child PIDs and the supervisor receiver are absent; the
owned profile is removed. Minimum sampled free disk was **1,965,158,400 bytes**.
The runtime is closed, no stale endpoint was contacted, and no second original
was started. The installer did not complete, so the game never reached its
original SysEx call in this task. Parent 8880's installed-original fatal remains
historical evidence, separate from the passing repair controls.

No `lib/apps.js` registration or public asset/deployment change was made.
The perf-suite recipe is a valid **UNREADY** preparation with zero measurement
recipes and `targetMet:false`. There is no eligible fixed gameplay window,
snapshot/WARP proof, quiet-box CPU result or FPS claim. No benchmark box was
created: box ID, state, expiry and stop receipt are all null.

Selected evidence: `installer-welcome.png`, `licence-no-re.png`,
`licence-end.png`, `installer-interrupted.png`, `events.jsonl`,
`browser-preflight-result.json`, `terminal-audit.json`, `native/receipt.json`,
`final-focused.json`, `build-status.json`, `provenance.json` and the final
`result.json`. Recover source from the recorded Git commit and owned patches;
recover original media only from the read-only authenticated parent installer.
