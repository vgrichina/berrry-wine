# FIFA 98 TeamSelect target consumer, 2026-12-13

Run `fifa98-team-confirm-consumer-20261213T4840` locates a target error in the
specified confirmation route. Its single original reaches England/Italy
Team Select, but the specified `(.952,.825)` click lands on a passive footer
object rather than an actionable button. No emulator defect or production
fix was established. Controller Select, Digit1 assignment and first selected
player response remain untested; no second original ran.

This is Win98 emulator compatibility engineering. Narrow original-code
inspection and executed scalar observations establish the guest's mouse/menu
behavior. No guest writes, broad heap reads, private controller arrays,
original patches or real-user input capture were used. Earlier 4828 artifacts
were reviewed first and remain intact. Its missing assertion poll rows are
not reinterpreted as continuous TeamSelect evidence, and 4800's different
route/module does not isolate this action.

The sole original used published source
`a59b3d5c52b4e3f22191fd388603249e64308676`, canonical module
`9b483278f36506deed4747b3a362562be33701749cdd5a724ce889e8e37624fc`,
160 compiler inputs and all 231 unchanged media files plus exact manifest.
Served Git and module/media pins passed before and after. The default
viewport `null`, ordinary mapping and CPU settings, Worker deadline clock,
running 22050 Hz audio and run-only VFS/profile were preserved. Other workers'
source changes were excluded by serving the published revision.

The corrected 4816 fresh-screen helper reached Main Menu, Match Select and
Team Select. The three trusted clicks lasted 88.285, 89.205 and 93.975 ms.
The team click began 463 ms after its current verified screen pair, with
unchanged live canvas geometry, browser `(578,641)` and guest `(608,426)`.
Owner TID 2 returned from both ordinary WNDPROC dispatches with EAX 0 and
matching return PC/ESP. Writer return ordinal 27 records mask 1; main TID 1's
actual reader returns at ordinals 31 and 40 copy `[1,608,426]` and
`[0,608,426]`. Input delivery to the main input path is therefore established.
The repeated UP writer value is suppressed separately from the retained
ordinary UP callback return.

The added read-only sites observe naturally called hit testing, not a host
walk through guest objects. Static `0x43b008` checks the target rectangle and
returns its Boolean in **AL**, not the whole EAX. Each retained return is
paired with its actual call's expected ESP at PC `0x435dbe`.

| Retained ordinal | Executed result |
| --- | --- |
| 97–98 | Rightmost footer button target `145454304`, rectangle `(590,370,40,49)`, callback `0x43f13c`: hit test returns EAX `0x100`, **AL 0**, ESP `122682772` equals expected ESP. |
| 129–130 | Passive footer target `145457472`, rectangle `(300,417,340,20)`, callback **0**: returns EAX `0x101`, **AL 1**, with the same correctly paired return PC/ESP. |
| 189–190, 221–222 | A later retained pass repeats those false/true results. |

The specified guest Y 426 is seven pixels below the actionable button's
exclusive lower edge 419. The retained records contain 56 distinct naturally tested target rectangles;
every retained rectangle containing this point has callback 0.
Closing per-site caches identify passive target `145457472` as the hovered
and pressed object during later acceptance samples. Static acceptance
`0x43afb8` returns directly when target+`0x30` is zero. This supplies a concrete
reason this specified point does not invoke that button; it does not identify
the intended confirmation control's screen event or prove a corrected route.
No alternate click, footer-circle retry or keyboard input followed.

The diagnostic is run-only, with count sites off before `team-confirm`,
16 sites, 240 global retained records, eight pending calls, 20,000 API/trace
callback budgets and closing snapshots. It reached its global record cap:
240 records survive, including 224 consumer records; 275 later record attempts
were dropped. Main TID 1 still counted 300 input/reader/queue entries, 340 menu
updates, 280 hit-test entries/returns, five acceptance entries, four down-return
site hits and one up-return site hit. No screen-dispatch-site hits were counted.
These counters and last-value caches are **not** replacement acceptance
PC/ESP tuples: those later detailed records were lost to the cap. There were
no pending pairs, observer errors or API/trace-budget losses at closing.
Local synchronous scalar copies and host reservation ordinals are not an
atomic inter-Worker snapshot; instrumentation cannot establish a timing cause.

The route helper now serializes every bounded TeamSelect poll even when the
assertion throws and observes at least the full 4.5-second interval. Four
finite tests exercise the actual exported helper: absent transition, early
stable transition, brief transition and delayed stable transition before eight
seconds. The actual original retained all 32 post-click raw frames and rows,
from 899 to 7,957 ms after UP, plus immediate-UP, final and closing samples.
Every retained poll classifies as Team Select and none as Controller Select;
the classifier recognizes the retained actual Controller Select reference.
Selected raw images were visually reviewed. Discrete samples do not prove
continuous state between captures. The bounded loop ended 8,060 ms after UP,
including its final scheduling/check overhead.

A reused compact authored public PE passed on this current module with a
trusted 94.155 ms click, executed store/consume returns, unchanged suppression
and record-cap checks; it uses `checkLoadPeEntry`. Finite controls of the actual
observer verify default-off behavior, copied target geometry, matched return
PC/ESP, rejection of wrong ESP and closure. Key/freshness helpers, Node 24
syntax, LoadPE caller gate and pin/closure audits passed. The full 16-thread
suite was not repeated. One offline review script initially read an omitted
cache from its compact summary; it was corrected to read the retained closing
record, without contacting any runtime. This documentation-only publication
claims no fresh full production build, emulator RED/GREEN repair, gameplay
qualification or CI success.

The original primary/native exits 1 for the bounded route assertion, without
signal, fatal guest/page error or tracked leak; the authored control exits 0.
Raw final image, released key/mouse state and seven closing live observers
were retained before ordinary Stop. Both scopes acknowledged guest-memory
release; Chrome exited 0 with both EOFs, controller pipes reached EOF, servers
closed and temporary profiles were removed. All 59 recorded runtime PID
identities were absent. Separate native EOF and individual render/audio ACKs
were not sampled. No Boat box was created: ID/state/expiry/create/delete/stop
receipt are null. Ignored evidence retains exact tested helpers/module,
selected earlier-artifact hashes, all bounded post frames, receipts and seal;
`result.json` is written last. Intended confirmation semantics and later
keyboard/player response remain unverified.
