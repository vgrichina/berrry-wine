# Alpha Centauri turn renewal: fixture prerequisite failure, 2026-12-05

Evidence: `scratch/runs/alpha-centauri-turn-renewed-exploration-20261205T224836/`
(ignored). This task concerns ordinary input to the emulated Windows 98 guest
for game compatibility.

No new turn or renewed movement was demonstrated. The Node 24 atomic nonce
fixture consumed balanced Arrow Right down/up and quit ordinarily with exit
0/both EOF. However, the worker used mouse coordinate (60,60), departing from
the retained successful fixture's (100,100). The trace contains mouse move
and paint, but no consumed WM_LBUTTONDOWN/WM_LBUTTONUP. This did not satisfy
the required consumed-mouse prerequisite. It does not establish an emulator
defect: the chosen coordinate and window hit testing were not qualified.

The worker mistakenly launched the one original before checking the consumed
mouse trace. Once discovered, the healthy original was immediately closed
with ordinary quit, exit 0/both EOF and native supervision exit 0, no leaks.
No original gameplay input or advancement was sent; its sole external request
was quit at S3331. There was no retry, second boot or stale endpoint contact.

Exact normal S3331 restore succeeded using the recovered identical argv and
existing module SHA-256
`613b8a3ed691958abcb7aecf253161b2f16402fbc3fc36e5993c380208f10cb6`.
All 512 media pins and retained module/snapshot hashes passed pre/postflight.
No added probes or fingerprint override, WARP, new snapshot, module/media
copy, worker, box, performance claim or production source change.

Personally viewed `game/01-restored.png`: Mission Year 2102, Scout (46,22),
Moves: 1, No Orders, and visible TURN COMPLETE at approximately (898,584).
Personally viewed the retained onward run's `game/03-scout-settled.png`:
Scout (48,22), rolling/moist terrain and eastern coastline; center panel
Mission Year 2102 while bottom right reads Mission Year 2113. These conflicting
panels do not establish an elapsed turn. The actual next gameplay boundary is
ordinary TURN COMPLETE followed by inspection of any prompt; it was not
attempted here. The earlier production route documents an unmoved-unit
confirmation, but no such prompt was observed in this scope.

The blocker is failure of the caller's fixture prerequisite, not unavailable
restore or a demonstrated game/emulator failure. Fixed 512 MiB global slot
admission, 180-second admission and 600-second runtime bounds were retained;
all owned scopes closed and slots released, board watcher stopped. Home free
space stayed above 1.5 GB decimal. Box ID/state/expiry/stop receipt: null.
