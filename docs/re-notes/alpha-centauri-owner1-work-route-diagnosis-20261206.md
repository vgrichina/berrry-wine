# Alpha Centauri owner1 Formers route, 2026-12-06

Offline emulator compatibility/gameplay engineering only. Evidence:
`scratch/runs/alpha-centauri-owner1-work-route-diagnosis-20261206T032043/`.
Original executable instructions are guest Windows 98 game logic, not a
real-system/security target. No game/emulator, endpoint, snapshot decoding,
guest write or new turn was used. No maintained code fix is justified.

**Human work goes through the human unit-selection/action loop, not an
owner1 invocation of the AI scheduler. The earliest missing observed decision
is the return of allowance59e6f0(9,0) to 59ed3f inside eligibility59eca0,
followed by its spent subtraction and eligibility branch.** Two such actual
calls survive after the AI passes; their results do not. This identifies a
concrete next observation without inventing a mine defect.

## Human phase and timing

`native.txt` contains selected instruction-aligned excerpts. Addresses below
are original terran.exe VAs; this task did not resolve new emulator regions.

| Site | Static instruction/meaning |
| --- | --- |
| 515bd0..515bdf | ESI iterates factions; live mask byte[93a051] gates participation. |
| 515c18..515c2a | If bit ESI of byte[93a050] is clear, jump 515d18, push ESI and call AI scheduler560800 at515d19 (return515d1e). |
| 515c30..515c36 | For a set mask bit, ESI==dword[907c9c] selects515cf6. Other human-faction handling has additional gates. |
| 515cf6..515cfb | ECX=8e40c8; call506420, the current human's unit/UI loop. It precedes the next faction increment515d42. |
| 516234..516269 | The other scheduler caller51625d also requires active mask set and human mask clear. It is not a hidden unconditional owner1 scheduler call. |
| 50689c / 503550 | Selection calls5032e0;503582 stores selected index in [this+23bdc]. |
| 5033c8..5033d3 | Selector calls59eca0(candidate); zero return skips that candidate to5034a0. Further flags/ranking still apply to nonzero return. |
| 506a22..506a4f | With selected index>=0, human loop calls505f60(this). |
| 50617b..5061d1 |505f60 calls59eca0(selected). Zero goes5062f3; nonzero proceeds. Unit flags mask0x4200 selects alternate processor route; otherwise nonzero order goes5061d8. |
| 50623f..506246 | Ordinary order path calls51d890(unit,0), ECX=90a258. |

Thus an eligible owner1 Formers can work during the current human phase,
before that phase finishes. Across an ordinary End Turn → Yes → OK, the
next opportunity is the **next human unit loop after intervening AI factions**,
before the following End Turn; it is not necessary to expect an owner1
scheduler560800 entry during AI passes. Static ordering is conditional on the
live masks, selection and UI-loop state. It does not prove which mouse edge
caused any particular instruction.

The retained selected sequence is AI2,3,4,5,6,7,0, then allowance calls with
return59ed3f at sequence158 and163. This agrees with reaching a human
eligibility check after the AI portion. Those records lack batch/time and the
predicate's caller return address, so they cannot be assigned to selection
versus selected-unit processing, or to an exact EndTurn/Yes/OK edge. The prior
run's acknowledged screenshots are S5916 prompt, S5946 Yes selected, S6036
after confirmation. Its post-base counters remain unavailable; no new
confirmed turn-boundary claim follows here.

## Actual owner1 evidence and the missing return

`retained-analysis.json` rechecks all169 retained records without starting a
guest. Unit9's validated52-byte record at91e9cc is unchanged at these copies:
position46,22, prototype1, owner1 (+14), signed order6 (+17), work2 (+37),
spent0 (+40). Its flags DWORD at+4 is0x00010000, so the 0x4200 test in505f60
would select the ordinary order route **if that record reaches that test**.

At retained sequences158 and163, actual59e6f0 entry stack words are
`[59ed3f,9,0,...]`, instance0/syncDepth0. Unlike the other20 allowance entries
(return54331b), these identify the call at59ed3a inside59eca0. The entry EAX
is not an allowance return. The normal static path to that call has already
checked valid position, owner against[907c9c], flags,59ed70 result and order;
order6 passes the order1/2/3 exclusion. This is meaningful human-eligibility
reachability, not proof of the caller of59eca0 or its result.

The precise unresolved edge is:

```
59ed3a call59e6f0(9,0)
59ed3f xor edx,edx             ; genuine call-return block entry: EAX is result
59ed41 add esp,8
59ed44 mov dl,[esi+91e820]     ; unit spent, +40
59ed4a sub eax,edx            ; interior instruction
59ed4c JS59ed59               ; negative remainder -> return0
59ed4e cmp eax,999
59ed53 JG59ed5f               ; positive large remainder -> return1
59ed55 test eax,eax
59ed57 JNZ59ed5f              ; positive remainder -> return1
59ed59 ... xor eax,eax;ret    ; zero -> return0
59ed5f ... mov eax,1;ret
```

No retained successor establishes that return/subtraction. Zero or negative
remaining allowance would legitimately reject unit9 even with spent0 if the
allowance itself is nonpositive. A positive remainder only clears this gate;
it does not prove selection or work. No allowance number is inferred here.

## Work execution and the helper's separate role

For the ordinary human order path,51d890 first branches on[90be1c]:

* Zero:51d8a6 pushes unit;51d8aa directly calls4cdc30(unit), return51d8af.
* Nonzero: order6 falls through51d8d3 (ESI=0),51d8dd (EAX=0),51d993.
  With second argument0,51d9ab first calls51c480(&unit,0), which can return
  early. On continuation,51d9c6 selects51da0e and51da34 submits command2404
  through576140. This is a network ACTION request; **it is not a direct call
  to4cdc30**. The separately identified4404 "From Server: ACTION" handler
  is selected by520054/52005f and calls4cdc30 at5218d9. Request2404 to
  execution4404 transport/authorization is not proved in this bounded task.
  Current[90be1c] is not retained by the old observer; neither arm is claimed
  dynamically. This qualifies the preliminary route update made during work.

Dispatcher4cdc30 reads signed order:4<=order<24 pushes mode1, order-4,unit
at4cdc52..55, then4cdc56 calls4c9880. For unit9/order6 the arguments are
**(9,2,1)**, caller return4cdc5b. This is work, distinct from the known display
estimate(9,2,0). At4c9c83 nonzero mode branches to4c9cf8, which calls
59ee50(unit); return block4c9d01 adds the low byte of local work increment
[EBP-10] to old work, writing at **interior instruction4c9d1f** to
[EDI+91e81d] (unit+37). Earlier routine gates and increment computation are
not dynamically established; reaching mode1 entry alone does not prove store.

The alternative flagged route calls560520(unit) at5062d8, return5062dd;
AI scheduler also calls it at560a0f. In560520:

* 560659 calls552d70(unit); genuine return entry56065e, test560661;
  nonzero branches5606c5 and returns1 without the work dispatcher.
* Helper zero calls59e6f0(unit,0) at560667, return56066c; subtraction560677
  uses live spent. Negative or zero goes560686 and returns1 (possibly after
  presentation); positive goes5606d1.
* At5606d1 the local[EBP+8] is a replaced flag, not the original unit index.
  Its value was set at56054f/560558 from owner==[907c9c] AND[90be1c]!=0.
  Nonzero calls51d890(unit,1) at5606f3; zero reaches56075b and directly
  calls4cdc30(unit) at56075c.

Consequently missing552d70 return is relevant **only after attribution to
this alternate processor**. It is not a universal prerequisite for ordinary
human order6 work.

## Minimal observation plan (not executed)

In a separately authorized fresh scope, arm passive synchronous observations
before any ordinary input; qualify main, callbacks and both cooperative
instances with the final observer. Preserve immutable call/return tokens
(instance, nesting, stack/frame and unit) and caps. Do not rely on endpoint
sampling or a missing selected record.

1. First close just the observed edge:59e6f0 entry(unit9,mode0,return59ed3f)
   paired with59ed3f copying actual EAX, unit52bytes, ESI and[EBP+4] (the
   eligibility predicate's caller),[EBP+8], current owner and[90be1c]. Copy
   successors59ed4e/59ed55/59ed59/59ed5f to establish the signed subtraction
   outcome. Record the ordinary input phase/batch at emission. This separates
   legitimate ineligibility from an execution discrepancy at this gate.
2. Only if eligible, follow return landing5033ce (selection) or506180
   (processing), selected index[this+23bdc], and51d890 entry arguments.
   Use51d8af return /4cdc30 entry and4c9880 entry(9,2,1) for the direct arm.
   For the nonzero[90be1c] arm, record51c480 return51d9b0 and actual2404
   submission/4404 receipt before alleging missing dispatch. If flags change
   into the alternate route, pair552d70 return56065e and allowance56066c,
   then branch successors560686/5606d1 instead.
3. For store proof, use4c9cf8 and return landing4c9d01, copying frame unit,
   old work and local increment; capture first branch successor4c9d3a or
   4c9d5e with same frame and new work. These bracket the straight-line store.
   A qualified writer observation at4c9d1f can resolve an unchanged-value
   store; a change-only watch cannot. Do not treat interior4c9d1f as an
   automatically observable block entry. Verify base growth/production after
   the same ordinary boundary independently, without cancellation/reissue.

Agreement with the recorded native operands/branch and a documented skip is
guest behavior. A discrepancy in an actually paired transition/store is a
specific emulator investigation target; it still needs reproduction before a
fix. No unsampled absence, unchanged endpoint or entry EAX establishes one.

Inputs are pinned by path/size/SHA256 in `input-pins.json`; recovery uses
`recovery.json`, the recorded Git revision and relevant binary diff, plus the
existing original EXE/predecessor paths. No binaries/modules/media are copied.
Exploratory excerpts with misaligned starts are retained separately and are
excluded from final address evidence. Historical UNKNOWN128 and interrupted
scopes remain untouched. No workers, test boxes, runtime processes or locks
were created; box ID/state/expiry/stop receipt are null. Result metadata is
written last after publication and ownership release.
