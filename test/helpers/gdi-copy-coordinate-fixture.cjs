'use strict';
// Independently authored literal-color DIBs; every transfer is a public GDI call.
const fs=require('fs'),Module=require('module'),path=require('path'),a=require('assert/strict');
module.exports=(ops=[])=>{const file=path.resolve(__dirname,'gl-bitmap-fallback-fixture.cjs');let s=fs.readFileSync(file,'utf8');
s=s.replace("'SelectClipRgn', 'SetPixel'","'SelectClipRgn', 'SetPixel', 'SetDIBitsToDevice', 'CreateRectRgn'");
const start=s.indexOf("  call('ChoosePixelFormat'");const end=s.indexOf("  p.movEax(1); p.storeEax('done');",start);a(start>0&&end>start);
const colors=[0x03e0,0x7c00,0x001f,0x7fff],raw=Buffer.alloc(960000);for(let y=0;y<600;y++)for(let x=0;x<800;x++)raw.writeUInt16LE(colors[(x<400?0:1)+(y<300?0:2)],(y*800+x)*2);
let body=`  p.data('literal', Buffer.from('${raw.toString('base64')}','base64'));\n  p.data('clip',4);\n  call('SetDIBitsToDevice',['dc0',0,0,800,600,0,0,0,600,p.addr('literal'),p.addr('bmi0'),0]);\n`;
for(const o of ops){body+="  call('SelectClipRgn',['dc"+o.dst+"',0]);\n";if(o.clip)body+=`  call('CreateRectRgn',${JSON.stringify(o.clip)}); p.storeEax('clip'); call('SelectClipRgn',['dc${o.dst}','clip']);\n`;
body+=`  call('StretchBlt',['dc${o.dst}',${o.dx},${o.dy},${o.dw},${o.dh},'dc${o.src}',${o.sx},${o.sy},${o.sw},${o.sh},${o.rop??0xcc0020}]);\n`;}
body+="  call('BitBlt',['winDC',0,0,800,600,'dc2',0,0,0xcc0020]);\n";
s=s.slice(0,start)+body+s.slice(end);s=s.replace("  call('SetPixel', ['winDC', 600, 50, 0xff0000]);",'');
const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m._compile(s,file);return m.exports();};
