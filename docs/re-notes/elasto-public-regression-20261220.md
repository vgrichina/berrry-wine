# Elasto Mania public shareware regression, 2026-12-20

The public app `elasto_mania_sw` (Shareware 1.11a) reaches Warm Up,
accepts riding input and produces nonzero audio in the CLI and normal browser
Worker backend. The CLI completes ordinary Quit with guest exit code 0.
A fresh browser route also completes ordinary Quit with guest exit code 0
after waiting on and acknowledging the shareware registration page. The first
two incomplete browser closure routes remain recorded.

Evidence: `scratch/runs/P1-elasto-20261220/`; fixture recovery and hashes:
`scratch/runs/P1-elasto-prepare-20261220/result.json`. This is the public
shareware fixture, not the registered 1.0 app.

## Tested source and fixture

The source view is published commit
`47705911cb1623912ade2fe607c9d8e5112345a3`, excluding preserved unrelated
working-tree proposals with the existing Git source reader. Module SHA-256:
`5c0e5f7ab8fe70ac3b38d7701bb02e986394c9ad0f44221c316f8b02711adacf`.
The reused module's WAT/compiler inputs match that commit; subsequent
published changes were not silently treated as a new tested module.

The maintained fetch command is
`node tools/fetch-candidate-corpus.js --id=elasto-mania-sw`.
Installer SHA-256:
`b52e556edb828a2edb1e28a0b6526c15013c970804fd0b00f1d6ced899b43a78`.
All twelve extracted payload hashes match the pinned manifest. The Wise
installer was unpacked without execution. The original guest executable was
not patched. Input exercises the guest Windows API inside the emulator.

## Functional route

Fresh title → name `box` → Play → level 1 Warm Up → riding with Up. The CLI
route uses the documented WM_CHAR name entry; the browser uses ordinary
keyboard events. Both show the rider and camera responding. A rider death
and the normal failure/results screen are gameplay, not emulator crashes.
Commands and screenshots are retained with the run.

CLI recording `play.mp4` captured 125 frames and 125 audio chunks, 48,288 audio
bytes, with peak 0.282644. Its configured recording cadence is not a game
performance measurement. The separate `--audio-out` WAV contains only its
header: that path does not capture this DirectSound output. Browser scope 1
records a running AudioContext and 256 analyser samples with peak
0.0313721 and RMS 0.0168775. This proves nonzero output, not physical speaker
quality or audio/video synchronization.

CLI ordinary Escape/menu Quit/Yes followed by continued guest execution
ends with `[Exit] code=0`. `runtime-exit.json` and `native2/receipt.json`
record exit 0, no signal and no leaked processes. The earlier resource
preflight refusal occurred before guest execution and remains recorded.

## Browser closure limits

Browser scope 1 proves menu, Warm Up, acceleration and audio. Quit/Yes opens
an actual shareware registration page. Closing the harness there did not
prove natural Quit. Its native supervisor receipt is exit 0/no leaks; the
outer tool status 143 remains separately unknown.

Fresh browser scope 2 repeats the route and sends another Enter shortly
after the registration page appears. The guest remains running, so the
explicit natural-exit assertion times out after 10 seconds. Native exit 1
and no leaks are recorded in `browser-quit2-native/receipt.json`.
Optional `build-info.js` is absent from the pinned Git view and returns 500;
it did not prevent the reviewed gameplay route. Chrome startup retains its
15-second bound with only the inherited session-bus address omitted from the
Chrome child environment, as documented in the browser startup note.

Fresh browser scope 3 waits 12 seconds on the registration page, then sends
Escape followed by Enter. The original guest exits normally: exit code 0,
`running:false`, `stopped:true`, no guest Worker, no visible windows and
`memory:null`. The browser harness then closes; its native supervisor records
exit 0 with no signal or leaked processes. This establishes a working ordinary
Quit route, not a measured minimum registration delay or Windows parity.

## Remaining release checks

Current busy-scene cadence versus the game's own cap, quiet fixed-work CPU
measurements and a public-shareware performance-suite entry remain open.
The browser HUD and shared-host wall time are not release-performance proof.
No optimization, emulator code change, benchmark box or deployment was made.
