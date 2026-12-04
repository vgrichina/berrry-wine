# DirectSound playing shared edit, 2026-12-04

One ordinary 44100 Hz mono16 secondary-buffer fixture now proves a shared edit
while the original and its duplicate are already playing. This checks Windows
game sound compatibility inside the emulator. No production defect surfaced;
only the maintained test and this note changed.

Inspected the maintained tests before extending them. Commit `a8c07afed` and
`directsound-duplicate-live-samples-20261204.md` explicitly cover editing after
duplication **before Play**. The broader duplicate-sharing fixture checks
public edits and bridge bytes, without processor output. The duplicate case in
`test-directsound-play-transitions.js` edits while stopped and then Plays;
its output oracle uses the host recording tap. `test-audio-voice-worklet.js`
already tests a live ring rewrite, but without public DirectSound duplication
and Lock/Unlock. Those separate contracts did not supply this exact coverage.

Extended the existing `liveSamples` fixture in
`test/test-directsound-duplicate-sharing.js`, selected by `--live-samples-only`
and included in its ordinary invocation. It compiles the complete production
module without handler extraction or extra exports. `calc.exe` only initializes
the process; no application runs. All 38 factory/COM calls execute bounded x86
through the public thunk/vtables, checking HRESULT and stdcall stack cleanup.

The eight-frame ring initially plays
`[-32768,16384,24576,-16384,8192,-8192,12288,-24576]`.
Original and duplicate start at byte offsets 0 and 8. Each real processor first
emits two frames: original `[-1,.5]`, duplicate `[.25,-.25]`, duplicated into
both output channels. Public GetCurrentPosition then reports byte cursors 4
and 12, and public GetStatus reports PLAYING|LOOPING for both.

At that deterministic manual boundary, public Lock on the original requests
byte offset 14, length 2, strictly ahead of both cursors. The caller writes
the single mono16 sample `4096` through the returned guest address and calls
public Unlock. Both statuses remain playing and the cursors stay 4 and 12.
No Stop, Play or SetCurrentPosition occurs from this edit through consumption.

The duplicate's next quantum emits `[.375,.125]`, preserving frame 6 and
replacing frame 7's old `-.75` with `.125`. Public cursor pairs then are
`[4,0]`. Advancing only the original emits `[.75,-.5]`, `[.25,-.25]`, and
`[.375,.125]`, with cursor pairs `[8,0]`, `[12,0]`, `[0,0]`. Both remain
playing. Assertions compare literal PCM in both channels and public positions;
they do not rely on private pointer equality or descriptor values. Cleanup
Stops/Releases both buffers and the root; both router slots return.

Production path inspected: `src/09a8-handlers-directx.wat` Lock returns the
requested shared sample region; Unlock sends the looping original's span to
`host_voice_refresh_ring`. `lib/host-audio.js` refreshes its existing routed
voice, and `lib/audio-worklet-host.js` preserves the cursor epoch on refresh.
Both `lib/audio-voice-worklet.js` processors pull sample bytes from shared
guest memory. The duplicate consumes the changed sample without needing its
own Unlock or restart.

Proof limits: WebAudio context/nodes are plumbing adapters. The production
host manager, router and WineVoiceProcessor execute with manual two-frame
quanta, not browser scheduling or a physical audio device. This does not prove
browser/device output, speakers or audibility, concurrent writes during a
quantum, fallback AudioBufferSource behavior, other formats, or nonlooping
playback. The existing recording-mixer assertion remains a separate pre-edit
check; it does not prove recording the playing edit. No Windows reference was
needed for this ordinary shared-memory contract, and Wine was not used.

Validation: `node test/test-directsound-duplicate-sharing.js --live-samples-only`
passes the single fixture, including the earlier pre-play and recording
assertions. The locked full build also passes. No broader game or audio matrix
was run. Evidence is in
`scratch/runs/20261204-directsound-playing-shared-edit/`: focused/build logs,
the exact focused module (`tested.wasm.gz`), baseline Git/hash pins and relevant
foreign binary diffs. The focused module's decompressed SHA-256 is
`72a8bff257864ac03c354b5130f56c2c3dbd5e8b62215e735e172c4619bb8f70`;
the full build artifact is separately pinned and is not substituted for it.
Git plus the retained diffs/owned patch provide source recovery without a
source-tree snapshot. Foreign audio/WAT/census/test-run WIP was not adopted.

No games, browser, downloads, performance runs, Boat boxes or workers were
used. Box ID/state/expiry/stop receipt are all null. The focused compiled run
used one available emulator slot; owned execution processes and locks exited,
and free disk stayed above 6 GiB. Ownership is released on the board after
publication, and `result.json` is written last.
