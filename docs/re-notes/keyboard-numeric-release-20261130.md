# Numeric keyboard reset ownership

Run: `scratch/runs/20261130-keyboard-numeric-release/`.

The four `keyboard-physical-buffer.test.cjs` failures at line 85 were stale
expectations following production repair `928918b8651c8a7f8eae75c10dd688a2ccc34a48`.
The renderer implementation is correct for this case. No input implementation
change or new original MDK2 run is required by this test correction.

`pokeKeyDownState` tracks unknown/numeric, left and right owners separately for
Enter, Shift, Control and Alt. Repeat does not add another owner. Releasing a
known side clears only that side. A numeric UP resets all owners, emitting
numeric UP first when a numeric owner and physical owners coexist, followed by
left/right tagged UPs. Without a numeric owner, physical reset emits only the
tagged releases. Repeated or stale releases emit nothing. Replacing the physical
map forgets companion owners; `releaseFaultInput` also discards queued events
without synthesizing guest input.

The distinction is visible to a real consumer. WAT `di_kbd_buffer_format`
registers both selected VK representatives and exact DIKs. `di_kbd_collect`
maps an untagged event to the lowest selected DIK for its VK; tagged events
retain their DIK and cannot substitute for omitted sides. Example: a left-only
Shift format admits numeric DOWN at DIK 42. Right Shift DOWN is filtered out.
Numeric UP must therefore supply an untagged release at DIK 42. Sending only
tagged right UP leaves the admitted numeric DOWN without a release, even though
immediate state is already clear. The same counterexample applies to Enter,
Control and Alt, and to a right-only format with the sides reversed.

The previous failing test first admitted numeric DOWN, then both physical
owners. Expecting only the two physical UPs discarded the numeric owner's
release. The companion contract-validation test had the same stale assertion.
Both now assert all three releases, shared timestamp and consecutive sequence
numbers. New focused cases check the omitted-side counterexample, repeat,
aggregate legacy clients, immediate reset state and physical-only reset.

The unchanged public integration test
`test/test-directinput-modifier-mixed-release.js` exercises LoadLibrary,
GetProcAddress, DirectInputCreateA, CreateDevice and guest x86 COM calls through
the full production module in direct and synchronous RPC modes. It covers
standard and custom left/right/both formats, immediate state, PEEK, consume,
stale releases and output/stack guards. A run-local negative control removes
only the numeric-owner UP line from the renderer: the public consumer then
fails its release contract. This proves why suppressing that UP to satisfy the
old host assertion would regress production behavior. It is an authored native
consumer test, not Windows reference behavior or original-game qualification.
