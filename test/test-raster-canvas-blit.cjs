'use strict';
const assert=require('node:assert/strict');
const {createCanvas}=require('../lib/raster-canvas');
// Scalar source-over oracle: source coordinates are sampled independently of
// the optimized copy loop, including clipping, scaling and transparent pixels.
function reference(ctx,src,args){
  let sx=0,sy=0,sw=src.width,sh=src.height,dx=0,dy=0,dw=sw,dh=sh;
  if(args.length===2)[dx,dy]=args;
  else if(args.length===4)[dx,dy,dw,dh]=args;
  else [sx,sy,sw,sh,dx,dy,dw,dh]=args;
  dx=Math.round(dx);dy=Math.round(dy);dw=Math.round(dw);dh=Math.round(dh);
  if(dw<=0||dh<=0||sw<=0||sh<=0)return;
  const c=ctx._clip,d=ctx.canvas._data,s=src._data;
  for(let y=Math.max(dy,c.y);y<Math.min(dy+dh,c.y+c.h);y++)for(let x=Math.max(dx,c.x);x<Math.min(dx+dw,c.x+c.w);x++){
    const u=sx+Math.floor((x-dx)*sw/dw),v=sy+Math.floor((y-dy)*sh/dh);
    if(u<0||u>=src.width||v<0||v>=src.height)continue;
    const i=4*(y*ctx.canvas.width+x),j=4*(v*src.width+u),a=Math.max(0,Math.min(255,(s[j+3]*ctx.globalAlpha)|0));
    if(a===255){d.set(s.subarray(j,j+3),i);d[i+3]=255;}else if(a){
      const sa=a/255,da=d[i+3]/255,out=sa+da*(1-sa);
      for(let k=0;k<3;k++)d[i+k]=(s[j+k]*sa+d[i+k]*da*(1-sa))/out;
      d[i+3]=out*255;
    }
  }
}
let seed=2376;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
for(let trial=0;trial<600;trial++){
  const s=createCanvas(11,9),actual=createCanvas(17,13),expected=createCanvas(17,13);
  for(let i=0;i<s._data.length;i++)s._data[i]=i%4===3?[0,1,128,254,255][rnd(5)]:rnd(256);
  for(let i=0;i<actual._data.length;i++)actual._data[i]=rnd(256);
  expected._data.set(actual._data);
  const a=actual.getContext('2d'),e=expected.getContext('2d');
  a.globalAlpha=e.globalAlpha=trial%5===0?0.37:1;
  for(const ctx of [a,e]){ctx.beginPath();ctx.rect(2,1,13,11);ctx.clip();}
  const sx=rnd(7)-3,sy=rnd(7)-3,sw=rnd(10)+1,sh=rnd(8)+1,dx=rnd(15)-5,dy=rnd(13)-4;
  const args=trial%3===0?[dx,dy]:trial%3===1?[dx,dy,trial%2?11:7,9]:[sx,sy,sw,sh,dx,dy,sw,sh];
  // Self blits must retain the existing order, including forward overlap.
  const self=trial%11===0;
  reference(e,self?expected:s,args);a.drawImage(self?actual:s,...args);
  assert.deepEqual(actual._data,expected._data,'blit trial '+trial);
}
console.log('600 clipped/scaled/alpha/overlap blits match scalar reference');
