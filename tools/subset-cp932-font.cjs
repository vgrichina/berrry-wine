#!/usr/bin/env node
'use strict';
// Subset the retained Apache-2.0 Droid fallback without executing fontTools.
// Keep original glyph IDs, metrics and hints; remove unused outlines and cmaps.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { parse } = require('./gen-cp932-tables.cjs');
const root = path.resolve(__dirname, '..');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const sourceHash = 'acb6440a713d880a13a21b468ba7cd43f5a2b2934972e51be791c880730777b8';
function subset(src, codes) {
  if (sha(src) !== sourceHash) throw Error('unrecognized retained Droid font');
  const tables = new Map();
  for (let i=0;i<src.readUInt16BE(4);i++) {
    const o=12+i*16, at=src.readUInt32BE(o+8), n=src.readUInt32BE(o+12);
    if(at+n>src.length) throw Error('table bounds');
    tables.set(src.toString('ascii',o,o+4),Buffer.from(src.subarray(at,at+n)));
  }
  const cmap=tables.get('cmap'); let sub;
  for(let i=0;i<cmap.readUInt16BE(2);i++) {
    const o=4+i*8, at=cmap.readUInt32BE(o+4);
    if(cmap.readUInt16BE(o)===3&&cmap.readUInt16BE(o+2)===1&&cmap.readUInt16BE(at)===4) sub=cmap.subarray(at);
  }
  if(!sub) throw Error('requires Unicode format 4 cmap');
  const seg=sub.readUInt16BE(6)/2;
  function gid(c) {
    for(let i=0;i<seg;i++) if(c<=sub.readUInt16BE(14+2*i)) {
      if(c<sub.readUInt16BE(16+2*seg+2*i)) return 0;
      const delta=sub.readInt16BE(16+4*seg+2*i), p=16+6*seg+2*i, ro=sub.readUInt16BE(p);
      if(!ro) return (c+delta)&65535;
      const g=sub.readUInt16BE(p+ro+2*(c-sub.readUInt16BE(16+2*seg+2*i)));
      return g?(g+delta)&65535:0;
    }
    return 0;
  }
  const mappings=codes.map(c=>[c,gid(c)]).filter(([c,g])=>g&&c<65535);
  const keep=new Set([0,...mappings.map(x=>x[1])]), glyf=tables.get('glyf'), loca=tables.get('loca');
  const count=tables.get('maxp').readUInt16BE(4), long=tables.get('head').readInt16BE(50)===1;
  const off=i=>long?loca.readUInt32BE(i*4):loca.readUInt16BE(i*2)*2;
  function closure(g) {
    const a=off(g), b=off(g+1); if(a===b||glyf.readInt16BE(a)>=0) return;
    let p=a+10, flags;
    do {
      flags=glyf.readUInt16BE(p);const child=glyf.readUInt16BE(p+2);
      if(child>=count) throw Error('composite glyph bounds');
      if(!keep.has(child)){keep.add(child);closure(child);}
      p+=4+(flags&1?4:2)+(flags&8?2:flags&64?4:flags&128?8:0);
      if(p>b) throw Error('composite extent');
    } while(flags&32);
  }
  for(const g of keep) closure(g);
  const chunks=[], newLoca=Buffer.alloc((count+1)*4);let size=0;
  for(let g=0;g<count;g++) {
    newLoca.writeUInt32BE(size,g*4);
    if(keep.has(g)) { const b=glyf.subarray(off(g),off(g+1));chunks.push(b);size+=b.length;const pad=(4-size%4)%4;if(pad){chunks.push(Buffer.alloc(pad));size+=pad;} }
  }
  newLoca.writeUInt32BE(size,count*4);
  tables.set('glyf',Buffer.concat(chunks));tables.set('loca',newLoca);tables.get('head').writeInt16BE(1,50);
  // One idDelta segment per codepoint, merged when adjacent with equal delta.
  const ranges=[];
  for(const [c,g] of mappings) {const delta=(g-c)&65535,last=ranges.at(-1);if(last&&last.end+1===c&&last.delta===delta)last.end=c;else ranges.push({start:c,end:c,delta});}
  ranges.push({start:65535,end:65535,delta:1});
  const n=ranges.length, len=16+n*8;if(len>65535)throw Error('cmap size');
  const out=Buffer.alloc(12+len);out.writeUInt16BE(1,2);out.writeUInt16BE(3,4);out.writeUInt16BE(1,6);out.writeUInt32BE(12,8);
  const m=out.subarray(12);m.writeUInt16BE(4,0);m.writeUInt16BE(len,2);m.writeUInt16BE(n*2,6);
  const pow=2**Math.floor(Math.log2(n));m.writeUInt16BE(pow*2,8);m.writeUInt16BE(Math.log2(pow),10);m.writeUInt16BE(n*2-pow*2,12);
  ranges.forEach((r,i)=>{m.writeUInt16BE(r.end,14+i*2);m.writeUInt16BE(r.start,16+n*2+i*2);m.writeUInt16BE(r.delta,16+n*4+i*2);});
  tables.set('cmap',out);
  // These optional tables carry mappings/glyph IDs outside the new subset.
  for(const tag of ['DSIG','GSUB','GPOS','GDEF','kern','hdmx','LTSH','VDMX'])tables.delete(tag);
  tables.get('head').writeUInt32BE(0,8);
  const checksum=b=>{let s=0;for(let i=0;i<b.length;i+=4){let w=0;for(let j=0;j<4;j++)w=(w*256)+(b[i+j]||0);s=(s+w)>>>0;}return s;};
  const entries=[...tables].sort(([a],[b])=>a.localeCompare(b)), header=12+entries.length*16;
  let total=header;for(const [,b]of entries)total+=(b.length+3)&~3;
  const result=Buffer.alloc(total);result.writeUInt32BE(0x10000,0);result.writeUInt16BE(entries.length,4);
  const p2=2**Math.floor(Math.log2(entries.length));result.writeUInt16BE(p2*16,6);result.writeUInt16BE(Math.log2(p2),8);result.writeUInt16BE(entries.length*16-p2*16,10);
  let at=header, headAt;
  entries.forEach(([tag,b],i)=>{const o=12+i*16;result.write(tag,o,4,'ascii');result.writeUInt32BE(checksum(b),o+4);result.writeUInt32BE(at,o+8);result.writeUInt32BE(b.length,o+12);b.copy(result,at);if(tag==='head')headAt=at;at+=(b.length+3)&~3;});
  result.writeUInt32BE((0xb1b0afba-checksum(result))>>>0,headAt+8);
  return {bytes:result,mappings:mappings.length,glyphs:keep.size,sourceGlyphs:count};
}
if(require.main===module) {
  const input=process.argv[2]||'/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf';
  const t=parse(fs.readFileSync(path.join(root,'.cache/codepages/bestfit932.txt')));
  const r=subset(fs.readFileSync(input),t.unicode), dir=path.join(root,'fonts/subset');
  fs.writeFileSync(path.join(dir,'DroidSansFallback-CP932.ttf'),r.bytes);
  console.log(JSON.stringify({sha256:sha(r.bytes),bytes:r.bytes.length,sourceSha256:sourceHash,license:'Apache-2.0',mappings:r.mappings,glyphs:r.glyphs}));
}
module.exports={subset,sourceHash};
