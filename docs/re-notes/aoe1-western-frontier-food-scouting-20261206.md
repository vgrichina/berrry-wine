# AoE1 western frontier food scouting

One strict S5806 restore revealed new western grassland and the western side
of a woodland. The selected Hatti Clubman remains 40/40. A hover at (108,263)
did not identify food; no food source, gathering order, work, carry or delivery
was established. This bounded search does not establish map-wide food absence.
All input operated inside the emulated Windows guest for emulator compatibility
and rendering progress. No emulator defect or maintained code change resulted.

Evidence: `scratch/runs/aoe1-western-frontier-food-scouting-20261206T045533/`.
Source checkpoint SHA256:
`2a40575a1c9a82d519416751c6a57e90ddd8ce6a178428d29782a93b6c804a54`.
Offline and live strict restore passed full 512MiB, two actual instances with
4411 saved globals each, and 19 host parts. Every fingerprinted argument stayed
unchanged. Production `runFingerprint` proved max6000 and max8000 canonical
fingerprints equal; an awaited harmless fixture saved under 6000, strictly
restored under 8000, captured and normally Quit before the original launch.
No mismatch bypass or second original occurred.

Grounded route: (126,155) west-northwest, minimap (520,420), then (513,411),
followed by ground orders (365,260), (280,282), (199,283), and (94,276).
Selected captures show western displacement and newly revealed grass, woodland
and sand. Exact arrival at each clicked pixel is unverified. Final capture
`game/09-west-northwest-grass-edge.png` shows the Clubman near (118,283),
with further grass toward (35,266) west-northwest; recenter before following it
offscreen. Food is 200. The wood display reads 91 in both fresh initial and
final captures, correcting the predecessor's written 98; no wood delta is claimed.

Normal save was DONE at **S6475 before ordinary Quit**:
`game/exploration-progress.wasnap`, 18,285,422 bytes, SHA256
`0487b6cec47df667d0d1a74b3d8767b9f9b6f291e825b5a5abe7dccebf3d80a6`.
Offline validation passes full 512MiB / 2 x 4411 globals / 19 parts.
`checkpoint-resume-recipe.json` preserves the exact tested arguments including
max8000, leaving 1525 batches. Recovery requires module SHA256
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`
and matching facts SHA256
`b992412bac1dca1df8a9bd10756854b42146416a138c74ee06c5cd13024e0e07`.
Git provenance, relevant binary diff and new-file patch are retained; no module
or game-media copy was made.

Before transport, 393 source pins and 144 input pins covered MIDI, 153 compiler
inputs, all seven BUILD_FILES, watx-facts and build-compile-wat. Actual runtime
load counts 219 / 217 / 326 were covered; postflight source/input drift is empty.
Absolute Node24.18.1 SHA/zstd guards covered every Node process, including the
launcher running native-supervise in-process. Awaited harmless fixture checks
covered exact query, numeric keys held/released after advancement, input
consumption/dispatch, balanced mouse forms, read-only snapshot/capture, save
DONE and Quit. Admission/readiness preceded transport; replies remained 55s.

Original totals: 669 advances, 8 gameplay choices (10 including save/Quit),
179 matched requests, 380 matched sends/ACKs, at most 5 TOTAL advances per
control command. All three native scopes Quit and closed 0 with both EOFs,
no termination and no leaks; all nine recorded PIDs are absent and slot3 was
released. Minimum sampled /home free: 1,537,806,336 bytes. No UNKNOWN, resend,
stale contact, workers, guest writes, full dumps, WARP or boxes occurred.
Historical predecessor signal sender UNKNOWN remains unresolved. Box ID,
state, expiry and stop receipt are null.
