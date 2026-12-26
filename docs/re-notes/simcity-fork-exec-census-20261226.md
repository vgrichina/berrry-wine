# SimCity: fork-to-tool transition in the worker census

The SimCity final-message diagnostic stopped during Boot, before the picker or
game launched. This is a demonstrated fleet-observation defect, not evidence
about SimCity construction, simulation, sound or Win16 message delivery.

Evidence is in `scratch/runs/P2-P1-simcity-fork-exec-census-20261226/`.
The failed original remains permanently closed in
`scratch/runs/P1-simcity-final-message-diagnostic-fixed-20261226/`.

Its raw `fleet-first-failure-1121359.v8` records a tool child of the registered
Cave Story model. The first sample sees the parent's inherited Codex argument
vector. The second sample sees `/bin/bash`, with the same PID, start token,
user and parent. Both actual registered models remain unchanged. The census
incorrectly rejects this fork-to-exec transition as a changed model identity.
It fails before collecting resources, so the historical resource observation
is unknown. Native supervision exits 1 without leaked processes; ordinary
Quit, game launch, normal desktop joins and client.finish receive no credit.

The repair excludes only a sampled, unregistered fork that has actually
changed to a nonworker executable. Its argument vector must have exactly
matched a sampled registered worker parent; the parent must still be a live
worker with the same start token and user. The child must retain its sampled
start token, user and parent. A registered model changing executable, an
unregistered process still running Codex, changed ownership, PID reuse or
missing parent remains a refusal. Registration, resource floors and model
limits are unchanged. No failed endpoint is retried.

The focused regression reproduces the failure before the repair and passes
afterwards. All 56 registration checks pass, including the existing real
registration-before-exec, cancellation and concurrent registration tests, and
the new transition and negative controls. A replay uses the original captured
model observations with explicitly separate, newly observed launcher and
resource facts. It is not historical resource acceptance. An initial replay
without those missing launcher facts correctly failed and is retained.

The normal serial locked full build also passes. Original-game validation
requires a fresh namespace, current source pins and a distinct runtime grant;
this change alone establishes no new gameplay or audio result.
