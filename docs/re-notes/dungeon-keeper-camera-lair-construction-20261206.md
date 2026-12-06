# Dungeon Keeper camera return contract, 2026-12-06

No Lair was constructed and no new normal checkpoint was saved. The single
resource admission could not acquire two weighted global emulator slots while
retaining checkpoint headroom. It expired normally after300943ms, with299
disk samples from1439096832 to1802665984 bytes; its nominal300000ms window
overshot by943ms because the final polling sleep was not clamped. No fixture,
original, transport request, advance, UI choice or save occurred. Disk fell
below the owner's floor due to concurrent work while this task had no emulator
running. No foreign cleanup or second admission followed.

Evidence is `scratch/runs/dungeon-keeper-camera-lair-construction-20261206T054851/`.
This is original-game compatibility, rendering and input engineering inside
Wine Assembly. Narrow binary inspection identifies the Windows keyboard
contract the emulator must implement; it does not inspect real-user input.

## Concrete camera scroll contract

Only six saved key-action records were extracted from S3795. There was no
repeated floor or projection census. The configured-action lookup0x495d70
reads scan/modifier pairs at0x54d48f+2*action and0x54d490+2*action. Actions0
and1 are scan0xc8 and0xd0, both modifier0: extended Up and Down. Actions2/3
are extended Left/Right; actions4/5 are Ctrl/Shift. These are configuration
bytes from the retained snapshot, not inferred default bindings.

The production `keyboardMessageLParam` maps numeric Down40 to scan0x50 with
the extended bit: down lParam0x01500001, up0xc1500001. The original handler
0x4d23b0 extracts the scan and adds0x80 for that bit, then stores held1 or
released0 at0x7613b8+scan, giving0x761488 for Down. The selected original
control path at0x497343/0x49738a tests actions0/1 and calls0x408b90 with
bits0x4/0x8 respectively. That helper ORs the bit into the current player's
17-byte control packet at offset14. Ctrl follows a different branch with
bits0x40/0x80, so an unmodified Down probe is the relevant contract.

The exact next probe is numeric `keydown:40`, one ordinary advance,
`keyup:40`, two ordinary advances, each awaited and with at most5 TOTAL
advances per request. Before it, an admitted fresh harmless strict-restored
fixture must qualify numeric40 and every actual command shape, followed by
the one authorized strict original S3795 restore. Compare fresh projection
coefficients and actual chosen pick before extending the pan. The retained
measured Up pan increased the vertical origin, so decreasing it with the
opposite action is a hypothesis; no Down displacement, duration or new screen
coordinate was established here. No offscreen click was attempted.

The earlier nine owned slabs x36..38,y63..65 remain an existing prerequisite,
not rechecked here. Lair toolbar candidate55,300 remains unidentified: only
an actual tooltip can establish the control. Preview/cost cannot establish
room area or tutorial advancement, and those cannot establish creature arrival.

## Recovery and verification

Use the predecessor's `portal-checkpoint-resume-args.json` byte-for-byte from
`scratch/runs/dungeon-keeper-consumed-input-east-portal-20261206T045445/`,
with absolute Node24.18.1. Recipe SHA is
`186d67ba0227aba1418c5c3539a55c1dda290cbfbd6db474a5a2cdb2fdc0b26b`;
S3795 SHA remains
`2718b709f5bde4e42fe0ed8abfeb304ebaff742397b33e48334e83f91a6a5787`.
Module D9 is referenced in place, without a media/module copy. Max4000
remains unchanged, leaving205 advances. Max6000 has neither offline canonical
equivalence nor awaited restored-fixture qualification here and is forbidden
by this evidence. The earlier admission143/senderUNKNOWN scope was untouched.

Preparation verifies the absolute Node executable SHA/native-zstd guard,
all170 retained input pins,153 compiler inputs and a fresh runtime/MIDI/
compiler/generated-facts closure. The selected camera-message algebra and
original-code checks passed. Prepared fixture/controller scripts were never
executed and are not runtime qualification. No maintained emulator defect was
demonstrated and no production code changed; no build is applicable. Git,
relevant binary diff, source pins and owned-file patches retain recovery.
No guest writes, broad dumps, WARP, workers, boxes, deployment or rejected
cleanup retries occurred. Box ID/state/expiry/stop receipt are null.
