'use strict';

// The loop that drives the guest, with nothing around it.
//
// Running a DOS program is not `call run() and wait`. It is a cycle: compile a
// region, run a slice of it, notice why the slice ended, service whatever the
// guest asked for, advance the clock, maybe push an interrupt in front of the
// next instruction -- and every one of those steps has a reason that took a
// while to find. The comments here are those reasons, and they belong with the
// code rather than in whichever driver happens to be calling it.
//
// There are two drivers now. run-dos.js runs a program to completion and
// photographs it; the report page runs one in a browser tab, a chunk per frame,
// with a person at the keyboard. A second copy of this cycle would have started
// out subtly different and drifted from there, so both call this instead.
//
// Everything host-shaped stays out: no fs, no process, no console. What the
// caller wants to watch, it watches through `hooks`.

const isa = require('./isa');
const codeGen = require('./code-gen');

// How many times a CS-override store has to hit nothing compiled before the
// decoder stops cutting the block at it.
//
// This is a COST threshold, not a correctness one, and the difference is the
// whole point. It is tempting to read a run of misses as proof that the store
// writes data rather than code -- that was the first version of this, at 48 --
// but the miss count cannot carry that meaning. A Turbo Pascal OVERLAY is code
// copied into a buffer at run time, so the copy stores into a code segment
// nothing has compiled YET and misses every single time, exactly like a table
// write does. MINTRO.EXE loads GoldPlay.ovl, and at 48 it lost its whole frame
// and exited with Turbo Pascal's error 200.
//
// So the only defensible reading is the narrow one: retire the cut once it has
// demonstrably become the dominant cost of the run, the way a JIT tiers up.
// The two populations are four orders of magnitude apart -- MINTRO's site fires
// 48 times in a 255-break run, DOPE.EXE's fires 134414 -- so this sits well
// above anything a program that merely loads an overlay will reach.
const PATCH_MISSES = 20000;
// How far ahead of the program counter a store still counts as patching the
// instruction stream. One block: the point is to cover the code the guest is
// about to run without exempting a data table that merely lives downwind.
const PATCH_AHEAD = 256;
// How many self-modify breaks a paragraph takes before the JIT gives up on
// it and compiles it fresh at every entry (CodeCache.noteSmc). A packed
// program writes each paragraph once, a multi-stage one a few times; a mixer
// patching its immediates passes this within its first few interrupts.
const VOLATILE_AFTER = 8;
// ...and how many uncached compiles in a row may find the bytes unchanged
// before the paragraph goes back to the cache (CodeCache.volatileEntry).
const VOLATILE_STALE = 256;
// How many volatile compiles volatileEntry remembers for reuse, in all.
const VOLATILE_MEMO = 1024;
// Resident volatile compiles (CodeCache.volatileResident) and, within them,
// patched immediates read from the guest bytes. The env forms reach a worker
// or child process that never sees run-dos's argv; the flags set them.
const VOL_ENV = typeof process !== 'undefined' && process.env ? process.env : {};
const VOL_RESIDENT = VOL_ENV.TOYVM_VOL_RESIDENT !== '0';
const VOL_OPERANDS = VOL_ENV.TOYVM_VOL_OPERANDS !== '0';
// Room a resident compile needs before it is made: 1000 words of code plus a
// descriptor that, for at most 4096 covered bytes, cannot reach this.
const VOL_ROOM = 4000 + 0x20000;
const VOL_KIND = { u8: 0, u16: 1, i32: 2, s8w16: 3, s8w32: 4 };

// The registers checkProgress folds into its "did anything move" hash. Hoisted
// out of the function because that function runs once per handback, and a
// program polling the BIOS keyboard from inside its frame loop hands back
// every seventeen instructions.
// The raise() sources that are a device line on the 8259s (see picDeliver).
const PIC_SOURCES = { timer: 1, kbd: 1, sb: 1, gus: 1, retrace: 1 };
const PROGRESS_REGS = ['ax', 'bx', 'cx', 'dx', 'si', 'di', 'bp', 'sp', 'ds', 'es'];
const { compileProgram } = require('./compile');
const { decodeOne, readOperand, OPERAND_SIZE, H } = require('./decode');
const { ARITY, NOFLAG, FUSE, TRACE, SPIN, PSPIN, EXIT_WHY, INT_STUB } = require('./emit');
const WHY_NAME = Object.fromEntries(Object.entries(EXIT_WHY).map(([k, v]) => [v, k]));
// Handback kinds are counted under a number and named only when read: the
// name of an `int VV:AH` kind is a string built per handback, and building
// and hashing it was 3% of a Scorched Earth run (400k handbacks in 60M).
// A string key (the `irq SRC` rows) is its own name.
// Unrepaired drops of paged code on one physical page before it is left to
// paging-exec.js (CodeCache.pagedCodeDropped).
const PAGED_VOLATILE_DROPS = 64;
const EXIT_CODE = { trap: 1, cut: 2, date: 3, budget: 4, smc1: 5, smc2: 6, 'smc2 plan': 7, 'smc2 walk': 8, 'smc2 flush': 9 };
const EXIT_CODE_NAME = Object.fromEntries(Object.entries(EXIT_CODE).map(([k, v]) => [v, k]));
const EXIT_EARLY = 0x100000, EXIT_INT = 0x200000;
function exitKindName(code) {
  if (typeof code === 'string') return code;
  if (code >= EXIT_INT) {
    const hex2 = (n) => n.toString(16).padStart(2, '0');
    return `int ${hex2((code >> 8) & 0xFF)}:${hex2(code & 0xFF)}`;
  }
  if (code >= EXIT_EARLY) return `early ${WHY_NAME[code - EXIT_EARLY] || '?'}`;
  return EXIT_CODE_NAME[code];
}
// TOYVM_PURE_CLEAR_ALL=1 is volatileEntry's A/B control. Read once: a
// process.env read is a call into the runtime, and that line ran per
// volatile entry -- 4% of a Scorched Earth run under node.
const PURE_CLEAR_ALL = typeof process !== 'undefined' && !!process.env && process.env.TOYVM_PURE_CLEAR_ALL === '1';
const { STUB_SEG, STUB_OFF, STUB_BYTE, DEFAULT_IRET_OFF } = require('./dos');
// $intfast recognises an unhooked vector by this address; see emit.js.
if (INT_STUB.seg !== STUB_SEG || INT_STUB.off !== STUB_OFF) {
  throw new Error('emit.js INT_STUB disagrees with dos.js STUB_SEG/STUB_OFF');
}

// Is `h`, the op word a compiled program holds, what the compiler makes of
// the decoded handler `x`? The passes after decoding swap an op for a twin
// that reads the same operand words: the flagless copy (dead flags), the
// traced branch (no fall-through arena operand), the spin-collapsed branch.
// Each of those can also be flagless. repairOperands needs the question
// answered without re-running the passes.
// The block cache is keyed by linear base, not by selector, so two programs can
// share a base and be reached through different descriptors. The shape of the
// code segment therefore has to be part of the key: `d` for a 32-bit segment,
// `w` for a 16-bit one whose EIP is nonetheless a full 32-bit offset (protected
// mode, D=0, limit past 64K). Compiling one program's blocks and handing them to
// the other decodes the same bytes into different instructions.
// Handler sets a paged compile marks around (CodeCache.pagedFetch): port
// accesses, and REP string ops. Built on first use from the handler names.
// Fix 31: paged INT n / IRET delivered in the module. TOYVM_PAGED_INT=0 is
// the A/B partner (every one posted and replayed through paging-exec.js).
const PAGED_INT = process.env.TOYVM_PAGED_INT !== '0';
// TOYVM_UOP_HEADPUB=0: a block AT a µop head is never published to the jump
// table (CodeCache.entryFor). Off by default: the head's own compile, made
// while no program runs there, is published like any block, and every
// unresolved edge into the head then reaches it in wasm, past the tier.
const UOP_HEAD_UNPUB = process.env.TOYVM_UOP_HEADPUB === '0';
// Compiled REP iterations checkpoint only when the journal is a quarter full
// (paging.js $pg_rep_mark). TOYVM_PAGED_REP_SPARSE=0: one per iteration.
const PAGED_REP_SPARSE = process.env.TOYVM_PAGED_REP_SPARSE !== '0';
// Fix 32: an INT n / IRET in the module that changes the CPL class or V86
// moves to that class's space and runs on (emit.js $pg_classed); 0 stops the
// slice there as fix 31 did. CLTS compiles (emit.js pg_clts); 0 refuses it.
const PAGED_SPACESW = process.env.TOYVM_PAGED_SPACESW !== '0';
// Fix 33: VCPI DE0C both ways, and INT 21h AH=42h, answered in the module.
// TOYVM_VCPI_FAST=0 / TOYVM_FAST_SEEK=0 put each back on the host (A/B).
const VCPI_FAST = process.env.TOYVM_VCPI_FAST !== '0';
const FAST_SEEK = process.env.TOYVM_FAST_SEEK !== '0';
// The module's lseek stays armed this many slices past the last INT 21h
// AH=42h either side answered. Arming costs the slice a fastPrepare (the file
// table copied into VCPI_CTL), which DOOM, Duke3D and Tyrian paid on every
// handback for a few hundred seeks in a run (+0.7..1.6% instructions).
const SEEK_WARM = 64;
const PAGED_CLTS = process.env.TOYVM_PAGED_CLTS !== '0';
// paging-exec.js's hook table, required once: step() asks it every slice,
// and a require() there resolves the path through Node's loader each time.
// Lazy: paging-exec requires this file.
let PAGING_HOOKS = null;
function pagingHooks() {
  return PAGING_HOOKS || (PAGING_HOOKS = require('./paging-exec').hooks);
}
let PAGED_OPS = null;
function pagedOps() {
  if (PAGED_OPS) return PAGED_OPS;
  const { H } = require('./decode');
  const ids = re => new Set(Object.keys(H).filter(n => re.test(n)).map(n => H[n]));
  PAGED_OPS = { PORT: ids(/^(?:in|out)_\d|^(?:rep_)?(?:ins|outs)[bwd]/), REP: ids(/^repn?e?_/) };
  return PAGED_OPS;
}

function keyFor(codeBase, d32, ip32) {
  return d32 ? `${codeBase}d` : (ip32 ? `${codeBase}w` : codeBase);
}

function twinOf(h, x) {
  if (h === x) return true;
  for (const m of [NOFLAG, TRACE, SPIN, PSPIN]) {
    const t = m.get(x);
    if (t === undefined) continue;
    if (t === h || NOFLAG.get(t) === h) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// The compiled-code arena.
//
// One compiled region per (cs, entry ip). compileProgram walks the whole
// reachable subgraph within that cs, so most entries hit an existing region's
// block map and cost nothing.
class CodeCache {
  constructor(vm, { noCache = false, smcFlush = false, watch = [],
                    wasmDecode = true, fuse = true, deadFlags = true, crossFlags = true,
                    traceBlocks = true, spinLoops = true, regSpec = false, treeFold = null,
                    traceDeadFlags = null, regionAt = null, regionSucc = null,
                    regionBytes = null, regionCodeBits = true,
                    volatileCode = true, volResident = VOL_RESIDENT, volOperands = VOL_OPERANDS,
                    linkPrograms = VOL_ENV.TOYVM_LINK_PROGS !== '0' } = {}) {
    // A compile links its edges into blocks other live programs of the same
    // segment hold instead of decoding them again (compile.js `extern`,
    // externFor below). TOYVM_LINK_PROGS=0 is the A/B partner: every entry
    // re-decodes its whole reachable subgraph, as before.
    this.linkPrograms = linkPrograms;
    this.crossLinks = 0;           // edges linked into another program
    this.unlinks = 0;              // ...zeroed again when that program was dropped
    // Code the guest rewrites too often to cache. See noteSmc: a paragraph
    // that keeps taking self-modify breaks is marked volatile, cached compiles
    // stop at its edges, and a block inside it is compiled fresh into the
    // arena's scratch headroom every time the host enters it -- the JIT is
    // switched off for exactly those bytes. `--no-volatile` is the A/B
    // partner and restores the drop-and-retrace on every store.
    this.volatileCode = volatileCode;
    this.volPara = new Uint8Array(isa.GUEST_RAM_SIZE >> 4);   // 1 = volatile
    this.volHits = new Uint8Array(isa.GUEST_RAM_SIZE >> 4);   // breaks so far
    this.volList = [];               // the volatile paragraphs, sorted
    // run head paragraph -> { hash of the run's bytes at the last uncached
    // compile, entries in a row that found them unchanged }
    this.volState = new Map();
    // volatile paragraph -> the cached programs holding an `end` stub into it
    this.stubProgs = new Map();
    this.volatileCompiles = 0;
    this.volatileReuses = 0;     // ...of which reused an identical earlier compile
    this.jtabRefreshes = 0;      // cache hits written back into the jump table (entryFor)
    this.volMemo = new Map();    // see volatileEntry
    this.volMemoSize = 0;
    this.volMemoGenP = 0; this.volMemoGenD = 0; this.volMemoGenB = 0;   // generation the memo holds
    this.volatilePure = 0;       // ...of which ran with their code bits down
    this.volatileLinks = 0;      // exits resolved straight into cached blocks
    // Resident volatile compiles (volatileResident, emit.js $vguard). Off
    // (`--no-vol-resident`, TOYVM_VOL_RESIDENT=0) is the per-entry handback;
    // `--no-vol-operands` keeps them but compares every byte, patched
    // immediates included.
    this.volResident = volResident;
    this.volOperands = volOperands;
    this.volResOn = false;           // this slice may use them (DosSession.step)
    this.volResHeap = isa.VOL_HEAP;  // next free byte
    this.volResClear = new Set();    // paragraphs some installed compile clears bits in
    this.volResPure = new Set();     // entry addresses of installed straight-line compiles (stats)
    this.volResInstalls = 0;
    this.volResResets = 0;
    this.volResHostHits = 0;
    this.volResFallbacks = 0;
    this.volResPatches = 0;          // operand patches across installs
    this.volResClaimed = 0;          // bytes left out of the compare across installs
    vm.mem.fill(0, isa.VOL_CTL, isa.VOL_HEAP);
    this.promotions = 0;
    this.demotions = 0;
    // Self-modify breaks answered by rewriting an operand word in the arena
    // instead of dropping the program (repairOperands).
    this.patched = 0;
    this.fastRepairs = 0;
    this.plans = new Map();      // see repairOperands
    this.repairWhy = new Map();   // decline reason -> count, for --smc-census
    // Watchpoints, as [lo, hi] linear byte ranges. They ride the CODE_BITMAP
    // rather than adding a range test to $wr8, because $wr8 is on the hot path
    // of every single store the guest makes and a watch that is off must cost
    // nothing at all. Marking a byte there makes the existing store path report
    // the write as a self-modify break, which --smc-census already reports as
    // "CS:IP wrote LO-HI" -- exactly the question a watch is asked. The only
    // side effect is that writing a watched byte drops any region compiled over
    // it, which is a cache miss and not a behaviour change.
    this.watch = watch;
    // --smc-flush restores the whole-cache flush this used to do on every
    // self-modifying store. Its A/B partner: the two differ only in how much of
    // the cache survives, so a program that behaves differently under it has a
    // stale-code bug and not a slow one.
    this.smcFlush = smcFlush;
    // Store sites the decoder should stop treating as self-patching, and how
    // many times each has been seen hitting nothing compiled. Learned about the
    // program rather than cached from it, so a flush does not clear them.
    this.benign = new Set();
    this.benignGen = 0;          // bumped whenever `benign` changes (volatileEntry's memo key)
    this.patchMisses = new Map();
    // Store site -> the [lo, hi] linear range its block last dirtied as a
    // kind-2 break. What benignPatch judges that site's kind-1 breaks by.
    this.siteRange = new Map();
    this.vm = vm;
    // The wasm decoder, if this build has one. `--no-wasm-decode` turns it off
    // for an A/B; what it decodes is byte-identical to what the JS decoder
    // would have produced (tools/toyvm/decode-diff.js), so the two arms differ
    // only in what the decoding cost.
    this.wasmDecoder = (wasmDecode && vm.exports.compile_block) ? vm : null;
    // Superinstruction formation in the compiler. `--no-fuse` is its A/B
    // partner, and the two arms are meant to be indistinguishable in output:
    // a fused pair charges the step its removed dispatch used to, so slice
    // boundaries and interrupt timing do not move.
    this.fuse = fuse;
    // Dead flag write elimination in the compiler. `--no-deadflags` is its A/B
    // partner, and like fusion the two arms must be indistinguishable: a write
    // is only dropped where the block proves nobody reads it, so the guest
    // cannot tell.
    this.deadFlags = deadFlags;
    // Whether that liveness crosses a block edge. `--no-crossflags` keeps the
    // elimination but stops the walk at the block end, which is the narrower
    // question the first version of this asked.
    this.crossFlags = crossFlags;
    // Compiling through a conditional branch. `--no-trace-blocks` is the A/B
    // partner: a traced run retires the same dispatches in the same order, so
    // the two arms differ only in arena footprint.
    this.traceBlocks = traceBlocks;
    this.tracedBlocks = 0;
    // Collapsing a one-branch loop back to its own head. `--no-spin` is the A/B
    // partner: the two arms retire the same STEPS and reach the same frame, and
    // differ only in how many dispatches it took.
    this.spinLoops = spinLoops;
    this.spinBlocks = 0;
    this.regSpec = regSpec;
    // The expression-tree fold's driver (tools/toyvm/tree-fold.js), or null.
    // Null is `--tree-fold` off, and off is the default: installing a fold
    // means building a wasm module, which is not a cost a run should pay
    // without asking. The fold charges the dispatches it removes, so the two
    // arms are meant to be indistinguishable frame for frame -- see
    // docs/toyvm-tree-fold.md.
    this.treeFold = treeFold;
    this.treeFolds = 0;
    this.specOps = 0;
    this.traceDeadFlags = traceDeadFlags;
    // guest ip -> handler index of a JIT-compiled loop region installed there.
    // Keyed by guest ip so it survives arena recycling; see the note in
    // compile.js. Null on every ordinary run.
    this.regionAt = regionAt;
    // guest ip of a region -> the guest ips it can leave to, so the decoder
    // still discovers the code downstream of a block it never decodes.
    this.regionSucc = regionSucc;
    // The guest bytes each region was compiled from. compile.js refuses to
    // install one whose code has been rewritten underneath it.
    this.regionBytes = regionBytes;
    // Whether an installed region's guest bytes are marked as compiled code.
    // They must be, or a store into them is invisible to the self-modify check
    // -- see the note at the substitution in compile.js. False is the bisector.
    this.regionCodeBits = regionCodeBits;
    this.deadFlagsDropped = 0;
    this.noCache = noCache;
    this.regions = new Map();          // cs -> [prog]
    // cs -> (guest ip -> the first prog in that list holding a block at it).
    // entryFor and the volatile exit linker used to walk the whole list per
    // lookup, and on CYCLE's mixer -- 66k scratch compiles, each linking its
    // exits -- that walk was half of entryFor's own time.
    this.blockIndex = new Map();
    this.arenaNext = isa.THREAD_BASE;
    this.arenaEnd = isa.THREAD_BASE + isa.THREAD_SIZE - 4096;
    this.compiles = 0;
    this.compiledWords = 0;
    this.arenaResets = 0;
    this.unimplemented = new Map();
    this.jtab = new Int32Array(vm.mem.buffer, isa.JTAB_BASE, isa.JTAB_SIZE >> 2);
    // A new cache owns the arena from THREAD_BASE again, so nothing may still
    // point into it: a second session on a VM an earlier one ran (uop-harness
    // stepTo after runDos) otherwise followed the old jump-table entries and
    // return stack into words the new cache had overwritten -- a garbage
    // handler index, "table index is out of bounds" (DINO, ANSWER, ...).
    this.jtab.fill(0);
    vm.set('rtop', 0);
    this.codeBits = new Uint8Array(vm.mem.buffer, isa.CODE_BITMAP, isa.CODE_BITMAP_SIZE);
    // One byte per physical 4K page (isa.js PG_FLAGS); bit 4 here: the page
    // holds watched bytes (compiled code, or a PDE/PTE compiled code was
    // fetched through), so the TLB never gives a store into it the fast path.
    this.pgFlags = new Uint8Array(vm.mem.buffer, isa.PG_FLAGS, isa.PG_FLAGS_SIZE);
    // Paged address spaces: "cr3:vm86:cr0 bits:user" -> id 1.., the high half
    // of jump-table word 1 ($jspace). Space 0 is unpaged (linear = physical).
    this.spaces = new Map();
    // Bumped on every change to it, so dos.js fastPrepare rewrites its copy
    // of the spaces only when there is something new.
    this.spacesGen = 0;
    this.pagedCompiles = 0;
    this.pagedRefusals = 0;
    // Per physical page: how often a store dropped paged programs there that
    // repairOperands could not patch, and whether the page is now VOLATILE --
    // code the guest keeps generating or rewriting (Daggerfall's span
    // renderer). A paged compile stops at a volatile page as at a gap, and
    // paging-exec.js runs the code there, whose blocks re-check their bytes
    // on every entry: a recompile per store cost more than that.
    this.pagedDrops = new Uint16Array(isa.PG_FLAGS_SIZE);
    this.pagedVolatile = new Uint8Array(isa.PG_FLAGS_SIZE);
    this.pagedVolatilePages = 0;
    // space * 2^20 + linear page, for every linear page a paged compile found
    // on a volatile frame: where DosSession.pagedRun lets paging-exec.js keep
    // going. Only a hint for where to hand back; it is never a translation.
    this.pagedVolatileLinear = new Set();
    this.codeBits.fill(0);
    this.armWatch();
    // paragraph -> the compiled programs that decoded a byte in it. This is the
    // reverse of codeBits: the bitmap answers "did anyone compile here", which
    // is what the guest's store path can afford to ask, and this answers "who",
    // which is what turns a self-modifying store into a few dropped regions
    // instead of an empty cache.
    this.byPara = new Map();
    // Arena addresses of entries whose FIRST instruction the decoder refused.
    // Running one of those moves the guest nowhere -- the compiled block is
    // `end, ip` -- so a run that keeps arriving at one is not executing the
    // program at all. See DosSession.checkProgress.
    //
    // Keyed by arena address rather than by cs:ip because step() asks on every
    // handback and already has the address in hand: a number in a Set costs a
    // hash, and building the pair into a string would put back the allocation
    // checkProgress was just relieved of. The arena is bump-allocated, so an
    // address is unique while it is live, and every path that recycles or drops
    // one empties this with it.
    this.refusedEntries = new Set();
    // `cache key:ip` of every µop program head (uop-live.js). The compiler
    // leaves these as handbacks so the host gets to run the program there.
    this.uopHeads = new Set();
    // compile-census.js, set by dos-app-run.js --compile-census; null otherwise.
    this.census = null;
  }

  // Everything compiled is now suspect, because the guest wrote into code that
  // had been compiled somewhere. The fallback, for a dirtied range too wide to
  // be worth walking.
  flush() {
    // Dead, not just unreachable: dropProgs zeroes linked words only in live
    // programs, and a repair plan writes only through live ones.
    for (const list of this.regions.values()) for (const prog of list) prog.live = false;
    this.regions.clear();
    this.blockIndex.clear();
    this.byPara.clear();
    this.plans.clear();
    this.stubProgs.clear();
    this.refusedEntries.clear();
    this.vm.set('rtop', 0);
    this.jtab.fill(0);
    this.codeBits.fill(0);
    this.armWatch();
  }

  // A store into paged code over physical [lo, hi] was not a repair and
  // dropped what covered it (DosSession.codeStored). Past PAGED_VOLATILE_DROPS
  // a page turns volatile, and the programs still holding it go too, so the
  // next compile stops in front of it.
  pagedCodeDropped(lo, hi) {
    for (let p = lo >>> 12; p <= hi >>> 12 && p < this.pagedDrops.length; p++) {
      if (this.pagedVolatile[p] || ++this.pagedDrops[p] < PAGED_VOLATILE_DROPS) continue;
      this.pagedVolatile[p] = 1;
      this.pagedVolatilePages++;
      this.invalidateRange(p << 12, (p << 12) + 0xfff);
    }
  }

  // Re-mark the watched bytes. Every path that clears the bitmap has to call
  // this, or a watch goes quiet the first time the guest unpacks itself --
  // which is precisely the moment worth watching.
  armWatch() {
    if (this.watch.length || this.watch.size) codeGen.bump();
    for (const [lo, hi] of this.watch) {
      for (let l = lo; l <= hi; l++) this.codeBits[l >>> 3] |= 1 << (l & 7);
      this.watchPages(lo, hi + 1);
    }
  }

  // Bit 4 of PG_FLAGS over the pages of physical [lo, hi): a store there must
  // reach $wr8phys and its CODE_BITMAP test, so no TLB write entry may cover
  // it. Newly set bits flush the TLB, which may hold one. Never cleared but
  // with the arena: a stale bit costs a slow store, never a missed one.
  watchPages(lo, hi) {
    let fresh = false;
    const top = this.pgFlags.length;
    for (let p = lo >>> 12; p <= (hi - 1) >>> 12 && p < top; p++) {
      if (!(this.pgFlags[p] & 4)) { this.pgFlags[p] |= 4; fresh = true; }
    }
    if (fresh && this.vm.exports.tlb_flush) this.vm.exports.tlb_flush();
  }

  // The id of the paged address space this slice runs in (see this.spaces).
  // `key` names CR3 and the CR0 bits a decode depends on; `variant` is the
  // fetch class: 0 supervisor, 1 user (CPL 3), 3 V86. The id is the key's
  // group times 4 plus the variant, so the module can move between the
  // classes of one group by itself ($pg_respace: an INT n or IRET that
  // changes the CPL class or V86 keeps running in wasm).
  spaceId(key, variant) {
    let g = this.spaces.get(key);
    if (g === undefined) {
      if (this.spaces.size >= 0x3FFE) { this.flush(); this.spaces.clear(); }
      g = this.spaces.size + 1;
      this.spaces.set(key, g);
      this.spacesGen++;
    }
    return g * 4 + variant;
  }

  // The same answer, restricted to the linear bytes the slice actually wrote.
  //
  // The flush above used to be the only answer, on the argument that a program
  // unpacks itself once. That is true of a packed program and false of an
  // encrypted one: COMPCODE.EXE decrypts as it runs and took 1526 self-modify
  // breaks in its first 200k dispatches, so every hot loop in the program was
  // being thrown away and re-decoded 1526 times, and it drew nothing inside a
  // 300M-dispatch budget it should not have needed. Dropping only the regions
  // that covered the written paragraphs leaves the rest of the cache standing.
  //
  // Wide ranges still flush: past a few hundred paragraphs the walk costs more
  // than the recompile it saves, and a store that wide is a program moving its
  // whole image anyway.
  // A store landed on [lo, hi] and some cached program decoded those bytes.
  // Before that program is dropped: was anything but an operand written?
  //
  // Code that patches its own immediates is the common shape of self-modifying
  // code in this corpus, and it is not a program rewriting itself so much as a
  // program keeping a variable inside an instruction. CYCLE.EXE's mixer walks
  // a sample with `adc word [disp], 0` into the displacement of the `mov bl,
  // [bx+disp]` two instructions up, every timer interrupt; CYBOMAN2.EXE's
  // polygon filler stores the slope of each edge into the imm32 of the `add
  // esi, imm32` / `adc edi, imm32` pair in its scanline loop, once per span.
  // Dropping and re-tracing the program for each of those cost more than the
  // instruction it patched -- CYBOMAN2 spent 530ms of every guest second in
  // 42,000 compiles, CYCLE 17,700 per second through its whole run -- and the
  // volatile-paragraph fallback (noteSmc) only trades the re-trace for an
  // uncached compile per entry.
  //
  // So the instruction is decoded again from the bytes as they are now, and
  // if it is the same instruction with different operand values -- same
  // handler (or its flagless twin), same arity, every non-operand word equal,
  // and every written byte inside one of the operands the decoder claimed
  // (decode.js `operands`) -- the operand words are rewritten in the arena
  // and the program stands. Anything else, and the store falls through to
  // the drop it always got: a changed opcode, a changed ModRM, a written
  // branch displacement, a fused pair (its arity is the sum), a byte in an
  // instruction the decoder now refuses. Every program that covers the range
  // has to pass, or none is patched.
  //
  // The break itself still happens -- $wr8 cannot know what it hit -- so what
  // this saves is the compile, not the handback.
  repairOperands(lo, hi) {
    this.repairRange = `${lo.toString(16)}-${hi.toString(16)}`;
    // A slice's stores into code, as one range. Past this it is a program
    // moving its image, and invalidateRange's own width test takes it.
    if (hi - lo > 512) return this.decline('range too wide');
    // The same site writes the same range every time (CYCLE's mixer ISR:
    // 30879 breaks, one range), and the decode walk below costs more than
    // the compile it replaces -- 46us against 12.6us, decodeOne + repairProg
    // were 17% of a profile. So the first repair of a range leaves a plan:
    // which operand words it patched and what every OTHER decoded byte in
    // the range held. A later break on the same range whose non-operand
    // bytes still match is the same repair with new operand values, read
    // straight off memory. Any other case takes the full walk again.
    const key = lo * 4096 + (hi - lo);
    const plan = this.plans.get(key);
    if (plan) {
      const mem = this.vm.mem;
      let ok = true;
      for (const prog of plan.progs) if (!prog.live) { ok = false; break; }
      // ...and no program has been compiled over the range SINCE. A plan
      // patches exactly the programs that covered the range when it was made,
      // so a newer one -- a second entry traced through the same bytes, or the
      // recompile a tree-fold install does -- would keep the old operand while
      // the plan reported success. BRW's DOS extender is what this cost: its
      // real-mode thunk patches the vector byte of an `int NN` before each
      // call, the new copy went on issuing the previous `int 10h` where the
      // guest had written `int 21h`, the open of BRW.EXE never happened and
      // the demo died on a black screen. The plan's programs are all live and
      // all still cover the range, so an equal count means an equal set.
      if (ok) {
        const now = new Set();
        for (let p = lo >>> 4; p <= hi >>> 4; p++) {
          for (const prog of (this.byPara.get(p) || [])) if (prog.live) now.add(prog);
        }
        if (now.size !== plan.progs.length) ok = false;
      }
      const { at, byte } = plan;
      for (let i = 0; ok && i < at.length; i++) if (mem[at[i]] !== byte[i]) ok = false;
      if (ok) {
        const arena = new Int32Array(mem.buffer);
        const rd = (l) => mem[l];
        for (const [prog, q, a, kind] of plan.ops) {
          const v = readOperand(rd, a, kind);
          prog.words[q] = v;
          arena[(prog.arenaBase >> 2) + q] = v;
        }
        this.patched++;
        this.fastRepairs++;
        return true;
      }
      this.plans.delete(key);
    }
    const progs = new Set();
    for (let p = lo >>> 4; p <= hi >>> 4; p++) {
      for (const prog of (this.byPara.get(p) || [])) progs.add(prog);
    }
    if (!progs.size) return this.decline('no cached program covers the range');
    const patches = [];
    for (const prog of progs) if (!this.repairProg(prog, lo, hi, patches)) return false;
    const mem = this.vm.mem;
    const arena = new Int32Array(mem.buffer);
    for (const [prog, q, v] of patches) {
      prog.words[q] = v;
      arena[(prog.arenaBase >> 2) + q] = v;
    }
    this.patched++;
    this.rememberPlan(key, lo, hi, progs, patches);
    return true;
  }

  // The plan is only kept when the operand value the walk produced IS what
  // readOperand reads back at the operand's bytes, for every operand -- so
  // the fast path cannot differ from the walk on this site. Bytes the walk
  // decoded but did not patch are snapshotted; bytes in the range no program
  // decoded (the ISR's own counters, sitting between its instructions) are
  // not, because the walk never looked at them either.
  rememberPlan(key, lo, hi, progs, patches) {
    const mem = this.vm.mem;
    const rd = (l) => mem[l];
    const isOperand = new Uint8Array(hi - lo + 1);
    const ops = [];
    for (const [prog, q, v, at, kind] of patches) {
      if (readOperand(rd, at, kind) !== v) return;
      const size = OPERAND_SIZE[kind];
      for (let b = at; b < at + size; b++) if (b >= lo && b <= hi) isOperand[b - lo] = 1;
      ops.push([prog, q, at, kind]);
    }
    const at = [], byte = [];
    for (const prog of progs) {
      for (const [from, to] of prog.covered) {
        for (let b = Math.max(lo, from); b <= Math.min(hi, to - 1); b++) {
          if (!isOperand[b - lo]) { at.push(b); byte.push(mem[b]); }
        }
      }
    }
    if (this.plans.size >= 256) this.plans.clear();
    this.plans.set(key, { progs: [...progs], ops, at, byte });
  }

  repairProg(prog, lo, hi, patches) {
    // A LEAF CALLEE INLINED INTO A CALLER'S TREE cannot be repaired in place.
    // Its own arena words are still live -- other callers enter the block
    // directly -- so the walk below would patch them and report success, while
    // the caller's tree goes on holding the operands it inlined as constants.
    // Declining sends the store down the drop-and-recompile path, which rebuilds
    // both. See the leaf-call pre-pass in compile.js.
    if (prog.treeInlined) {
      for (const [l, h] of prog.treeInlined) {
        if (hi >= l && lo <= h) return this.decline('store reaches a callee inlined into a tree');
      }
    }
    const mem = this.vm.mem;
    const { codeBase, mask, d32, cs, words, pageMap } = prog;
    // A paged program (fix 30) decoded LINEAR addresses through the page map
    // it kept; the store range, the covered bytes and the operand sites are
    // physical. Unpaged, the two are one address.
    const phys = pageMap ? (l) => {
      const q = pageMap.get(l >>> 12);
      return q === undefined || q < 0 ? -1 : q | (l & 0xfff);
    } : (l) => l;
    const rd = pageMap ? (l) => { const p = phys(l >>> 0); return p < 0 ? 0xF1 : mem[p]; } : (l) => mem[l];
    const ip32 = prog.ip32 === undefined ? d32 : prog.ip32;
    const reached = new Uint8Array(hi - lo + 1);
    for (const [q, ip] of prog.wordIp) {
      const lin = phys((codeBase + ip) & mask);
      // A paged op on a page the walk did not map decoded no byte (its
      // compile refused there), so no store can have reached it.
      if (lin < 0) continue;
      // An instruction is at most 15 bytes, so nothing starting further below
      // the store than that can reach it.
      if (lin > hi || lin + 15 < lo) continue;
      const d = decodeOne(rd, cs, ip, codeBase, mask, d32, this.benign, ip32);
      if (!d) return this.decline('decoder refused the instruction');
      if (lin + d.length <= lo) continue;
      // Operands are read back from consecutive physical bytes.
      if (pageMap && phys(((codeBase + ip) & mask) + d.length - 1) !== lin + d.length - 1) {
        return this.decline('a paged instruction across two frames');
      }
      const w = d.words;
      // The decoded words are whole ops laid out by arity, and the first of
      // them must be the op the arena holds at q: itself, one of its twins
      // (flagless, traced, spin-collapsed), or the op it was FUSED into with
      // the branch that follows it -- the fused body reads the same operand
      // words at the same offsets, and only the branch's opcode word is gone.
      // A refused byte or a cut the decode no longer makes fails here.
      const h = words[q];
      if (h === undefined) return this.decline('word past the program');
      let i = 0;
      while (i < w.length) i += 1 + ARITY[w[i]];
      if (i !== w.length) return this.decline('decoded words are not whole ops');
      let span = d.length;
      if (!twinOf(h, w[0])) {
        const d2 = w.length === 1 + ARITY[w[0]]
          && decodeOne(rd, cs, d.nextIp, codeBase, mask, d32, this.benign, ip32);
        const f = d2 ? FUSE.get(w[0] * 65536 + d2.words[0]) : undefined;
        if (f === undefined || !twinOf(h, f)) return this.decline('handler differs');
        // Only the first half's operand words are checked and patched; the
        // branch's are arena addresses. So the store must not reach the
        // branch: its bytes have no op of their own in wordIp any more.
        if (hi >= lin + d.length) return this.decline('store reaches the fused branch');
      } else if (ARITY[h] !== ARITY[w[0]]) return this.decline('arity differs');
      const ops = d.operands;
      for (let k = 1; k < w.length; k++) {
        if (ops.some((o) => o.word === k)) continue;
        if (words[q + k] !== w[k]) return this.decline('a non-operand word differs');
      }
      // The range is the union of every store the slice made into code, so
      // it can hold bytes nothing wrote -- the opcode between two patched
      // immediates (CYBOMAN2 stores both slopes in one slice). Which bytes
      // changed is not knowable here and does not matter: the op decoded
      // from the bytes as they are now IS the arena's op with these operand
      // values, so writing them makes the arena what a fresh compile would
      // be, whatever the store touched.
      for (let b = Math.max(lo, lin); b <= Math.min(hi, lin + span - 1); b++) reached[b - lo] = 1;
      // o.at is the operand's offset within the instruction.
      for (const o of ops) patches.push([prog, q + o.word, w[o.word], (lin + o.at) & mask, o.kind]);
    }
    // ...as long as every byte in the range this program decoded went
    // through that comparison. One none reached -- a trailing refused byte,
    // the second half of a fused pair, a wrap this walk does not model -- was
    // baked into something this walk cannot see, so it is not a repair.
    for (const [from, to] of prog.covered) {
      for (let b = Math.max(lo, from); b <= Math.min(hi, to - 1); b++) {
        if (!reached[b - lo]) return this.decline('a decoded byte no op reaches was written');
      }
    }
    return true;
  }

  // Keyed by reason AND the written range, capped: a storm is one range, and
  // the range is what names the instruction to look at.
  decline(why) {
    const key = this.repairWhy.size < 64 || this.repairWhy.has(`${why} at ${this.repairRange}`)
      ? `${why} at ${this.repairRange}` : why;
    this.repairWhy.set(key, (this.repairWhy.get(key) || 0) + 1);
    return false;
  }

  invalidateRange(lo, hi) {
    const from = lo >>> 4, to = hi >>> 4;
    if (this.smcFlush || to - from > 512) { this.flush(); return; }
    const doomed = new Set();
    for (let p = from; p <= to; p++) {
      for (const prog of (this.byPara.get(p) || [])) doomed.add(prog);
    }
    if (!doomed.size) return;
    // A refusal is a verdict on the BYTES, and these are the bytes that just
    // changed -- a decryptor writing the real opcode over the one we refused is
    // exactly the case. Forget every refusal rather than work out which ones
    // this store reached; the next compile puts back the ones still true.
    this.refusedEntries.clear();
    // The shadow return stack holds ARENA addresses, and $rpop validates them
    // against the guest ip and cs only -- it has no way to know the region they
    // point into has just been dropped. The arena is never overwritten in
    // place, so those bytes are still executable and still hold the pre-patch
    // compilation: a `ret` resumes there and re-runs code the guest has since
    // rewritten. ASSAULT.EXE is what this costs. Turbo Pascal's floating-point
    // emulator patches each `int 3Bh` call site into `fwait`+ESC as it is first
    // executed, and one `ret` came back through a stale frame into the copy
    // that still had the INT in it. The handler is idempotent-hostile: reaching
    // it a second time it reads the ALREADY-patched bytes, concludes there is
    // nothing to do, and IRETs to the unrewound return address -- two bytes
    // into `fild word [0xe8]`. The demo then ran 0.9M dispatches of nothing at
    // 10ab:ab09 and drew a black screen, which reads exactly like a decoder
    // gap and is not one. flush() has always cleared this; the narrow path
    // that replaced it for most stores did not.
    this.vm.set('rtop', 0);
    this.dropProgs(doomed);
  }

  // Take a set of compiled programs out of every structure that can reach
  // them. Idempotent: a program already gone is skipped at each step, which
  // is what lets demote() name programs that an earlier store may have
  // dropped since they were recorded.
  dropProgs(doomed) {
    for (const prog of doomed) {
      if (this.census && prog.live) this.census.drop(prog);
      prog.live = false;
      // Programs that linked edges into this one (compile.js `extern`) get
      // those words back to 0: the edge looks the target up in the jump
      // table or hands back, as an edge to code nobody holds always has.
      // A dropped linker needs nothing -- nothing reaches its words.
      if (prog.inbound) {
        const arena = new Int32Array(this.vm.mem.buffer);
        const ib = prog.inbound;
        for (let i = 0; i < ib.length; i += 2) if (ib[i].live) { arena[ib[i + 1] >> 2] = 0; this.unlinks++; }
        prog.inbound = null;
      }
      const list = this.regions.get(prog.key);
      if (list) {
        const at = list.indexOf(prog);
        if (at >= 0) list.splice(at, 1);
      }
      const idx = this.blockIndex.get(prog.key);
      if (idx) for (const [bip] of prog.blocks) if (idx.get(bip) === prog) idx.delete(bip);
      // The indirect-jump cache is direct-mapped and holds arena addresses, so
      // any slot still naming one of this program's blocks has to go -- the key
      // check in $jlook cannot tell a stale address from a live one.
      for (const [bip] of prog.blocks) {
        const slot = isa.jhash(prog.cs, bip) * 4;
        if (this.jtab[slot] === bip && this.jtab[slot + 1] === prog.jcs) {
          this.jtab[slot] = 0;
          this.jtab[slot + 1] = 0;
          this.jtab[slot + 2] = 0;
        }
      }
      for (const p of prog.paras) {
        const list2 = this.byPara.get(p);
        if (!list2) continue;
        const at2 = list2.indexOf(prog);
        if (at2 >= 0) list2.splice(at2, 1);
        // Nobody has compiled code here any more, so the guest may write to it
        // freely. Leaving the bits set would cost a spurious break on every
        // future store into what is now ordinary data.
        //
        // Clearing is per paragraph even though setting is per byte, and that
        // is the conservative direction: while any region still covers the
        // paragraph, this leaves the departing region's bytes marked, which
        // costs a recompile at worst. Clearing only the departing region's own
        // bytes would be wrong -- two regions can decode the same instruction.
        if (!list2.length) {
          this.byPara.delete(p);
          this.codeBits.fill(0, (p << 4) >> 3, ((p + 1) << 4) >> 3);
          this.armWatch();
        }
      }
    }
  }

  // One instruction, compiled nowhere the cache can find it again.
  //
  // The arena's last 4096 bytes are reserved headroom that nothing else ever
  // writes, which makes them the natural scratch: a single-step block is thrown
  // away the moment it has run, so caching it would only pollute the region
  // list with one-instruction traces that a later full-speed entry could find.
  stepOne(cs, ip, codeBase, mask, d32 = false, ip32 = d32) {
    const prog = compileProgram((lin) => this.vm.mem[lin], cs, ip, {
      arenaBase: this.arenaEnd,
      maxWords: 1000,
      codeBase, mask, d32, ip32, oneInsn: true,
    });
    new Int32Array(this.vm.mem.buffer, prog.arenaBase, prog.words.length).set(prog.words);
    this.compiles++;
    return prog.entryAddr;
  }

  // Drop one block: the guest patched the instruction it was about to run.
  //
  // Returns whether there was anything there to drop. The caller uses that to
  // tell a real self-patch from a store that merely went through CS: see
  // benignPatch in DosSession.
  invalidate(cs, ip, codeBase = (cs << 4)) {
    let hit = false;
    for (const r of (this.regions.get(codeBase) || [])) hit = r.blocks.delete(ip >>> 0) || hit;
    const idx = this.blockIndex.get(codeBase);
    if (idx) idx.delete(ip >>> 0);
    this.jtab[isa.jhash(cs, ip >>> 0) * 4 + 2] = 0;
    return hit;
  }

  // Volatile code: switching the JIT off where the guest keeps rewriting it.
  //
  // A self-modify break drops every region compiled over the written
  // paragraphs and the next entry re-traces them. That is the right answer
  // for a program that unpacks itself once, and the wrong one for a mixer
  // that patches its own immediates on every sample: CYCLE.EXE's GoldPlay
  // player keeps each channel's sample position IN the displacement of the
  // `mov bl, es:[imm]` that reads it and advances it with `adc [imm], step`
  // -- four stores into its own code per timer interrupt, 11,000 interrupts
  // a guest second. Measured at 60M dispatches: 66,023 breaks from that one
  // block, 68,641 traces, 28MB of arena through 37 recycles, 442,438
  // handbacks at 136 dispatches apiece, and 24% of the wall clock in wasm --
  // against 159 traces and 76% with the sound off. The page could not keep
  // that up at 10 MIPS.
  //
  // So a paragraph that takes VOLATILE_AFTER breaks is promoted: cached
  // compiles stop at its edges (compile.js `cut`), and a block inside it is
  // compiled into the arena's scratch headroom on every host entry and never
  // cached, so the store that rewrites it has nothing to invalidate. Its code
  // bits are still set, and that is deliberate: a store into it still ends
  // the block with $smc=2, which is what keeps a loop that patches its OWN
  // next iteration correct -- the host re-enters at the loop head and the
  // fresh compile reads the new bytes. Only the cache walk and the re-trace
  // of everything around it are gone.
  //
  // Promotion is by paragraph, the granularity the invalidation already uses,
  // and it is learned about the program rather than cached from it: a flush
  // or an arena recycle does not clear it. What does clear it is the ratio
  // test in volatileEntry -- a paragraph entered far more often than it is
  // written is paying a compile per entry for nothing, so it goes back to
  // being cached, and VOLATILE_AFTER more breaks promote it again.
  isVolatile(lin) {
    return this.volList.length > 0 && this.volPara[lin >>> 4] === 1;
  }

  // A self-modify break landed on [lo, hi]. Count it against every paragraph
  // written and promote the ones that have had enough. Returns whether any
  // code is volatile at all -- the caller clears the shadow return stack
  // then, because it may hold the arena address of a scratch block that this
  // store just made stale (a `ret` into it would run the old immediates).
  // An uncached compile follows straight-line code out of the volatile run,
  // so the store need not have landed in volatile bytes for that to be so.
  noteSmc(lo, hi) {
    const from = lo >>> 4, to = hi >>> 4;
    if (to - from <= 512) {   // wider is a program moving its image; see invalidateRange
      for (let p = from; p <= to; p++) {
        if (this.volPara[p] === 1) continue;
        if (!this.volatileCode || this.volHits[p] === 255) continue;
        if (++this.volHits[p] >= VOLATILE_AFTER) this.promote(p);
      }
    }
    return this.volList.length > 0;
  }

  promote(p) {
    this.volReset();
    this.volPara[p] = 1;
    this.volList.push(p);
    this.volList.sort((a, b) => a - b);
    this.promotions++;
    // Cached blocks that start in this paragraph stay cached -- entryFor asks
    // about volatility before the cache, so the host never resumes at them
    // again -- but their heads are still in the jump table, and $jlook does not
    // ask. A table hit would resume in code decoded from bytes the guest is now
    // rewriting, with the stores that did it invisible once a pure uncached
    // compile has taken the code bits down. So the heads leave the table here.
    // Latent while only indirect jumps, INT and IRET consulted the table; a
    // direct edge's cold arm now does too (emit.js GO).
    for (const prog of (this.byPara.get(p) || [])) {
      for (const [bip] of prog.blocks) {
        if ((((prog.codeBase + bip) & prog.mask) >>> 4) !== p) continue;
        const slot = isa.jhash(prog.cs, bip) * 4;
        if (this.jtab[slot] === bip && this.jtab[slot + 1] === prog.jcs) {
          this.jtab[slot] = 0;
          this.jtab[slot + 1] = 0;
          this.jtab[slot + 2] = 0;
        }
      }
    }
  }

  // Volatile paragraphs come in runs, and a run is one piece of code: the
  // bytes that decide a demotion are hashed per run, keyed on its first
  // paragraph, or a prologue paragraph dragged in ahead of the patched bytes
  // would be entered every time and written never, and would demote on its
  // own every few dozen interrupts.
  runHead(p) {
    while (p > 0 && this.volPara[p - 1] === 1) p--;
    return p;
  }

  demote(head) {
    const doomed = new Set();
    for (let p = head; this.volPara[p] === 1; p++) {
      this.volPara[p] = 0;
      this.volHits[p] = 0;
      this.volList.splice(this.volList.indexOf(p), 1);
      // Cached programs holding an `end` stub at an ip in this paragraph --
      // the cut a straight line took at the edge. Now that entryFor will
      // look those ips up in the cache again, such a stub would hand back
      // to itself forever, so the programs compiled against the old
      // boundary go. Just those: the first version flushed the whole cache
      // here, and 919 demotions cost CYCLE 18MB of re-tracing.
      for (const prog of (this.stubProgs.get(p) || [])) doomed.add(prog);
      this.stubProgs.delete(p);
    }
    this.volState.delete(head);
    this.volReset();
    this.demotions++;
    if (doomed.size) { this.vm.set('rtop', 0); this.dropProgs(doomed); }
  }

  // The guest ips, in this segment, of the 16-byte windows on both sides of
  // every volatile run: the block heads compile.js marks so the wasm decoder
  // stops at the boundary. Empty when nothing is volatile, which is every
  // ordinary run, so this costs those runs one length test.
  volatileHeadsFor(codeBase, mask) {
    if (!this.volList.length) return null;
    const ips = [];
    const list = this.volList;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const runStart = i === 0 || list[i - 1] !== p - 1;
      const runEnd = i === list.length - 1 || list[i + 1] !== p + 1;
      if (runStart) for (let l = p << 4; l < (p << 4) + 16; l++) ips.push(((l & mask) - codeBase) >>> 0);
      if (runEnd) for (let l = (p + 1) << 4; l < ((p + 1) << 4) + 16; l++) ips.push(((l & mask) - codeBase) >>> 0);
    }
    return ips;
  }

  // RESIDENT VOLATILE COMPILES.
  //
  // Every entry into a volatile paragraph used to be a handback: its heads are
  // never in the jump table, so the edge exited, and the host compiled the
  // block into scratch or reused a remembered compile of the same bytes.
  // Duke Nukem 3D's span routine is entered that way 150,000 times a guest
  // second, and 96% of those entries found a compile they had already made.
  //
  // So a compile now stays in VOL_HEAP with the bytes it decoded and what an
  // entry has to do besides running it (operand patches, code bits), and the
  // jump table's miss path in wasm ($vguard) picks the one whose bytes still
  // match. The host is entered only for a variant nothing resident was made
  // from. What can make a resident compile wrong other than its bytes -- the
  // volatile map, the benign set, which paragraphs cached programs hold -- is
  // all host state, and every change to it empties the table (volReset).
  //
  // Nothing outside the heap points into it: compiles here are not published
  // in the jump table, their exits are not linked to cached blocks (an exit
  // resolves through the table, so a dropped block is never reached), and the
  // shadow return stack is emptied at every entry and every reset.
  volResAllowed() {
    return this.volResident && this.volatileCode && !this.noCache && !this.regSpec
      && !this.treeFold && !this.regionAt && !this.traceDeadFlags
      && !(this.watch.length || this.watch.size);
  }

  volReset() {
    this.volResHeap = isa.VOL_HEAP;
    this.volResClear.clear();
    this.volResPure.clear();
    this.vm.mem.fill(0, isa.VOL_TAB, isa.VOL_TAB + isa.VOL_SITES * isa.VOL_SITE_SIZE);
    this.vm.set('rtop', 0);
    this.volResResets++;
  }

  // Guard hits counted in wasm: [hits, misses at a known site, no site].
  volResCounts() {
    const v = new Uint32Array(this.vm.mem.buffer, isa.VOL_CTL, 3);
    return [v[0], v[1], v[2]];
  }

  volatileResident(cs, ip, codeBase, mask, d32, ip32, st, base) {
    const vm = this.vm;
    // A µop program's head stays a handback: a compile AT it, found by
    // $vguard on a jump-table miss, would run L1 there in wasm and the host
    // would never see the guest stand at the head (uop-live.js at()).
    if (this.uopHeads.size && this.uopHeads.has(`${keyFor(codeBase, d32, ip32)}:${ip}`)) return 0;
    this.volatileCompiles++;
    const hit = vm.exports.vguard(ip | 0);
    if (hit) {
      this.volatileReuses++; this.volResHostHits++;
      if (this.volResPure.has(hit >>> 0)) this.volatilePure++;
      return hit >>> 0;
    }
    let prog = null, desc = null;
    for (let attempt = 0; attempt < 2 && desc === null; attempt++) {
      if (attempt || isa.VOL_HEAP + isa.VOL_HEAP_SIZE - this.volResHeap < VOL_ROOM) this.volReset();
      prog = compileProgram((lin) => vm.mem[lin], cs, ip, {
        arenaBase: this.volResHeap,
        maxWords: 1000,
        codeBase, mask, d32, ip32, benign: this.benign, wasmDecoder: this.wasmDecoder,
        fuse: this.fuse, deadFlags: this.deadFlags, crossFlags: this.crossFlags,
        traceBlocks: this.traceBlocks, spinLoops: this.spinLoops,
        regSpec: this.regSpec,
        volatile: (gip) => this.volPara[((codeBase + gip) & mask) >>> 4] === 1,
        volatileOnly: true,
        handbackAt: this.uopHeads,
      });
      let n = 0;
      for (const [from, to] of prog.covered) n += to - from;
      if (n > 4096) { this.volatileCompiles--; return 0; }   // the scratch path takes it
      desc = this.volDescribe(prog, cs, codeBase, mask, d32, ip32);
      const at = (prog.arenaBase + prog.words.length * 4 + 7) & ~7;
      if (at + desc.size > isa.VOL_HEAP + isa.VOL_HEAP_SIZE) desc = null;
      else desc.at = at;
    }
    if (desc === null) { this.volatileCompiles--; return 0; }
    new Int32Array(vm.mem.buffer, prog.arenaBase, prog.words.length).set(prog.words);
    this.volWriteDesc(prog, desc);
    this.volResHeap = desc.at + desc.size;
    // The site: taken over if it held another entry (the table is
    // direct-mapped), then a free slot or the next one round the ring.
    const s = (isa.VOL_TAB + isa.vhash(cs, ip >>> 0) * isa.VOL_SITE_SIZE) >> 2;
    const t = new Int32Array(vm.mem.buffer);
    const fl = (d32 ? 1 : 0) | (ip32 ? 2 : 0) | 0x80000000;
    if (t[s] !== (ip | 0) || t[s + 1] !== (cs & 0xFFFF) || t[s + 2] !== (codeBase | 0)
      || t[s + 3] !== (mask | 0) || t[s + 4] !== (fl | 0)) {
      t.fill(0, s, s + isa.VOL_SITE_SIZE / 4);
      t[s] = ip | 0; t[s + 1] = cs & 0xFFFF; t[s + 2] = codeBase | 0; t[s + 3] = mask | 0; t[s + 4] = fl | 0;
    }
    let slot = t[s + 5];
    if (slot < isa.VOL_SLOTS) t[s + 5] = slot + 1;
    else { slot = t[s + 6]; t[s + 6] = (slot + 1) % isa.VOL_SLOTS; }
    t[s + 8 + slot] = desc.at;
    for (const p of desc.clearParas) this.volResClear.add(p);
    if (desc.sets) codeGen.bump();
    // What this compile read is what the next entry's hash covers.
    for (const [from, to] of prog.covered) {
      const hi = Math.min(to, base + st.decoded.length);
      for (let b = Math.max(from, base); b < hi; b++) st.decoded[b - base] = 1;
    }
    this.compiles++;
    this.volResInstalls++;
    this.volResPatches += desc.patches.length;
    this.volResClaimed += desc.claimed;
    if (!(prog.calls || prog.cyclic)) { this.volatilePure++; this.volResPure.add(prog.entryAddr >>> 0); }
    // The guard applies the entry's effects (patches, code bits, rtop) and must
    // now find what was just installed; anything else is a bug in one of them.
    const a = vm.exports.vguard(ip | 0) >>> 0;
    if (a !== prog.entryAddr >>> 0) {
      throw new Error(`volatile resident: guard returned ${a.toString(16)} for the compile just installed at `
        + `${prog.entryAddr.toString(16)} (${cs.toString(16)}:${ip.toString(16)})`);
    }
    return a;
  }

  // What an entry into a resident compile checks and does, from the compile
  // and the cache state now: compare ranges (every covered byte, less the
  // operand bytes volatileClaims hands to patches), operand patches, and the
  // code-bit ops volatileEntry used to apply on the host, in its order.
  volDescribe(prog, cs, codeBase, mask, d32, ip32) {
    const claims = this.volOperands ? this.volatileClaims(prog, cs, codeBase, mask, d32, ip32) : null;
    const ranges = prog.covered.map(([from, to]) => [from, to - from]);
    const bits = [];
    const clearParas = new Set();
    let sets = false;
    if (prog.calls || prog.cyclic) {
      for (const [from, to] of prog.covered) bits.push([from, to, 1]);
      sets = true;
    } else {
      // volatileEntry's pure path, as ops; see the comment there.
      let stored = false;
      prog.covered.forEach(([from, to], i) => {
        const s = PURE_CLEAR_ALL ? -1 : (prog.coveredStore ? prog.coveredStore[i] : -2);
        let clearTo;
        if (stored) clearTo = from;
        else if (s === -1) clearTo = to;
        else if (s === -2) { clearTo = from; stored = true; }
        else { clearTo = Math.min(to, Math.max(from, s)); stored = true; }
        for (let p = from >>> 4; p <= (to - 1) >>> 4; p++) {
          if (this.volPara[p] !== 1 || this.byPara.has(p)) continue;
          const lo = Math.max(from, p << 4), hi = Math.min(clearTo, (p + 1) << 4);
          if (lo < hi) { bits.push([lo, hi, 0]); clearParas.add(p); }
        }
        if (clearTo < to) { bits.push([clearTo, to, 1]); sets = true; }
      });
    }
    const patches = claims ? claims.patches : [];
    let size = 16 + 12 * (ranges.length + patches.length + bits.length);
    for (const [, len] of ranges) size += 2 * ((len + 7) & ~7);
    return { ranges, patches, bits, sets, clearParas, size, excluded: claims ? claims.excluded : null,
      claimed: claims ? claims.excluded.size : 0, at: 0 };
  }

  volWriteDesc(prog, desc) {
    const mem = this.vm.mem;
    const t = new Int32Array(mem.buffer);
    let w = desc.at >> 2;
    t[w++] = prog.entryAddr; t[w++] = desc.ranges.length; t[w++] = desc.patches.length; t[w++] = desc.bits.length;
    let snap = desc.at + 16 + 12 * (desc.ranges.length + desc.patches.length + desc.bits.length);
    const snaps = [];
    for (const [lin, len] of desc.ranges) {
      t[w++] = lin; t[w++] = len; t[w++] = snap;
      snaps.push([lin, len, snap]);
      snap += 2 * ((len + 7) & ~7);
    }
    for (const [lin, kind, word] of desc.patches) { t[w++] = lin; t[w++] = kind; t[w++] = word; }
    for (const [from, to, set] of desc.bits) { t[w++] = from; t[w++] = to; t[w++] = set; }
    for (const [lin, len, at] of snaps) {
      const pad = (len + 7) & ~7;
      mem.copyWithin(at, lin, lin + len);
      mem.fill(0, at + len, at + pad);
      for (let i = 0; i < pad; i++) {
        mem[at + pad + i] = i < len && !(desc.excluded && desc.excluded.has(lin + i)) ? 0xFF : 0;
      }
    }
  }

  // PATCHED IMMEDIATES AS LOADS. Which covered bytes are only an operand --
  // an immediate or a displacement, whatever decode notes as one (a shift
  // count is not: noting it moved Duke 3D's frames, so it stays compared) --
  // of an instruction whose compiled words are what the decoder makes of the bytes now with that
  // operand's word equal to readOperand of them. Such a byte can change
  // without changing anything but that word, so it leaves the compare and the
  // word is reloaded from it at every entry: the same claim repairOperands
  // makes for a store into a cached program (same twin, arity and
  // non-operand-word tests), made once at install.
  //
  // A byte is left out only if every instruction that decoded it claims it
  // as an operand, and an operand is patched only if all of its bytes are
  // left out -- otherwise its bytes stay in the compare and the compiled
  // value is the right one by construction. An instruction the decoder
  // refuses, a fused pair, a branch (its arena words are links) or anything
  // a wrap could split is compared byte for byte.
  volatileClaims(prog, cs, codeBase, mask, d32, ip32) {
    const mem = this.vm.mem;
    const rd = (l) => mem[l];
    const words = prog.words;
    const byteAt = (ip, i) => (ip32 ? codeBase + ip + i : codeBase + ((ip + i) & 0xFFFF)) & mask;
    const claim = new Set(), hard = new Set();
    const cands = [];
    for (const [q, ip] of prog.wordIp) {
      const d = decodeOne(rd, cs, ip, codeBase, mask, d32, this.benign, ip32);
      if (!d) { for (let i = 0; i < 15; i++) hard.add(byteAt(ip, i)); continue; }
      const w = d.words, h = words[q];
      let ok = h !== undefined && twinOf(h, w[0]) && ARITY[h] === ARITY[w[0]];
      let i = 0;
      while (i < w.length) i += 1 + ARITY[w[i]];
      if (i !== w.length) ok = false;
      const opWords = new Set(d.operands.map((o) => o.word));
      for (let k = 1; ok && k < w.length; k++) if (!opWords.has(k) && words[q + k] !== w[k]) ok = false;
      const own = new Set();
      if (ok) {
        for (const o of d.operands) {
          const size = OPERAND_SIZE[o.kind];
          const at = byteAt(ip, o.at);
          if (byteAt(ip, o.at + size - 1) !== at + size - 1) continue;
          if (words[q + o.word] !== readOperand(rd, at, o.kind)) continue;
          const lins = [];
          for (let b = 0; b < size; b++) { lins.push(at + b); own.add(at + b); }
          cands.push({ lins, at, kind: VOL_KIND[o.kind], word: prog.arenaBase + 4 * (q + o.word), dead: false });
        }
      }
      for (let b = 0; b < d.length; b++) {
        const l = byteAt(ip, b);
        if (own.has(l)) claim.add(l); else hard.add(l);
      }
    }
    const out = (l) => claim.has(l) && !hard.has(l);
    for (let changed = true; changed;) {
      changed = false;
      for (const c of cands) {
        if (c.dead || c.lins.every(out)) continue;
        c.dead = true;
        for (const l of c.lins) if (!hard.has(l)) { hard.add(l); changed = true; }
      }
    }
    const excluded = new Set();
    for (const [from, to] of prog.covered) for (let l = from; l < to; l++) if (out(l)) excluded.add(l);
    const patches = cands.filter((c) => !c.dead).map((c) => [c.at, c.kind, c.word]);
    return { excluded, patches };
  }

  // Compile the volatile block at cs:ip into the scratch headroom, uncached.
  volatileEntry(cs, ip, codeBase, mask, d32, ip32 = d32) {
    const vm = this.vm;
    const head = this.runHead(((codeBase + ip) & mask) >>> 4);
    // Has the code changed since it was last compiled? The stores themselves
    // are invisible here by design (no code bits), so the bytes are hashed
    // instead -- a run is a few paragraphs, and the decode that follows reads
    // every one of them anyway. A run entered VOLATILE_STALE times in a row
    // with nothing changed is being compiled for nothing: the JIT was switched
    // off here for a program that patched it a few times and moved on, so it
    // goes back to the cache. VOLATILE_AFTER more breaks bring it back.
    //
    // Only the bytes an earlier compile of this run DECODED go into the hash.
    // A paragraph that holds code also holds that code's variables more often
    // than not -- CYCLE.EXE's mixer keeps its sample counter and its output
    // word beside the interrupt handler, and writes both every interrupt --
    // and hashing those bytes made the run look rewritten at every entry, so
    // it was compiled 17,700 times a second for the rest of the run and never
    // once demoted. A byte no compile has read yet cannot have been baked into
    // anything, so its changing is not a reason to keep compiling.
    let st = this.volState.get(head);
    const base = head << 4;
    let hash = 0x811c9dc5;
    for (let p = head, l = base; this.volPara[p] === 1; p++, l += 16) {
      for (let i = 0; i < 16; i++) {
        if (st && l + i - base < st.decoded.length && !st.decoded[l + i - base]) continue;
        hash = Math.imul(hash ^ vm.mem[l + i], 0x01000193);
      }
    }
    if (st && st.hash === hash) {
      if (++st.stale > VOLATILE_STALE) {
        this.demote(head);
        return this.entryFor(cs, ip, codeBase, mask, d32, ip32);
      }
    } else if (st) { st.hash = hash; st.stale = 0; } else {
      let n = 0;
      for (let p = head; this.volPara[p] === 1; p++) n += 16;
      this.volState.set(head, st = { hash, stale: 0, decoded: new Uint8Array(n) });
    }
    const key = keyFor(codeBase, d32, ip32);
    if (this.volResOn) {
      const a = this.volatileResident(cs, ip, codeBase, mask, d32, ip32, st, base);
      if (a) return a;
      this.volResFallbacks++;
    }
    // The same bytes compile to the same words. A run that alternates
    // between a few versions of itself -- Borland's intr(), which writes the
    // vector into a `push bp; int nn; pop bp; retf` stub in the data segment
    // and calls it, so Scorched Earth's menu polls INT 33h and INT 21h through
    // one rewritten paragraph 33,000 times a guest second -- used to pay a
    // full trace and compile at every entry, and ran at half real time on a
    // laptop. So a compile is remembered with a copy of exactly the bytes it
    // read, and reused when those bytes, the entry, and every input to the
    // compile that can change (the volatile map, the benign set) are the same.
    // The words are kept unlinked; linking below is redone per entry, so a
    // cached block dropped since cannot be reached through a stale link.
    //
    // The volatile map and the benign set only ever move forward (promotions,
    // demotions and benignGen are counters), so a compile remembered under an
    // older generation can never match again: the memo is emptied when one
    // moves, and is keyed on the entry's linear address, with the rest of the
    // key compared field by field. It used to be one string per entry, built
    // and hashed 400,000 times in a Scorched Earth run.
    if (this.volMemoGenP !== this.promotions || this.volMemoGenD !== this.demotions
      || this.volMemoGenB !== this.benignGen) {
      this.volMemo.clear(); this.volMemoSize = 0;
      this.volMemoGenP = this.promotions; this.volMemoGenD = this.demotions; this.volMemoGenB = this.benignGen;
    }
    const memoLin = ((codeBase + ip) & mask) >>> 0, memoIp = ip >>> 0;
    let bucket = this.volMemo.get(memoLin), memo = null;
    if (bucket) {
      for (const b of bucket) {
        if (b.key === key && b.cs === cs && b.mask === mask && b.ip === memoIp) { memo = b.list; break; }
      }
    }
    let prog = null, words = null;
    if (memo) {
      const mem = vm.mem;
      for (const m of memo) {
        let same = true;
        const cov = m.prog.covered, bytes = m.bytes;
        for (let r = 0, o = 0; same && r < cov.length; r++) {
          const from = cov[r][0], to = cov[r][1];
          for (let b = from; b < to; b++, o++) if (mem[b] !== bytes[o]) { same = false; break; }
        }
        if (same) { prog = m.prog; words = m.words; this.volatileReuses++; break; }
      }
    }
    if (prog === null) {
      prog = compileProgram((lin) => vm.mem[lin], cs, ip, {
        arenaBase: this.arenaEnd,
        maxWords: 1000,
        codeBase, mask, d32, ip32, benign: this.benign, wasmDecoder: this.wasmDecoder,
        fuse: this.fuse, deadFlags: this.deadFlags, crossFlags: this.crossFlags,
        traceBlocks: this.traceBlocks, spinLoops: this.spinLoops,
        regSpec: this.regSpec,
        volatile: (gip) => this.volPara[((codeBase + gip) & mask) >>> 4] === 1,
        volatileOnly: true,
      });
      let n = 0;
      for (const [from, to] of prog.covered) n += to - from;
      if (n <= 4096) {
        const bytes = new Uint8Array(n);
        let o = 0;
        for (const [from, to] of prog.covered) { bytes.set(vm.mem.subarray(from, to), o); o += to - from; }
        if (this.volMemoSize >= VOLATILE_MEMO) { this.volMemo.clear(); this.volMemoSize = 0; memo = null; }
        if (!memo) {
          memo = [];
          bucket = this.volMemo.get(memoLin);
          if (!bucket) this.volMemo.set(memoLin, bucket = []);
          bucket.push({ key, cs, mask, ip: memoIp, list: memo });
        }
        if (memo.length >= 8) memo.shift(); else this.volMemoSize++;
        memo.push({ prog, words: Int32Array.from(prog.words), bytes });
      }
    }
    // The words go into the arena as compiled (unlinked); the links below are
    // written into the arena copy, so neither a remembered compile nor this
    // one is ever edited.
    const arena = new Int32Array(vm.mem.buffer, prog.arenaBase, prog.words.length);
    arena.set(words || prog.words);
    // What this compile read is what the next entry's hash covers.
    for (const [from, to] of prog.covered) {
      const hi = Math.min(to, base + st.decoded.length);
      for (let b = Math.max(from, base); b < hi; b++) st.decoded[b - base] = 1;
    }
    // Every exit that lands on a block the cache already holds goes straight
    // there instead of handing back. Safe because this compile runs once,
    // now: a cached block can only be dropped from the host, and a store that
    // will drop one sets $smc, which every transfer checks before it is taken
    // (emit.js CONT). So the link is either followed before anything changed
    // or not followed at all.
    if (!this.noCache) {
      for (const f of prog.fixups) {
        if (arena[f.wordIndex] !== 0) continue;
        const a = this.lookup(key, f.ip >>> 0);
        if (a !== undefined) { arena[f.wordIndex] = a; this.volatileLinks++; }
      }
    }
    // Nothing goes into regions, byPara or the jump table: this arena is
    // overwritten by the next uncached compile, and an address into it that
    // outlived that would resume in whatever came after. The shadow return
    // stack is the last place such an address can hide, so it is emptied.
    //
    // The code bits go up only when an instruction here could run twice
    // before the host compiles this again -- a loop, or a `call` whose `ret`
    // comes back through the shadow stack. Then a store into these bytes
    // must still end the block. A straight line that never comes back has
    // nothing to protect: its stores land behind the program counter, the
    // next entry reads the new bytes, and the interrupt handler CYCLE runs
    // 11,000 times a second finishes without a single break.
    if (prog.calls || prog.cyclic) {
      codeGen.bump();
      for (const [from, to] of prog.covered) {
        for (let b = from; b < to; b++) this.codeBits[b >> 3] |= 1 << (b & 7);
      }
    } else {
      // ...and bits an earlier, non-pure compile of the same bytes left up
      // come down, or the store would still break. Only in volatile
      // paragraphs no cached program covers: a dragged-in prologue paragraph
      // may still be held by the cached block that was cut there, and that
      // block needs its bits for as long as it stands.
      //
      // ...but only BEHIND the program's first store. "Its stores land behind
      // the program counter" holds for the bytes that run before the first
      // store; everything from that store on can still run, later in this same
      // straight line, after a store has patched it. BRW.EXE's span routine
      // stores the immediates of the loop it runs next (8:c314 -> 8:c35d), and
      // with those bits down the interpreter ran the previous span's
      // immediates from 330,588,088 on. Kept up, the store raises $smc and the
      // block ends at its next transfer, before the patched code runs.
      // TOYVM_PURE_CLEAR_ALL=1 restores clearing everything (A/B control).
      const clearAll = PURE_CLEAR_ALL;
      let stored = false;
      prog.covered.forEach(([from, to], i) => {
        const s = clearAll ? -1 : (prog.coveredStore ? prog.coveredStore[i] : -2);
        let clearTo;
        if (stored) clearTo = from;
        else if (s === -1) clearTo = to;
        else if (s === -2) { clearTo = from; stored = true; }   // no information: keep all
        else { clearTo = Math.min(to, Math.max(from, s)); stored = true; }
        // Paragraph by paragraph: one volPara/byPara test per 16 bytes.
        for (let p = from >>> 4; p <= (to - 1) >>> 4; p++) {
          if (this.volPara[p] !== 1 || this.byPara.has(p)) continue;
          const lo = Math.max(from, p << 4), hi = Math.min(clearTo, (p + 1) << 4);
          for (let b = lo; b < hi; b++) this.codeBits[b >> 3] &= ~(1 << (b & 7));
        }
        if (clearTo < to) codeGen.bump();
        for (let b = clearTo; b < to; b++) this.codeBits[b >> 3] |= 1 << (b & 7);
      });
      this.armWatch();
      this.volatilePure++;
    }
    vm.set('rtop', 0);
    this.compiles++;
    this.volatileCompiles++;
    return prog.entryAddr;
  }

  // Regions are keyed by the code segment's LINEAR base, not by the selector.
  // In real mode those carry the same information -- base is selector<<4 -- but
  // in protected mode one selector value means whatever the descriptor says,
  // and PMODE/W reuses the numbers it was just using as real-mode segments. Key
  // on the selector there and a block compiled before the switch is handed back
  // for an address that is now somewhere else entirely.
  entryFor(cs, ip, codeBase = (cs << 4), mask = 0xFFFFF, d32 = false, ip32 = d32, paged = null) {
    const vm = this.vm;
    // The D bit belongs in the key, not just in the compile: one linear base
    // can be reached through both a 16-bit and a 32-bit descriptor -- a flat
    // extender's code segment and the real-mode segment 0 underneath it are
    // the same bytes at the same address and decode to different programs.
    // A paged program is keyed by its space as well: one linear address names
    // different bytes under two CR3s, and the space's jump-table entries are
    // only visible while $jspace names it.
    const key = paged ? `${keyFor(codeBase, d32, ip32)}p${paged.space}` : keyFor(codeBase, d32, ip32);
    const jcs = ((cs & 0xFFFF) | (paged ? paged.space << 16 : 0)) | 0;
    // Before the cache lookup, not after: a cached program can hold an `end`
    // stub at a volatile ip (the cut a straight line took at the boundary),
    // and finding that first would hand back to this same entry forever.
    if (!paged && this.volList.length && this.volPara[((codeBase + ip) & mask) >>> 4] === 1) {
      return this.volatileEntry(cs, ip, codeBase, mask, d32, ip32);
    }
    if (!this.noCache) {
      const a = this.lookup(key, ip >>> 0);
      if (a !== undefined) {
        // A handback that found its block in the cache is one the jump table
        // could have answered in wasm, had the block's slot not been taken by
        // a later one: the table is direct-mapped, and compile order decides
        // who keeps a shared slot. Scorched Earth's intr() returns to 110:371d
        // twice a menu poll, and that slot held 4699:0d0f, so every return was
        // a handback -- 29,000 in 20M dispatches. The block entryFor just
        // named is exactly what compile() publishes (the index's block, at a
        // non-volatile ip), so writing it back is the same publication made
        // again: whichever head keeps coming back through the host wins the
        // slot, and a hit resumes the very address this handback resumes.
        const slot = isa.jhash(cs, ip >>> 0) * 4;
        const jt = this.jtab;
        // TOYVM_UOP_HEADPUB=0: never a µop head's (see the publication in
        // the compile below).
        if ((jt[slot + 2] !== a || jt[slot] !== (ip | 0) || jt[slot + 1] !== jcs
          || jt[slot + 3] !== (codeBase | 0)) && !(UOP_HEAD_UNPUB && this.uopHeads.size && this.uopHeads.has(`${key}:${ip >>> 0}`))) {
          jt[slot] = ip >>> 0;
          jt[slot + 1] = jcs;
          jt[slot + 2] = a;
          jt[slot + 3] = codeBase | 0;
          this.jtabRefreshes++;
        }
        return a;
      }
    }
    // Recycling the arena invalidates every arena address the guest-visible
    // caches hold, so both are emptied here -- a stale entry would resume in
    // whatever got compiled over the block it named.
    //
    // The test is HEADROOM, not exhaustion, and the difference is a hang.
    // compileProgram truncates silently at maxWords: it emits `end, cur` and
    // stops. With a few hundred words left that cut lands on the entry block
    // itself, so the compiled program is "hand back at the address you were
    // asked to compile" -- and it gets cached under that address, so every
    // future entry there does the same thing. The guest makes no progress, no
    // decoder refuses anything, and the run reports `stuck at` an instruction
    // that is perfectly fine. CRYSTAL.COM reached 1020KB of a 1024KB arena
    // with 381 self-modify breaks and sat there for 1208 handbacks.
    //
    // A quarter of the arena is far more than any one program's reachable
    // subgraph has ever needed here, so recycling early costs a re-decode that
    // was coming anyway and buys the guarantee that a compile is worth caching.
    if (this.arenaEnd - this.arenaNext < isa.THREAD_SIZE >> 2) {
      // Every program here is about to have its arena words handed out to
      // different code, so each one is dead -- and saying so is not
      // bookkeeping, it is the only thing that stops a REMEMBERED OPERAND
      // PLAN from writing through it afterwards. A plan holds prog objects
      // and patches `arena[(prog.arenaBase >> 2) + q]` directly, guarding
      // only on `prog.live`; clearing the maps below makes a program
      // unreachable through every other path but leaves it reachable through
      // `this.plans`, still marked live, still naming an arena address that
      // now belongs to somebody else. COUNTDWN.EXE is what that costs. Its
      // blitter keeps two loop counters inside its own instruction stream
      // (`mov [0x1cd58],eax` into the imm32 of the `add edi,imm32` two
      // instructions below it), so the plan for that site fires tens of
      // thousands of times; after the fifth recycle one of those writes
      // landed in a live block of some other routine, and the run handed
      // back at 860:273 -- the patched immediate itself, executed as a guest
      // address -- and wandered the IVT until the stuck detector stopped it
      // 2M dispatches later. A wrong handler index in that word instead of a
      // wrong address is the same bug arriving as a wasm `unreachable`.
      for (const list of this.regions.values()) for (const prog of list) prog.live = false;
      this.plans.clear();
      this.regions.clear();
      this.blockIndex.clear();
      this.byPara.clear();
      this.stubProgs.clear();
      this.arenaNext = isa.THREAD_BASE;
      this.arenaResets++;
      if (this.census) this.census.reset();
      // Addresses about to be handed out again to different code.
      this.refusedEntries.clear();
      vm.set('rtop', 0);
      this.jtab.fill(0);
      // Every program that owned a code bit is gone with the arena, so the bits
      // have to go with them or a store into what is now plain data breaks the
      // slice forever with nothing left to invalidate.
      this.codeBits.fill(0);
      for (let p = 0; p < this.pgFlags.length; p++) this.pgFlags[p] &= ~4;
      this.armWatch();
    }
    const fetch = paged ? this.pagedFetch(codeBase, paged.user, paged.space) : null;
    const prog = compileProgram(fetch ? fetch.readByte : (lin) => vm.mem[lin], cs, ip, paged ? {
      // Paged: the plain decoder, every optional pass off (each one reasons
      // about flags or words across what are now restart marks), and nothing
      // that keys on linear addresses (regions, volatile code, µop heads).
      arenaBase: this.arenaNext,
      maxWords: (this.arenaEnd - this.arenaNext) >> 2,
      codeBase, mask: -1, d32, ip32,
      fuse: false, deadFlags: false, crossFlags: false, traceBlocks: false, spinLoops: false,
      paged: fetch.judge,
      extern: this.linkPrograms ? this.externFor(key, codeBase, mask) : null,
    } : {
      arenaBase: this.arenaNext,
      maxWords: (this.arenaEnd - this.arenaNext) >> 2,
      codeBase, mask, d32, ip32, benign: this.benign, wasmDecoder: this.wasmDecoder,
      fuse: this.fuse, deadFlags: this.deadFlags, crossFlags: this.crossFlags,
      traceBlocks: this.traceBlocks, spinLoops: this.spinLoops,
      regSpec: this.regSpec,
      // Only the CACHED compile folds. stepOne's is one instruction and cannot
      // hold a run of four; volatileEntry's is code the guest is actively
      // rewriting, so a handler generated from those bytes is a module build
      // thrown away before it runs twice.
      treeFold: this.treeFold,
      traceDeadFlags: this.traceDeadFlags,
      regionAt: this.regionAt,
      regionSucc: this.regionSucc,
      regionBytes: this.regionBytes,
      regionCodeBits: this.regionCodeBits,
      regionBase: vm.regionBase,
      handbackAt: this.uopHeads,
      volatile: this.volList.length
        ? (gip) => this.volPara[((codeBase + gip) & mask) >>> 4] === 1 : null,
      volatileHeads: this.volatileHeadsFor(codeBase, mask),
      extern: this.linkPrograms ? this.externFor(key, codeBase, mask) : null,
    });
    // Blocks whose straight line fell into volatile bytes are that code's
    // prologue: promote their paragraphs too, so the next entry there is one
    // uncached compile of the whole line instead of a cached stub, a handback
    // at the boundary and the compile. This program keeps its stub (its bits
    // and byPara entry still stand); entryFor checks volatility before the
    // cache, so the stub is only ever reached through an in-program edge.
    for (const c of prog.volatileCuts || []) {
      const p = ((codeBase + c.head) & mask) >>> 4;
      if (this.volPara[p] !== 1) this.promote(p);
      // ...and remember which program holds a stub into which volatile
      // paragraph, so a demotion can drop exactly those.
      const q = ((codeBase + c.at) & mask) >>> 4;
      let list = this.stubProgs.get(q);
      if (!list) this.stubProgs.set(q, list = []);
      list.push(prog);
    }
    // A decoder refusal AT THE ENTRY compiles to `end, ip`: running it retires
    // one dispatch and moves the guest nowhere. Remember the arena address so
    // checkProgress can tell that spin apart from a program in a real wait.
    if (prog.refusedAtEntry) this.refusedEntries.add(prog.entryAddr);
    this.deadFlagsDropped += prog.deadFlags || 0;
    this.tracedBlocks += prog.tracedBlocks || 0;
    this.spinBlocks += prog.spinBlocks || 0;
    this.specOps += prog.specOps || 0;
    this.treeFolds += prog.treeFolds || 0;
    new Int32Array(vm.mem.buffer, prog.arenaBase, prog.words.length).set(prog.words);
    this.arenaNext += prog.words.length * 4;
    this.compiles++;
    this.compiledWords += prog.words.length;
    for (const at of prog.unimplemented) {
      const key = `${cs.toString(16)}:${at.toString(16)}`;
      this.unimplemented.set(key, (this.unimplemented.get(key) || 0) + 1);
    }
    // Mark what was decoded, so a store into it is noticed. Two granularities
    // on purpose: the BITMAP is byte-exact, because that is the question $wr8
    // has to answer and rounding it up to a paragraph is what made B-STEEL.EXE
    // pay 302k recompiles for its code-segment variables (see isa.CODE_BITMAP).
    // byPara stays coarse, because it answers a different question -- "which
    // regions might this store have hit" -- and it is consulted only after the
    // bitmap has already said a real code byte was written. Over-reporting
    // there costs one extra region drop, not a storm.
    if (this.census) this.census.note(prog, key, ip, this.blockIndex.get(key));
    prog.key = key;
    prog.cs = cs;
    prog.jcs = jcs;
    if (paged) {
      // The bytes it decoded and the PDE/PTE dwords their fetch went through,
      // all physical: a store into any of them, through any alias, reaches
      // $wr8phys's CODE_BITMAP test and drops this program.
      prog.covered = fetch.covered();
      prog.space = paged.space;
      // Linear page -> physical page, as decoded: repairProg reads and
      // patches operands through it. It is what the walk found then, and
      // stays true while the program lives (its PDE/PTE dwords are covered).
      prog.pageMap = fetch.pages;
      this.pagedCompiles++;
      if (prog.refusedAtEntry) this.pagedRefusals++;
    }
    // A cached repair plan names the programs it repairs and replays without
    // looking for new ones. A program that has inlined a callee into a tree is
    // the one kind that MUST NOT be repaired that way, so throw the plans out
    // rather than let one replay over bytes this program now owns differently.
    if (prog.treeInlined) this.plans.clear();
    // What the decode was asked with, so repairOperands can decode one of
    // this program's instructions again the same way.
    prog.codeBase = codeBase;
    prog.live = true;            // cleared by dropProgs; a repair plan checks it
    prog.mask = paged ? -1 : mask;   // a paged compile decodes linear addresses unmasked
    prog.d32 = d32;
    prog.ip32 = ip32;
    // A Set, because covered ranges can overlap each other within one program.
    // A paragraph listed twice would be removed once and leave a byPara entry
    // pointing at a dropped program, and its code bit would never come down.
    prog.paras = new Set();
    codeGen.bump();
    for (const [from, to] of prog.covered) {
      this.watchPages(from, to);
      for (let b = from; b < to; b++) this.codeBits[b >> 3] |= 1 << (b & 7);
      for (let p = from >> 4; p <= (to - 1) >> 4; p++) {
        if (prog.paras.has(p)) continue;
        prog.paras.add(p);
        let list = this.byPara.get(p);
        if (!list) {
          this.byPara.set(p, list = []);
          // An installed volatile compile clears the code bits here on every
          // entry (the straight line's own bytes), which is only right while no
          // cached program needs them.
          if (this.volResClear.has(p)) this.volReset();
        }
        list.push(prog);
      }
    }
    // Edges this compile linked into blocks other live programs hold: the
    // target program learns the arena word, so dropping it zeroes the word.
    if (prog.links && prog.links.length) {
      const idx0 = this.blockIndex.get(key);
      for (const f of prog.links) {
        const t = idx0.get(f.ip);
        if (!t.inbound) t.inbound = [];
        t.inbound.push(prog, prog.arenaBase + f.wordIndex * 4);
        this.crossLinks++;
      }
    }
    if (!this.regions.has(key)) this.regions.set(key, []);
    this.regions.get(key).push(prog);
    let idx = this.blockIndex.get(key);
    if (!idx) this.blockIndex.set(key, idx = new Map());
    for (const [bip] of prog.blocks) {
      // First live program wins, as the list walk it replaces did.
      const have = idx.get(bip);
      if (have === undefined || !have.blocks.has(bip)) idx.set(bip, prog);
    }
    // Publish block heads into the indirect-jump cache. Direct-mapped, so a
    // later block simply evicts an earlier one -- the key check in $jlook
    // turns that into a handback rather than a wrong jump.
    //
    // Only the heads entryFor itself would resume at: the block the index
    // above names, at an ip that is not volatile. Two programs can both hold
    // a block at one ip, decoded from different entries and so fused, traced
    // and flag-trimmed differently, and they retire different dispatch counts
    // for the same guest instructions. Publishing the newest one let a table
    // hit bill the clock differently from the handback it replaces, which is
    // invisible while only indirect jumps consult the table and moved
    // ZOKDTPLN's retrace timing -- and its frame -- once every unresolved
    // direct edge did (emit.js GO): same memory at every shared date, the
    // guest a few instructions apart.
    for (const [bip, addr] of prog.blocks) {
      if (idx.get(bip) !== prog) continue;
      if (!paged && this.volList.length && this.volPara[((codeBase + bip) & mask) >>> 4] === 1) continue;
      // TOYVM_UOP_HEADPUB=0: a µop head stays a handback for every edge but
      // the compile's own. A compile the host made AT the head (no program
      // to run there yet, uop-live.js at()) published here lets every
      // unresolved edge into the head find it in the table, and the host
      // does not see the guest stand there again.
      if (UOP_HEAD_UNPUB && this.uopHeads.size && this.uopHeads.has(`${key}:${bip}`)) continue;
      const slot = isa.jhash(cs, bip) * 4;   // jtab is a view starting AT JTAB_BASE
      this.jtab[slot] = bip;
      this.jtab[slot + 1] = jcs;
      this.jtab[slot + 2] = addr;
      // The linear base the block was decoded at. $jlook checks it against the
      // live one, so a selector that has been given a new descriptor since --
      // an extender reusing its real-mode segment numbers -- misses instead of
      // resuming in the other mode's code. Word 3 of the stride was spare.
      this.jtab[slot + 3] = codeBase | 0;
    }
    return prog.entryAddr;
  }

  // compile.js `extern` for a cached compile in the segment keyed `key`: the
  // arena address of a block some live program already holds at `ip`, the one
  // entryFor would resume at, or undefined. Not at a volatile ip (that code is
  // never entered through the cache) -- the same rule the jump table follows.
  // The fetch side of a paged compile. readByte translates each linear code
  // address the way paging-exec.js's fetchWalk does (accessed bits included)
  // and records the physical byte and the PDE/PTE it went through; an address
  // that does not translate (or is past a task-installed CS limit) reads as
  // the refused ICEBP byte and raises `gap`. judge(d, ip) is compile.js's
  // `paged` hook: it refuses an instruction that touched a gap, one
  // paging-exec.js runs alone, and an x87 one CR0 makes trap; it marks every
  // port access and the instruction after one (a replay may not run a port
  // access twice) and every REP string op (its per-iteration checkpoints
  // name the REP itself).
  pagedFetch(codeBase, user, space) {
    const vm = this.vm, e = vm.exports, mem = vm.mem, RAM = isa.GUEST_RAM_SIZE;
    const pagingExec = require('./paging-exec');
    const cr0 = e.get_cr0(), cr3 = e.mget_cr3() >>> 0;
    const bus = (e.get_linmask() >>> 0) !== 0xfffff ? 0xffffffff : 0xffefffff;
    const limited = !!e.mget_pm_task_segments();
    const limit = limited ? (e.mget_pm_cs_valid() ? e.mget_pm_cs_limit() >>> 0 : -1) : 0;
    const pages = new Map();          // linear page -> physical page or -1
    const tables = new Set();         // PDE/PTE dword addresses consulted
    const bytes = new Set();          // physical code bytes
    let gap = false, prevPort = false;
    const rd32 = p => (mem[p] | mem[p + 1] << 8 | mem[p + 2] << 16 | mem[p + 3] << 24) >>> 0;
    const ram = p => p <= RAM - 4 && !(p >= 0xa0000 && p < 0xc0000);
    const walk = (linear) => {
      const dp = (((cr3 & 0xfffff000) + ((linear >>> 22) << 2)) & bus) >>> 0;
      if (!ram(dp)) return -1;
      tables.add(dp);
      const de = rd32(dp);
      if (!(de & 1)) return -1;
      const tp = (((de & 0xfffff000) + ((linear >>> 10) & 0xffc)) & bus) >>> 0;
      if (!ram(tp)) return -1;
      tables.add(tp);
      const te = rd32(tp);
      if (!(te & 1) || (user && !(de & te & 4))) return -1;
      const q = ((te & 0xfffff000) & bus) >>> 0;
      if (q + 0x1000 > RAM || (q >= 0xa0000 && q < 0xc0000)) return -1;
      if (!(de & 0x20)) mem[dp] = de | 0x20;
      if (!(te & 0x20)) mem[tp] = te | 0x20;
      return q;
    };
    const readByte = (lin) => {
      lin >>>= 0;
      if (limited && (limit < 0 || ((lin - codeBase) >>> 0) > limit)) { gap = true; return 0xF1; }
      const pg = lin >>> 12;
      let q = pages.get(pg);
      if (q === undefined) { q = walk(lin); pages.set(pg, q); }
      if (q < 0) { gap = true; return 0xF1; }
      if (this.pagedVolatile[q >>> 12]) {
        this.pagedVolatileLinear.add(space * 0x100000 + pg);
        gap = true; return 0xF1;
      }
      const p = q | (lin & 0xfff);
      bytes.add(p);
      return mem[p];
    };
    const { PORT, REP } = pagedOps();
    const judge = (d, ip) => {
      const op = d.words[0];
      if (gap) { gap = false; return 'refuse'; }
      const clts = PAGED_CLTS && op === H.clts;
      if ((pagingExec.alone.has(op) && !clts) || (d.x87 && (cr0 & 12)) || (d.wait && (cr0 & 10) === 10)) return 'refuse';
      const port = PORT.has(op);
      // CLTS's own mark: a #GP it posts replays from exactly there.
      const mark = port || prevPort || clts || REP.has(op);
      prevPort = port;
      return mark ? 'mark' : null;
    };
    const covered = () => {
      const all = [...bytes];
      for (const t of tables) for (let i = 0; i < 4; i++) all.push(t + i);
      all.sort((a, b) => a - b);
      const out = [];
      for (const b of all) {
        const last = out[out.length - 1];
        if (last && b <= last[1]) { if (b === last[1]) last[1] = b + 1; } else out.push([b, b + 1]);
      }
      return out;
    };
    return { readByte, judge, covered, pages };
  }

  externFor(key, codeBase, mask) {
    const idx = this.blockIndex.get(key);
    if (!idx || !idx.size) return null;
    return (ip) => {
      const p = idx.get(ip);
      if (p === undefined) return undefined;
      if (this.volList.length && this.volPara[((codeBase + ip) & mask) >>> 4] === 1) return undefined;
      return p.blocks.get(ip);
    };
  }

  // The arena address of a cached block at `ip` in the segment keyed `key`,
  // or undefined. Goes through blockIndex; a block that `invalidate` deleted
  // from its program reads as a miss (and is recompiled) rather than being
  // hunted for in another program of the same list.
  lookup(key, ip) {
    const idx = this.blockIndex.get(key);
    if (!idx) return undefined;
    const prog = idx.get(ip);
    return prog === undefined ? undefined : prog.blocks.get(ip);
  }
}

// ---------------------------------------------------------------------------
// One guest, driven one step at a time.
//
// `step()` does exactly one of two things: service an interrupt the guest is
// sitting in, or compile-and-run one slice. It never loops, which is what lets
// a browser run a program across animation frames without the loop and the
// frame budget having to know about each other.
// One BIOS tick, in seconds: 65536 pulses of the 1.193182MHz PIT input.
const TICK_SECONDS = 65536 / 1193182;

// Guest seconds in `n` dispatches, on a clock described by
// { dispatchesPerTick, tickScale }. A free function rather than only a method
// because the budget a sweep hands a run has to be worked out BEFORE there is
// a session to ask -- see dispatchesForGuestSeconds below, which is this
// expression solved for n and must not drift from it.
function guestSeconds(n, { dispatchesPerTick = 550e3, tickScale = 1 } = {}) {
  return n / dispatchesPerTick * (tickScale || 1) * TICK_SECONDS;
}

// ...and the inverse: how many dispatches are worth `sec` guest seconds.
//
// This is the unit a corpus sweep should be budgeting in. A dispatch count is
// not a fixed amount of the guest's own time by itself -- it is one only while
// the clock derived from it stays put -- and every real-time cadence in the VM
// (the VGA frame period above all) is quoted against guestSeconds(). Budget in
// dispatches and a retiming of the emulated clock silently rephotographs the
// whole corpus at a different point in every show.
function dispatchesForGuestSeconds(sec, clock = {}) {
  const { dispatchesPerTick = 550e3, tickScale = 1 } = clock;
  return Math.round(sec * dispatchesPerTick / ((tickScale || 1) * TICK_SECONDS));
}

class DosSession {
  constructor(vm, machine, opts = {}) {
    const {
      slice = 2e6, noCache = false, smcFlush = false, mouse = [0, 0],
      wasmDecode = true, fuse = true, deadFlags = true, crossFlags = true,
      traceBlocks = true, spinLoops = true, regSpec = false, traceDeadFlags = null,
      treeFold = null,
      // Stop caching code the guest keeps rewriting (CodeCache.noteSmc).
      // `--no-volatile` is the A/B partner.
      volatileCode = true,
      // One timer interrupt per this many dispatches. 100k is about 10ms of a
      // real 486, so it lands near the 18.2Hz the BIOS programs -- and a demo
      // that reprogrammed the PIT for music gets a slower clock than it asked
      // for, which costs it tempo and nothing else.
      irqEvery = 100e3, dispatchesPerTick = 550e3, tickScale = 1,
      // One clock instead of two. The defaults above put the timer interrupt
      // every 100k dispatches and the tick word every 550k, so a program's
      // INT 8 runs 5.5x faster than its 0040:006C -- a compromise the sweep was
      // photographed under. With `pitClock` the timer interrupt, the retrace
      // and the keyboard all derive from dispatchesPerTick and the PIT's own
      // channel-0 reload, which is what makes a paced run (live.js) run at the
      // speed the program expects: a demo that reprogrammed the PIT for a
      // 1kHz music player gets 1kHz of it.
      pitClock = false,
      // How many handbacks at one address with nothing new on screen before the
      // run is called hung. 0 turns the detector off, which is what to reach for
      // when the question is whether a loop is stuck or merely long.
      stuckLimit = 200,
      // Paged code on the compiled path (fix 30). false (TOYVM_PAGED_COMPILE=0)
      // is the A/B partner and the old behaviour: every paged slice runs as
      // paging-exec.js blocks.
      pagedCompile = VOL_ENV.TOYVM_PAGED_COMPILE !== '0',
      // ...and how much guest work has to pass with nothing observable
      // changing before that run of handbacks is believed. See the note at the
      // test itself. 20M is well inside the budget a sweep gives a program
      // (200M) so a real spin is still caught early, and well outside any
      // timed wait seen in this corpus.
      stuckWork = 20e6,
      // conCells(machine.con), passed in rather than imported: the console
      // scoring lives with the drivers that photograph a console.
      cells = null,
      // Record WHERE self-modifying code fires, not just how often. The total
      // on its own cannot tell a program that unpacks itself once from one
      // whose inner loop patches an immediate every few instructions, and those
      // want opposite responses -- DOPE.EXE takes 138414 breaks in two million
      // dispatches and spends essentially all of its time recompiling, which
      // reads as "the emulator is slow" and is nothing of the kind.
      smcCensus = false,
      // Linear [lo, hi] byte ranges to report every store to. See CodeCache.
      watch = [],
      // Anchor the slice grid and the audio render to the ABSOLUTE dispatch
      // count instead of to the last handback -- see step(). OFF by default,
      // because it changes what a plain interpreter run plays; the region-JIT
      // harnesses set it on BOTH arms, which is the only way the comparison
      // holds a clock still.
      latticeClock = false,
      // Cut every slice to land on the dispatch count at which the next thing
      // the host owes the guest comes due, and do the clock's work -- render
      // the audio, deliver an interrupt -- only at a handback that reached one.
      // See the schedule in step(). ON, because without it every one of those
      // instants is a property of how often the code cache happens to hand back
      // and a fold that removes a handback re-times the audio.
      // `--no-irq-schedule` is the A/B partner.
      irqSchedule = true,
      // Let wasm answer the few host calls it can (emit.js $intfast).
      intFast = true,
      // Let a direct edge nobody resolved look its target up in the jump table
      // instead of handing back (emit.js GO / $jlook_edge).
      edgeLookup = true,
      // The VCPI DE0C switch and INT 21h AH=42h in wasm (fix 33; the
      // TOYVM_VCPI_FAST / TOYVM_FAST_SEEK environment switches turn them off
      // for every session).
      vcpiFast = true,
      fastSeek = true,
      hooks = {},
    } = opts;

    this.vm = vm;
    this.machine = machine;
    this.slice = slice;
    this.latticeClock = latticeClock;
    this.irqSchedule = irqSchedule;
    this.intFast = intFast;
    this.edgeLookup = edgeLookup;
    // uopChain: a µop tier's slices stop where L1's do (TOYVM_UOP_ALIGN=0: off).
    this.uopAlign = VOL_ENV.TOYVM_UOP_ALIGN !== '0';
    this.vcpiFast = vcpiFast;
    this.fastSeek = fastSeek;
    this.mouse = mouse;
    this.irqEvery = irqEvery;
    this.dispatchesPerTick = dispatchesPerTick;
    this.tickScale = tickScale;
    this.pitClock = pitClock;
    this.stuckLimit = stuckLimit;
    this.pagedCompile = pagedCompile;
    this.stuckWork = stuckWork;
    this.stuckSince = 0;
    this.cells = cells;
    this.hooks = hooks;
    this.cache = new CodeCache(vm,
      { noCache, smcFlush, watch, wasmDecode, fuse, deadFlags, crossFlags,
        traceBlocks, spinLoops, regSpec, traceDeadFlags, treeFold,
        regionAt: opts.regionAt || null, regionSucc: opts.regionSucc || null,
        regionBytes: opts.regionBytes || null,
        regionCodeBits: opts.regionCodeBits !== false, volatileCode,
        volResident: opts.volResident === undefined ? VOL_RESIDENT : opts.volResident,
        volOperands: opts.volOperands === undefined ? VOL_OPERANDS : opts.volOperands });

    this.dispatched = 0;
    this.handbacks = 0;
    // SEEK_WARM: machine.seeks as last seen, and the slice the lseek disarms at.
    this.seeksSeen = 0;
    this.seekUntil = 0;
    this.pagedReplays = 0;   // fix 30: compiled paged slices replayed through paging-exec
    this.pagedOracle = 0;    // paged slices paging-exec ran itself
    this.pagedReplayKinds = Object.create(null);   // why: pf, v<n>, iret, task<n>
    this.lastSpace = 0;
    // Why each handback happened, one key per kind (see `exitKind` in step).
    // Every handback is a trip out of wasm into this loop, and the harness's
    // own cost model is ~200ns apiece, so before moving any service into wasm
    // the question is WHICH trips a program pays for. Counting only; nothing
    // here reads it back.
    this.exitCounts = new Map();   // code (EXIT_CODE, EXIT_EARLY|why, EXIT_INT|vec<<8|ah) or 'irq SRC' -> n
    // ...and for the `early` kind, which has no single cause, the address the
    // guest resumed at (cs * 2^32 + ip -> count), so a site can be disassembled.
    this.earlySites = new Map();
    this.ints = 0;
    this.irqs = 0;
    this.smcBreaks = 0;
    // key `cs:ip -> lo-hi` (the resume point of the block that stored, and the
    // paragraph range it dirtied) -> how many times. Null unless asked for,
    // because it costs a string build on every break and the storms are exactly
    // the runs where that would be millions of them.
    this.smcSites = smcCensus ? new Map() : null;
    this.icebps = 0;        // guest ICEBP (F1) bytes stepped over
    this.traps = 0;          // INT 1s delivered because the guest set TF
    this.stuck = 0;
    this.stuckAt = null;
    this.lastIrq = 0;
    // A timer IRQ a stop found due but could not deliver because IF was 0 --
    // and only for that reason. Held until the guest's own IF-enable boundary
    // (ifenExit) or the next stop that finds IF=1. See step().
    this.timerPending = false;
    // Dispatch count the audio was last rendered up to. See the render call in
    // step(): rendering happens at quantum crossings, not at every handback.
    this.audioAt = 0;
    this.lastKbIrq = 0;
    this.lastSbIrq = 0;
    // The VGA clock: frame rate last handed to the VM, its period in
    // dispatches, the frame index at the last handback, and whether a frame
    // edge is waiting to be delivered as IRQ2.
    this.vgaHz = 0;
    this.vgaPeriod = 0;
    this.vgaLines = 449;
    this.vgaFrame = 0;
    this.retraceEdge = false;
    // The last date a handback REACHED (atStop's clockAt), and whether the last
    // handback reached its stop: see `from` in step() and the run loops.
    this.reachedAt = -1;
    this.lastAtStop = true;
    this.lastKey = -1;
    this.lastWritten = 0;
    this.lastRegs = 0;
  }

  // Is there any point calling step() again?
  get done() {
    return this.machine.exited || this.machine.blockedOnKey || this.machine.stopHit
      || this.stuckAt !== null
      || this.blockedOn32 !== undefined || this.badSelector !== undefined
      || this.protectedTransferStop !== undefined;
  }

  // Push an interrupt frame in front of the guest's next instruction, exactly
  // as the hardware would -- which means letting the CPU decide what "exactly"
  // is, rather than deciding here.
  //
  // This used to build the frame itself, and could only build one shape of it:
  // three words at ss<<4 + sp, with the handler read out of the IVT at linear
  // vec*4. That is real mode and nothing else, so it refused to deliver at all
  // to a protected-mode guest -- whose stack selector has whatever base its
  // descriptor says, and whose handlers are gate descriptors in an IDT that
  // LIDT pointed somewhere else entirely. Delivering the real-mode frame anyway
  // sends the guest to a segment made out of two bytes of IVT read as a
  // selector, which is how COLORS.EXE ended up executing the zeros at 9BF0:0
  // for 200M dispatches.
  //
  // The refusal was right about the frame and wrong about the machine: a
  // protected-mode demo paced off INT 8 got no beat and stood still. INTRO.EXE
  // reaches mode 13h, loads 246 palette entries, and then spins forever on a
  // tick counter that only its own IDT gate increments. $fault -- which the
  // guest's own INT instruction and every arithmetic fault already go through
  // -- knows all three cases: a 386 or 286 gate through the IDT, the V86
  // hand-off to the monitor, and the real-mode vector table when there is no
  // IDT. So ask for the vector and let it pick.
  // `src` names which rung asked for it, for --trace-irq. The hook is handed
  // the guest instant as three numbers that mean three different things: the
  // dispatch count (the emulated clock), the handback index (the host's grid),
  // and the guest seconds the two of them derive. A schedule that is anchored
  // to the clock has the same `at` in two arms; one anchored to the grid does
  // not, and the handback index is what says which of the two is happening.
  // Complete what the module posted as $pm_req (paging-exec.js serviceRequest),
  // reporting it to --trace-pm first.
  // The handback census by name, in first-seen order (see EXIT_CODE).
  get exitKinds() {
    const out = new Map();
    for (const [code, n] of this.exitCounts) out.set(exitKindName(code), n);
    return out;
  }

  pmService() {
    const vm = this.vm, e = vm.exports;
    if (!e.mget_pm_req || !e.mget_pm_req()) return false;
    const hook = this.hooks.onPm;
    const pos = () => `${vm.get('cs').toString(16)}:${(vm.get('gip') >>> 0).toString(16)}`;
    const ev = hook && { req: e.mget_pm_req(), vec: e.mget_pm_req_vec(), kind: e.mget_pm_req_kind(),
      from: `${vm.get('cs').toString(16)}:${(e.mget_pm_req_fip() >>> 0).toString(16)}`,
      ax: vm.get('ax') & 0xFFFF, at: this.dispatched };
    require('./paging-exec').serviceRequest(vm);
    if (hook) hook({ ...ev, to: pos() });
    return true;
  }

  raise(vec, src = 'other') {
    // The interrupted address, read BEFORE the frame goes in -- afterwards
    // cs:gip is the handler and every line would name the same two numbers.
    const cs = this.hooks.onIrq ? this.vm.get('cs') : 0;
    const ip = this.hooks.onIrq ? this.vm.get('gip') : 0;
    // A device line goes in service at the PIC as it is delivered, so a
    // handler that asks the ISR whether this vector is its IRQ (rather than
    // the CPU exception sharing the number) gets the hardware's answer.
    if (src in PIC_SOURCES) this.machine.picDeliver(vec);
    if (this.vm.exports.get_cr0() < 0) {
      require('./paging-exec').exception(this.vm, vec, 0, this.vm.get('gip'), false, this.vm.get('gip'), true);
    } else {
      this.vm.exports.raise_irq(vec);
      // A ring change into the handler is completed by the host.
      this.pmService();
    }
    this.irqs++;
    const ik = `irq ${src}`;
    this.exitCounts.set(ik, (this.exitCounts.get(ik) || 0) + 1);
    if (this.hooks.onIrq) {
      this.hooks.onIrq({
        vec, src, at: this.dispatched, handback: this.handbacks,
        seconds: this.guestSeconds(this.dispatched), cs, ip,
      });
    }
  }

  // How many dispatches a Sound Blaster block is worth. The card decides this,
  // not us: a 4096-sample block at 8000Hz lasts half a guest second, and the
  // clock above says half a guest second is 18.2 * 550,000 / 2 dispatches. Fall
  // back to the generic interval before any transfer has named a length.
  //
  // The floor matters as much as the number. A driver that programs a very
  // short block still has to be let out of its own handler, and this rung sits
  // ahead of the timer's, so a block worth fewer dispatches than the generic
  // interval must not be allowed to take every one of them.
  // Dispatches between timer interrupts. Under the two-clock defaults that is
  // irqEvery; under pitClock it is what channel 0 of the PIT is counting --
  // 65536 pulses of 1.19MHz per BIOS tick, so the reload divided by 65536 of
  // dispatchesPerTick, floored so a driver that programmed a very fast timer
  // still leaves the guest some instructions between interrupts.
  timerInterval() {
    if (!this.pitClock) return this.irqEvery;
    const pit = this.machine.pit;
    // A reload of zero is the PIT's way of writing 65536 -- the counter is
    // sixteen bits and the full period has no other spelling, which is why a
    // program that wants the plain 18.2Hz BIOS tick writes `out 40h,0` twice
    // (ACME-BIG.EXE does, right before it latches channel 0 to calibrate
    // itself). Read literally it asks for a tick every 200 dispatches.
    const reload = (pit && pit.latch ? pit.latch[0] : 0) || 0x10000;
    return Math.max(200, Math.round(this.dispatchesPerTick * reload / 65536));
  }

  // Dispatches between keyboard interrupts. Slower than the timer on purpose:
  // this is a person typing. One expression, read by the rung that delivers it
  // and by the schedule that cuts the slice to land on it.
  kbInterval() {
    return this.pitClock ? this.tickUnit() / 4 : this.irqEvery * 4;
  }

  // Dispatches per 18.2Hz tick as the INTERRUPT cadences count them: under the
  // two-clock defaults an IRQ is scheduled off irqEvery, and only under
  // pitClock is it scheduled off the same number guest wall time is measured
  // in. Anything that is a real-time interval rather than an IRQ cadence --
  // the VGA frame period is the one that got this wrong -- must go through
  // guestSeconds() instead, which is dispatchesPerTick either way.
  tickUnit() {
    return this.pitClock ? this.dispatchesPerTick : this.irqEvery;
  }

  // Guest seconds in `n` dispatches.
  guestSeconds(n) {
    return guestSeconds(n, this);
  }

  // The guest is inside the stub segment: a vector sent it to a byte the
  // decoder refuses, so control is here rather than in guest code.
  serviceInterrupt() {
    const { vm, machine } = this;
    const vec = vm.get('gip') & 0xFF;
    this.ints++;
    // The IRET frame the INT handler pushed. Servicing may want to change the
    // flags the guest gets back (CF for a DOS error, ZF for "no key"), so it is
    // edited in place on the stack rather than in the live register.
    const ss = vm.get('ss'), sp = vm.get('sp');
    const paging = vm.exports.get_cr0?.() < 0;
    const lin = (of) => paging ? ((vm.exports.get_ssb() >>> 0) + ((sp + of) & 0xffff)) >>> 0
      : ((ss << 4) + ((sp + of) & 0xFFFF)) & 0xFFFFF;
    const rd = (of) => paging ? machine.guestRd(lin(of)) | (machine.guestRd(lin(of + 1)) << 8)
      : vm.mem[lin(of)] | (vm.mem[lin(of + 1)] << 8);
    const wr = (of, v) => {
      if (paging) {
        machine.guestWrite(lin(of), [v & 0xff]);
        machine.guestWrite(lin(of + 1), [v >>> 8 & 0xff]);
      } else { vm.mem[lin(of)] = v & 0xff; vm.mem[lin(of + 1)] = v >>> 8 & 0xff; }
    };
    // DOS/BIOS return 16-bit register words even when the guest uses a
    // 386 real-mode extender. VM.set initializes a whole register; using it
    // here erased EAX/EDX's upper halves across a seek in Comanche 3's
    // free-space calculation. Word writes, including IRET's SP advance,
    // must merge with the current full general register.
    const setWord = (n, v) => {
      if (isa.REG16.includes(n)) {
        vm.exports[`set_${n}`]((vm.raw(n) & 0xFFFF0000) | (v & 0xFFFF));
      } else vm.set(n, v);
    };
    const r = {
      get: (n) => vm.get(n),
      set: setWord,
      setResultCf: (on) => wr(4, on ? (rd(4) | 1) : (rd(4) & ~1)),
      setResultZf: (on) => wr(4, on ? (rd(4) | 0x40) : (rd(4) & ~0x40)),
      // Where this INT returns to, and the SP it returns with. EXEC needs it:
      // the caller's own CS:IP at service time is the stub, and the address the
      // parent resumes at lives in the IRET frame.
      ret: { cs: rd(2), ip: rd(0), sp: (sp + 6) & 0xFFFF },
    };
    // The registers as they ARRIVED. Logging them after the call showed the
    // answer where the question belongs: an INT 16h AH=00 that returned 'a'
    // printed as `ax=1e61`, which reads exactly like a program calling a
    // function 1Eh that does not exist.
    const before = this.hooks.onInt ? ['ax', 'bx', 'cx', 'dx'].map(n => vm.get(n)) : null;
    // A watched byte written by the HOST's own INT service is invisible to the
    // store census: the census names the guest cs:ip, which for a serviced INT
    // is always the one-byte stub, so every such write reads as `f000:1NN`
    // and says nothing about which DOS/BIOS function did it. Diff the watched
    // bytes across the service call and name the vector and AX instead.
    const wax = vm.get('ax');
    const wsnap = (this.smcSites && this.cache.watch.length)
      ? this.cache.watch.map(([lo, hi]) => vm.mem.slice(lo, hi + 1)) : null;
    const ok = machine.service(vec, r);
    // Overlay loads replace code without a guest store or control transfer.
    // Drop compiled entries before the caller can re-enter the loaded address.
    if (machine.codeReloaded) {
      if (this.uop) {
        this.uop.exit = null;
        if (this.uop.heads && this.uop.release) {
          for (const h of this.uop.heads.values()) this.uop.release(h);
          this.uop.heads.clear();
        }
      }
      this.cache.flush();
      machine.codeReloaded = false;
    }
    if (machine.hostWrites && machine.hostWrites.length) this.dropHostWrites();

    if (wsnap) {
      for (let i = 0; i < this.cache.watch.length; i++) {
        const [lo, hi] = this.cache.watch[i];
        for (let a = lo; a <= hi; a++) {
          if (vm.mem[a] === wsnap[i][a - lo]) continue;
          const hex = (n) => n.toString(16);
          const key = `int ${hex(vec)}h ax=${hex(wax)} (host) wrote ${hex(a)}`
            + ` ${hex(wsnap[i][a - lo])}->${hex(vm.mem[a])}`;
          this.smcSites.set(key, (this.smcSites.get(key) || 0) + 1);
        }
      }
    }
    if (this.hooks.onInt) {
      this.hooks.onInt({ vec, before, ok, retCs: rd(2), retIp: rd(0), ax: vm.get('ax') });
    }
    // A blocking key read with no key: no IRET. The guest stays on the stub
    // with the registers it arrived with, the session reports blockedOnKey,
    // and the next step after a key arrives services the same call again.
    if (machine.keyRetry) {
      machine.keyRetry = false;
      setWord('ax', wax);
      // The BIOS waits with interrupts on (sti), so a scancode still waiting
      // for its IRQ 1 is delivered here, into the wait. This is the only way it
      // reaches the queue when the BIOS handler has to run an INT 15h hook
      // first (Machine.waitForKey). The session's own IRQ rung never fires:
      // it runs only after a slice of guest code, and the guest is parked on
      // the stub. The handler's IRET returns to the stub, and the call is
      // serviced again with the key there.
      if (!machine.keys.length && machine.keyOnItsWay()) {
        vm.set('flags', vm.get('flags') | 0x200);
        const kvec = machine.keyboardIrq();
        if (kvec) { this.lastKbIrq = this.dispatched; this.raise(kvec, 'kbd'); }
        else machine.blockedOnKey = true;
      }
      return;
    }
    // IRET, performed here so the stub is one byte and never executes.
    vm.set('gip', rd(0));
    vm.set('cs', rd(2));
    vm.set('flags', rd(4));
    setWord('sp', sp + 6);
    // A service that transfers control -- EXEC into a child program, or a
    // child's exit back into its parent -- says so here rather than editing the
    // registers behind the IRET's back, which would just be overwritten by the
    // three loads above.
    if (machine.transfer) {
      const t = machine.transfer;
      machine.transfer = null;
      for (const k of ['cs', 'ss', 'ds', 'es']) vm.set(k, t[k]);
      vm.set('gip', t.ip);
      vm.set('sp', t.sp);
      // The caller's register file, when the transfer is a terminate handing a
      // parent its own context back. DOS pops the nine words its INT 21h
      // prologue pushed on the way out, so a program resumed through INT 22h
      // finds DS, ES and the rest exactly as they were at the call that
      // launched the child. Applied after the segment loads above so a saved DS
      // wins over the exiting child's.
      if (t.regs) for (const k of Object.keys(t.regs)) vm.set(k, t.regs[k]);
      if (t.ax !== undefined) vm.set('ax', t.ax);
      // A completed EXEC owns its return flags independently of the exiting
      // child's IRET. Other transfers retain their existing flag behavior.
      if (t.flags !== undefined) vm.set('flags', t.flags);
    }
    // A service that leaves in another CPU mode (VCPI DE0C): after the IRET,
    // which popped the V86 frame exactly as the server's own would have.
    if (machine.afterIret) {
      const f = machine.afterIret;
      machine.afterIret = null;
      f();
      // A mode switch changes the address space, not code: compiled programs
      // are keyed by space with physical code bits (fix 30). Only the
      // translations go.
      vm.exports.tlb_flush();
    }
  }

  // Drop compiled code under every range the host wrote (Machine.hostWrites):
  // an EXEC'd image, a file read into a code buffer. Same narrow drop as a
  // guest self-modify break, in 512-paragraph pieces because invalidateRange
  // takes anything wider for a program moving its image and flushes the whole
  // cache -- which a 64KB file read into a data buffer must not cost. A range
  // nothing was compiled over costs one map lookup per paragraph.
  dropHostWrites() {
    const writes = this.machine.hostWrites;
    if (!writes || !writes.length) return;
    const mask = this.vm.exports.get_linmask ? this.vm.exports.get_linmask() >>> 0 : 0xFFFFFFFF;
    const { byPara } = this.cache;
    const drop = (a, b) => {
      for (let p = a; p <= b; p += 512 * 16) {
        const end = Math.min(b, p + 511 * 16 + 15);
        // Only where something is compiled: invalidateRange itself would
        // flush everything under --smc-flush, on every file read.
        for (let q = p >>> 4; q <= end >>> 4; q++) {
          if (byPara.has(q)) { this.cache.invalidateRange(p, end); break; }
        }
      }
    };
    for (const [lo, hi] of writes) {
      // The cache is keyed on masked linear addresses; a range the A20 mask
      // folds over 1MB is two pieces.
      const a = (lo & mask) >>> 0, b = (hi & mask) >>> 0;
      if (b >= a) drop(a, b);
      else { drop(a, (mask & 0xFFFFF) >>> 0); drop(0, b); }
    }
    writes.length = 0;
  }

  // One turn of the cycle. Returns 'int' if it serviced one, 'ran' if it ran a
  // slice of guest code, 'done' if there was nothing to do.
  // One paged slice on the compiled path (fix 30). Every block head and every
  // port access carries a restart mark (compile.js `paged`): a fault rolls
  // the machine back to the last mark passed -- memory through the undo
  // journal, registers and globals from the mark's checkpoint -- and
  // paging-exec.js, the exact path, runs one block from there, which takes
  // the same fault at its own instruction and delivers it with the right
  // CR2, error code and return address. So does anything else the module
  // leaves to the host under paging: a $fault vector, an IRET, a task switch.
  // Returns false when the replay meets an unimplemented instruction.
  // The address space ($jspace): 0 unpaged, else an id for CR3 and the mode
  // bits a fetch and a decode depend on. A slice in a different space from
  // the last starts with an empty shadow return stack: its arena addresses
  // name the other space's programs.
  setSpace(space) {
    if (this.vm.exports.set_jspace) this.vm.exports.set_jspace(space);
    if (space !== this.lastSpace) { this.vm.set('rtop', 0); this.lastSpace = space; }
  }

  // The compiled entry for a paged slice at cs:ip, or 0 for paging-exec.js
  // (single-stepping under the trap flag).
  pagedEntry(cs, ip, codeBase, d32, ip32, stepping) {
    if (stepping || this.pagedCompile === false) return 0;
    const e = this.vm.exports;
    const user = e.get_vm86() || (cs & 3) === 3 ? 1 : 0;
    const space = this.cache.spaceId(`${e.mget_cr3() >>> 0}:${e.get_cr0() & 0x1000e}`, e.get_vm86() ? 3 : user);
    this.setSpace(space);
    return this.cache.entryFor(cs, ip, codeBase, e.get_linmask(), d32, ip32, { space, user });
  }

  // Run a paged slice: compiled, unless there is no entry or its first
  // instruction is one the paged compile refuses -- that compiles to
  // [pg_mark ip][end ip], no progress -- and paging-exec.js runs one block.
  pagedRun(entry, budget, stepping) {
    // RF set (an IRET back to a faulting instruction): that one instruction
    // is paging-exec's, which clears RF behind it. A compiled slice would
    // carry RF on into the next INT's frame.
    let refused = !entry || (this.vm.raw('flags') & 0x10000) !== 0;
    if (!refused) {
      const w = new Int32Array(this.vm.mem.buffer, entry, 4);
      refused = (w[0] === H.pg_mark || w[0] === H.pg_head) && w[2] === H.end && w[3] === w[1];
    }
    if (!refused) return this.runPaged(entry, budget);
    this.pagedOracle++;
    {
      const vl = this.cache.pagedVolatileLinear, ee = this.vm.exports;
      const isVol = vl.size && vl.has(this.lastSpace * 0x100000 + (((ee.get_csb() >>> 0) + (this.vm.get('gip') >>> 0)) >>> 12 & 0xfffff));
      const why = !entry ? 'noentry' : (this.vm.raw('flags') & 0x10000) ? 'rf' : isVol ? 'vol' : 'refused';
      const k = `${why} ${this.vm.get('cs').toString(16)}:${(this.vm.get('gip') >>> 0).toString(16)}`;
      const m = this.pagedOracleSites || (this.pagedOracleSites = new Map());
      m.set(k, (m.get(k) || 0) + 1);
    }
    // No entry: single-stepping, or the compiled path is off -- the whole
    // slice is paging-exec's, as it always was.
    if (!entry) return require('./paging-exec').step(this.vm, budget, false, Infinity);
    // Volatile code (CodeCache.pagedCodeDropped): paging-exec runs on for
    // as long as the guest stays on such pages, then hands back.
    const vol = this.cache.pagedVolatileLinear, base = this.lastSpace * 0x100000, e = this.vm.exports;
    const on = () => vol.has(base + (((e.get_csb() >>> 0) + (this.vm.get('gip') >>> 0)) >>> 12 & 0xfffff));
    if (vol.size && on()) return require('./paging-exec').step(this.vm, budget, false, Infinity, on);
    return require('./paging-exec').step(this.vm, budget, false, 1);
  }

  // A slice stored into cached code over [lo, hi] (kind 2 $smc): repair the
  // operands in place or drop what covered it. Returns the exit kind.
  codeStored(lo, hi, paging) {
    const vm = this.vm, fast = this.cache.fastRepairs;
    // Under paging the range is physical: paged programs repair through
    // the page map they kept (repairProg), and whatever is not a repair
    // is dropped -- never noteSmc's volatile paragraphs, which are linear.
    if (this.cache.repairOperands(lo, hi)) {
      if (this.cache.volList.length) vm.set('rtop', 0);
      return this.cache.fastRepairs !== fast ? EXIT_CODE['smc2 plan'] : EXIT_CODE['smc2 walk'];
    }
    // A store into volatile code has nothing cached to drop, but the
    // shadow return stack may still point into the scratch block it
    // just rewrote; see CodeCache.noteSmc.
    if (!paging && this.cache.noteSmc(lo, hi)) vm.set('rtop', 0);
    this.cache.invalidateRange(lo, hi);
    if (paging) this.cache.pagedCodeDropped(lo, hi);
    return EXIT_CODE['smc2 flush'];
  }

  runPaged(entry, budget) {
    const vm = this.vm, e = vm.exports;
    // Host services between slices may have written page tables.
    e.tlb_flush();
    e.set_exitwhy(0);
    e.pg_clear(); e.pg_reset_vector(); e.pg_code_range(0, 0); e.pg_checkpoint();
    e.pg_set_insn_ip(vm.get('gip'));
    let trapped = null;
    // INT n and IRET in the module (fix 31), unless switched off or a tracer
    // wants to see every delivery through paging-exec.js's hook.
    // this.pagedInt, when set, decides (the differential test forces it on).
    e.set_pg_rep_sparse(PAGED_REP_SPARSE ? 1 : 0);
    e.set_pg_inwasm((this.pagedInt ?? (PAGED_INT && !require('./paging-exec').hooks.exception)) ? 1 : 0);
    e.set_pg_spacesw((this.pagedSpaceSwitch ?? PAGED_SPACESW) ? 1 : 0);
    e.pg_authorize(1);
    try { e.run(entry, budget); } catch (err) { trapped = err; } finally { e.pg_authorize(0); e.set_pg_rep_sparse(0); e.set_pg_spacesw(0); }
    // The module may have moved to another class's space ($pg_classed); the
    // next setSpace compares against where it really ended.
    this.lastSpace = e.get_jspace();
    let replay = false;
    // Unmarked block heads passed since the mark rolled back to: the replay
    // runs that many blocks more, to get past the one that posted.
    const heads = e.pg_heads();
    if (trapped) {
      const pending = e.pg_pending();
      if (!pending) throw trapped;
      if (pending === 3) { e.pg_clear(); throw Error(`unbacked physical paging bus at ${(e.pg_bus_address() >>> 0).toString(16)}`); }
      replay = 'pf';                       // the fault path rolled back already
    } else if (e.pg_vector() !== -1 || e.mget_pm_req() === 3) {
      const v = e.pg_vector();
      replay = v === -2 ? 'iret' : v >= 0 ? 'v' + v.toString(16) : 'task' + e.mget_pm_req();
      e.pg_rollback();
    }
    if (!replay) return true;
    const kinds = this.pagedReplayKinds || (this.pagedReplayKinds = Object.create(null));
    kinds[replay] = (kinds[replay] || 0) + 1;
    e.pg_clear(); e.pg_reset_vector(); e.mset_pm_req(0);
    vm.set('gip', e.pg_insn_ip() >>> 0);
    this.pagedReplays++;
    return require('./paging-exec').step(vm, Math.max(1, e.get_steps() | 0), false, 1 + heads);
  }

  // THE µOP TIER STOPS WHERE L1 STOPS. L1 tests the budget at real transfers
  // only: a straight line that runs into a block it already holds ends in a
  // jmp_syn, which tests nothing (emit.js fix J), and the slice goes on to the
  // next transfer. A µop head breaks that in two places. L1 code that falls
  // into a held head hands back there (the head is not in the jump table), and
  // a µop program that leaves through a straight line (`exitl`) hands back
  // in the middle of an L1 block. With the budget spent, both handbacks were
  // read as the slice's stop, and the timer IRQ went in at an instruction L1
  // alone never stops at (Tyrian: 22f:3f18, the head, one dispatch before L1's
  // 3f1f). So neither is a stop: the slice goes on, in the same wasm turn's
  // budget, into the program or back into L1, until a real test point ends it.
  // The program starts in its slow half when it is entered with the budget
  // already spent (uop-wasm.js enterOver), which tests exactly where L1 does.
  // "Spent" is L1's own test, steps < 0, and a budget of exactly 0 is not an
  // early stop either: the session takes the slice's date as reached and puts
  // the IRQ in right there, while L1 alone runs on to its next test. The
  // irq test's blitter with only its heads 0x136 and 0x13f installed (a
  // later install, or two heads at most) fell into 0x13f from `ja` at 0, and
  // the IRQ went in at 0x13f instead of L1's 0x136 (`loop`).
  // TOYVM_UOP_ALIGN=0 restores the old stops.
  uopChain(fromUop, cs, codeBase, mask, d32, ip32) {
    const { vm } = this, u = this.uop, ex = vm.exports;
    for (let n = 0; n < 1024; n++) {
      // This runs after every slice of a tier run. Almost every slice ends
      // anywhere but at a held head with the budget spent, so the test that
      // decides the L1 case is asked first: every test in this loop only
      // reads, so their order does not change what it does, only what an
      // ordinary slice pays (one read instead of eight host calls).
      if (!fromUop && (vm.raw('exitwhy') !== EXIT_WHY.syn || vm.raw('steps') > 0)) return;
      if (ex.get_smc() || (ex.get_ifarm && vm.raw('ifarm')) || this.machine.sliceCut >= 0) return;
      if (ex.mget_pm_xfer_stop && ex.mget_pm_xfer_stop()) return;
      if (vm.get('cs') !== cs || ex.get_cr0() < 0) return;
      const gip = vm.get('gip') >>> 0;
      if (fromUop) {
        // A program's exit at a straight line, budget spent: L1 would run on.
        if (!u.lineExit || vm.raw('steps') > 0) return;
        const entry = u.resume(gip, codeBase, d32, ip32) || this.cache.entryFor(cs, gip, codeBase, mask, d32, ip32);
        if (!entry) return;
        this.uopChains = (this.uopChains || 0) + 1;
        vm.set('exitwhy', 0);
        ex.run_on(entry);
        fromUop = false;
      } else {
        // L1 fell into a held head (GO_SYN's miss). With budget left this is
        // an early handback either way; with it spent, L1 alone would not stop.
        if (vm.raw('exitwhy') !== EXIT_WHY.syn || vm.raw('steps') > 0) return;
        const enter = u.at(gip, codeBase, mask, d32, ip32);
        if (!enter) return;
        this.uopChains = (this.uopChains || 0) + 1;
        vm.set('exitwhy', 0);
        ex.set_steps(enter(vm, vm.raw('steps')));
        fromUop = true;
      }
    }
  }

  step() {
    const { vm, machine } = this;
    if (this.done) return 'done';

    if (require('./mouse-callback').handback(this)) return 'int';
    // A protected-mode client calling the VCPI server's entry point (vcpi.js):
    // the HLT there ended its block one byte in.
    if (machine.vcpi && require('./vcpi').atEntry(machine)) {
      require('./vcpi').pmEntry(machine);
      vm.exports.tlb_flush();      // see afterIret in serviceInterrupt
      return 'int';
    }
    const cs = vm.get('cs'), ip = vm.get('gip');
    if (cs === STUB_SEG && ip >= STUB_OFF && ip < STUB_OFF + 256) {
      if (vm.exports.get_cr0() < 0) {
        vm.exports.pg_checkpoint();
        try { this.serviceInterrupt(); }
        catch (err) {
          const pending = vm.exports.pg_pending();
          if (!pending || pending === 3) throw err;
          require('./paging-exec').exception(vm, 14, vm.exports.pg_error(), ip);
        }
      } else this.serviceInterrupt();
      return 'int';
    }

    // Where a slice re-enters is the whole cost model of this harness: each one
    // is a JS round trip, and a hot loop whose back edge the compiler could not
    // resolve turns into hundreds of thousands of them.
    if (this.hooks.onEntry) this.hooks.onEntry(cs, ip, this.handbacks, this.dispatched);

    // Host writes from anywhere other than a serviced INT (a mouse callback's
    // frame, say) are dropped here, before the entry lookup can find them.
    if (machine.hostWrites && machine.hostWrites.length) this.dropHostWrites();
    // CS's linear base and the address bus width, read fresh each slice: both
    // change under the guest's feet when it switches to protected mode or opens
    // A20, and both decide which bytes get decoded.
    const codeBase = vm.exports.get_csb();
    const paging = vm.exports.get_cr0() < 0;
    const epoch = vm.exports.pg_epoch();
    // The TLB (paging.js) holds translations made under one CR3 and one A20
    // line: a host-side CR3 load (task switch, VCPI) bumps the epoch, and A20
    // moves with the keyboard controller.
    const linmaskNow = vm.exports.get_linmask() >>> 0;
    if (this.pagingEpoch !== epoch || this.tlbLinmask !== linmaskNow) {
      vm.exports.tlb_flush();
      this.tlbLinmask = linmaskNow;
    }
    // No code-cache flush here any more (fix 30): every compiled program is
    // keyed by its address space (unpaged, or CR3 + mode under paging), its
    // code bits are physical, and the PDE/PTE dwords a paged fetch went
    // through are watched like code. A CR3 load or a paging switch -- BASS and
    // Quake make hundreds a second, for real-mode excursions -- only changes
    // which space the next lookup is in. The TLB above is all that goes.
    if (this.pagingEpoch !== epoch || this.pagingActive !== paging) {
      if (this.uop) this.uop.exit = null;
      this.pagingEpoch = epoch; this.pagingActive = paging;
    }
    const mask = vm.exports.get_linmask();
    // A 32-bit code segment. The D bit changes the default operand and address
    // size of every instruction in the segment and widens EIP past 0xFFFF, so
    // it is part of the decode and part of the cache key -- two different
    // programs can live at one linear base, one reached through a 16-bit
    // descriptor and one through a 32-bit one.
    const d32 = vm.exports.get_d32() !== 0;
    // Whether EIP is a full 32-bit offset. In real mode and in V86 it is not:
    // the segment is 64K and the offset wraps, which is what a 16-bit program
    // running off the end of its segment expects. In protected mode it always
    // is, D bit or not -- a descriptor limit is what stops an offset there, not
    // a 16-bit truncation, and a D=0 descriptor with a limit past 64K is a real
    // shape. COCAHOLC.EXE's extender executes generated 0x66/0x67-prefixed code
    // through exactly one of those at EIP 0x23e60; masking the fetch to 0x3e60
    // decoded an unrelated `add sp,[bp+0x67]` / `jmp [bp+0x67]` pair, so ESP and
    // EIP took the same stack word and the demo derailed into a dead spin.
    // Where the limit is 64K or less this changes nothing: the guest cannot be
    // above 0xFFFF in the first place.
    const ip32 = d32 || ((vm.exports.get_cr0() & 1) !== 0 && !vm.exports.get_vm86());
    // CR0 changes retain the already loaded hidden CS cache. In particular,
    // the first instruction after setting PE may be the far jump that loads
    // a protected selector; the old real-mode CS need not index the new GDT.
    // F1 is ICEBP, and it is also the byte every IVT stub is made of -- chosen
    // precisely because the decoder refuses it, which is what puts control back
    // here when a vector is taken. The catch is that the decoder refuses it
    // EVERYWHERE, and a guest is allowed to have one in its own code: on real
    // hardware ICEBP raises INT 1, and with no debugger loaded that vector is
    // an IRET, so the instruction is a slow no-op and execution carries on at
    // the next byte. Here it was a wall. STHINTRO.EXE's polymorphic decryptor
    // jumps into a run of bytes containing one and re-entered the same address
    // forever, which the report called "stuck at 364:1a4" -- a perfectly
    // ordinary instruction the guest was entitled to execute.
    //
    // So: step over it and take vector 1 the way the hardware would. In
    // protected mode `raise` declines (see its comment) and stepping over is
    // all that happens, which is still the right answer for an unhooked INT 1.
    if (!paging && cs !== STUB_SEG && vm.mem[(codeBase + ip) & mask] === STUB_BYTE) {
      vm.set('gip', (ip + 1) & 0xFFFF);
      this.icebps++;
      this.raise(1, 'icebp');
      return 'int';
    }
    // The trap flag. With TF set the CPU owes an INT 1 after every instruction,
    // and nothing here used to deliver it -- which is invisible until a program
    // relies on it, and DOS-era protectors rely on it constantly: hook INT 1,
    // set TF, and let the handler decrypt the next few bytes just before they
    // execute. JULTRO.EXE hooks INT 1, INT 3 and INT 21h, and without the trap
    // its own INT 21h handler was still ciphertext when DOS called it, so the
    // program jumped into the middle of a line-offset table and the report
    // called it "stuck at 5ab:8c" -- an address in the middle of its own data.
    //
    // Single-stepping costs one compile and one handback per instruction, which
    // is what the guest asked for; the compiled block is not cached, so nothing
    // about full-speed execution changes when TF comes back down.
    //
    // ...but only when someone is listening. TF with the INT 1 vector still on
    // the untouched BIOS stub owes a trap that pushes a frame and IRETs back
    // with nothing changed, so single-stepping it buys the guest exactly the
    // six stack bytes below SP and costs a compile and a handback per
    // instruction. BLINKY.EXE sets TF and never hooks INT 1: 180 seconds bought
    // it 7,067,597 traps, 44 dispatches per handback and 7% of the wall clock
    // in wasm, against 26M dispatches per second when it is not stepping. A
    // protector hooks INT 1 before it raises TF -- that is the whole point of
    // the technique -- so the vector is the honest test of whether the trap is
    // observable, and it is re-read every slice so a late hook still takes.
    const int1 = vm.mem[4] | (vm.mem[5] << 8);
    const int1seg = vm.mem[6] | (vm.mem[7] << 8);
    const int1Hooked = !(int1seg === STUB_SEG && (int1 === STUB_OFF + 1 || int1 === DEFAULT_IRET_OFF));
    const stepping = int1Hooked && (vm.get('flags') & (1 << isa.F.TF)) !== 0;
    // A µop program's head (uop-live.js): the program runs this slice instead
    // of the compiled code. Null when there is none, or it has been dropped.
    const uopEnter = !paging && !stepping && this.uop ? this.uop.at(ip, codeBase, mask, d32, ip32) : null;
    // Where a µop program left, the program it stands in for resumes: its
    // own edge to that block, not a fresh entry (uop-live.js resume).
    const resumed = !paging && !uopEnter && !stepping && this.uop ? this.uop.resume(ip, codeBase, d32, ip32) : 0;
    // Resident volatile compiles answer in wasm only where nothing observes
    // the per-entry handback they remove; see CodeCache.volatileResident.
    // A µop tier does not turn them off: a resident compile never runs past a
    // µop head (it is compiled with the heads as handbacks, is never made AT
    // one, and uop-live empties the table when a head installs). Turning them
    // off made every entry into Build's patched span loops a handback again:
    // Duke 3D took 8x the handbacks and +517% host CPU with the tier attached
    // and no head installed (docs/toyvm-jit-levers.md).
    this.cache.volResOn = !paging && !stepping && this.edgeLookup && this.cache.volResAllowed();
    if (!paging) this.setSpace(0);
    const entry = paging ? this.pagedEntry(cs, ip, codeBase, d32, ip32, stepping)
      : uopEnter ? 0 : resumed ? resumed : stepping
      ? this.cache.stepOne(cs, ip, codeBase, mask, d32, ip32)
      : this.cache.entryFor(cs, ip, codeBase, mask, d32, ip32);
    if (this.hooks.beforeSlice) this.hooks.beforeSlice();
    // Run to the next thing that wants to happen, not to the full slice.
    //
    // Every interrupt this harness injects goes in at a handback, because that
    // is the only point where the guest's cs:gip is a real instruction
    // boundary (see the timer comment in the service cycle below). The rates
    // are all quoted in dispatches -- a retrace every irqEvery/4, a tick every
    // irqEvery, a clock word every dispatchesPerTick -- and while a handback
    // arrived every few hundred dispatches those rates were met by accident:
    // there was always another boundary along before the next event was due.
    //
    // Linking far transfers took that away. DTM2 went from 267 dispatches per
    // handback to 249,413, which is a tenfold overshoot of the retrace interval
    // and a 2.5x overshoot of the tick -- so a program that had been getting 18
    // ticks a second started getting one or two, and ACCIDENT.EXE, which paces
    // its loader on them, stopped part-way with a black screen and half its
    // files unopened. The linking was right; relying on handback frequency to
    // pace time was the bug, and it was there all along waiting for the
    // handbacks to thin out.
    //
    // So cap the slice at the shortest of those intervals. A quantum and not a
    // due-date: the events are conditional -- the retrace only fires if the
    // program hooked it, the SB IRQ only between transfers -- and an interval
    // whose event declines to fire never advances its `last` mark, so a
    // time-to-next-event budget goes negative and pins every later slice at the
    // one-step floor. That is not a hypothetical; it is what the first version
    // of this did, and ACCIDENT.EXE ran 25,000 dispatches in 239 handbacks
    // before stopping. The quantum cannot drift because it does not remember
    // anything.
    // The VGA clock. Port 3DAh is answered inside the VM from where the
    // dispatch count sits in the current frame (emit.js, $vga_status), so hand
    // it the phase this slice starts at, and the period whenever the mode's
    // frame rate changed.
    //
    // The period is a REAL-TIME interval, so it is quoted against the same
    // clock everything else real-time here is quoted against: guestSeconds(),
    // which is dispatchesPerTick and tickScale and nothing else. It used to be
    // quoted against tickUnit(), which is dispatchesPerTick only under
    // --pit-clock and irqEvery (100e3) otherwise -- so on the default
    // two-clock path a "70Hz" frame was 26,000 dispatches while a guest
    // second was 10.0M of them, and the card ran at 385Hz. A retrace-paced
    // demo then played its whole show 5.5x too fast: ACME-SUX.EXE reached its
    // exit in 7.4M dispatches (0.74 guest seconds) for 285 frames of content
    // that a real VGA takes ~4 seconds to show. Under --pit-clock the two
    // expressions already agreed, which is why the fast arm looked correct
    // and hid this.
    if (vm.exports.set_vga_phase0) {
      const t = machine.vgaTiming ? machine.vgaTiming() : { hz: 70, lines: 449 };
      if (t.hz !== this.vgaHz) {
        this.vgaHz = t.hz;
        // Dispatches in one frame: the frame's length in guest seconds
        // divided by what one dispatch is worth.
        this.vgaPeriod = Math.max(100, Math.round(1 / (t.hz * this.guestSeconds(1))));
        // Kept because the PROGRAMMING is state, not a derivation. `lines` is
        // only re-read when `hz` changes, so the card can be running on a line
        // count the current `vgaTiming()` no longer reports -- and anything
        // that has to re-apply this programming to a second wasm instance (a
        // region-JIT install) has to re-apply what was ACTUALLY programmed, not
        // what a fresh call would compute now.
        this.vgaLines = t.lines;
        vm.exports.set_vga_period(this.vgaPeriod, t.lines);
      }
      vm.exports.set_vga_phase0(this.dispatched % this.vgaPeriod);
    }
    // The quantum: a quarter of the shortest interval anything here fires at.
    // Under pitClock that is whichever of the timer and the frame is faster,
    // and the timer can be very fast once a music player has programmed it.
    // The Ultrasound's timer is a third clock, and the fastest: DOPE runs
    // it at 320us. Its period in dispatches, floored like the PIT's.
    const gp = machine.gusPeriod ? machine.gusPeriod() : 0;
    const gusInterval = gp ? Math.max(200, Math.round(gp / this.guestSeconds(1))) : Infinity;
    const shortest = Math.min(gusInterval, this.pitClock
      ? Math.min(this.timerInterval(), this.vgaPeriod || Infinity) : this.irqEvery);
    // The Sound Blaster's block end is an event, not a rate: the slice is cut
    // to land on it, so the block-done interrupt is raised at the sample the
    // block ran out on. A slice that overshoots it by a few milliseconds is a
    // hole of held sample between one single-cycle block and the next, and a
    // click every block (BRW.EXE). Whole, not quartered: the block's last
    // sample is where the slice should end, and the next slice is cut again.
    const sbLeft = machine.sbSecondsLeft ? machine.sbSecondsLeft() : 0;
    const sbInterval = sbLeft > 0 ? Math.max(200, Math.ceil(sbLeft / this.guestSeconds(1))) : Infinity;
    const probeDeadline = machine.sbProbeDeadline ? machine.sbProbeDeadline(this.guestSeconds(1)) : Infinity;
    const probeInterval = Math.max(1, probeDeadline - this.dispatched);
    // THE QUANTUM IS ANCHORED TO THE ABSOLUTE DISPATCH COUNT, NOT TO THE LAST
    // HANDBACK. Everything a slice boundary decides -- when an armed IRQ is
    // delivered, which guest instant the Sound Blaster's DMA is read at, where
    // the audio for the slice is rendered from -- is decided at a handback, so
    // a run that takes ONE extra handback has every later boundary shifted by
    // that slice's unspent remainder, for the rest of the program. An extra
    // handback is not a hypothetical: it is exactly what the region JIT
    // removes (a self-loop whose back edge the compiler could not resolve
    // handed back once per iteration; the region does not) and exactly what
    // installing one costs (the head has to be compiled again). Measured on
    // DREAM.EXE: the interpreter took one early exit at 100:7f3 every ~190,000
    // dispatches and the region absorbed it, so from the install on the two
    // arms' boundaries never coincided again, the timer IRQ landed on a
    // different instruction and the frame diverged by 180 pixels with neither
    // arm computing anything wrong.
    //
    // Cutting the slice at the next multiple of the quantum instead makes the
    // boundaries a function of the dispatch clock alone: an extra handback
    // costs one short slice and the grid RE-SYNCS at the next lattice point.
    // The quantum itself is derived from the guest's own timer programming, so
    // it is the same number in both arms.
    //
    // AND IT IS OPT-IN, because it is not a free rewrite of the clock. Where
    // the interpreter hands back early is not rare, so anchoring the grid moves
    // the boundaries of a plain interpreter run too: measured over six demos at
    // 80M dispatches with the JIT off, all six rendered a different wav than
    // main did. That is a change to what the emulator plays, and it does not
    // belong in the shipped default for the sake of a flag that is off. So the
    // run loop keeps main's per-slice quantum unless `latticeClock` asks
    // otherwise, and the JIT harnesses turn it on for BOTH arms -- which is the
    // only configuration in which the comparison means anything, since an arm
    // that anchors its grid and an arm that does not have different clocks
    // before the JIT does anything at all.
    const quantum = Math.min(this.slice, Math.max(1, Math.floor(shortest / 4)));
    // THE SCHEDULE. Everything above computes how often something is due; this
    // computes WHEN THE NEXT ONE IS, as an absolute dispatch count, and cuts the
    // slice to land on it.
    //
    // The difference is the whole of this section. A quantum says "hand back at
    // least this often" and leaves the actual handback wherever the guest's own
    // early exits put it, so an interrupt goes in at the first handback AFTER it
    // was due -- and how far after is a property of the code cache, not of the
    // guest. Fold a self-loop and the handbacks thin out; the interrupt then
    // lands somewhere else in guest time, with nothing about the guest changed.
    // Measured on DADEMO3 at 80M: 46,340 handbacks against 28,209, identical
    // frame, identical dispatch count, identical guest seconds, and 610 of its
    // 645 injected vectors at a different dispatch count -- the first at
    // 10,412,089 against 10,412,065, both interrupting 8:b2e9 at t=1.0398.
    // Its timer ISR is what drives its GUS playback, so the wav moved.
    //
    // A due date is a number both arms compute from the same state, so the cut
    // is the same in both, so the injection is the same in both. What made the
    // first attempt at this (documented in the quantum comment above) collapse
    // was reading a due date as "time until the next event" for events that are
    // CONDITIONAL: an interrupt nobody hooked never advances its `last` mark,
    // the remaining time goes negative, and every later slice pins at the floor.
    // `due()` takes only dates in the FUTURE, so an overdue conditional event
    // simply stops constraining the slice and is retried at the next stop --
    // which is what a real line held off by a cleared IF does anyway.
    //
    // The render lattice is quoted off the EVENTS, not off `this.slice`. The
    // slice is a host budget -- how long the run loop is willing to stay inside
    // wasm -- and letting it into the lattice would make what the guest hears a
    // function of a knob that exists for the host's benefit. `quantum` still
    // caps the budget below, so a small --slice still hands back sooner; it
    // just no longer re-quantizes the audio while it does.
    const grain = Math.max(1, Math.floor(shortest / 4));
    // The lattice point AT the odometer, not the one after it, when the
    // odometer sits exactly on one: only an early handback can (a budget stop
    // ends past its date, see `atStop`), and that point has not been reached.
    // BRW jit-sepc handed back early on 89,250,000 and the old floor+grain
    // skipped that stop, so the arms stopped on different dates from there.
    // The earliest date not yet reached: the odometer itself unless the last
    // handback REACHED it (a machine cut that ended exactly on its stop).
    const from = Math.max(this.dispatched, this.reachedAt + 1);
    let stopAt = Math.ceil(from / grain) * grain || grain;
    // `>=`, not `>`: a date equal to the odometer is one an EARLY handback
    // landed on exactly (see `atStop` below), and it has not been reached yet.
    // Cutting the next slice to it gives a budget of 1, so the guest runs on to
    // its next block transfer and stops where an arm that never handed back
    // early stops. The one handback that REACHED a date equal to the odometer
    // is a machine cut ending exactly on its stop; `from` skips that date.
    const due = (at) => { if (at >= from && at < stopAt) stopAt = at; };
    // The Sound Blaster block's last sample (already a date, not a rate).
    // OVERDUE is clamped to the odometer: a block can overshoot a date by
    // thousands of dispatches (BRW.EXE: 16,398 at 160,191,298, in every arm),
    // and a block end that fell inside that overshoot used to be skipped by
    // `due()` and then rendered at whichever handback came next -- the
    // interpreter's next stop, or a region's early exit 3.5k dispatches
    // sooner. Cut to the odometer, the next slice has a budget of 1 and both
    // arms render it at the same transfer. Only this date: a timer nobody
    // hooked stays overdue forever, and clamping it would make every slice 1.
    if (sbInterval !== Infinity) due(this.irqSchedule ? Math.max(this.audioAt + sbInterval, from) : this.audioAt + sbInterval);
    // The timer, the keyboard and the vertical retrace, each on the cadence its
    // own rung below tests -- written once here and once there would drift, so
    // these read the same expressions.
    due(this.lastIrq + this.timerInterval());
    due(this.lastKbIrq + this.kbInterval());
    // The end of the run, when a driver set one. Without it a run stops at the
    // first handback past its budget, and where that falls is a property of the
    // code cache: brainbug's last slice used to end on an IRET handback at
    // 44,061,077, and once IRET stopped handing back it ran on to the next date
    // at 44,075,091 and photographed a different frame with every interrupt
    // delivered to the same instruction in both arms.
    if (this.endAt) due(this.endAt);
    // The driver's next scripted input (dos-app-run.js --input). Fired between
    // steps, a key used to arrive at whichever handback came first past its
    // time: an early exit in one arm and not in the other (Tyrian 46 s, a loop
    // function that ran through L1's early handback at 1ff:620) and the
    // keyboard IRQ went in 71k dispatches later. A date, so every arm hands
    // back on the same transfer and sees the key there.
    if (this.inputAt) due(this.inputAt);
    if (this.vgaPeriod) due((this.vgaFrame + 1) * this.vgaPeriod);
    // The BIOS tick word, and with it the PIT phase a `latch`/`in 40h` reads
    // back. This one is not an interrupt at all and is here for the same
    // reason: it is a number the guest can read, so where it changes has to be
    // a date and not a handback. BLIQ.EXE is the case -- it reprograms channel
    // 0, so what it reads back decides the interval it runs at, and with the
    // phase advanced at every handback the two arms read different counts and
    // ran their timers at different rates from there on.
    const tickUnit = this.dispatchesPerTick / (this.tickScale || 1);
    due(Math.round(Math.ceil(from / tickUnit) * tickUnit));
    due(probeDeadline);
    const budget = this.irqSchedule
      ? Math.max(1, Math.min(this.slice, stopAt - this.dispatched))
      : Math.min(probeInterval, (this.latticeClock
        ? Math.min(quantum - (this.dispatched % quantum), sbInterval)
        : Math.min(quantum, sbInterval)));
    // So a port write inside the slice can say when it happened (audioNow).
    machine.sliceStart = this.dispatched;
    machine.sliceBudget = budget;
    // Whether an IRET that re-enables interrupts has to stop here: see the
    // IRET handlers in emit.js. Only the Sound Blaster's port-armed line is
    // delivered off the schedule, so only it needs the boundary.
    if (vm.exports.set_irqwant) vm.exports.set_irqwant(machine.sbForced && machine.sbForced() ? 1 : 0);
    // ...and whether the guest's IF-enable boundaries have to stop here for a
    // timer IRQ held for IF (emit.js `sti`/CONT, `popf`, `iret`). Separate
    // from $irqwant so the Sound Blaster's port-armed line keeps exactly the
    // boundaries it had. Schedule only: without it every handback is a stop.
    // $ifarm starts every slice down; only an `sti` inside it raises it.
    if (vm.exports.set_irqpend) vm.exports.set_irqpend(this.irqSchedule && this.timerPending ? 1 : 0);
    if (vm.exports.set_ifarm) vm.exports.set_ifarm(0);
    // Unresolved direct edges resolve through the jump table (emit.js GO) --
    // not while single-stepping: a oneInsn block leaves its branch targets
    // unresolved so that the handback after one instruction can raise INT 1,
    // and a table hit would run on into cached code instead. Not under
    // --no-cache either, where a handback recompiles and a hit would not.
    if (vm.exports.set_edgelook) {
      vm.exports.set_edgelook(this.edgeLookup && !stepping && !this.cache.noCache
        ? (this.cache.volResOn ? 3 : 1) : 0);
    }
    // What $intfast answers from (emit.js): the tick count the host's own
    // INT 21h AH=2Ch reads, the PSP its pspSaveStack stamps, and the mouse its
    // INT 33h AX=3 reports. None of them moves inside a slice. Off while
    // anything watches the host's INT service, since an answered call never
    // reaches it; the mouse read also waits out a held button, which a scripted
    // click releases by counting reads between slices.
    //
    // ...and two polls a menu loop makes on every pass: INT 21h AH=0Bh (is a
    // key waiting: the key queue and the pending extended scan, unless the
    // autoKey poll could manufacture one) and INT 33h AX=0Bh (motion since
    // the last read, answered only while it is zero). Scorched Earth's menus
    // ask both on every pass, 15,000 times each in 20M dispatches.
    // INT 21h AH=42h and the VCPI DE0C switch (fix 33) answer from tables
    // the machine writes here and reads back after the slice. Not while
    // anything traces the host's calls or the oracle's deliveries.
    this.fastArmed = false;
    let vcpiWrap = false, vcpiArmed = false, seek = false;
    if (vm.exports.set_vcpi_fast) {
      const quiet = !this.hooks.onInt && !(this.smcSites && this.cache.watch.length)
        && !machine.logging && machine.mem.byteOffset === 0 && !pagingHooks().exception;
      const vcpi = quiet && VCPI_FAST && this.vcpiFast !== false && !!machine.vcpi;
      if (machine.seeks !== this.seeksSeen) { this.seeksSeen = machine.seeks; this.seekUntil = this.handbacks + SEEK_WARM; }
      seek = FAST_SEEK && this.fastSeek !== false && this.handbacks < this.seekUntil;
      this.fastArmed = quiet && (vcpi || (this.intFast && seek));
      vcpiArmed = vcpi;
      if (this.fastArmed) machine.fastPrepare(this.cache.spaces, this.cache.spacesGen);
      // A real-mode slice of a VCPI client runs under runPaged's restart
      // mark too, so the DE0C into protected mode runs on into paged code.
      vcpiWrap = vcpi && !paging && !uopEnter && !stepping && !!entry;
      vm.exports.set_vcpi_fast(vcpi ? 3 | (paging || vcpiWrap ? 4 : 0) : 0);
    }
    if (vm.exports.set_intfast) {
      // Paged slices too: $intfast answers only in real mode, which a paged
      // slice reaches through the VCPI switch.
      const on = this.intFast && !this.hooks.onInt && !(this.smcSites && this.cache.watch.length);
      const m = machine.mouse;
      vm.exports.set_dosticks(machine.ticks >>> 0);
      vm.exports.set_curpsp(machine.curPsp & 0xFFFF);
      vm.exports.set_mousex(m.x); vm.exports.set_mousey(m.y); vm.exports.set_mousebtn(m.buttons);
      vm.exports.set_intfast(on ? (1 | (m.buttons ? 0 : 2)
        | (machine.autoKey ? 0 : 4 | (machine.keys.length || machine.dosExtScan !== null ? 16 : 0))
        | (m.dx === 0 && m.dy === 0 ? 8 : 0) | (this.fastArmed && seek && !machine.picLine(0x21) ? 32 : 0)) : 0);
    }
    if (paging) {
      if (!this.pagedRun(entry, budget, stepping)) {
        this.cache.unimplemented.set(ip, true);
        return 'unimplemented';
      }
    }
    else if (uopEnter) vm.exports.set_steps(uopEnter(vm, budget));
    else if (vcpiWrap) this.runPaged(entry, budget);
    else vm.exports.run(entry, budget);
    if (!paging && !stepping && this.uop && this.uopAlign) this.uopChain(!!uopEnter, cs, codeBase, mask, d32, ip32);
    // $left is -1 when the slice ran to exhaustion and holds the unspent budget
    // when a handler handed control back early. Billing the slice either way
    // makes a demo that bounces off an unresolved jump every few instructions
    // look like it burned the whole budget.
    // A slice the machine cut short (Machine.endSlice, to get an armed IRQ to
    // the guest promptly) reports $left as -1 like an exhausted one, so ask for
    // the count it saved on the way out rather than billing the whole budget.
    const cut = this.machine.takeSliceCut ? this.machine.takeSliceCut() : -1;
    if (vm.exports.get_mousereads) {
      machine.mouse.reads += vm.exports.get_mousereads();
      vm.exports.set_mousereads(0);
    }
    // Bill the steps actually charged, overshoot included. $next charges a step
    // BEFORE it runs a handler and a block only tests the budget at its
    // transfer, so an exhausted slice ends with $steps a few below zero -- the
    // ops the guest ran past the quantum. Billing the quantum alone dropped
    // that overshoot, and it is a different size in a region (a chunk of ops
    // billed at once before a transfer, the whole body on a `--once` exit) than
    // under the interpreter (one block). The emulated clock is the dispatch
    // count, so two arms doing IDENTICAL guest work drifted apart by thousands
    // of dispatches (ADDY_II: -4356 at 4.7M with the same registers and
    // counters), the timer IRQ landed on a different instruction, and the
    // frame diverged with nothing wrong in either arm. $steps is read directly:
    // $left is the same value on every exit that writes it, and the sentinel
    // -1 it starts at cannot tell "exhausted" from "one op past".
    const left = cut >= 0 ? cut : vm.raw('steps');
    this.dispatched += budget - left;
    this.handbacks++;
    // The transfer helper validates before stack/register mutation. Ordinary
    // protected exception delivery is not complete, so a rejected operation
    // stops explicitly rather than fabricating a guest exception or continuing
    // with a system descriptor misread as code. Do not deliver IRQ/TF after it.
    if (vm.exports.mget_pm_xfer_stop && vm.exports.mget_pm_xfer_stop()) {
      const reason = vm.exports.mget_pm_xfer_stop() >>> 0;
      const names = require('./pm-transfer').STOP;
      this.protectedTransferStop = {
        reason, reasonName: Object.keys(names).find(k => names[k] === reason) || 'unknown',
        selector: vm.exports.mget_pm_xfer_sel() >>> 0,
        cs: vm.get('cs'), blockIp: vm.get('gip'),
        exceptionDelivered: false,
      };
      return;
    }
    // A protected-mode delivery or IRET the module posted instead of building
    // (paging-exec.js serviceRequest). The guest is at the handler, or at the
    // outer ring, before anything below raises a vector.
    if (this.fastArmed) this.ints += machine.fastCollect();
    // The mode the slice ENDED in: the VCPI switch may have moved it.
    const pagingEnd = vcpiArmed ? vm.exports.get_cr0() < 0 : paging;
    if (!pagingEnd) this.pmService();
    // Did this handback reach the date the slice was cut to, or is it one the
    // guest caused on its way past -- an unresolved jump, a store into compiled
    // code, a port write? Only the first kind is a point on the clock, and only
    // the first kind may do the clock's work. A handback of the second kind is
    // at a dispatch count that depends on what is in the code cache, so an
    // interrupt delivered there or an audio chunk rendered there carries that
    // dependence into what the guest hears. It is billed, it is counted, and
    // then the next slice is cut to the same date again -- so the two arms meet
    // at that date whatever either did in between.
    // STRICTLY PAST THE DATE. The budget is tested as `$steps < 0` at a block
    // transfer, so a slice that spent it always ends at least one dispatch
    // beyond the date; landing exactly ON it is an early handback that happened
    // to coincide. BRW.EXE's region 0x423a did that at a side exit (8:4299,
    // `left` 0) and the timer went in there, three ops before the interpreter's
    // loop head -- 116 interrupts on different instructions by 330.6M and a
    // different frame at 500M. A slice the machine cut (a port write) is the
    // guest's own instant and keeps the old test.
    const atStop = !this.irqSchedule || this.dispatched > stopAt
      || (cut >= 0 && this.dispatched >= stopAt);
    // THE CLOCK READS THE DATE, NOT THE ODOMETER. A slice cut to a date still
    // overshoots it: a block only tests its budget at its transfer, so the
    // handback is a few ops past, and how few is a property of the block that
    // happened to be running -- the interpreter's block and a folded loop's
    // iteration are the same guest instructions but not always the same number
    // of billed steps, and measured on DADEMO3 the two arms overshot by one
    // single op. Marking every clock event at `dispatched` writes that op into
    // the next date, and the one after, until the two arms are delivering
    // interrupts to different instructions. Marking them at the date leaves the
    // overshoot where it belongs -- billed to the window it ran in, which is
    // the next one -- and every later date is the same number in every arm.
    const clockAt = atStop && this.irqSchedule ? stopAt : this.dispatched;
    if (atStop && this.irqSchedule) this.reachedAt = stopAt;
    this.lastAtStop = atStop;
    // The retrace IRQ is the rising edge of the bit the port reports, so it is
    // armed when the dispatch count crosses into a new frame -- the interrupt
    // and the status the guest polls come from ONE clock. It is delivered at
    // the next handback (interrupts only go in at instruction boundaries) and
    // stays armed until the rung below fires it or finds nobody listening.
    // Only at a stop: an early handback ON a frame edge has not reached it,
    // and arming the edge there consumes the date `due()` would keep.
    if (this.vgaPeriod && atStop) {
      const frame = Math.floor(clockAt / this.vgaPeriod);
      if (frame !== this.vgaFrame) { this.vgaFrame = frame; this.retraceEdge = true; }
    }
    if (vm.exports.get_vga_reads) {
      machine.clock.retrace += vm.exports.get_vga_reads();
      vm.exports.set_vga_reads(0);
    }
    if (this.hooks.afterSlice) this.hooks.afterSlice({ left, dispatched: this.dispatched, cs, ip });

    // A block that patched its own code hands back with $smc set. The block it
    // patched is the one it was about to fall into, so that is the cache entry
    // to drop -- a full flush would be correct too, and would re-decode the
    // whole program on every Turbo Pascal BIOS call.
    //
    // $smc = 2 is the other kind, and the broad one: some store landed in a
    // paragraph that had already been compiled. That is a packed program
    // unpacking itself, so everything compiled from before the unpack is stale
    // and goes.
    // ...and the debug exception it owes, delivered the way the hardware does:
    // AFTER the instruction, and only if that instruction left TF standing. An
    // `int n` clears TF as part of taking its own vector, and the single-step
    // trap is suppressed for exactly that reason -- otherwise every INT under a
    // debugger would trap twice.
    if (stepping && (vm.get('flags') & (1 << isa.F.TF))) {
      this.traps++;
      this.raise(1, 'trap');
    }
    // What ended this slice. Read before anything below raises a vector, which
    // moves cs:gip into a handler. An `int n` shows as a stop at the stub
    // f000:1NN with AH still holding the function the guest asked for; a
    // `cut` is Machine.endSlice (a port write that armed an IRQ); a slice
    // that spent its budget is a `date` when it reached the schedule's stop
    // and `budget` when a host cap ended it first; anything else with budget
    // left is `early` -- an unresolved transfer or an uncompiled target.
    // ...and whether it ended on the guest's own IF-enable boundary, read here
    // for the same reason (the rungs below raise vectors). Only these exits
    // are such a boundary (IF-ENABLE-DESIGN.md section 3):
    //   ifen  -- jmp_ifen after an arming STI's follower (emit.js);
    //   popf  -- POPF loaded IF=1 with an IRQ pending (or TF: same boundary);
    //   iret  -- IRET, likewise (its lookup miss names it too, and is still
    //            the boundary right after the IRET);
    //   edge/ret/indirect/far32 WITH $ifarm up -- the STI's follower was itself
    //            a transfer, and its CONT refused on $ifarm: the boundary is
    //            that transfer's target.
    // Not `end`: an armed `end` is the trap flag's one-instruction block or an
    // unimplemented follower, i.e. INSIDE the shadow. HLT is `end` too, and is
    // left for a later cut (see CANDIDATE.md). $ifarm is dropped here whatever
    // happens: it never outlives the boundary it was raised for.
    const endWhy = vm.raw('exitwhy');
    const armed = vm.exports.get_ifarm ? vm.raw('ifarm') : 0;
    if (armed) vm.set('ifarm', 0);
    const ifenExit = endWhy === EXIT_WHY.ifen || endWhy === EXIT_WHY.popf || endWhy === EXIT_WHY.iret
      || (armed !== 0 && (endWhy === EXIT_WHY.edge || endWhy === EXIT_WHY.syn || endWhy === EXIT_WHY.ret
        || endWhy === EXIT_WHY.indirect || endWhy === EXIT_WHY.far32));
    // An eligible delivery instant: an EARLY handback (budget left; a stop
    // keeps the stop's own rungs and clockAt) on such a boundary, IF=1 there,
    // a timer IRQ pending, not single-stepping (the trap owns that handback)
    // and not a port-write cut (the Sound Blaster's own instant).
    const ifen = this.irqSchedule && this.timerPending && ifenExit && !atStop && left >= 0
      && cut < 0 && !stepping && (vm.get('flags') & 0x200) !== 0;
    const endCs = vm.get('cs');
    const endGip = vm.get('gip');
    let exitKind = stepping ? EXIT_CODE.trap
      : endCs === STUB_SEG && endGip >= STUB_OFF && endGip < STUB_OFF + 256
        ? EXIT_INT + ((endGip & 0xFF) << 8) + ((vm.get('ax') >> 8) & 0xFF)
        : cut >= 0 ? EXIT_CODE.cut
          : left < 0 ? (atStop ? EXIT_CODE.date : EXIT_CODE.budget)
            : ((why) => EXIT_EARLY + (WHY_NAME[why] ? why : 0xFFFF))(vm.raw('exitwhy'));
    vm.set('exitwhy', 0);
    if (vm.raw('smc')) {
      const kind = vm.raw('smc');
      vm.set('smc', 0);
      const lo = vm.exports.get_smclo() >>> 0, hi = vm.exports.get_smchi() >>> 0;
      exitKind = kind === 1 ? EXIT_CODE.smc1 : EXIT_CODE.smc2;
      if (kind === 2) {
        // An operand rewritten in place leaves every cached program standing
        // and counts for nothing towards volatility; see repairOperands. The
        // shadow return stack is still emptied when anything is volatile: a
        // scratch block is never in byPara, so its copy of the operand is
        // stale, and a `ret` into it would run the old value.
        exitKind = this.codeStored(lo, hi, pagingEnd);
        this.cache.siteRange.set(((vm.exports.get_csb() + vm.get('gip')) & 0xFFFFF) >>> 0, [lo, hi]);
      } else this.benignPatch(vm.get('cs'), vm.get('gip'), vm.exports.get_csb(), lo, hi);
      this.smcBreaks++;
      if (this.smcSites) {
        const hex = (n) => n.toString(16);
        const key = kind === 2
          // The cs:ip is where the slice STOPPED, which for a store followed by
          // an `int n` is the one-byte stub -- `f000:1NN` names the vector and
          // not the writer. The slice's own entry is the block that did it, so
          // both are printed when they differ.
          ? `${hex(vm.get('cs'))}:${hex(vm.get('gip'))} wrote ${hex(lo)}-${hex(hi)}`
            + ((vm.get('cs') !== cs || vm.get('gip') !== ip)
              ? ` (slice from ${hex(cs)}:${hex(ip)})` : '')
          // A kind-1 break carries no range of its own: what benignPatch
          // judged it against is the site's last kind-2 range, if it ever
          // had one, and that is worth seeing when a site refuses to retire.
          : `${hex(vm.get('cs'))}:${hex(vm.get('gip'))} patched its own next block`
            + ((r) => (r ? ` (judged against its ${hex(r[0])}-${hex(r[1])})` : ''))(
              this.cache.siteRange.get(((vm.exports.get_csb() + vm.get('gip')) & 0xFFFFF) >>> 0));
        this.smcSites.set(key, (this.smcSites.get(key) || 0) + 1);
      }
    }
    this.exitCounts.set(exitKind, (this.exitCounts.get(exitKind) || 0) + 1);
    if (exitKind >= EXIT_EARLY && exitKind < EXIT_INT) {
      const at = endCs * 0x100000000 + (vm.get('gip') >>> 0);
      this.earlySites.set(at, (this.earlySites.get(at) || 0) + 1);
    }

    // Time moves with work, not with the wall clock: a demo that spins on the
    // BIOS tick has to see it advance, and a wall clock would make a headless
    // run's speed change what the guest computes.
    //
    // Note WHAT it moves with: guest WORK, not handbacks. A handback is not a
    // unit of anything -- this corpus ranges from 31 dispatches per handback to
    // 1.4M -- so a tick per handback runs the guest clock five orders of
    // magnitude apart between two programs. Turbo Pascal's CRT unit is what
    // makes that fatal rather than merely wrong: it times a calibration loop
    // against the tick word at 0040:006C and divides by what it counted, so a
    // clock that ticks every few hundred instructions makes the count zero and
    // the division by zero is runtime error 200. BIOLAN, BRIAN, CREATION and
    // DIGILAB all died there. 550,000 dispatches to a 55ms tick is a 10-MIPS
    // machine, which is a fast 486 -- the part these were written for.
    // ...and it moves at the dates, for the reason `clockAt` gives: the phase
    // this writes is what `pitCount` answers a port read with, so advancing it
    // at every handback makes a PIT read a function of the code cache.
    if (atStop) {
      machine.setClock(clockAt / this.dispatchesPerTick * this.tickScale,
        clockAt, this.tickScale / this.dispatchesPerTick);
    }
    // The sound card and the speaker move with the same clock: the samples a
    // running transfer consumed over this slice, rendered if a host is
    // listening. This is also what completes a block (see Machine.sbDue).
    // ...AND UNDER `latticeClock`, ON THE LATTICE, FOR THE SAME REASON THE
    // SLICE IS. Rendering is where the Sound Blaster's DMA is FETCHED, and it
    // reads whatever the guest's double buffer holds at that instant -- so a
    // run that hands back an extra time renders one chunk in two halves and
    // reads the buffer at a guest instant the other run never sampled. Pinning
    // the render to a quantum crossing makes both the chunk boundaries and the
    // fetch instants a function of the dispatch count alone, which is also what
    // makes the sample grid come out identical without any change to audio.js:
    // `advance` is fed the same `spent` at the same absolute counts in both
    // arms. DREAM.EXE is the case -- with the boundaries aligned its frame and
    // pixel count matched exactly and only the wav still differed, because the
    // interpreter's extra early exit at 100:842 split one render in two.
    //
    // THE SECOND TERM IS NOT OPTIONAL AND IS NOT `left`. `audioAdvance` is what
    // COMPLETES a transfer block (Machine.sbDue), so a render deferred past the
    // block's end holds its interrupt back with it. The first version of this
    // asked whether the SB deadline had CUT the slice (`sbCut && left < 0`),
    // which is a question about where the run loop happened to hand back --
    // exactly the dependency being removed -- and it silently dropped the
    // render whenever the slice ended early for any other reason. BLIQ.EXE then
    // completed half its blocks: 2906 interrupts fell to 1481, 180,353
    // handbacks to 70,856, and its picture went from 5808 non-black pixels to a
    // black screen. So ask the deadline itself instead: `sbInterval` is how
    // many dispatches the running block has left, measured from the last
    // render, so `dispatched - audioAt >= sbInterval` means the block's last
    // sample is behind us. That is a function of the transfer and the guest
    // clock, and of nothing about the cut.
    // Under the schedule, STRICTLY past the block's end, for the same reason
    // `atStop` is strict: an early handback that lands exactly on the block's
    // last sample has not reached it. Rendering there consumed the date (audioAt
    // := it) while the interrupt waited for the next real stop, so BRW.EXE's
    // interpreter-only run took its Sound Blaster interrupts hundreds of
    // dispatches late once `atStop` stopped counting such handbacks. Left
    // alone, `due()` keeps the date and the next slice reaches it.
    const sbDueNow = sbInterval !== Infinity && (this.irqSchedule
      ? this.dispatched - this.audioAt > sbInterval
      : this.dispatched - this.audioAt >= sbInterval);
    // Under the schedule this is simply "did we reach a stop": the render
    // lattice is one of the dates the slice is cut to, and the block's end is
    // another -- overdue ones included, see `due` -- so both of the old
    // clauses are already in `stopAt`. `sbDueNow` no longer renders here: at
    // an early handback it stamped audioAt with the ODOMETER, which is where
    // the code cache happened to hand back, not a date.
    if (machine.audioAdvance && (this.irqSchedule
      ? atStop
      : (!this.latticeClock
        || Math.floor(this.dispatched / quantum) > Math.floor(this.audioAt / quantum)
        || sbDueNow))) {
      const spent = this.irqSchedule ? clockAt - this.audioAt
        : (this.latticeClock ? this.dispatched - this.audioAt : budget - left);
      this.audioAt = this.irqSchedule ? clockAt : this.dispatched;
      machine.audioAdvance(this.guestSeconds(spent), machine.sliceStart, spent);
    }
    // A rate, so it moves on the clock and not on the grid.
    if (atStop) {
      require('./mouse-callback').enqueue(machine.mouse, machine.mouse.x, machine.mouse.y, machine.mouse.buttons, this.mouse[0], this.mouse[1]);
      machine.mouse.dx += this.mouse[0];
      machine.mouse.dy += this.mouse[1];
    }

    // Deliver the timer interrupt, if the program asked to be called.
    //
    // Advancing the tick word is not the same service: a demo that hooks INT
    // 08h waits on a counter ITS handler increments, and with nothing ever
    // calling it the program spins on a value that can never change. This is
    // the one place in the cycle where the guest's cs:gip is a real instruction
    // boundary -- mid-trace it is not -- so it is the only place an interrupt
    // can be pushed in front of it.
    //
    // IF is the whole re-entrancy guard, and it is the same one the hardware
    // uses: the injected frame clears it exactly as `int` does, and the ISR's
    // own IRET puts it back.
    //
    // The rate is in guest WORK for the same reason the clock is. Once per
    // handback is not a rate at all: an ISR that ends in IRET ends its trace,
    // so the very next handback is the one it just returned on, and injecting
    // there again gives the interrupted program zero instructions between
    // interrupts. brainbug spent 30M dispatches that way -- 3.6M interrupts, 8
    // dispatches apiece, and the main loop never ran once.
    // IRQ7, the Sound Blaster. Ahead of the timer because a driver waiting on
    // it is usually spinning on a flag its own handler sets, with a timeout:
    // BLAND.EXE's MIDAS module hooks IRQ 2, 5 and 7, starts a block, and
    // unhooks all three and fails the card if none of them fires. This is a
    // block finishing, not a fixed rate, so there is no interval to respect --
    // the machine only says yes once per transfer.
    //
    // Paced, and for the same reason the timer is. An auto-init transfer
    // re-arms the moment it completes, so an unpaced block-done interrupt
    // fires on every single handback: ATTIC.EXE, once it found the card, spent
    // 100M dispatches on 539397 of them at 69 dispatches apiece and never got
    // back to its menu. A real card at 22kHz with a 4K block interrupts a few
    // times a second, which is far rarer than the timer, not more often.
    //
    // Since audio.js the block's end is an event the machine reports (sbDue:
    // the last sample went through the DMA channel at the card's own rate),
    // not an interval computed here. irqEvery stays as the floor between two
    // of them, which is what stops a driver's very short auto-init block from
    // taking every handback.
    //
    // EVERY RUNG BELOW IS GATED ON `atStop`, and the one exception says why.
    // A cadence is a date on the emulated clock and belongs at the handback the
    // slice was cut to; delivering it at whichever handback the code cache
    // happened to produce is what made the audio depend on the code cache. The
    // exception is a Sound Blaster line ARMED BY A PORT WRITE: that instant is
    // the guest's own store, Machine.endSlice already cut the slice at it to
    // get the interrupt out with a card's latency rather than a slice's, and it
    // is at the same dispatch count in every arm because the guest put it there.
    if (machine.completeSbProbe) machine.completeSbProbe(this.dispatched, this.guestSeconds(1));
    const svec = (vm.get('flags') & 0x200)
      && (machine.sbForced() || (atStop && (machine.sbDue ? machine.sbDue() : true)
        && clockAt - this.lastSbIrq >= this.irqEvery))
      ? machine.sbIrq() : 0;
    // The Ultrasound: an event the card reports (a timer, a voice reaching
    // its end, a DMA upload done), not a cadence. Its timer is the beat of
    // every GUS module player here, so it is not rate-limited the way the
    // Sound Blaster's block is; the slice above is already cut to it.
    const gvec = atStop && (vm.get('flags') & 0x200) && machine.gusIrq ? machine.gusIrq() : 0;
    // The timer is asked at a stop, as before, and at an eligible IF-enable
    // boundary (`ifen`, above) while one is pending -- the one rung allowed off
    // the schedule's stops besides the Sound Blaster's forced line, and for the
    // same reason: the instant is the guest's own instruction boundary, at the
    // same dispatch count in every arm. Keyboard, retrace and GUS would follow
    // the same pattern; this first cut does the timer only.
    const tvec = atStop || ifen ? machine.timerVector() : 0;
    // IF as this handback found it, before any rung below raises a vector.
    const ifHere = (vm.get('flags') & 0x200) !== 0;
    // A frame, not a tick: the vertical retrace comes round about 70 times a
    // second against the timer's 18.2, so it is the fastest thing here. Asked
    // for the vector up front like the Sound Blaster's, so that a rung which
    // declines to fire cannot swallow the keyboard's turn below it.
    // Since the VGA clock (see the slice above) the cadence is the frame edge
    // the status port itself reports, not a fixed irqEvery/4. An edge nobody
    // hooked is consumed here, not saved: a program that hooks IRQ2 later
    // should get its first interrupt at the next edge, not at once.
    const rvec = atStop && this.retraceEdge && (vm.get('flags') & 0x200)
      ? machine.retraceIrq() : 0;
    if (atStop && this.retraceEdge && !machine.retraceIrq()) this.retraceEdge = false;
    if (gvec) {
      this.raise(gvec, 'gus');
    } else if (svec) {
      this.lastSbIrq = clockAt;
      this.raise(svec, 'sb');
    } else if (tvec && clockAt - this.lastIrq >= this.timerInterval() && (vm.get('flags') & 0x200)) {
      // ON THE GRID, NOT WHERE THIS HANDBACK LANDED. A slice cut to a date
      // still overshoots it -- a block only tests its budget at its transfer,
      // so the handback is a few ops past the date and how few is a property of
      // the block. Marking the delivery there and adding the interval to THAT
      // carries the overshoot into the next date and the one after, so two arms
      // that overshoot differently by one single op walk apart over a run.
      // Advancing by whole intervals keeps every later date the same number in
      // every arm, which is the point of having a schedule at all.
      // At an IF-enable boundary `clockAt` is the boundary's own dispatch
      // count (not a stop, so it is `dispatched`), and the grid advance below
      // is the same expression: every later date is unchanged. No audio render
      // is added there -- renders stay on stops.
      const ti = this.timerInterval();
      this.lastIrq = this.irqSchedule
        ? this.lastIrq + Math.floor((clockAt - this.lastIrq) / ti) * ti
        : this.dispatched;
      this.timerPending = false;
      this.raise(tvec, 'timer');
    } else if (rvec) {
      this.retraceEdge = false;
      this.raise(rvec, 'retrace');
    // IRQ1. The native BIOS handler invokes an installed INT 15h keyboard
    // intercept; a program with its own INT 9 handler reads the hardware
    // and never calls the BIOS, so answering INT 16h reaches it not at all --
    // BTW.EXE sits on a sound menu having made zero INT 16h calls in 11M
    // dispatches. The machine decides whether there is anything to send and
    // leaves the scancode where port 60h will find it; here we only deliver it,
    // and only between traces where cs:gip is a real instruction boundary.
    // Slower than the timer on purpose: this is a person typing.
    } else if (atStop && clockAt - this.lastKbIrq >= this.kbInterval()
        && (vm.get('flags') & 0x200)) {
      const kvec = machine.keyboardIrq();
      if (kvec) { this.lastKbIrq = clockAt; this.raise(kvec, 'kbd'); }
    }
    // PENDING: a stop where the timer rung's condition held except for IF.
    // Decided only at a stop (a date, the same in every arm), from IF as the
    // stop found it -- a higher rung winning the stop is not "blocked by IF".
    // An unhooked timer drops it, so a stale pending cannot keep the guest's
    // POPFs handing back. An eligible boundary that found the timer unhooked
    // drops it the same way.
    if (this.irqSchedule && (atStop || ifen)) {
      const tv = machine.timerVector();
      if (!tv) this.timerPending = false;
      else if (atStop && !ifHere && clockAt - this.lastIrq >= this.timerInterval()) this.timerPending = true;
    }

    this.checkProgress(cs, ip, this.cache.refusedEntries.has(entry));
    return 'ran';
  }

  // "No progress" means the guest re-entered at the same address AND put
  // nothing new on the console AND came back with the registers it left with.
  //
  // Each of those three clauses is there because the other two were not enough.
  // The address alone: a program printing its screen one character at a time
  // hands back at the same INT 21h thunk every time, so README!.COM was cut off
  // after 201 of its characters and reported as hung while working perfectly.
  // "Nothing new on the console" has to mean the text PAGE rather than the
  // teletype counter, because a program storing straight into B800 never calls
  // INT 21h at all. A delivered timer interrupt counts as progress on its own,
  // since an IRQ-driven demo re-enters its wait loop at one fixed address
  // forever by design -- that is what waiting on a counter LOOKS like, and
  // brainbug.exe was cut off one handback after the first interrupt it was ever
  // sent. And the registers stop the last false positive: a loop that writes
  // into a paragraph some compiled region decoded hands control back on EVERY
  // iteration, at the same address, with nothing on the console --
  // indistinguishable from a spin by address alone. IHANMUU.EXE was cut off
  // after 0.5M of 30M dispatches inside a loop whose SI and BP were advancing
  // the whole time, and runs to a full mode 13h screen without this.
  // cs and ip are the pair the slice STARTED at, and both have to be passed in:
  // by the time this runs the slice has finished and an interrupt may have been
  // pushed in front of the guest, so vm.get('gip') is the stub's offset while cs
  // is still the guest's. That mix printed CAVEIRA.COM as "stuck at 1dcd:103" --
  // the guest's segment spliced onto STUB_OFF+3, a pair the program never had,
  // and a report naming an address that never existed is worse than no report.
  checkProgress(cs, ip, refusedEntry = false) {
    // Live runs disable this detector. Avoid diagnostic reads and hashing on
    // every handback when no verdict can be produced; direct callers agree.
    if (!this.stuckLimit) return;
    const { vm, machine } = this;
    // The pair as a number. This runs on every handback and the string was
    // three allocations of it -- two toString(16) and a template -- for a value
    // only ever printed when the detector actually fires, which is once per run
    // at most. `cs` is 16 bits and `ip` can be 32, so the two go in a float
    // rather than into an int32 the shift would truncate.
    const key = cs * 0x100000000 + (ip >>> 0);
    // Anything the guest has put anywhere an observer could see it. The video
    // terms are not decoration: outside mode 3 the console count never moves,
    // so without them a program drawing a picture is judged entirely on ten
    // registers -- and a palette fade or a planar fill can run for thousands of
    // iterations with every one of them identical.
    const wrote = machine.con.written + this.irqs + machine.bytesRead
      + machine.dacWrites + machine.vga.maskWrites
      + (machine.videoMode === 3 && this.cells ? this.cells(machine.con) : 0);
    let regs = 2166136261;
    for (let i = 0; i < PROGRESS_REGS.length; i++) {
      regs = (Math.imul(regs, 16777619) ^ vm.get(PROGRESS_REGS[i])) >>> 0;
    }
    const same = key === this.lastKey && wrote === this.lastWritten && regs === this.lastRegs;
    this.stuck = same ? this.stuck + 1 : 0;
    if (!same) this.stuckSince = this.dispatched;
    this.lastKey = key;
    this.lastWritten = wrote;
    this.lastRegs = regs;
    // A handback count alone is not a measure of how long the guest has been
    // getting nowhere, because a handback is not a fixed amount of guest work
    // -- and it stopped being anything like one when far transfers started
    // resolving in wasm. The count needs a run of IDENTICAL handbacks, so it
    // was previously being reset by noise: every far transfer inside a loop
    // body handed back at its own address and put the counter back to zero.
    // Take those away and a program sitting in a perfectly ordinary timed wait
    // -- ACCIDENT.EXE polls `int 15h ah=86h` for 10ms at a time while its
    // loader works -- produces exactly the pattern the detector was written to
    // catch, and the run was cut off at 7.8M dispatches with a black screen.
    // Given 200M it draws its picture and opens both its files.
    //
    // So require the run of handbacks AND a floor of guest work under it. The
    // floor is the honest unit: it asks "has this program done nothing for a
    // while", which is the actual question, and it does not change meaning when
    // the handback rate does. It can only ever turn a stuck verdict into a
    // pass, never the reverse, so no run that completes today starts failing.
    // ...with one exception, and it is not a heuristic: the work floor asks
    // "has this program done nothing for a while", and it is the right question
    // only for a program that is being RUN. A block whose first instruction the
    // decoder refused compiles to `end, ip` -- entering it moves the guest
    // nowhere by construction, and no amount of guest time can change that,
    // because no guest instruction is executing. The only thing that ever makes
    // one of those addresses live again is a write to its bytes, and that drops
    // the refusal (see CodeCache.invalidateRange) along with the run of
    // identical handbacks that got us here. STHINTRO.EXE is what this costs:
    // its protector derails into the interrupt vector table at 0:18c, whose
    // bytes are `63 01 00 f0` -- an ARPL the decoder will not emit in real mode
    // -- and the run then retires ONE dispatch per handback. The work floor is
    // counted in dispatches, so 20M of idleness needs 20M handbacks: 8,888,943
    // of them in a 10M-dispatch run, 90% of the wall clock, and the report says
    // "10.0M dispatches" as though the program had been running the whole time.
    const idle = this.dispatched - (this.stuckSince || 0);
    if (this.stuckLimit && this.stuck > this.stuckLimit
        && (refusedEntry || idle > this.stuckWork)) {
      this.stuckAt = `${cs.toString(16)}:${(ip >>> 0).toString(16)}`;
    }
  }

  // An early handback landing exactly ON the run's end date has not reached
  // it (see atStop); one more slice, of budget 1, takes the run past it.
  owesEnd(budget) {
    return this.irqSchedule && !this.lastAtStop && this.dispatched === budget;
  }

  // Run until the budget is spent or the program is finished. The headless
  // driver's whole loop; the browser one calls step() instead so it can hand
  // the thread back between chunks.
  runUntil(budget) {
    this.endAt = budget;
    while ((this.dispatched < budget || this.owesEnd(budget)) && !this.done) this.step();
    return this;
  }

  // A block ended at a store through CS because the decoder took that for a
  // program editing its own instruction stream. Drop the block it landed in --
  // and notice whether there was one.
  //
  // Getting here at all means the store did NOT land in a paragraph anything
  // had compiled: $wr8 tests that itself and would have set $smc=2, which is a
  // different branch. That is NOT the same as "the store writes data" -- code
  // that has not been compiled yet is still code, which is what a Turbo Pascal
  // overlay is. See PATCH_MISSES: this counter measures cost, and the count
  // says nothing about which kind of store it is counting.
  //
  // Note also that this method destroys its own evidence. It invalidates as it
  // counts, so the next store at the same site is guaranteed to miss too. Do
  // not be tempted to read a long run of misses as increasing confidence; it
  // is the mechanism talking to itself.
  //
  // The safety net underneath is the broad one: $smc=2 still watches every
  // store against the paragraphs that HAVE been compiled, so a write that
  // reaches live code is still caught after a retirement. What is given up is
  // only the tighter cut for code compiled after the write.
  benignPatch(cs, ip, csb, lo, hi) {
    // A store into the bytes just AHEAD of the program counter is an
    // instruction-stream patch whatever the compiled-code bitmap says, so it
    // is never a candidate for retirement. $smc=1 only proves the target was
    // not compiled AT THIS MOMENT, and for a patch that runs the moment the
    // block is entered that is a race, not a verdict: Turbo Pascal's Intr
    // writes the operand byte of an INT 0x1F bytes further on and then falls
    // straight into it. Retiring that site leaves the INT carrying whatever
    // byte the previous call left, which is how BLIQ.EXE's subfiles ended up
    // executing INT 0 and printing "Runtime error 200".
    //
    // ...judged against the range THIS SITE's stores last dirtied, when it
    // last broke as kind 2. A kind-1 break records no range of its own --
    // $wr8 writes $smclo/$smchi only when it finds a code bit -- so the
    // globals hold whatever the last kind-2 store anywhere left there. That
    // used to be what this test read, and it worked for the Turbo Pascal
    // case by accident: Intr() alternates kind 2 (the INT was compiled, the
    // store dropped it) with kind 1 (not yet recompiled), so the stale range
    // was usually its own. It failed the moment another site's range sat
    // ahead of a program counter: CYCLE's mixer ends with a store through CS
    // into a variable at offset 0, and a range some other store left 0xcb
    // bytes ahead of it kept the site from ever retiring -- 66,010 handbacks
    // in 60M dispatches, one per interrupt.
    const pc = ((csb + ip) & 0xFFFFF) >>> 0;
    const own = this.cache.siteRange.get(pc);
    if (own && own[1] >= pc && own[0] < pc + PATCH_AHEAD) return;
    // No invalidate here, and the reason is the flag itself. $smc is 1 only
    // when $wr8 declined to make it 2, and $wr8 makes it 2 for any store
    // landing in a paragraph some compiled region decoded -- every width, since
    // $wr16 and $wr32 are built out of $wr8. So `1` is a proof, not a guess:
    // this store touched no compiled code. Dropping the block we are about to
    // fall into therefore cannot be dropping a block the store changed; it
    // recompiles it into the identical words, because the only input to the
    // decode that ever varies is `benign` membership, which changes on the
    // retirement path below and is invalidated there.
    //
    // That dead recompile was the whole storm. COMPCODE.EXE keeps a dword
    // variable in its code segment (`cs: mov [0x656], eax` at 110:12), which
    // cuts the block at every store and paid a full re-decode for each one:
    // 366344 breaks, 366712 traces and 170MB of arena before it retired 18
    // sites, and it never reached the picture it draws.
    //
    // The invalidate predates the 1/2 split, when a break could not say which
    // kind it was and dropping the block was the only safe answer. It can say
    // now.
    // Keyed by the linear address of the store, not by its offset: see the
    // benign note in decode.js for the Turbo Pascal case where four copies of
    // one runtime, loaded at four bases, shared a single verdict at offset
    // 0x46 and three of them then executed a stale INT operand byte.
    const site = ((csb + ip) & 0xFFFFF) >>> 0;
    const n = (this.cache.patchMisses.get(site) || 0) + 1;
    this.cache.patchMisses.set(site, n);
    if (n === PATCH_MISSES) {
      this.cache.benign.add(site); this.cache.benignGen++; this.cache.volReset();
      // The compiled copy still carries the cut, so drop it: the block the
      // store sits in has to be re-decoded for the suppression to take effect.
      this.cache.invalidate(cs, ip, csb);
      this.cache.flush();
    }
  }

  stats() {
    return {
      dispatched: this.dispatched, handbacks: this.handbacks, ints: this.ints,
      intsFast: this.vm.exports.get_intfastn ? this.vm.exports.get_intfastn() : 0,
      irqs: this.irqs, smcBreaks: this.smcBreaks, smcPatched: this.cache.patched, smcFastRepairs: this.cache.fastRepairs, stuckAt: this.stuckAt,
      smcSites: this.smcSites, retiredPatches: this.cache.benign.size,
      exitKinds: Object.fromEntries(this.exitKinds),
      earlySites: [...this.earlySites].sort((a, b) => b[1] - a[1]).slice(0, 8)
        .map(([k, n]) => [`${Math.floor(k / 0x100000000).toString(16)}:${(k % 0x100000000).toString(16)}`, n]),
      repairWhy: this.cache.repairWhy,
      traps: this.traps, icebps: this.icebps,
      blockedOn32: this.blockedOn32 === undefined ? null : this.blockedOn32,
      badSelector: this.badSelector === undefined ? null : this.badSelector,
      protectedTransferStop: this.protectedTransferStop ?? null,
      compiles: this.cache.compiles, compiledWords: this.cache.compiledWords,
      deadFlagsDropped: this.cache.deadFlagsDropped,
      tracedBlocks: this.cache.tracedBlocks,
      spinBlocks: this.cache.spinBlocks,
      specOps: this.cache.specOps,
      treeFolds: this.cache.treeFolds,
      arenaResets: this.cache.arenaResets, unimplemented: this.cache.unimplemented,
      crossLinks: this.cache.crossLinks, unlinks: this.cache.unlinks,
      regions: this.cache.regions, jtab: this.cache.jtab,
      // Volatile code: [paragraphs volatile now, uncached compiles, promotions,
      // demotions, compiles that ran with their code bits down, exits linked
      // straight into cached blocks, compiles reused from an identical one].
      volatile: [this.cache.volList.length, this.cache.volatileCompiles,
        this.cache.promotions, this.cache.demotions,
        this.cache.volatilePure, this.cache.volatileLinks, this.cache.volatileReuses],
      // Resident volatile compiles: [guard hits in wasm, misses at a known
      // site, misses with no site, installs, table resets, host-side hits,
      // entries the scratch path took, operand patches installed, bytes left
      // out of the compare].
      volResident: [...this.cache.volResCounts(), this.cache.volResInstalls, this.cache.volResResets,
        this.cache.volResHostHits, this.cache.volResFallbacks, this.cache.volResPatches, this.cache.volResClaimed],
      // The widened-REP census: [runs, bytes, declined by reason 0..6, declined bytes].
      rep: this.vm.exports.get_rep_stat
        ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => this.vm.exports.get_rep_stat(i) >>> 0)
        : null,
    };
  }
}

module.exports = {
  DosSession, CodeCache, TICK_SECONDS, guestSeconds, dispatchesForGuestSeconds, exitKindName,
};
