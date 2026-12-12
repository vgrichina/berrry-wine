# StarCraft: SCV selected; first mineral order interrupted

Run `scratch/runs/starcraft-browser-first-scv-mineral-deposit-20261212T4584/`
made one fresh default browser launch of the original registered
`starcraft_shareware` on published main `10567d197520621653f7fbdc975cc1809dcca764`.
Ordinary Start and Tips OK reached a mission with a friendly Command Center,
four visible SCVs and a reachable-looking mineral field. One balanced 64 ms
left click selected **Terran SCV, Private, 60/60, Kills 0**. The first
mineral-harvest/deposit objective remains **unobserved**: the actual primary
received SIGTERM before any mineral right click. There was no gameplay/API
defect established and no production fix, second launch or retry.

The two nearby unselected neutral page captures were requested inside one
controller command. Their screenshot calls began 247 ms apart and both
completed within a 382 ms bracket; this comes from executed capture receipts,
not queue timing. Both show **250 minerals, 200 gas, 12/42 supply**. The
resource-digit crop and the crop containing all four workers have zero changed
pixels; 14 world pixels changed elsewhere. The workers occupy the same
positions. This short observation establishes initial visible state, not a
general claim that workers never harvest autonomously. No pickup, cargo,
return, deposit or mineral increase was observed or attributed to the selected
SCV. The mission does offer the required units/resources; absence of an economy
is not the limitation.

The native supervisor records incoming SIGTERM at approximately
`2026-12-12T23:48:37.881Z`, before its configured 620-second deadline. It
propagated the signal; the driver also recorded SIGTERM. The initiating sender
is unknown. Native exit was 143 with `leaked=false`; the browser ended by
SIGKILL with both output EOFs. Public Stop failed on a detached frame, so
memory release and individual renderer/audio retirement ACKs are **unknown**.
The last live samples had buttons=0, no physical keys down and input queue=0;
this is not a successful final Stop ACK. The later run-only counter-observer
helper refused the closed-scope guard before connecting to the browser. Its
authored pixel-change controls never ran, it made no endpoint contact, and no
harvest order was queued. It is not qualified for future use by this result.

All eleven original inputs match the existing 3064 size/SHA inventory before
and after. EXE SHA-256 is
`b2461f58aca73df0af402009f2a33fae85ce57626eb938479effd12e972c1c26`;
MPQ SHA-256 is
`499655e14b20b7d63c4d4c34a126eee941dc56fb6be84322cf02cacf4aefebe3`.
The registered `ophelia terran1` route was disclosed and unchanged. Fresh
profile/VFS/generated state remained temporary; no original or configuration
was installed into candidates. Cooperative execution, 512 MiB, Auto slice,
default audio, clock, CPU flags and optimizers stayed unchanged. No new cheat,
mission change, guest write, snapshot, replay, production queue or combat was
used. This was Win98 guest API/input/render compatibility work.

The actually served module was 2,799,703 bytes, SHA-256
`99a26dba916cd204046439f1b51aaa74143a7d23520081bbc8c9a1a528babae3`.
Its 158 compiler inputs and 2,186 tracked runtime inputs match the published
source. Original delivery verified 169 static/bundle members, three actual
bundle bodies and 29 supplemental published Git paths. Media were hashed while
served without retaining another copy. Pending loading and optional 404s were
nonterminal; no actual original PE, Worker or page fatal was reported.

Before the original, Node 24.18.1 locked full build and five focused
LoadPE/startup/clock checks passed. The direct-server 4496 adapter retained
`defaultViewport:null` and avoided Fetch interception. Current real Worker
startup traversed all seven stages; intentional import failure, unchanged
20-second silent-worker timeout, trusted balanced left/right clicks and capture
passed. Additional authored browser controls exercised the same readiness
state machine with a real Worker ready message, allocated Memory, benign 404,
page closure, cancellation and deadline, plus real Worker/page exceptions. The
PE-prefix test deliberately exercised the production console error boundary;
it was not an actual malformed-PE load. No control is presented as an emulator
RED/GREEN repair.

The browser reported software rendering; the real AudioContext was running at
22,050 Hz. Physical audibility, audio quality and performance were not assessed.
The earlier 3064/3612 loading/input findings and 4496 Marine result are unchanged.
No Boat box was created: box ID/state/expiry/create/delete/stop receipt are all
null. Evidence retains the signal, closure, exact identity and publication
receipts; CI is reported separately without an unobserved green claim.
