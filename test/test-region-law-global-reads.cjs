'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),p=require('node:path');
const file=p.resolve(__dirname,'../tools/region-layout.js'),reads=[],inputs=[];
const files={'00-regions.wat':'(stride $SIZE) (count $COUNT)','01-header.wat':'(global $SIZE i32 (i32.const 16))','02-count.wat':'(global $COUNT i32 (i32.const 8))','99-large.wat':'(global $SIZE i32 (i32.const 99))'};
const fixtureModule={exports:{}};
vm.runInNewContext(fs.readFileSync(file,'utf8'),{module:fixtureModule,require:id=>{
  if(id==='fs')return {readdirSync:()=>Object.keys(files).reverse(),readFileSync:f=>{const name=p.basename(f);reads.push(name);return files[name];}};
  if(id==='path')return p;
  if(id.endsWith('/watx.js'))return {compile:input=>{inputs.push(input);return {success:true,regions:{regions:[]}};}};
  throw Error('unexpected dependency '+id);
},__dirname:p.dirname(file),console,process:{argv:[]}});
const layout=fixtureModule.exports.layout;
layout();a.deepEqual(reads,['00-regions.wat','01-header.wat','02-count.wat']);a.match(inputs[0],/\$SIZE i32 \(i32.const 16\)/);a.doesNotMatch(inputs[0],/i32.const 99/);
reads.length=0;layout();a.deepEqual(reads,['00-regions.wat','01-header.wat','02-count.wat']);a.equal(inputs.length,1,'unchanged complete compiler input uses cache');
files['01-header.wat']='(global $SIZE i32 (i32.const 32))';layout();a.equal(inputs.length,2);a.match(inputs[1],/i32.const 32/);
files['01-header.wat']='';files['02-count.wat']='';reads.length=0;a.throws(()=>layout(),/no src/);a(reads.includes('99-large.wat'),'missing operands still scan all files and fail');
files['00-regions.wat']='(stride $SIZE)';reads.length=0;layout();a(reads.includes('99-large.wat'),'moved operand is rediscovered on each consumption');a.match(inputs.at(-1),/i32.const 99/);
console.log('region law globals: bounded sorted reads, first definition, fresh edits/moves/missing operands PASS');
