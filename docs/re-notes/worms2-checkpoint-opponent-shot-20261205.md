# Worms 2: checkpoint, aimed missile and incomplete capture

T-a3c04bfb / T-797f7d86; evidence:
`scratch/runs/worms2-checkpoint-opponent-shot-20261205T212935/`.
**An ordinary homing missile and explosion were personally viewed, but an
opposing health consequence, settled weapon crater and complete finite game
recording remain unproved. Both authorized scopes are closed. CPU is null.**

This was Windows 98 WebAssembly game compatibility engineering on the original
nonpublic `worms2_demo`. Guest inspection and ordinary input served the guest
game behavior. No guest patch, GetCaps action, old excluded aimed recording,
getter adaptation, Wine reference, worker, benchmark box or deployment occurred.

## Admission and exact S901 restoration

The retained named module `35dd42d7…` and snapshot twin `f677731e…` were used
without changing identities. All 153 compiled source inputs, prior tracked
runtime inputs and prior untracked inputs matched. The sole differing tracked
patch section was the unrelated canonical CPU gate. All 158 original installed
media sizes and hashes matched before and after the runs. Current Git identity
and compressed binary diffs are retained; modules and original media remain at
their existing pinned paths, with no source-tree or media copies.

Node v24.22.1 native zstd and syntax checks passed. The same production scratch
driver's actual finite CLI fixture exercised 24 concurrent publishers: atomic
temporary JSON plus rename exposed no partial JSON. Nonce, immutable request ID,
sequence and digest matched ACKs; six total steps were rejected before transport,
and requests admitted at most five total steps. Consumed key edges and balanced
left/right edges passed. END, both 512 MiB/4411-global endpoints and closed writer
FDs preceded ordinary quit, native exit 0 and both EOFs. This is a fixture claim.

Normal game loading accepted S901 and all 19 host parts. Its immediate resave
matched MEMM, GLOB, every HOST chunk and DIGS byte for byte; only META.savedAt
differed. Full 512 MiB memory was reconstructed and hashed. The actual returned
800×600 PNG matched every RGB pixel reconstructed from the original saved
640×480 primary surface and palette. `restore-proof.json` records the comparison.

## Two original scopes

Both used 512 MiB, 800×600, batch size 100000, batch clock 5 ms, entropy 42,
repaint every batch and cooperative execution. Each had 180-second admission,
600-second runtime and 780-second outer limits; one global weighted flock slot
was held. The native disk guard never triggered and free space stayed above
1.5 GB. Exact recording arguments are in each `command.json`.

1. From S901, personally viewed Nadger 100 on the castle ridge. Ordinary mouse
   motion and held left input placed a visible homing target X beside him.
   Home returned to the shore worm; held Up raised the launcher, and Space
   down/up fired. `07-missile-flight.png` at 1203 shows the missile;
   `08-weapon-result.png` at 1353 shows its explosion above the opponents'
   castle. Woodbine and Nadger still display 100. No settled crater was viewed.
   The native supervisor received SIGTERM at **21:38:56.493 UTC**, receiver
   **2039411**, about 272 seconds before deadline. Sender remains **UNKNOWN**.
   Cleanup required SIGKILL; no tracked processes leaked. Last step ACK was
   1388, followed by an unresolved nonce-read request, never resent. The
   `--replay-window=1000:3000` choice was also too long for the requested short
   capture. Its partial WARP has one globals endpoint and is excluded.
2. The final scope normally restored S901 and reproduced the target/aim route.
   It saved the actual quiet batch **1124**, with recording configured for
   **1125:1925**. My attempt to restore that new save in the same process was
   rejected: `snapshot-load: this run already restored a snapshot`. The scratch
   controller treated that negative ACK as fatal and closed the guest: native
   exit 1, guest exit 0/both EOFs, no leaks. This was an authored sequencing
   error, not a proved emulator defect. The new aim save was not restored;
   its header-only recording has no game endpoints and is excluded.

There was no third scope or contact with closed endpoints. No complete game
END-before-quit proof, strict FULL V8/SM verification, canonical measurement or
CPU claim follows. Historical Nadger self-damage, Fudge fall damage, qualified
capsules, UNKNOWN history and foreign recorder work remain unchanged. The
concrete blockers are the first scope's unknown-sender signal and the final
scope's already-restored loader refusal. Future work must sequence its one
normal restore into a fresh scope; it must not bypass that guard or alter save
metadata. No maintained source defect was established and no emulator fix or
full-build claim was made. Box ID/state/expiry/create/stop receipt are null.
