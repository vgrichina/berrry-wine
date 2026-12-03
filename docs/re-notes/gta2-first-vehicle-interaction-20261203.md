# GTA2 original first vehicle interaction — 2026-12-03

One current original Wild Demo CLI route entered a brown WELLARD normally
and demonstrated short forward driving and steering. This is guest input
and rendering compatibility inside Wine Assembly's Windows 98 emulator.
No concrete emulator defect was demonstrated; no production code was changed.

Evidence: `scratch/runs/20261203-gta2-first-vehicle-interaction/`.
`command.json` records the actual command, `lifecycle.json` the controller
requests/replies, and `cli.log` the raw ACKs and executed DirectInput edges.
The original installed `readme.txt` documents arrows for movement/turning,
Enter for entry/exit, and Space for handbrake/jump.

## Visible route

The route replays the predecessor's ordinary approach through batch 1200,
using batch size 10000, branch clock and primary DirectDraw slot 7.
`alley-b1200.png` matches the bottom of the staircase above pedestrians.
Forward 220 batches reaches the divided road (`south-b1421.png`); another
100 reaches its median (`road-b1522.png`). Left 20 and forward 140 brings
two original traffic cars into view (`east-b1683.png`).

After forward 30, the first Enter press ran for 10 batches, followed by its
release and 70 batches. `entry-attempt-b1793.png` leaves the player outside,
apparently knocked down on the median. Forward 40 has no visible movement;
after 150 idle batches the player is upright (`recovery-b1984.png`). This
first press is not credited as successful entry.

Forward 40 establishes the current heading. Right 80 and forward 100 brings
the player alongside the front/north edge of the brown car, visible in
`car-approach-b2206.png`. Enter is pressed for 10 batches, released, and
the route advances 150, then 220 idle batches.

- `entry-b2366.png`: brown car near the camera center; a person is outside
  on the north sidewalk. At first that person was interpreted as the player
  still outside. The later camera motion, vehicle name and money correct
  that interpretation: this is consistent with the ejected driver.
- `traffic-b2586.png`: **WELLARD** appears at the top, money has risen from
  $0 to $50, and the camera follows the brown car eastward. The SLOW marking
  and overhead gantry have moved substantially left. The exact internal
  entry-completion batch is not observed.
- Hold Up for 120, release and step one: `drive-forward-b2707.png` shows
  further movement toward the intersection; the gantry has moved left from
  approximately x410 to x320 while the WELLARD remains near the center.
- Hold Up+Right for 35, release both, hold Space for 30, release and step
  one: `drive-turn-brake-b2773.png` shows the WELLARD east of the gantry,
  whose x position is now about 130. The car's previously horizontal axis
  is visibly angled clockwise. This demonstrates short controlled driving
  and a steering consequence. Space delivery is established; a complete
  stop is not separately established by a static final capture.

All 13 captures were personally inspected before progression or quit.
The result establishes this vehicle entry and short driving sequence only;
it does not qualify audio, browser input, missions, completion or performance.
No snapshot, browser, replay, guest write, forced call, save patch, module/media
copy, download or external box was used. No rejected action was retried.

## Build, inputs and closure

The ordinary full `flock /tmp/wine-build.lock bash tools/build.sh` passed;
the lock was released before the game. Maintained control-session and
source-only CLI input checks passed. The GTA2 DllMain clock regression passed
all five checks under weighted emulator slot 1 before the single gameplay
scope. The app has no bigMemory flag and takes one slot.

Qualified Node 24.18.1/libuv 1.52.1 launched the current canonical
`build/wine-assembly.wasm`, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
`build-identity.json` records commit 331fde5e0b3b4518377e59bec8404843ce3e2edd
and canonical module identity; `source.diff.gz`, `new-source.patch.gz` and
389 source pins record the observed shared source view. They are before/after
observations, not an exclusive source lease or complete actual-read journal.
All source pins, the canonical module, 71 original registered media and
27 actual CLI-mounted standard inputs were unchanged afterward. These media
observations do not establish complete installer provenance or acceptance.
The source archive is Git plus those patches; there is no retained module copy.

The controller limits each step to 2000, requests to 500, ACKs to 180 seconds,
actions to 1700 seconds and quit closure to 90 seconds. CLI guard: 1800 seconds
and 9000 batches. Native game scope: 1950 seconds plus 30 cleanup; enclosing
native scope: 2040 plus 30. Disk guard: 6,000,000,000 bytes. Both native scopes
sampled a minimum of 6,435,991,552 bytes free, above the floor; this is a sampled
minimum, not a continuous guarantee. Owned evidence forecast was 30 MB.

All 117 requests received matching successful raw ACKs, including actual
`quitting:true`. All 56 executed key edges balance; no keys remain held.
Stdin finished; stdout and stderr separately reached EOF; CLI exit and child
close were code 0 without signal. Both nested native receipts record exit 0,
no termination and no leaks. **The tool's enclosing shell reported exit 143;
its cause is UNKNOWN.** This is retained separately from the directly observed
CLI/native closures; no overall shell-success claim is made. The closed scope
was never contacted again. All five recorded controller/CLI/scope/admission/
watcher PIDs were absent and slot 1 was available at postflight.

Only this owned note is committed. Run artifacts remain ignored; `result.json`
is published last. No remote box was created: box ID, state, expiry, creation,
deletion and stop receipt are all null.
