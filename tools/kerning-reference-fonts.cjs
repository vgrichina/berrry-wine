'use strict';
// Original CC0 geometry from the tracked authored fixture. Independently
// literal cmap and legacy kern entries; no production parser/mapper calls.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function makeFonts() {
const source=fs.readFileSync(path.join(__dirname,'../test/fixtures/ttc-ebdt/bitmap.ttf'));
const files=[];
assert.equal(hash(source),'d3592211c34594d3bb37e72c987dd05cd01f2c47210f508639ad43d4f1ebc81d');
const original=new Map();
for(let i=0;i<source.readUInt16BE(4);i++){const p=12+16*i;original.set(source.toString('ascii',p,p+4),Buffer.from(source.subarray(source.readUInt32BE(p+8),source.readUInt32BE(p+8)+source.readUInt32BE(p+12))));}
function checksum(b){let s=0;for(let i=0;i<b.length;i+=4){let w=0;for(let j=0;j<4;j++)w=(w*256+(b[i+j]||0))>>>0;s=(s+w)>>>0;}return s;}
function cmap(pairs,symbol){
  const entries=[...pairs,[65535,0]],n=entries.length,sub=Buffer.alloc(16+8*n);
  sub.writeUInt16BE(4);sub.writeUInt16BE(sub.length,2);sub.writeUInt16BE(n*2,6);
  const pow=2**Math.floor(Math.log2(n));sub.writeUInt16BE(2*pow,8);sub.writeUInt16BE(Math.log2(pow),10);sub.writeUInt16BE(2*n-2*pow,12);
  entries.forEach(([c,g],i)=>{sub.writeUInt16BE(c,14+2*i);sub.writeUInt16BE(c,16+2*n+2*i);sub.writeUInt16BE((g-c)&65535,16+4*n+2*i);});
  const b=Buffer.alloc(12+sub.length);b.writeUInt16BE(1,2);b.writeUInt16BE(3,4);b.writeUInt16BE(symbol?0:1,6);b.writeUInt32BE(12,8);sub.copy(b,12);return b;
}
function names(family){const values=[[0,'CC0 authored test font; original fixture geometry.'],[1,family],[2,'Regular'],[3,family+'-5180'],[4,family],[6,family]];
  const strings=values.map(([,s])=>Buffer.from(s,'utf16le').swap16()),off=6+12*values.length,b=Buffer.alloc(off+strings.reduce((n,x)=>n+x.length,0));b.writeUInt16BE(values.length,2);b.writeUInt16BE(off,4);let cursor=0;
  values.forEach(([id],i)=>{const p=6+12*i;b.writeUInt16BE(3,p);b.writeUInt16BE(1,p+2);b.writeUInt16BE(0x409,p+4);b.writeUInt16BE(id,p+6);b.writeUInt16BE(strings[i].length,p+8);b.writeUInt16BE(cursor,p+10);strings[i].copy(b,off+cursor);cursor+=strings[i].length;});return b;}
const kern=Buffer.from('00000001000000260001000400180002000000020003ff9c00030002003200040005000000050002ffd8','hex');
assert.equal(kern.length,42); // header4 + subtable(14 + four pairs*6)
const manifest={license:'CC0-1.0',source:'test/fixtures/ttc-ebdt/bitmap.ttf',sourceSHA256:hash(source),unitsPerEm:1000,kernGlyphPairs:[[2,3,-100],[3,2,50],[4,5,0],[5,2,-40]],fonts:[]};
for(const [family,pairs,symbol,noTable]of [
  ['Kerning5180Regular',[[32,1],[65,2],[66,3],[67,4],[0x201c,5],[0x4e46,2]],false,false],
  ['Kerning5180Second',[[32,1],[65,3],[66,2],[67,4],[0x201c,5],[0x4e46,3]],false,false],
  ['Kerning5180Symbol',[[0xf041,2],[0xf042,3],[0xf043,4],[0xf093,5]],true,false],
  ['Kerning5180NoTable',[[32,1],[65,2],[66,3],[67,4],[0x201c,5],[0x4e46,2]],false,true],
]){
  const tables=new Map([...original].map(([k,b])=>[k,Buffer.from(b)]));tables.set('cmap',cmap(pairs,symbol));tables.set('name',names(family));if(noTable)tables.delete('kern');else tables.set('kern',kern);
  tables.get('head').writeUInt32BE(0,8);
  const tags=[...tables.keys()].sort(),n=tags.length,pow=2**Math.floor(Math.log2(n));let cursor=12+16*n;const size=cursor+tags.reduce((s,t)=>s+((tables.get(t).length+3)&~3),0),b=Buffer.alloc(size);
  b.writeUInt32BE(0x10000);b.writeUInt16BE(n,4);b.writeUInt16BE(pow*16,6);b.writeUInt16BE(Math.log2(pow),8);b.writeUInt16BE(n*16-pow*16,10);let head;
  tags.forEach((tag,i)=>{const t=tables.get(tag),p=12+16*i;b.write(tag,p,'ascii');b.writeUInt32BE(checksum(t),p+4);b.writeUInt32BE(cursor,p+8);b.writeUInt32BE(t.length,p+12);t.copy(b,cursor);if(tag==='head')head=cursor;cursor+=(t.length+3)&~3;});b.writeUInt32BE((0xb1b0afba-checksum(b))>>>0,head+8);assert.equal(checksum(b),0xb1b0afba);
  files.push({family,bytes:b});manifest.fonts.push({family,bytes:b.length,sha256:hash(b),cmap:pairs,symbol,noTable});
}
return {files,manifest};
}
module.exports={makeFonts};
