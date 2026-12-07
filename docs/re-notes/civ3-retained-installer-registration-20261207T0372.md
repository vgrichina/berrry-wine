# Civilization III original-installer preparation, 2026-12-07

Run: `scratch/runs/civ3-retained-installer-registration-20261207T0372/`.
This is Windows 98 emulator compatibility preparation only. No original,
emulator, native input fixture, capture, profile, benchmark or download ran.
No slots were acquired and no Boat box was created; CPU and FPS are null.

The recorded original destination
`test/binaries/candidates/civilization-3-demo/Civ3-GameoftheYear.exe`
is absent. A filename search under `/home/user` and `/tmp`, including ignored
files, found no matching installer or game media. No `/dev/shm` was inspected.
The historical acquisition JSON is also absent. The maintained November 27
investigation note records the coordinator's complete acquisition at
07:46:48 UTC into volatile storage: **398157168 bytes**, SHA-1
`f9dfca4e525df25ce0667588da6fb51246fb3ba1`, SHA-256
`d0207027cf0ace1818d299db8c2b65f3a57067867cbe756d4dc6fa6d3aa96aad`.
These are historical coordinator measurements, not fresh local verification
or publisher signatures. Current size and hashes are null. Missing-after-loss
is warranted for the original package; complete installed acquisition remains
unproved. There is no claim that the volatile copy survives elsewhere.

## Maintained route and recovery

`test/candidate-corpus/manifest.json` now records the original package and
dated acquisition under `preparation`, with URL null and `packages: []`.
`tools/fetch-fixture.js` registers `civilization_3_demo_preparation` separately
from APPS. The game candidate remains unregistered for launch. Inspect it with:

```sh
'/home/user/.nvm/versions/node/v24.18.1/bin/node' tools/fetch-fixture.js civilization_3_demo_preparation --plan
```

The current command exits **2**, `preparation-media-missing`, and reports
`missing-after-loss`. The default command is also read-only for this route.
Missing, invalid and size/SHA-1/SHA-256-matching installer states are explicit.
Even `preparation-package-verified` exits 2 and leaves `local.complete=false`:
that state verifies preparation media only. It never certifies installation.
The release consumer exposes this route without inserting an app ID into the
candidate's registered executables. It carries the dated acquisition record
and preserves runtime/review blockers and null performance fields.

Recover an unchanged retained original to the exact destination above without
overwriting partial concurrent sync, then rerun the plan. No stable supported
direct URL is registered and this task requests no download. Source pages and
expired generated tokens are historical leads, not automatic fetch recipes.
No Unreal endpoint was contacted.

Once exact original media is available, a future bounded setup investigation
must first validate its serialized input/query/PNG on an actual native fixture.
Then launch the authentic Wise installer as setup and observe the actual wizard
before ordinary controls. No exact wizard coordinates, selected installation
directory or setup dependencies have been verified, so none are supplied here.
Preserve normal trial components and behavior. Retain resulting guest filesystem
and registry separately, inventory actual installed destinations and dependencies,
and verify original decoder output before registering an installed game. The
3480 raw archive records and 635 host-reconstructed WAVs are distinct evidence;
neither proves installed payload or historical decoder PCM equivalence. The
earlier 7z exit 2 remains a failed check. Trial activation remains unknown.

## Validation and source recovery

108 generated/offline fetch-fixture checks and 12 release-consumer checks pass.
They cover candidate versus registered preparation, absent originals, partial
sync preservation, truncation, same-size corruption, exact synthetic package
matches, invalid provenance, symlink rejection, and installed/gameplay separation.
Synthetic package pins are generated in new temporary fixture directories only;
no authentic package bytes were available for verification. The locked full build
passes with absolute Node 24.18.1 on PATH. An intermediate unchanged compile
failed the calibrated cost gate (374.99 units versus 354.53 allowed); its log
and calibration/step records remain retained separately from passing builds.
No budget was changed. No runtime or gameplay promotion follows.

Git archives the seven maintained source/test/note files. The run retains the
exact parent/publication receipt, owned patch and relevant foreign binary diff,
media inspection, CLI plan, actual consumer decision, build and test logs.
Reproduce the read-only local inspection with the retained `inspect.cjs` from
this run after restoring the recorded commit and any needed foreign diff;
restore original media independently using the pins above. No source tree,
media copy or snapshot module is needed for these offline checks.

Per-app entry:
`scratch/perf-suite/civilization_3_demo/preparation-20261207T0372.json`.
The concrete blocker is absent original installer, followed by unverified
installed mapping/dependency closure and normal trial startup. No performance
window exists. LF20320 sources, rejected actions and parts, historical failures
and foreign WIP remain untouched.
