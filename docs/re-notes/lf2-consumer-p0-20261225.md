# LF2 consumer diagnostics: P0 review and landing

The waiting consumer-event extension adds bounded diagnostic rows to the existing,
default-off LF2 observer. It retains live comparison operands, selected committed
CALL/RET identities and reset-path exclusions. The implementation and remaining
coverage gaps are described in [the original investigation](lf2-consumer-events-light-20261225.md).
This remains emulator compatibility and observation work; it does not qualify
normal gameplay frames or establish speed. Qualified stays zero and coverage gap
stays one. No indirect-call, alias-read, callback or match-epoch certificate is supplied.

P0 review checks the existing guarded call/return integration, unchanged default-off
behavior, sticky invalidity, bounded immutable event storage and four-frame call
stack. All 192 packed event slots have one definition, one reader and one emitter.
The seven conditional paths retain executed register operands rather than replacing
them with later memory reads. The existing residency checks remain in use.
Reset records describe pre-store exclusions, not successful stores. Existing
unsupported-uop invalidation remains active.

The retained final candidate module is SHA-256
`e12cc98a52e3cd4571deb916fc499ce0fe41377c908c259af6d0b611b5e75d5d`.
Its 167 compiler inputs match current published main with only the owned
`src/05d-lf2-normal.wat` overlay. All 17 protected foreign inputs remain byte-identical
and are excluded from this piece. The normal physical locked full build passed
at 10:01 UTC, native exit 0 with no tracked leaks. Its physical module includes
foreign WIP and is therefore not the published-source game module.

Evidence lives in `scratch/runs/P0-lf2-consumer-review-20261225/`.
The final focused scope passed the original observer (23 groups), consumer events
(31 groups) and committed-return regression (17 groups) against the exact candidate.
Native exit was 0 with no tracked leaks or guard trigger; minimum available RAM
was 3,499,298,816 B and disk 11,131,437,056 B. Earlier failed builds and interrupted
test scopes remain failed. This reviewed piece is published with the normal full
build and focused receipts; it leaves the documented coverage obligations open.
