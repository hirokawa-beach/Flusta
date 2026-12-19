import { mkdirSync, writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { drawIcon, glyphs } from '../src/icons.js';
import { font } from '../src/fonts.js';

const items=Object.entries(glyphs);
const root=new URL('../dist/icons/',import.meta.url);
for(const kind of ['svg','png']) mkdirSync(new URL(kind+'/',root),{recursive:true});
const save=(name,bytes)=>writeFileSync(new URL(name,root),bytes);
for(const [key,[,path]] of items){
  save('svg/'+key+'.svg',`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="${path}"/>
</svg>\n`);
  const canvas=createCanvas(256,256);
  drawIcon(canvas.getContext('2d'),key,0,0,256,'#f5f5f5');
  save('png/'+key+'.png',canvas.toBuffer('image/png'));
}

for(const light of [false,true]){
  const canvas=createCanvas(1000,668);
  const c=canvas.getContext('2d');
  const ink=light?'#222326':'#f5f5f5', subtle=light?'#55565b':'#bec0c7';
  const divider=light?'#d3d5d8':'#414246';
  c.fillStyle=light?'#fafafa':'#202124';
  c.fillRect(0,0,1000,668);
  function text(s,x,y,size,color,bold=false){
    c.font=font(size,bold);
    c.textBaseline='middle';c.fillStyle=color;c.fillText(s,x,y);
  }
  text('Fluxer Stat',34,44,29,ink,true);
  c.textAlign='right';
  text('24 × 24     /     2 px     /     '+items.length+' icons',966,44,17,subtle);
  c.textAlign='left';
  items.forEach(([key,[name]],i)=>{
    const x=34+i%4*239, y=88+Math.floor(i/4)*143;
    c.fillStyle=divider;c.fillRect(x,y,214,1);
    const voice=['mic','calls','bars','screen'].includes(key);
    const message=['message','chart','ring'].includes(key);
    const color=voice?(light?'#325e9a':'#91b8ec'):message?(light?'#156c61':'#72cfbc'):ink;
    drawIcon(c,key,x,y+20,58,color);
    for(const [j,size] of [17,24,38].entries()) drawIcon(c,key,x+84+j*43,y+65-size,size,color);
    text(name,x,y+107,17,ink,true);
    text(key,x+146,y+107,15,subtle);
  });
  save(light?'light.png':'dark.png',canvas.toBuffer('image/png'));
}
