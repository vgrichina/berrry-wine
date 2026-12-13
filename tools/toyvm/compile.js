'use strict';

// Compile a whole reachable program into the thread arena, with branch targets
// resolved to arena addresses.
//
// This is what separates a benchmark from the gate. The gate runs one
// instruction per call into wasm, so host-call overhead dwarfs everything and
// no dispatch difference could possibly show. Here the entire loop lives in the
// arena and one call runs millions of dispatches -- which is also what the
// production interpreter does, so the shape being measured is the real one.
//
// Layout is a trace cache, not a basic-block graph: straight-line code is
// appended until a branch, and a branch into the middle of already-compiled
// code simply compiles that tail again. Duplication is cheap and keeps the
// fall-through path contiguous, which is exactly the property the dispatch
// variants are being compared on.

const isa = require('./isa');
const { decodeOne, H } = require('./decode');
const { ARITY, FUSE, TRACE, SPIN, PSPIN, SPEC, applyExtract, NOFLAG, FLAG_EFFECTS,
  prepareTables, HANDLERS, TAKEN_AT } = require('./emit');
const { eligibleRuns, treeKey, blockWidth: treeBlockWidth } = require('./tree-fold');

// Per-handler facts the compile loop asks for on every program. HANDLERS
// grows in prepareTables (flagless twins, register specializations), so these
// are built on the first compile after it, not at require time. A `require`
// plus a findIndex or a regex per op was 20% of a scratch compile's own time
// on CYCLE's mixer, which recompiles 66k times a minute.
let IN8 = -1;
let GSPIN = -1;
let CALL_OP = null;   // Uint8Array over handler index: 1 for a call
function handlerFacts() {
  if (CALL_OP !== null && CALL_OP.length === HANDLERS.length) return;
  IN8 = HANDLERS.findIndex(x => x.name === 'in_8');
  GSPIN = HANDLERS.findIndex(x => x.name === 'in_8_gspin');
  GS_FACTS.length = 0;
  CALL_OP = new Uint8Array(HANDLERS.length);
  for (let i = 0; i < HANDLERS.length; i++) if (/call/.test(HANDLERS[i].name)) CALL_OP[i] = 1;
}

// IFEN: THE BOUNDARY AN STI'S INTERRUPT SHADOW ENDS AT IS A BLOCK TRANSFER.
//
// STI with IF=0 inhibits maskable interrupts on the boundary right after it,
// until the NEXT instruction completes; STI;RET runs the RET first, STI;CLI
// recognizes none (Intel SDM 325462-093 Vol. 2B 4-674; Vol. 3A 7.8.1 p. 7-8;
// Vol. 3C Table 27-3 p. 27-7). So the first boundary an IRQ held for IF may go
// in at is after the instruction FOLLOWING the STI. The loop below decodes
// that follower into the STI's own block, whatever starts there, and ends the
// block right after it: with the follower's own transfer when it is one, and
// with `jmp_ifen` (emit.js) otherwise. Every arm already honours a block
// transfer -- CONT, which now also refuses on $ifarm -- so the handback lands
// on that one boundary at the same dispatch count everywhere. Room for an STI,
// two followers and the jmp_ifen is far below this.
const IFEN_ROOM = 48;
// STI IMMEDIATELY FOLLOWED BY AN SS LOAD -- UNCONFIRMED, INFORMATIONAL ONLY.
// No primary source states this combination. The only related statements are
// SDM Vol. 3A 7.8.3 p. 7-9 ("only the first of consecutive SS loads is
// guaranteed to inhibit") and Vol. 3C 29.3.1.5 p. 29-14 (VMX guest state never
// shows blocking by STI and blocking by MOV SS at once). Two behaviours fit:
//   true  -- defer once more: the boundary is after the instruction FOLLOWING
//            the MOV SS / POP SS (both shadows applied independently; what
//            test-toyvm-irq-if-enable.js's informational sti_movss case expects);
//   false -- the boundary is right after the MOV SS / POP SS (STI's shadow
//            alone, the SS load's own shadow not composed onto it).
// Whichever is set, the boundary is still a block transfer, so every arm agrees
// with every other; only which boundary is architecturally right is open.
// Change it here and nowhere else.
const IFEN_STI_MOVSS = true;

function compileProgram(readByte, cs, entryIp, opts = {}) {
  // ARITY, NOFLAG and FLAG_EFFECTS are filled on first use rather than at
  // require time (emit.js says why), and they are held here by reference.
  prepareTables();
  handlerFacts();
  const arenaBase = opts.arenaBase === undefined ? isa.THREAD_BASE : opts.arenaBase;
  const maxWords = opts.maxWords || (isa.THREAD_SIZE >> 2) - 16;
  // Where this code segment actually starts, and how far the address bus goes.
  // In real mode the first is cs<<4 and callers leave it alone; in protected
  // mode the selector says nothing about the address and the base comes from
  // the descriptor CS was loaded through.
  const codeBase = opts.codeBase === undefined ? (cs << 4) : opts.codeBase;
  const mask = opts.mask === undefined ? 0xFFFFF : opts.mask;
  // The D bit of the descriptor CS was loaded through: the default operand and
  // address size of every instruction in the segment, and a 32-bit EIP that no
  // longer wraps at 0xFFFF.
  const d32 = !!opts.d32;
  // Whether EIP is a full 32-bit offset in this segment. Normally that is the D
  // bit, and it defaults to it; protected mode is the case where the two come
  // apart, because a D=0 descriptor may still carry a limit past 64K and the
  // guest may be executing above it. See decodeOne.
  const ip32 = opts.ip32 === undefined ? d32 : !!opts.ip32;
  // Region keys carry the same code-segment shape the block cache keys do.
  const csKey = d32 ? `${codeBase}d` : (ip32 ? `${codeBase}w` : codeBase);
  // Guest IPs (the address AFTER the store) where a CS-override store has been
  // watched hitting nothing compiled, over and over. See benignPatch in
  // dos-loop.js: the decoder's rule for self-patching code is a static guess,
  // and this is the host telling it the guess was wrong here.
  const benign = opts.benign || null;
  // The wasm decoder, when the caller has one. It decodes a RUN of instructions
  // per call and stops at the first opcode it does not implement, at which point
  // the loop below decodes that one instruction itself and offers wasm the next
  // run. So coverage buys time in proportion to itself and correctness never
  // depends on it: everything it declines is decoded exactly as before.
  //
  // See docs/toyvm-decoder-in-wasm.md, and tools/toyvm/decode-diff.js for the
  // differential test that the two decoders agree where they overlap.
  // A PAGED compile (dos-loop.js, CR0.PG): `paged(d, ip)` judges each decoded
  // instruction -- 'refuse' stops the block in front of it (a fetch the page
  // tables do not map, a system instruction paging-exec.js runs alone),
  // 'mark' puts a restart mark (emit.js pg_mark) in front of it. Every block
  // head gets a mark too, so a fault anywhere rolls back to a mark the guest
  // passed in this block and the host replays from there (dos-loop.js
  // runPaged). The wasm decoder never sees a paged compile: it has no hook.
  // A mark also goes in after PAGED_MARK_EVERY unmarked instructions: the
  // undo journal (isa.js PAGE_UNDO_SIZE) holds every byte stored since the
  // last mark, and a straight line of unrolled stores (Daggerfall's) overran
  // it from one block head.
  const paged = opts.paged || null, PAGED_MARK_EVERY = 32;
  // TOYVM_PAGED_HEADS=0: every block head a full mark again (the A/B partner).
  const PAGED_HEADS = process.env.TOYVM_PAGED_HEADS !== '0';
  let pagedRefused = -1, sinceMark = 0;
  const wd = paged ? null : (opts.wasmDecoder || null);
  const entry = ip32 ? (entryIp >>> 0) : (entryIp & 0xFFFF);
  // Blocks another live program of this code segment already holds
  // (dos-loop.js CodeCache.entryFor). `extern(ip)` is that block's arena
  // address or undefined. A block head found there is not decoded again: the
  // edge into it is linked to the existing copy, and the caller records the
  // link so dropping that program unlinks it (the edge then reads 0, "look it
  // up or hand back", like any unresolved one). Without this every new entry
  // re-decoded its whole reachable subgraph -- in a flat 32-bit program most
  // of the program -- and 80% of the words compiled were blocks some live
  // program already held (Duke Nukem 3D, DOOM: compile-census.js).
  const extern = opts.extern || null;
  const externs = new Map();     // guest ip -> arena address in another program
  const externAt = (ip) => {
    if (extern === null || ip === entry) return undefined;
    let a = externs.get(ip);
    if (a === undefined) { a = extern(ip); if (a !== undefined) externs.set(ip, a); }
    return a;
  };

  const blocks = new Map();      // guest IP -> arena address
  const blockIps = [];           // emission order
  const blockStarts = [];        // word index each of those starts at
  const words = [];
  const fixups = [];             // { wordIndex, ip }
  const pending = [entry];
  const unimplemented = new Set();
  // Every byte this compile DECODED, as linear [from, to) ranges. The host
  // marks them in isa.CODE_BITMAP so a later store into any of them is seen for
  // what it is: a program rewriting code that has already been compiled.
  const covered = [];
  // Parallel to `covered`: the linear address just past the first instruction
  // in that block that writes memory, or -1 when it writes none (-2: no
  // per-block information, e.g. a region guard). dos-loop.js's pure uncached
  // compile reads it: bytes from the first store on can still run in the same
  // straight line after that store, so their code bits must stay up.
  const coveredStore = [];
  // Word index -> guest ip of the instruction emitted there. Only a branch
  // publishes an ip into the arena, so without this a reader of the words
  // cannot say where a mid-block op sits in the guest; region-jit needs
  // that to turn a branch to an ip inside its own body into a wasm `br`.
  const wordIp = new Map();

  // Superinstruction formation. Off with `fuse: false` (run-dos.js --no-fuse),
  // which is the A/B partner: fusing preserves $steps exactly (see
  // genFusedBranches), so an unfused and a fused run must agree frame for
  // frame, and any difference is a bug rather than a retiming.
  // Never under oneInsn: with TF set the CPU owes the guest an INT 1 after
  // EVERY instruction, and a fused pair is two of them. A one-instruction block
  // cannot contain a pair to begin with, so this changes nothing today -- it is
  // here so that stays true if a single instruction ever emits two ops.
  const fuse = opts.fuse !== false && !opts.oneInsn;
  // Dead flag writes. Same reasoning as `fuse` for oneInsn: with TF set the
  // guest gets an INT 1 after every instruction and the interrupt frame carries
  // the flags word, so nothing inside a one-instruction block is dead.
  const deadFlags = opts.deadFlags !== false && !opts.oneInsn;
  // Carry that liveness ACROSS a block edge instead of giving up at the block
  // end. `--no-crossflags` is the A/B partner and restores the per-block walk.
  const crossFlags = deadFlags && opts.crossFlags !== false;
  // Compile THROUGH a conditional branch: the taken edge stays a side exit and
  // the not-taken edge is laid out inline behind it, so the common direction
  // pays no block transfer. `--no-trace-blocks` is the A/B partner.
  // Never under oneInsn, where a block is one instruction by definition.
  const traceBlocks = opts.traceBlocks !== false && !opts.oneInsn;
  // Collapse a block that is one pure branch back to its own head. Never under
  // oneInsn, where the trap flag owes the guest an INT 1 after every
  // instruction and the loop therefore does NOT run to the end of the slice.
  // `--no-spin` is the A/B partner.
  const spinLoops = opts.spinLoops !== false && !opts.oneInsn;
  const portSpin = PORT_SPIN;
  // Swap each register-file access on a runtime index for the twin that has
  // the register as a literal. Safe under oneInsn too -- it changes no control
  // flow and no step accounting. OFF unless the twins were generated: opting
  // in is `--reg-spec`, and docs/toyvm-reg-specialization.md says why it is not
  // the default. `SPEC` is empty when they were not, so this is also self-
  // disabling rather than depending on the caller to agree with emit.js.
  const regSpec = opts.regSpec === true && SPEC.size > 0;
  const traceDeadFlags = opts.traceDeadFlags || null;

  // Rewrite a finished block's last two ops into one, when a fused handler for
  // that pair exists. The fused body is the two bodies in sequence and each
  // reads its own operands off $ip, so the operand words are already in the
  // right order -- the whole edit is dropping the second op's opcode word.
  //
  // The walk is the only way to find where the second-to-last op starts: a
  // block is [fn][operands...] repeated, and nothing in the arena distinguishes
  // an opcode word from an operand without the arity table. If the walk does
  // not land exactly on the end, the arity table and the arena disagree about
  // something and fusing on that assumption would rewrite an operand as an
  // opcode, so it declines instead.
  const fuseTail = (start) => {
    let prevStart = -1, lastStart = -1, i = start;
    for (; i < words.length;) {
      prevStart = lastStart;
      lastStart = i;
      i += 1 + ARITY[words[i]];
    }
    if (i !== words.length || prevStart < 0) return;
    const fused = FUSE.get(words[prevStart] * 65536 + words[lastStart]);
    if (fused === undefined) return;
    words[prevStart] = fused;
    words.splice(lastStart, 1);
    wordIp.delete(lastStart);
    // The branch's own fixups point at operand words that just moved down one.
    // They are the last fixups pushed and the only ones past `lastStart` --
    // every earlier block ended below `start` -- so the scan stops at the first
    // one that did not move.
    for (let k = fixups.length - 1; k >= 0 && fixups[k].wordIndex > lastStart; k--) {
      fixups[k].wordIndex--;
    }
  };

  // The op boundaries of one word range, or null when the arity table and the
  // arena disagree about where they are -- in which case nothing here may
  // rewrite a word, because the positions are not opcodes. Same refusal as
  // fuseTail, and for the same reason.
  const opsOf = (start, end) => {
    const at = [];
    let i = start;
    for (; i < end;) { at.push(i); i += 1 + ARITY[words[i]]; }
    return i === end ? at : null;
  };

  // Blocks whose successors include the block laid out immediately after them,
  // through a traced conditional's not-taken edge. That edge is the one control
  // edge with no fixup, so the flag-liveness pass would otherwise miss it.
  const fallEdge = new Set();

  // Extend a block THROUGH the conditional branch it just ended on: swap the
  // branch for the twin that has no fall-through arena operand, register the
  // fall-through address as a block head at the word after it, and keep
  // decoding. The not-taken edge then costs no block transfer at all -- it is
  // the next word.
  //
  // Returns the guest ip to carry on decoding at, or -1 to end the block.
  //
  // Three things it will not do:
  //  * extend past a block that wrote memory. That is the decryptor rule from
  //    the main loop, in its blunt form: what follows such a block is very
  //    often the bytes it just wrote, and decoding them now bakes the
  //    ciphertext into the trace.
  //  * extend into a block that already exists. Falling into a compiled block
  //    is exactly what the arena is for, and emitting a second copy of it here
  //    would end the same way COMPOVRS did -- two copies, blocks ending in
  //    different places, interrupts landing on different instructions.
  //  * extend without room. The tail of a full arena is a handback, and there
  //    is no point starting a trace that cannot finish an instruction.
  let tracedBlocks = 0;
  const extendThrough = (start, wroteMem) => {
    if (!traceBlocks || wroteMem) return -1;
    if (!opsOf(start, words.length)) return -1;
    // Fuse the pair FIRST. The compare and the branch are the same two
    // instructions both transformations want, and fusing after the swap would
    // leave fuseTail looking for a pair whose plain branch is no longer there.
    if (fuse) fuseTail(start);
    const at = opsOf(start, words.length);
    if (!at || !at.length) return -1;
    const q = at[at.length - 1];
    const t = TRACE.get(words[q]);
    if (t === undefined) return -1;
    // Branch operands are [arenaTaken][guestTaken][arenaFall][guestFall] and
    // they are always last, whatever the fused first half ate in front of them.
    const gFall = words[q + ARITY[words[q]]];
    const aFall = q + ARITY[words[q]] - 1;
    if (blocks.has(gFall) || externAt(gFall) !== undefined) return -1;
    if (words.length + 16 > maxWords) return -1;

    words[q] = t;
    words.splice(aFall, 1);
    // The fall-through's fixup goes with the operand it pointed at, and any
    // fixup past it moved down one. Both are at the end of the list: this
    // branch is the last thing that pushed one.
    for (let k = fixups.length - 1; k >= 0 && fixups[k].wordIndex >= aFall; k--) {
      if (fixups[k].wordIndex === aFall) fixups.splice(k, 1);
      else fixups[k].wordIndex--;
    }
    // The fall-through is a real block head from here on, so anything else that
    // jumps to it lands in the middle of this trace rather than compiling a
    // second copy -- and the wasm decoder stops there for the same reason.
    blocks.set(gFall, arenaBase + words.length * 4);
    markHead(gFall);
    fallEdge.add(blockStarts.length - 1);
    blockIps.push(gFall);
    blockStarts.push(words.length);
    tracedBlocks++;
    return gFall;
  };

  // Swap every op whose flag write nothing reads for the copy of itself that
  // does not write them. Runs AFTER fuseTail, on the final word list: a fused
  // compare-and-branch reads the record its own half just made and then never
  // reads the flags it was entered with, which makes it the most common killer
  // in the corpus -- the very thing that lets the arithmetic in front of it go
  // flagless.
  //
  // Backwards from the end of the block, with the flags LIVE at the block end.
  // They have to be: the next block may read them, and a handback at a block
  // end is where an interrupt gets injected and pushes FLAGS onto the guest
  // stack.
  //
  // With `crossFlags` the flags are live at the block end only if some
  // successor reads them before overwriting them, which is a fixpoint over the
  // whole region rather than a per-block walk -- see dropDeadFlagsRegion.
  let deadFlagCount = 0;
  // Walk one block backwards from `liveOut`, swapping in flagless handlers, and
  // return the liveness entering it. `edge` is true when the block's own
  // terminator resumes at a successor this compile emitted, which is what lets
  // its slice-exit handback stop counting as a flag read.
  // `rewrite` false answers the question without touching the arena, which is
  // what the fixpoint below needs.
  const walkBlock = (at, liveOut, edge, rewrite) => {
    let live = liveOut;
    for (let k = at.length - 1; k >= 0; k--) {
      const p = at[k];
      let e = FLAG_EFFECTS[words[p]];
      if (!e) return true;
      if (rewrite && e.kills && !live) {
        const nf = NOFLAG.get(words[p]);
        if (nf !== undefined) {
          // The whole block, not just the op: a wrong answer here is always a
          // later op wrongly believed to overwrite the flags, and the only way
          // to see which one is to read the sequence. `cmp_ri16 cmc ret` is
          // what found the folded-order bug in the analysis.
          if (traceDeadFlags) {
            const { HANDLERS } = require('./emit');
            traceDeadFlags(`[deadflag] ${HANDLERS[words[p]].name} in block `
              + at.map(q => HANDLERS[words[q]].name).join(' '));
          }
          words[p] = nf; deadFlagCount++; e = FLAG_EFFECTS[nf];
        }
      }
      // Liveness of the flags entering this op, computed from the handler that
      // is there NOW -- dropping the write also drops whatever read fed it.
      //
      // Only the LAST op gets the across-an-edge answer, and only when the
      // edge is known. A handback in the middle of a block resumes at that
      // instruction's own guest address, which starts a compile this one
      // cannot see; the terminator's resumes at a successor head, which is in
      // this region and has just been walked.
      const reads = (edge && k === at.length - 1) ? e.readsInX : e.readsIn;
      live = reads ? true : (e.kills ? false : live);
    }
    return live;
  };

  // The block-head bitmap wasm stops on. Kept across the whole compile and
  // cleared bit by bit at the end rather than wiped per block: CONTAGIO compiles
  // 87,000 times in one run, and zeroing 8KB each time would cost more than the
  // decoding does.
  const heads = wd ? new Uint8Array(wd.mem.buffer, isa.DEC_HEADS, isa.DEC_HEADS_SIZE) : null;
  const markHead = (ip) => { if (heads) heads[(ip & 0xFFFF) >> 3] |= 1 << (ip & 7); };
  // Volatile code: guest ips the host has learned are rewritten too often to
  // be worth caching (dos-loop.js CodeCache.noteSmc). A cached compile must
  // never decode them -- the compiled copy would be stale before it ran, and
  // dropping and re-tracing it on every store is the thrash this exists to
  // end. `cutBlock(ip)` refuses a block head: the edge that queued it stays
  // unresolved and hands back. `cutLine(ip)` ends straight-line code with
  // `end` where it crosses into volatile bytes.
  //
  // The uncached compile the host makes FOR volatile code (volatileOnly) is
  // the mirror image for block heads -- a branch target outside the volatile
  // run is left to the cache -- but straight-line code is followed wherever
  // it goes, to the first branch. CYCLE.EXE's mixer is one straight line
  // from its volatile immediates through four paragraphs to the `jz` that
  // ends the interrupt handler; cut at the paragraph edge, that handler cost
  // three host entries per interrupt instead of one, and the run took MORE
  // handbacks than the thrash it replaced.
  //
  // The wasm decoder cannot ask; it decodes a run and stops only at a block
  // head. So for a cached compile the host also names the 16 bytes on either
  // side of every volatile run in this segment, and those are marked as heads
  // for the length of the compile: the first instruction that starts inside
  // such a window stops the run, and the JS check decides what to do with it.
  // 16 because an instruction that begins before the boundary ends at most 15
  // bytes past it, so the first instruction on the far side starts inside the
  // window.
  const vol = opts.volatile || null;
  const volOnly = !!opts.volatileOnly;
  const cutBlock = (ip) => vol !== null && vol(ip) !== volOnly;
  const cutLine = (ip) => vol !== null && !volOnly && vol(ip);
  const volHeads = (vol && !volOnly && heads && opts.volatileHeads) || [];
  for (const ip of volHeads) markHead(ip);
  // The heads of the blocks whose straight line ran into volatile bytes. The
  // host promotes those too: a block that falls into volatile code is the
  // volatile code's own prologue, and cut at the boundary it costs an extra
  // host entry every time (CYCLE's interrupt handler is entered at 26d5 and
  // its patched immediates start at 26e0).
  const volatileCuts = [];
  // Made once per compile, not once per block. CONTAGIO compiles 87,000 times
  // in one run and a fresh view per block would be the allocation this whole
  // change exists to avoid paying elsewhere. The VM's memory is a fixed
  // MEM_PAGES and never grows, so these cannot be detached under us.
  const scratchView = wd
    ? new Int32Array(wd.mem.buffer, isa.DEC_SCRATCH, isa.DEC_SCRATCH_WORDS) : null;
  const fixupView = wd
    ? new Int32Array(wd.mem.buffer, isa.DEC_FIXUPS,
        isa.DEC_FIXUPS_MAX * isa.DEC_FIXUP_WORDS) : null;
  const insnView = wd
    ? new Int32Array(wd.mem.buffer, isa.DEC_INSNS, isa.DEC_INSNS_MAX * 2) : null;

  // A REGION HEAD IS A BLOCK HEAD BEFORE ANYTHING ELSE IS DECODED. A region
  // is entered only by a dispatch to its head ip, and the decoder stitches a
  // conditional's fall-through -- and a `jmp`'s target -- into the block in
  // front of it whenever that ip is not yet a head. Compiled in discovery
  // order, ADDY_II's head at 0xb3 was reached first as the fall-through of the
  // `loop` at 0xb1 and absorbed into that block, so the loop ran through the
  // head without ever dispatching to it: with the region installed the
  // interpreter still counted 8.3M of the 12M dispatches, and a region over
  // 98.8% of the samples bought -2%. Marking every region head up front, and
  // compiling it first, makes each of them the boundary the region needs.
  if (opts.regionAt) {
    const myKey = `${csKey}:`;
    for (const key of opts.regionAt.keys()) {
      if (!key.startsWith(myKey)) continue;
      const rip = Number(key.slice(myKey.length));
      if (blocks.has(rip)) continue;
      markHead(rip);
      pending.push(rip);
    }
  }

  // A µop program's head (uop-live.js) is a HANDBACK, not a block. The host
  // runs the program when it stands there, and it can only stand there if no
  // compiled edge carries the guest past it: so the head is marked up front,
  // which stops a straight line from absorbing it, and never decoded except
  // as the entry of a compile the host itself asked for -- which it does only
  // when it has no program to run there. Every edge into it stays unresolved
  // and hands back, and a handback is free on the clock (emit.js HALT_FIRST).
  const handbackAt = opts.handbackAt && opts.handbackAt.size ? opts.handbackAt : null;
  if (handbackAt) {
    const myKey = `${csKey}:`;
    for (const key of handbackAt) if (key.startsWith(myKey)) markHead(Number(key.slice(myKey.length)));
  }

  while (pending.length) {
    const blockIp = pending.pop();
    if (blocks.has(blockIp)) continue;
    // On the wrong side of a volatile boundary: not ours to decode. The edge
    // that queued it stays unresolved, so it hands back, and the host's
    // entryFor sends it to the right kind of compile.
    if (blockIp !== entry && cutBlock(blockIp)) continue;
    if (blockIp !== entry && handbackAt && handbackAt.has(`${csKey}:${blockIp}`)) continue;
    if (externAt(blockIp) !== undefined) continue;
    const blockStart = words.length;
    // Emission order, for the flag-liveness pass at the end. Blocks are laid
    // out back to back, so block b spans [starts[b], starts[b+1]).
    blockIps.push(blockIp);
    blockStarts.push(blockStart);
    blocks.set(blockIp, arenaBase + words.length * 4);
    markHead(blockIp);
    // The entry always marks (dos-loop.js refusal test reads it); the other
    // heads mark conditionally (paging.js $pg_head).
    if (paged) { words.push(blockIp === entry || !PAGED_HEADS ? H.pg_mark : H.pg_head, blockIp); sinceMark = 0; }

    // A JIT-compiled loop region replaces the whole block: one word, the
    // region handler's index, and nothing else. The region carries its own
    // control flow and publishes $gip/$ip on the way out, so from here it is
    // simply a block that happens to be one op long.
    //
    // Installed by GUEST ip, never by arena address. The region was built from
    // an earlier run whose arena layout this one does not reproduce -- blocks
    // are laid out in decode order and a self-modifying program recycles the
    // whole region -- so an arena constant baked into it would point at
    // whatever this run happened to compile there.
    // Keyed by `cs:ip`, not by ip. An offset is not an address: RUNDEMO.EXE has
    // a block at 0xbb in more than one code segment, and installing a region on
    // the bare offset put a loop from one segment in front of unrelated code in
    // another. The machine stopped at cs 0 having taken 1.93M handbacks -- so it
    // does not fail quietly, but it fails a long way from the cause.
    // The segment half of the key is the block cache's own program key --
    // linear code base, plus a `d` for a 32-bit descriptor -- and not `cs`.
    // Two selectors can name one base, one base can be reached through both a
    // 16-bit and a 32-bit descriptor, and the caller identifies the region by
    // whatever key it read out of the cache. Keying on `cs` here looked right
    // and matched nothing: the region silently never ran, and the only symptom
    // was a run that was neither faster nor different.
    const regionKey = `${csKey}:${blockIp}`;
    // A REGION IS ONLY VALID OVER THE BYTES IT WAS COMPILED FROM. It is keyed
    // by guest ip, and a program that rewrites the code at that ip would
    // otherwise get the old loop installed over the new instructions -- with
    // nothing to notice, because the region replaces the decode that would have
    // read them. Measured on ACCIDENT.EXE at 12M dispatches: one self-modify
    // break in the baseline, none with the region, a blank screen where the
    // baseline had drawn 18447 pixels, and a run 4x slower for it. So the
    // caller records the guest bytes each block covered, and a byte that has
    // moved declines the substitution and decodes normally.
    const guard = opts.regionBytes && opts.regionBytes.get(regionKey);
    const guardOk = !guard || guard.every(g =>
      g.bytes.every((b, i) => readByte((g.lin + i) & mask) === b));
    if (opts.regionAt && opts.regionAt.has(regionKey) && guardOk) {
      // The map holds an ORDINAL (which region), not a table index: only the
      // built module knows where its regions landed, and it says so through
      // `regionBase`.
      words.push((opts.regionBase || 0) + opts.regionAt.get(regionKey));
      // ...but the successors still have to be compiled. The decoder finds the
      // rest of a program by walking out of each block it decodes, and a region
      // replaces that walk with one word, so nothing downstream of the region
      // gets discovered: every exit from it then misses the block cache, hands
      // back to the host, and the region ends up costing more round trips than
      // it saves dispatches (DRAGON.EXE: 1493 handbacks against the
      // interpreter's 301). The region knows its own exit addresses, so it
      // supplies them.
      // ...but only the ones whose BYTES STILL MATCH. A successor is an address
      // the PROFILING run reached, and it is supplied here at the moment the
      // region is first installed, which can be far earlier in the program's
      // life. This corpus is full of self-decrypting demos, so those bytes are
      // routinely still ciphertext at install time, and pre-compiling them is
      // how CARRIE.EXE and BMGLP.EXE drew the wrong picture. An entry carrying
      // `bytes` is checked the same way the region's own guard is; one that
      // fails is simply left for the decoder to find on demand later.
      for (const s of (opts.regionSucc && opts.regionSucc.get(regionKey)) || []) {
        if (typeof s === 'number') { pending.push(s); continue; }
        if (s.bytes && !s.bytes.every((b, i) => readByte((s.lin + i) & mask) === b)) continue;
        pending.push(s.ip);
      }
      // ...and the bytes have to be marked as COMPILED, which is a separate
      // thing from having been checked. `covered` is what the host turns into
      // isa.CODE_BITMAP, and that bitmap is the entire self-modify detector:
      // $wr8 sets $smc only for a store into a byte somebody has compiled.
      // Substituting a region skips the decode that would have recorded these
      // ranges, so without this the region's own code is invisible to that
      // check -- a program that patches an instruction inside the region gets
      // no break, no invalidation, and the stale compiled body keeps running
      // over code that no longer exists. The install-time guard cannot cover
      // it: it is checked once, when the region is put in, and says nothing
      // about a write that happens afterwards. That is ACCIDENT.EXE, which
      // reports one self-modify break in the baseline and none with the region.
      // `regionCodeBits: false` (region-jit's --no-region-code-bits) turns it
      // off, so the two can be compared on one program.
      if (opts.regionCodeBits !== false) {
        for (const g of guard || []) { covered.push([g.lin, g.lin + g.bytes.length]); coveredStore.push(-2); }
      }
      continue;
    }

    let cur = blockIp;
    // The head of the block being emitted right now: blockIp until
    // extendThrough opens a new one inline behind a traced conditional.
    let curHead = blockIp;
    // Whether anything in this block stored to memory. A block that writes and
    // then branches BACKWARD is a copy, a fill or -- the case this exists for
    // -- a decryptor, and what follows it is very often the bytes it just
    // wrote. COROMER.EXE's entry is eleven instructions that XOR 861 bytes of
    // itself into existence and fall through into the result; compiling the
    // whole reachable subgraph from the entry decoded that result while it was
    // still ciphertext, and the demo jumped to 0000:003B inside the interrupt
    // vector table. So the forward exits of such a block are left unresolved:
    // the loop hands control back when it ends, and the code after it is
    // decoded from memory as it is by then.
    let wrote = false;
    let bulkWrote = false;
    let firstStoreEnd = -1;
    let refusedAt = -1;
    // The block head extendThrough() just opened inside this very block. The
    // "we already emitted this one, jump to it" test below has to skip it, or
    // the trace's first act would be to jump to itself.
    let justOpened = -1;
    // STI's interrupt shadow (IFEN, see the constants at the top): 0 outside
    // one, 1 while the instruction(s) the STI covers are being decoded.
    // `shadowSs` records that the one SS-load deferral has been taken.
    let shadow = 0, shadowSs = false, shadowFrom = -1;
    for (;;) {
      if (words.length > maxWords && !shadow) { words.push(H.end_cut, cur); break; }
      wordIp.set(words.length, cur);

      // Reaching the head of a block we already emitted: jump to it rather than
      // emitting a second copy of an entire loop body.
      // NOT inside STI's shadow: the instruction after an STI is decoded into
      // the STI's own block whatever else starts there, so that nothing --
      // jmp_syn, a volatile cut, a region or µop head, the wasm decoder -- can
      // put a boundary between the two, or carry the guest past the eligible
      // boundary without a transfer. Duplicating one instruction is the price.
      if (!shadow && cur !== blockIp && cur !== justOpened && blocks.has(cur)) {
        // Fix J (emit.js GO_SYN): a jmp_syn no longer tests the budget, which
        // is safe only because it always runs FORWARD -- `cur` is the end of a
        // straight line from `curHead`, so any loop through it also passes a
        // real, still-tested transfer. The one way a straight line lands at or
        // below where it started is a 16-bit ip wrap at 0xFFFF; there a cycle
        // made of nothing but straight lines and jmp_syn edges is possible in
        // principle (a segment of non-transfers), so end the line with a cut
        // that hands back instead. Never reached by any known program.
        if (cur <= curHead && !require('./emit').JMP_SYN_BUDGET_TEST) {
          words.push(H.end_cut, cur);
          break;
        }
        // The synthetic twin: a dispatch, but not a step (see emit.js).
        words.push(H.jmp_syn, 0, cur);
        fixups.push({ wordIndex: words.length - 2, ip: cur });
        break;
      }

      // Straight-line code crossing a volatile boundary: end the block here
      // and hand back, so the host compiles the far side the way it wants it.
      // Checked before the wasm decoder is offered the run, because wasm skips
      // the head test for the first instruction it is given.
      // Inside STI's shadow a volatile follower is decoded into this (cached)
      // block anyway: cutting there would hand back INSIDE the shadow, and the
      // uncached compile on the far side would run the follower with no
      // boundary transfer after it. A store into those bytes still raises $smc
      // through the code bitmap (they are in `covered`), but $smc is acted on
      // at the NEXT block transfer -- so a store earlier in THIS block into the
      // follower's bytes runs the OLD follower. That is the same-block forward
      // SMC behaviour of TOYVM-SMC-SAME-BLOCK-FORWARD-PATCH, whose CPU contract
      // is unresolved; no claim is made here that the follower is never stale.
      // Coverage this needs (not yet written): a block that stores into its
      // own STI follower before the STI, on every arm, compared under whatever
      // contract that task settles.
      if (!shadow && cutLine(cur)) { words.push(H.end_cut, cur); volatileCuts.push({ head: curHead, at: cur }); break; }

      // Hand the rest of the block to wasm. It stops at the first opcode it does
      // not implement, so the worst case is that it decodes nothing and this
      // costs one call; the best case is that it decodes the whole block.
      //
      // The mid-block "already emitted, jump to it" check above still applies
      // inside a wasm run: wasm reads the same block heads out of a bitmap the
      // loop maintains and stops when straight-line code falls into one. Without
      // that it emitted a second copy of the tail, which is not just wasteful --
      // the blocks around it end elsewhere, the guest takes its interrupts at
      // different instructions, and COMPOVRS.EXE rendered a different frame from
      // 4M dispatches on while both decoders agreed instruction for instruction.
      // Never inside STI's shadow: wasm would decode straight past the
      // boundary. (It does not implement STI itself, so it already stops in
      // front of one and hands it to decodeOne below.)
      if (wd && !shadow) {
        const room = Math.min(isa.DEC_SCRATCH_WORDS, maxWords - words.length);
        const n = room > 32
          ? wd.exports.compile_block(cur, codeBase, mask,
              (d32 ? 1 : 0) | (ip32 ? 2 : 0),
              isa.DEC_SCRATCH, room, 0, (wrote ? 1 : 0) | (bulkWrote ? 2 : 0))
          : 0;
        if (n > 0) {
          const base = words.length;
          for (let i = 0; i < n; i++) words.push(scratchView[i]);
          const ni = wd.exports.dc_insns();
          for (let i = 0; i < ni; i++) wordIp.set(base + insnView[2 * i], insnView[2 * i + 1]);

          // Replay the host's decryptor rule over the run, per instruction and
          // unchanged: each fixup carries the ip of the instruction that emitted
          // it and whether anything up to and including that instruction stored.
          // A block-level summary cannot express this -- it would call a
          // decryptor's own back edge a forward one and queue the ciphertext
          // ahead of it.
          //
          // The rule is per INSTRUCTION and reads all of that instruction's
          // edges at once, which matters for a conditional jump: its two fixups
          // are the target and the fall-through, and a backward target makes the
          // FORWARD one suspect. Deciding each fixup on its own target would
          // find the fall-through forward, call it safe and queue exactly the
          // ciphertext the rule exists to refuse. One instruction's fixups are
          // consecutive, so a run of equal insnIp is that instruction's set.
          const nf = wd.exports.dc_fixups();
          const fx = fixupView;
          const W = isa.DEC_FIXUP_WORDS;
          for (let i = 0; i < nf;) {
            const insnIp = fx[i * W + 2], flags = fx[i * W + 3];
            let j = i;
            while (j < nf && fx[j * W + 2] === insnIp) j++;
            let backward = false;
            for (let k = i; k < j; k++) if (fx[k * W + 1] <= insnIp) backward = true;
            const loops = (flags & 2) !== 0 || ((flags & 1) !== 0 && backward);
            for (let k = i; k < j; k++) {
              const targetIp = fx[k * W + 1];
              fixups.push({ wordIndex: base + fx[k * W], ip: targetIp });
              if (!opts.oneInsn && (!loops || targetIp <= insnIp)) pending.push(targetIp);
            }
            i = j;
          }
          if (wd.exports.dc_wrote()) wrote = true;
          if (wd.exports.dc_bulk()) bulkWrote = true;
          cur = wd.exports.dc_stop_ip();
          if (wd.exports.dc_stopped() === 1) {        // STOP.ENDED
            // Whatever ended it, the same question applies: was that a
            // conditional we can carry on behind? The swap reads the emitted
            // words, so it does not care which decoder produced them.
            const nx = extendThrough(blockStart, wrote || bulkWrote);
            if (nx < 0) break;
            justOpened = nx; cur = nx; curHead = nx; continue;
          }
          if (opts.oneInsn) { words.push(H.end, cur); break; }
          // Anything else -- an unimplemented opcode, a full arena, a block head
          // reached -- goes back to the top of the loop, which handles each of
          // them exactly as it does for a block it decoded itself.
          continue;
        }
      }

      const d = decodeOne(readByte, cs, cur, codeBase, mask, d32, benign, ip32);
      if (!d) {
        // An opcode we do not implement ends the trace and hands the guest IP
        // back, so the host can report exactly where coverage ran out instead
        // of executing something plausible-looking.
        // (Inside STI's shadow this hands back between the STI and its
        // follower. The host does not deliver there -- the exit is `end`, not
        // a boundary kind -- and an opcode nobody implements stops the run
        // anyway.)
        unimplemented.add(cur);
        words.push(H.end, cur);
        refusedAt = cur;
        break;
      }

      // An STI opens a shadow only where the boundary after it can be laid
      // out: a normal compile, or the µop-only arm's one-instruction fallback
      // (`ifenShadow`). Under the trap flag's own oneInsn compile it stays one
      // instruction long -- the single-step trap after STI is owed and is not
      // a maskable interrupt -- and the host simply does not deliver at that
      // handback (dos-loop.js, ifenExit).
      if (paged) {
        const v = paged(d, cur);
        if (v === 'refuse') {
          words.push(H.end, cur);
          refusedAt = cur;
          if (cur === entry) pagedRefused = cur;
          break;
        }
        // A block's first instruction is marked by the head. A conditional
        // head (pg_head) does not do for one that needs its own mark: a REP
        // (its per-iteration checkpoints keep the REP's ip as the restart
        // point only if a mark named it) or a port access. That head is a
        // full mark then. (Without it a fault after a REP's checkpoint
        // replayed the REP's mid-state from an older mark's ip: BASS.)
        if (v === 'mark' && words.length === blockStart + 2 && words[blockStart] === H.pg_head) {
          words[blockStart] = H.pg_mark;
        }
        if ((v === 'mark' || sinceMark >= PAGED_MARK_EVERY) && words.length !== blockStart + 2) {
          words.push(H.pg_mark, cur);
          wordIp.set(words.length, cur);
          sinceMark = 0;
        }
        sinceMark++;
      }
      const opens = d.sti && !shadow && (!opts.oneInsn || opts.ifenShadow);
      // Room for the STI, its follower(s) and the boundary transfer, checked
      // before any of it is emitted: the shadow suspends the maxWords cut.
      if (opens && words.length + IFEN_ROOM > maxWords) { words.push(H.end_cut, cur); break; }

      const base = words.length;
      words.push(...d.words);
      if (d.writesMem) wrote = true;
      if ((d.writesMem || d.bulkWrite) && firstStoreEnd < 0) firstStoreEnd = (codeBase + d.nextIp) & mask;
      // A backward edge out of a block that wrote memory makes every FORWARD
      // edge suspect -- that is the loop-then-fall-through shape of a
      // decryptor. The backward edge itself is still resolved, so the loop
      // stays in the arena and costs nothing per iteration.
      // "Backward" is measured from the branch itself, not from the block head:
      // a decryptor's loop body usually starts mid-block, after the setup that
      // computed its source pointer, so a test against the block head calls its
      // own back edge a forward one and compiles the ciphertext anyway.
      // A REP'd store has already written its whole range by the time the next
      // instruction runs, so it needs no branch to be a decryptor: AMORP.COM
      // moves 0x249 words over itself with one `rep movsw` and jumps FORWARD
      // into the result. Following that jump decoded 369KB of arena out of a
      // 1174-byte .COM -- the whole segment past the file, as `add [bx+si],al`
      // over a field of zeros -- and the program spun there forever.
      if (d.bulkWrite) bulkWrote = true;
      const loops = bulkWrote
        || (wrote && (d.fixups || []).some(f => f.ip <= cur));
      for (const f of (d.fixups || [])) {
        fixups.push({ wordIndex: base + f.index, ip: f.ip });
        if (!opts.oneInsn && (!loops || f.ip <= cur)) pending.push(f.ip);
      }

      cur = d.nextIp;
      if (opens) { shadow = 1; shadowFrom = d.nextIp; continue; }
      if (shadow) {
        // The instruction STI covers has just been emitted. An SS load here
        // extends the shadow by one more instruction (IFEN_STI_MOVSS: an
        // UNCONFIRMED composition, see the constant), once.
        if (IFEN_STI_MOVSS && d.ssLoad && !shadowSs && !d.endsBlock) { shadowSs = true; continue; }
        shadow = 0; shadowSs = false;
        // A follower that is itself a transfer IS the boundary: its own CONT
        // refuses on $ifarm. It is never traced through (extendThrough would
        // put the not-taken edge inline, with no transfer at the boundary).
        if (d.endsBlock) break;
        // Otherwise the boundary gets a transfer of its own. A 16-bit wrap
        // could make it a backward edge that tests no budget, the case fix J
        // refuses for jmp_syn above; refuse it the same way.
        if (cur <= shadowFrom && !require('./emit').JMP_SYN_BUDGET_TEST) { words.push(H.end_cut, cur); break; }
        // No wordIp entry: these words are not an instruction, and the fast
        // operand repair (dos-loop.js repairProg) must not try to decode them.
        words.push(H.jmp_ifen, 0, cur);
        fixups.push({ wordIndex: words.length - 2, ip: cur });
        // The successor is what straight-line decoding would have reached next,
        // so it is queued like the straight line (oneInsn queues nothing).
        if (!opts.oneInsn) pending.push(cur);
        break;
      }
      if (d.endsBlock) {
        const nx = extendThrough(blockStart, wrote || bulkWrote);
        if (nx < 0) break;
        justOpened = nx; cur = nx; curHead = nx; continue;
      }
      // opts.oneInsn is the trap flag's compiler: with TF set the CPU owes the
      // guest an INT 1 after EVERY instruction, so the block has to be exactly
      // one long. A branch already ended it above and wrote $gip itself; this
      // is the straight-line case, where `end` carries the next address out.
      if (opts.oneInsn) { words.push(H.end, cur); break; }
    }
    if (fuse) fuseTail(blockStart);
    // The block's extent. `cur` can have wrapped past 0xFFFF on a segment that
    // runs to the top, in which case the tail is simply not marked -- a missed
    // mark costs a stale block, never a wrong one.
    //
    // The refused byte is part of that extent. `cur` does not advance past an
    // instruction we would not decode, so a block whose FIRST instruction was
    // refused covers [blockIp, blockIp) -- nothing -- and marks no code bits at
    // all. The block is still cached and still published into the jump table,
    // so when a decryptor later writes the real opcode there, nothing notices
    // and the stale "hand back" block is re-entered forever. That is JULTRO.EXE:
    // it arrives at 5ab:6e while the byte is still ciphertext, we cache a refusal
    // for it, the decryptor writes the real `eb fa`, and the demo hands back at
    // that one address until the stuck detector gives up -- 6,189 dispatches into
    // a program that runs half a million with the block cache switched off.
    const extent = refusedAt >= 0 ? cur + 1 : cur;
    if (extent > blockIp) {
      covered.push([(codeBase + blockIp) & mask, (codeBase + extent) & mask]);
      coveredStore.push(firstStoreEnd);
    }
  }

  // Spin loops. A block that is ONE branch back to its own head runs forever
  // inside the slice: the branch changes nothing but the flags it just read,
  // and nothing else runs until the block boundary hands back. So swap the
  // branch for the twin that charges the steps and hands back immediately --
  // see jccSpinArm() in emit.js for why that is the same run, not a shorter one.
  //
  // "One branch" is the whole eligibility test, and it has to be. A second op
  // in front of the branch could store, could read a port, could move a
  // register the compare depends on -- and then the loop is a loop that ends.
  // Fusion is what makes the test worth having anyway: `cmp [si],al / jz $` is
  // two instructions and one fused op, which is exactly the shape the pair
  // census finds spinning.
  let spinBlocks = 0;
  if (spinLoops) {
    for (let b = 0; b < blockStarts.length; b++) {
      const start = blockStarts[b];
      const end = b + 1 < blockStarts.length ? blockStarts[b + 1] : words.length;
      if (start + 1 + ARITY[words[start]] !== end) continue;
      const s = SPIN.get(words[start]);
      if (s === undefined) continue;
      if (words[start + 1 + s.takenAt] !== blockIps[b]) continue;
      if (ARITY[s.twin] !== ARITY[words[start]]) {
        throw new Error(`spin twin of handler ${words[start]} has a different arity`);
      }
      words[start] = s.twin;
      spinBlocks++;
    }
  }
  // The port poll: `in al,dx / cmp al,imm / jcc head` is TWO ops, and the
  // first one changes AL, so the rule above is right to leave it alone. But
  // port 3DAh is answered from the dispatch clock now (emit.js, $vga_status),
  // so the twin can turn the loop inside one handler until the status the
  // clock gives makes the branch fall through. The arena keeps its shape: the
  // twin's operands are the `in`'s port word, the fused handler's own index
  // (skipped), and the pair's operands where they were.
  if (spinLoops && portSpin) {
    const in8 = IN8;
    for (let b = 0; b < blockStarts.length; b++) {
      const start = blockStarts[b];
      const end = b + 1 < blockStarts.length ? blockStarts[b + 1] : words.length;
      if (words[start] !== in8) continue;
      const second = start + 1 + ARITY[in8];
      if (second >= end) continue;
      const s = PSPIN.get(words[second]);
      if (s === undefined) continue;
      if (second + 1 + ARITY[words[second]] !== end) continue;
      if (words[second + 1 + s.takenAt] !== blockIps[b]) continue;
      if (ARITY[s.twin] !== end - start - 1) {
        throw new Error(`port-spin twin of handler ${words[second]} has arity ${ARITY[s.twin]}, block has ${end - start - 1} words`);
      }
      words[start] = s.twin;
      spinBlocks++;
    }
  }
  if (spinLoops && portSpin && GSPIN >= 0) spinBlocks += generalPortSpin(words, blockStarts, blockIps);

  // Flag liveness over the finished region. Per block this is the same
  // backward walk as before; what is new is where it starts from.
  //
  // A block used to be walked with the flags LIVE at its end, because the next
  // block might read them. It might -- but this compile emitted the next block
  // too, so it can look. `liveOut` is the OR of the successors' `liveIn`, and
  // the successors are exactly the control edges the block recorded as fixups:
  // one for a `jmp`, two for a conditional, none at all for a `ret`, an
  // indirect jump or a handback, which are the cases that stay conservative.
  //
  // Successor edges never leave the region: a fixup whose target this compile
  // did not emit resolves to 0, which the branch handlers read as "hand back".
  // That is also what makes the analysis survive self-modifying code -- the
  // host drops a compiled region whole (dos-loop.js invalidateRange), so a
  // guest that rewrites the successor throws away the predecessor that was
  // compiled against it.
  //
  // Least fixpoint from "nothing is live": liveness is a may-read property, so
  // starting at false and growing is the correct direction and terminates.
  if (deadFlags && blockStarts.length) {
    const nb = blockStarts.length;
    const ipIndex = new Map();
    for (let b = 0; b < nb; b++) ipIndex.set(blockIps[b], b);
    const ends = blockStarts.map((s, b) => (b + 1 < nb ? blockStarts[b + 1] : words.length));
    const opsAt = blockStarts.map((s, b) => opsOf(s, ends[b]));

    // Successors, from the fixups that fall inside each block's words.
    const succ = blockStarts.map(() => []);
    const known = blockStarts.map(() => false);
    if (crossFlags) {
      const owner = new Int32Array(words.length).fill(-1);
      for (let b = 0; b < nb; b++) for (let i = blockStarts[b]; i < ends[b]; i++) owner[i] = b;
      for (const f of fixups) {
        const b = owner[f.wordIndex];
        if (b < 0) continue;
        const t = ipIndex.get(f.ip);
        // An unresolved edge leaves the region; the guest resumes somewhere
        // this compile knows nothing about.
        if (t === undefined) { succ[b] = null; continue; }
        if (succ[b]) succ[b].push(t);
      }
      // The not-taken edge of a traced conditional. It is the one control edge
      // with no fixup -- it is "the next word" -- so it has to be added by
      // hand or the walk would think the block had only its taken successor.
      for (const b of fallEdge) if (succ[b] && b + 1 < nb) succ[b].push(b + 1);
      for (let b = 0; b < nb; b++) known[b] = !!(succ[b] && succ[b].length);
    }

    const liveIn = new Array(nb).fill(false);
    const liveOut = new Array(nb).fill(true);
    for (let pass = 0; pass < nb + 2; pass++) {
      let changed = false;
      for (let b = 0; b < nb; b++) {
        let out = true;
        if (known[b]) {
          out = false;
          for (const s of succ[b]) if (liveIn[s]) { out = true; break; }
        }
        liveOut[b] = out;
        const at = opsAt[b];
        const v = at ? walkBlock(at, out, known[b], false) : true;
        if (v !== liveIn[b]) { liveIn[b] = v; changed = true; }
      }
      if (!changed) break;
    }
    // Rewrite once the answers have settled. Substituting can only make a
    // block read less, so a predecessor that used the pre-rewrite answer was
    // being conservative, never wrong.
    for (let b = 0; b < nb; b++) {
      if (opsAt[b]) walkBlock(opsAt[b], liveOut[b], known[b], true);
    }
  }

  // Register specialization, LAST -- after fusion, tracing, spin collapse and
  // the flag pass, because each of those swaps a handler and this pins the one
  // that ends up there. Nothing looks a handler up after this point.
  //
  // The swap is the value the handler was going to compute anyway: read the
  // arena word the register index comes out of, run the same extraction the
  // body ran, and store the twin that has that register as a literal. Arity is
  // unchanged and the operand stays in the arena (the twin still steps over
  // it), so the arena, the dispatch sequence and $steps are all identical.
  let specOps = 0;
  if (regSpec) {
    for (let b = 0; b < blockStarts.length; b++) {
      const end = b + 1 < blockStarts.length ? blockStarts[b + 1] : words.length;
      const at = opsOf(blockStarts[b], end);
      if (!at) continue;                     // arity and arena disagree: touch nothing
      for (const p of at) {
        const s = SPEC.get(words[p]);
        if (s === undefined) continue;
        const reg = applyExtract(s, words[p + 1 + s.operand]);
        if (reg < 0 || reg > 7) continue;    // not a register index after all
        words[p] = s.twins[reg];
        specOps++;
      }
    }
  }

  // The expression-tree fold, LAST, after every pass that swaps a handler --
  // it captures the ops that are actually in the arena, twins and all, so
  // anything that rewrites one afterwards would be rewriting a word the tree
  // has already inlined. See tools/toyvm/tree-fold.js for the whole design and
  // docs/toyvm-tree-fold.md for what it buys.
  //
  // THE ARENA DOES NOT CHANGE SHAPE. Unlike fusion, which splices the second
  // op's word out, this overwrites the run's FIRST word with the tree's handler
  // index and leaves every other word of the run exactly where it is, as
  // operands the tree steps over. Word count, block boundaries, fixup indices
  // and the arena-recycle point are therefore all identical to an unfolded
  // compile -- which is what lets `--tree-fold` be checked as a transformation
  // (same frames, same wav) rather than measured as a retiming.
  //
  // After regSpec on purpose, and the cost is that the two do not compose: a
  // specialized twin is not in the census's decomposition table, so it
  // classifies as an unsupported op and ends the run. `--reg-spec` is opt-in
  // and off by default; making them compose means teaching the census's table
  // about SPEC, which is that file's business and not this one's.
  let treeFolds = 0;
  const treeInlined = [];
  if (opts.treeFold && !opts.oneInsn) {
    const tf = opts.treeFold;
    const fixupAt = new Set(fixups.map(f => f.wordIndex));
    // The ops of one block, as the fold wants them. Null when the arity table
    // and the arena disagree about where the boundaries are, or when a word in
    // the range is already a TREE (a handler the compiler has no arity for),
    // which is why the leaf-call pass below runs before anything folds.
    const blockOps = (b) => {
      const start = blockStarts[b];
      const end = b + 1 < blockStarts.length ? blockStarts[b + 1] : words.length;
      const at = opsOf(start, end);
      if (!at) return null;
      return at.map((p) => {
        const args = [];
        for (let k = 1; k <= ARITY[words[p]]; k++) args.push(words[p + k]);
        return { fn: words[p], args, at: p };
      });
    };

    // --- LEAF-CALL INLINING, a PRE-PASS over the blocks -----------------------
    //
    // Before anything else folds, because a call tree reads the CALLEE's arena
    // words and a callee that had already been folded would present one tree
    // ordinal where its ops used to be. Running first makes the input to this
    // pass the same words a fresh decode produces, in every compile, which is
    // what keeps `treeKey` stable enough to match on the next one.
    //
    // What is required of the callee, and every one of these is checked here
    // rather than trusted: the call is NEAR with a static target, the target is
    // a block head in THIS program, that block ends in one `ret`/`ret imm16`,
    // and everything in front of that `ret` -- in the callee and in the caller
    // -- is one eligible run. The last condition is what rules out a callee
    // containing a call, an `int`, an `iret`, an indirect jump or a segment
    // change without a second list of opcodes to keep in step: none of them is
    // in the fold set, so any of them ends the run and the whole shape declines.
    const callFolded = new Set();
    if (tf.calls) {
      const ipIndex = new Map();
      for (let i = 0; i < blockIps.length; i++) if (!ipIndex.has(blockIps[i])) ipIndex.set(blockIps[i], i);
      for (let b = 0; b < blockStarts.length; b++) {
        const start = blockStarts[b];
        const callerOps = blockOps(b);
        if (!callerOps || callerOps.length < 2) continue;
        const call = callerOps[callerOps.length - 1];
        if (!/^call_rel(32)?$/.test(HANDLERS[call.fn].name)) continue;
        const cb = ipIndex.get(call.args[1]);
        if (cb === undefined || cb === b) { tf.note('call: callee is not a block in this program'); continue; }
        const calleeOps = blockOps(cb);
        if (!calleeOps || !calleeOps.length) continue;
        const ret = calleeOps[calleeOps.length - 1];
        if (!/^ret(_imm)?(32)?$/.test(HANDLERS[ret.fn].name)) {
          tf.note(`call: callee ends ${String(HANDLERS[ret.fn].name).split('_')[0]}, not ret`);
          continue;
        }
        if (calleeOps.length > tf.maxCallOps) { tf.note('call: callee over the size cap'); continue; }
        const run = callerOps.concat(calleeOps);
        const body = callerOps.slice(0, -1).concat(calleeOps.slice(0, -1));
        // `allowFault: false`: this lowers through region-jit like a loop tree,
        // and a `(return)` out of the middle would skip the epilogue.
        const br = eligibleRuns(body, treeBlockWidth(run),
          { minOps: 1, why: tf.why, relax: tf.relax, allowFault: false });
        if (!(br.length === 1 && br[0].length === body.length)) {
          const covered = (br.length && br[0][0].at === body[0].at) ? br[0].length : 0;
          const bad = body[covered];
          tf.note(`call: body breaks at ${bad ? String(HANDLERS[bad.fn].name).split('_')[0] : 'nothing'}`);
          continue;
        }
        const arity = call.at + 1 + ARITY[call.fn] - start - 1;
        // The callee's guest bytes, so a store into them can decline the fast
        // operand repair: the caller's tree holds those operands as constants
        // and repairing the callee's own arena words in place would leave the
        // two disagreeing. See dos-loop.js repairProg. An instruction is at
        // most 15 bytes, so the last one cannot reach past `hi + 15`.
        let lo = Infinity, hi = -Infinity;
        for (const o of calleeOps) {
          const ip = wordIp.get(o.at);
          if (ip === undefined) continue;
          if (ip < lo) lo = ip;
          if (ip > hi) hi = ip;
        }
        if (lo === Infinity) { tf.note('call: callee has no instruction boundaries'); continue; }
        const key = `call:${blockIps[b]}:${treeKey(callerOps)}::${treeKey(calleeOps)}`;
        const ord = tf.at.get(key);
        if (ord === undefined) {
          if (tf.callBudgetLeft < calleeOps.length) { tf.note('call: inlining budget spent'); continue; }
          tf.callBudgetLeft -= calleeOps.length;
          tf.want(key, run, (codeBase + blockIps[b]) & mask, arenaBase + start * 4, undefined, {
            headIp: blockIps[b], calleeIp: call.args[1], retIp: call.args[2],
            callIdx: callerOps.length - 1, arity,
            // The arena word holding the return address's arena target is the
            // call's fourth operand, and the arena does not change shape -- so
            // its distance from the tree's own first operand word is a constant
            // the handler can load through `$ip`.
            retArenaOff: (call.at + 4 - (start + 1)) * 4,
          });
          continue;
        }
        if (tf.arity.get(key) !== arity) { tf.note('arity disagrees with the installed tree'); continue; }
        const flo = (codeBase + lo) & mask, fhi = (codeBase + hi + 15) & mask;
        treeInlined.push(fhi >= flo ? [flo, fhi] : [0, mask]);
        words[start] = tf.base + ord;
        for (let i = 1; i < callerOps.length; i++) wordIp.delete(callerOps[i].at);
        callFolded.add(b);
        treeFolds++;
        tf.folds++;
        tf.foldedOps += run.length;
        tf.callSites++;
        tf.callOps += calleeOps.length;
      }
    }

    for (let b = 0; b < blockStarts.length; b++) {
      if (callFolded.has(b)) continue;      // the block is one call tree already
      const start = blockStarts[b];
      const end = b + 1 < blockStarts.length ? blockStarts[b + 1] : words.length;
      const at = opsOf(start, end);
      if (!at) continue;                     // arity and arena disagree: touch nothing
      const ops = at.map((p) => {
        const args = [];
        for (let k = 1; k <= ARITY[words[p]]; k++) args.push(words[p + k]);
        return { fn: words[p], args, at: p };
      });
      const lin = (codeBase + blockIps[b]) & mask;

      // A SELF-LOOP BLOCK, FOLDED WHOLE. When the block's last op is a transfer
      // whose taken edge is this block's own head, and everything in front of
      // that terminator is ONE eligible run, the tree can absorb the terminator
      // and turn the loop inside the handler -- one dispatch per loop instead of
      // one per iteration. `buildLoopTree` lowers it through region-jit's
      // `buildRegion`, so the slice still ends at the guest instruction the
      // interpreter would have ended it at; see tree-fold.js for why that is the
      // whole of the answer to "does this retime the audio".
      //
      // The substitution is the straight-line one with a wider reach: the FIRST
      // word of the block becomes the handler index and every word behind it --
      // the operands, the terminator, its target -- stays exactly where it is,
      // read by nobody, because the handler re-resolves `$ip` from `$gip` on the
      // way out. A fixup inside is therefore harmless here (it resolves into a
      // dead word), which is why this path does not carry the straight-line
      // pass's fixup guard.
      if (tf.loops && ops.length >= 2) {
        const term = ops[ops.length - 1];
        const takenAt = TAKEN_AT.get(term.fn);
        // `TAKEN_AT` names the operand slot holding the taken edge's GUEST ip;
        // the slot in front of it is that edge's arena address, which is still a
        // zero waiting on a fixup here. Reading the wrong one of the two is the
        // difference between "this loops back to itself" and "this never fires".
        const taken = takenAt === undefined ? undefined : term.args[takenAt];
        if (taken === blockIps[b]) {
          const body = ops.slice(0, -1);
          // `allowFault: false` -- a loop tree is lowered through region-jit's
          // `buildRegion`, and a `(return)` out of the middle of one would skip
          // the region epilogue. `div`/`idiv` are straight-line only.
          const br = eligibleRuns(body, treeBlockWidth(ops),
            { minOps: 1, why: tf.why, relax: tf.relax, allowFault: false });
          // One run, covering the whole body: a run that stops short would leave
          // ops the tree cannot lower between two it can, and there is no way to
          // run those from inside the handler.
          if (br.length === 1 && br[0].length === body.length) {
            const key = `loop:${blockIps[b]}:${treeKey(ops)}`;
            const ord = tf.at.get(key);
            const arity = term.at + 1 + ARITY[term.fn] - start - 1;
            if (ord === undefined) {
              tf.want(key, ops, lin, arenaBase + start * 4, blockIps[b]);
              continue;
            }
            if (tf.arity.get(key) !== arity) { tf.note('arity disagrees with the installed tree'); continue; }
            words[start] = tf.base + ord;
            for (let i = 1; i < ops.length; i++) wordIp.delete(ops[i].at);
            treeFolds++;
            tf.folds++;
            tf.foldedOps += ops.length;
            continue;                        // the block is one tree; no straight-line runs in it
          }
          // Name the op that stopped it. A bare "not one eligible run" lands in
          // the histogram as one bucket for every shape of loop in the program,
          // which is exactly the thing the decline histogram exists not to be:
          // the whole point of it is to be a work list.
          const covered = (br.length && br[0][0].at === body[0].at) ? br[0].length : 0;
          const bad = body[covered];
          const stem = bad ? String(HANDLERS[bad.fn].name).split('_')[0] : 'nothing';
          tf.note(`loop: body breaks at ${stem}`);
        }
      }

      const runs = eligibleRuns(ops, treeBlockWidth(ops),
        { minOps: tf.minOps, why: tf.why, relax: tf.relax });
      for (const run of runs) {
        const last = run[run.length - 1];
        const from = run[0].at, to = last.at + 1 + ARITY[last.fn];
        // A fixup inside the run would point at a word the tree now owns, and
        // resolving it would write an arena address into the tree's operands.
        // Nothing foldable emits one, so this is a guard rather than a case.
        let hasFixup = false;
        for (let w = from; w < to; w++) if (fixupAt.has(w)) hasFixup = true;
        if (hasFixup) { tf.note('fixup inside the run'); continue; }
        const key = treeKey(run);
        const ord = tf.at.get(key);
        // The ABSOLUTE arena address of the run's first word is the hotness
        // gate's counter key: `--block-hits` bumps one u32 per arena word in
        // $next, so that word's counter is exactly "how many times this run
        // executed". The `from` word is the one the tree will later overwrite,
        // which is the same word -- so the count is read where the fold lands.
        if (ord === undefined) { tf.want(key, run, lin, arenaBase + from * 4); continue; }
        if (tf.arity.get(key) !== to - from - 1) {
          // The same ops and operands laid out over a different number of words
          // is not something the arena can produce, so this can only mean the
          // key stopped identifying the run. Decline rather than mis-step $ip.
          tf.note('arity disagrees with the installed tree');
          continue;
        }
        words[from] = tf.base + ord;
        // Every interior op's word is an operand now. Leaving its ip in the map
        // would tell repairProg and region-jit that an instruction lives at a
        // word that is no longer an opcode.
        for (let i = 1; i < run.length; i++) wordIp.delete(run[i].at);
        treeFolds++;
        tf.folds++;
        tf.foldedOps += run.length;
      }
    }
  }

  // Hand the bitmap back the way it was found. Clearing the bits this compile
  // set, rather than the whole 8KB, because the next compile is usually a few
  // blocks and the wipe would dominate it.
  if (heads) for (const ip of blocks.keys()) heads[(ip & 0xFFFF) >> 3] = 0;
  if (heads) for (const ip of volHeads) heads[(ip & 0xFFFF) >> 3] = 0;

  // Resolve. A target that never got compiled keeps its 0, which the branch
  // handlers read as "stop and hand back", so an unreachable-in-practice edge
  // costs nothing and cannot jump into rubbish.
  let unresolved = 0;
  const links = [];              // { wordIndex, ip }: edges into another program
  for (const f of fixups) {
    if (blocks.has(f.ip)) words[f.wordIndex] = blocks.get(f.ip);
    else if (externs.has(f.ip)) { words[f.wordIndex] = externs.get(f.ip); links.push(f); }
    else unresolved++;
  }

  // For an uncached compile of volatile code (dos-loop.js volatileEntry):
  // can any instruction here run twice without the host compiling it again?
  // It can if the block graph has a cycle, or if a `call` leaves and a `ret`
  // comes back through the shadow return stack. If neither, every store the
  // code makes into its own bytes lands behind the program counter for good,
  // and the host can leave its code bits down -- the store then ends nothing
  // and costs nothing, which is the whole point of not caching it.
  let calls = 0, cyclic = false;
  if (volOnly) {
    const nb = blockStarts.length;
    const ends = blockStarts.map((s, b) => (b + 1 < nb ? blockStarts[b + 1] : words.length));
    const ipIndex = new Map();
    for (let b = 0; b < nb; b++) ipIndex.set(blockIps[b], b);
    const succ = blockStarts.map(() => []);
    for (let b = 0; b < nb; b++) {
      const at = opsOf(blockStarts[b], ends[b]);
      // Op boundaries unknown: assume the worst of it.
      if (!at) { calls++; continue; }
      for (const p of at) calls += CALL_OP[words[p]];
      if (fallEdge.has(b) && b + 1 < nb) succ[b].push(b + 1);
    }
    const owner = new Int32Array(words.length).fill(-1);
    for (let b = 0; b < nb; b++) for (let i = blockStarts[b]; i < ends[b]; i++) owner[i] = b;
    for (const f of fixups) {
      const t = ipIndex.get(f.ip);
      if (t !== undefined && owner[f.wordIndex] >= 0) succ[owner[f.wordIndex]].push(t);
    }
    const color = new Uint8Array(nb);   // 0 unseen, 1 on the stack, 2 done
    const visit = (b) => {
      if (color[b] === 1) return true;
      if (color[b] === 2) return false;
      color[b] = 1;
      for (const s of succ[b]) if (visit(s)) return true;
      color[b] = 2;
      return false;
    };
    for (let b = 0; b < nb && !cyclic; b++) cyclic = visit(b);
  }

  return {
    words, blocks, fixups, unresolved, links, covered, coveredStore, wordIp, volatileCuts, calls, cyclic,
    // Guest byte ranges whose ops are inlined into ANOTHER block's tree here.
    // Their own arena words are still live (other callers enter them directly),
    // so a store into them is not repairable in place -- see repairProg.
    treeInlined: treeInlined.length ? treeInlined : null,
    unimplemented: [...unimplemented],
    // The decoder refused the very first instruction of the program's ENTRY
    // block, so the compiled entry is `end, ip` and running it moves the guest
    // nowhere. See DosSession.checkProgress: that is not a program in a wait,
    // it is a program that is not being executed at all.
    refusedAtEntry: unimplemented.has(entry) || pagedRefused === entry,
    entryAddr: blocks.get(entry),
    deadFlags: deadFlagCount,
    tracedBlocks,
    spinBlocks,
    specOps,
    treeFolds,
    arenaBase,
    byteLength: words.length * 4,
  };
}

// --- The general port-poll spin ----------------------------------------------
//
// in_*_pspin collapses exactly one shape, `in al,dx / alu al,imm / jcc head`.
// The corpus polls 3DAh in several more, and they are where retrace-paced demos
// spend their time: `mov dx,3DAh` inside the loop (BTW, alpha), `and al,8 /
// cmp al,8 / jnz` (DIESEL), `in / jmp $+2 / test al,8 / jz` across two blocks
// (XMAS). One fused twin per shape does not scale, so this proves the property
// the twin needs instead and puts in_8_gspin (emit.js) on the `in`.
//
// The property: a PASS round the loop is a function of the 3DAh status it
// reads, and nothing else. Three things make that true.
//
//  1. Pure ops. Registers and flags only -- no memory, stack, segment write,
//     port, FPU or CX-counting op, every register index resolved
//     (handler-effects.js), and a known step charge.
//  2. No carried state. Starting from SOME op of the loop, every register byte
//     it reads is either never written in the loop or written earlier in the
//     same pass, and every flag read is preceded by an op that writes all the
//     flags. So a counter -- `inc cx` -- declines, and `mov dx,3DAh` in front
//     of the `in` does not.
//  3. The only way back at exactly one pass's cost is round the loop. The
//     twin's arm matches on "one pass of steps since this site read", and an
//     exit edge followed by other code could in principle come back to the
//     `in` at the same count -- BABYTRO's `jz out / jmp head` would tie with an
//     `out: ret` that returned to the head. So from each exit's target the
//     compiled code is searched, by exact step count, for any route that
//     reaches the `in` at the cost the loop itself takes from that exit. A
//     route the search cannot follow (a return, an indirect jump, an edge out
//     of this compile, an op with no fixed charge) counts as a tie if it is
//     taken within that cost, because it could land anywhere. A handback ends
//     the slice, and run() clears the arm, so it ends a route harmlessly.
//
// The walk follows the arena edges (TAKEN_AT, and a branch's operand tail says
// which kind it is: 2 words for a jump, 3 for a traced branch, 4 for a plain
// one). Straight-line flow into the next block start is only a traced
// branch's fall-through; anything else there is a handback, and ends it.
const GS_FACTS = [];
const GS_FLOW = [];
let gsSite = 0;
let gsEffects = null;

// What $next charges plus what the handler charges itself: a fused
// compare-and-branch pays for the op it swallowed, the synthetic jump gives its
// step back. Any other write to $steps is not a fixed charge (undefined).
function gsCharge(x) {
  const sets = (x.body.match(/global\.set \$steps/g) || []).length;
  // jmp_ifen (IFEN) gives its step back exactly as jmp_syn does; its armed arm
  // is a handback, which ends a route.
  if (x.name === 'jmp_syn' || x.name === 'jmp_ifen') return 0;
  if (sets === 0) return 1;
  if (sets === 1 && /_j[a-z]+(_t)?$/.test(x.name)
    && x.body.includes('(global.set $steps (i32.sub (global.get $steps) (i32.const 1)))')) return 2;
  return undefined;
}

// Handler index -> { charge, jumps } for the exit search: `jumps` when the op
// can move $ip somewhere other than past its own operands without handing back
// -- a return, an indirect jump, a call, an in-wasm interrupt -- which the
// search cannot follow. The one legitimate $ip write, ops(n)'s advance, is
// taken out first.
function gsFlow(idx) {
  const x = HANDLERS[idx];
  const c = GS_FLOW[idx];
  if (c && c.x === x) return c.f;
  const rest = x.body.replace(/\(global\.set \$ip \(i32\.add \(global\.get \$ip\) \(i32\.const \d+\)\)\)/g, '');
  const f = { charge: gsCharge(x), jumps: /\$jlook|global\.set \$ip\b/.test(rest) };
  GS_FLOW[idx] = { x, f };
  return f;
}

// Handler index -> { charge, reads, writes, fe } or null when it may not sit
// in a spin loop. `reads`/`writes` are handler-effects entries, materialized
// per op by at().
function gsFacts(idx) {
  const x = HANDLERS[idx];
  const fe = FLAG_EFFECTS[idx];
  // Keyed on the handler and flag record actually at the index: a rebuild
  // under the other flag scheme swaps both without changing the table size.
  const c = GS_FACTS[idx];
  if (c && c.x === x && c.fe === fe) return c.f;
  let f = null;
  if (x && fe) {
    const charge = gsCharge(x);
    if (charge !== undefined) {
      if (!gsEffects) gsEffects = require('./handler-effects');
      const e = gsEffects.effectsOf(x);
      if (e.readable && !e.memRead.length && !e.memWrite.length && !e.segWrite.length
        && !e.stack.length && !e.address.length && !e.countDown && !e.countRead) {
        // A transfer's own flag read is its condition; the rest of readsIn is
        // the successor's, which inside the loop is the loop's next op and on
        // an exit is no concern of a pass. So a branch is judged with its edge
        // known, as the cross-block flag walk judges it.
        const readsIn = TAKEN_AT.has(idx) ? fe.readsInX : fe.readsIn;
        f = { charge, reads: e.regRead, writes: e.regWrite, fe: { readsIn, kills: fe.kills } };
      }
    }
  }
  GS_FACTS[idx] = { x, fe, f };
  return f;
}

// A register access -> [32-bit register, byte mask]. An 8-bit index 4..7 is
// the high byte of register index-4.
function gsBytes(r, width) {
  if (width === 8) return r < 4 ? [r, 1] : [r - 4, 2];
  return [r, width === 16 ? 3 : 15];
}

function generalPortSpin(words, blockStarts, blockIps) {
  const nb = blockStarts.length;
  const startOf = new Set(blockStarts);
  const ipIndex = new Map();
  for (let b = 0; b < nb; b++) ipIndex.set(blockIps[b], b);
  const PSPIN_TWINS = new Set(Array.from(PSPIN.values(), s => s.twin));
  let rewritten = 0;

  const blockAt = (ip) => { const b = ipIndex.get(ip); return b === undefined ? -1 : blockStarts[b]; };

  // An op's successors, as arena positions (-1 for an edge out of this
  // compile), or null when it has none the walk can name.
  const succOf = (pos) => {
    const op = words[pos];
    if (ARITY[op] === undefined) return null;
    const next = pos + 1 + ARITY[op];
    const at = TAKEN_AT.get(op);
    if (at === undefined) return startOf.has(next) || next >= words.length ? null : [next];
    const tail = ARITY[op] - (at - 1);
    const taken = blockAt(words[pos + 1 + at]);
    if (tail === 2) return [taken];
    if (tail === 3) return [taken, next];
    if (tail === 4) return [taken, blockAt(words[pos + 1 + at + 2])];
    return null;
  };

  // The SHORTEST cycle from q back to q, as [{ pos, exits }] where `exits`
  // are the op's other successors -- the edges that leave it. Shortest,
  // because a poll loop's exit often leads into more code that loops back
  // round too, and a walk that took the first edge it met would hand the
  // purity test the whole frame loop instead of the wait inside it.
  const cycleFrom = (q) => {
    const parent = new Map([[q, -1]]);
    let frontier = [q];
    for (let depth = 0; depth < 48 && frontier.length; depth++) {
      const nextFrontier = [];
      for (const pos of frontier) {
        for (const to of succOf(pos) || []) {
          if (to < 0) continue;
          if (to === q) {
            const path = [];
            for (let p = pos; p !== -1; p = parent.get(p)) path.push(p);
            path.reverse();
            return path.map((p, k) => {
              const want = k + 1 < path.length ? path[k + 1] : q;
              const succ = succOf(p);
              const i = succ.indexOf(want);
              return { pos: p, exits: succ.filter((_, j) => j !== i) };
            });
          }
          if (parent.has(to)) continue;
          parent.set(to, pos);
          nextFrontier.push(to);
        }
      }
      frontier = nextFrontier;
    }
    return null;
  };

  // Can a route from exit target `from` reach the `in` at q having charged
  // exactly D steps? Walked over the compiled code by exact cost; `m` is the
  // least a route that lands on an arbitrary head of this compile still pays
  // to reach q (0 when q is itself a head, else its block's prefix). A route
  // the walk cannot follow ties if it happens early enough that some landing
  // could still make up the difference: at cost c it could land on a head of
  // this compile (c + m), and an edge out of the compile lands on code that
  // charges at least one step of its own first (c + 1 + m).
  //
  // A port-spin twin (in_*_pspin, placed by the pass before this one) has no
  // fixed charge, but it only ever takes steps -- at least 3, one turn -- and
  // leaves by its own edges. So the walk goes on through it with `c` as a
  // lower bound from there (`lo`), and a route then ties by reaching q at any
  // cost up to D. That is what lets `jnz L1 / L2: in / test / jz L2` keep its
  // first wait when the second one is already a twin (JULTRO).
  const ties = (from, q, D, m) => {
    const seen = new Set();
    let budget = 2000;
    const visit = (pos, c, lo) => {
      if (c > D) return false;
      if (pos === q && (lo ? c <= D : c === D)) return true;
      if (--budget < 0) return true;
      const key = (pos * 4096 + c) * 2 + (lo ? 1 : 0);
      if (seen.has(key)) return false;
      seen.add(key);
      const op = words[pos];
      if (ARITY[op] === undefined) return true;
      const f = gsFlow(op);
      const twin = PSPIN_TWINS.has(op);
      if (f.charge === undefined && !twin) return c + 1 <= D;
      const c2 = c + (twin ? 3 : f.charge);
      const lo2 = lo || twin;
      const next = pos + 1 + ARITY[op];
      const edge = (to) => (to < 0 ? c2 + 1 + m <= D : visit(to, c2, lo2));
      const at = TAKEN_AT.get(op);
      if (at !== undefined) {
        const tail = ARITY[op] - (at - 1);
        const taken = blockAt(words[pos + 1 + at]);
        if (tail === 2) return edge(taken);
        if (tail === 3) return edge(taken) || visit(next, c2, lo2);
        if (tail === 4) return edge(taken) || edge(blockAt(words[pos + 1 + at + 2]));
        return c2 + m <= D;
      }
      if (f.jumps && c2 + m <= D) return true;
      // A block that ends without a branch ends in a handback: the slice is
      // over and run() clears the arm.
      if (startOf.has(next) || next >= words.length) return false;
      return visit(next, c2, lo2);
    };
    return from < 0 ? 1 + m <= D : visit(from, 0, false);
  };

  // Decide every site before rewriting any, so the exit search reads the
  // arena as the interpreter would run it.
  const sites = [];
  for (let b = 0; b < nb; b++) {
    const end = b + 1 < nb ? blockStarts[b + 1] : words.length;
    for (let q = blockStarts[b]; q < end; q += 1 + ARITY[words[q]]) {
      if (words[q] !== IN8 || (words[q + 1] | 0) !== -1) continue;
      const cyc = cycleFrom(q);
      if (!cyc) continue;
      const L = cyc.length;
      // 1. Pure ops, and the one `in`.
      const ops = [];
      let cost = 0, ok = true;
      for (const { pos } of cyc) {
        if (pos === q) {
          ops.push({ reads: [gsBytes(2, 16)], writes: [gsBytes(0, 8)], fe: { readsIn: false, kills: false } });
          cost += 1;
          continue;
        }
        const f = gsFacts(words[pos]);
        if (!f) { ok = false; break; }
        const reg = (list) => list.map(r => gsBytes(gsEffects.at(r, words, pos), r.width));
        ops.push({ reads: reg(f.reads), writes: reg(f.writes), fe: f.fe });
        cost += f.charge;
      }
      if (!ok || cost < 1 || cost > 0xFFF) continue;
      // 2. No carried state, from some rotation.
      const any = new Int32Array(8);
      for (const o of ops) for (const [r, m] of o.writes) any[r] |= m;
      let pure = false;
      for (let z = 0; z < L && !pure; z++) {
        const w = new Int32Array(8);
        let killed = false, good = true;
        for (let k = 0; k < L && good; k++) {
          const o = ops[(z + k) % L];
          for (const [r, m] of o.reads) if (m & any[r] & ~w[r]) good = false;
          if (o.fe.readsIn && !killed) good = false;
          for (const [r, m] of o.writes) w[r] |= m;
          if (o.fe.kills) killed = true;
        }
        pure = good;
      }
      if (!pure) continue;
      // 3. No exit route back to the `in` at the loop's own cost. D is what
      // the loop charges from after exit op i to q (cyc[0]).
      let m = 0;
      if (!startOf.has(q)) {
        let h = q;
        while (!startOf.has(h)) h--;
        // A lower bound: an op with no fixed charge counts nothing.
        for (let p = h; p < q; p += 1 + ARITY[words[p]]) m += gsFlow(words[p]).charge || 0;
      }
      let tie = false;
      for (let i = 1; i < L && !tie; i++) {
        if (!cyc[i].exits.length) continue;
        let D = 0;
        for (let k = i + 1; k < L; k++) D += gsFacts(words[cyc[k].pos]).charge;
        for (const from of cyc[i].exits) if (ties(from, q, D, m)) tie = true;
      }
      if (tie) continue;
      sites.push({ q, cost });
    }
  }
  for (const { q, cost } of sites) {
    gsSite = gsSite >= 0xFFFFF ? 1 : gsSite + 1;
    words[q] = GSPIN;
    words[q + 1] = (gsSite << 12) | cost;
    rewritten++;
  }
  return rewritten;
}

// Write a compiled program into a VM's linear memory.
function install(vm, prog) {
  const view = new Int32Array(vm.mem.buffer, prog.arenaBase, prog.words.length);
  view.set(prog.words);
  return prog.entryAddr;
}

// Collapse the `in al,dx / cmp al,imm / jcc head` port poll into its twin
// (see the pass in compileProgram). `--no-port-spin` is the A/B partner: both
// arms run the same clock and reach the same frame at the same step count,
// and differ only in how many dispatches the poll cost.
let PORT_SPIN = true;
function setPortSpin(on) { PORT_SPIN = !!on; }

module.exports = { compileProgram, install, setPortSpin };
