import { Stats } from '../src/stats.js';
import { createHandler } from '../src/commands.js';
import { render } from '../src/cards.js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { drawIcon } from '../src/icons.js';

const en=process.argv.includes('--en');
const output = new URL(en?'../dist/demo/en/':'../dist/demo/', import.meta.url);
mkdirSync(output, {recursive:true});
const stats = new Stats();
const handle = createHandler(stats);
const now = Date.parse('2026-12-17T20:00:00+09:00');
const channels=en?['general','dev','photos','questions','updates','events','news']:
  ['雑談','開発','写真','質問','進捗報告','イベント','お知らせ'];
const guild='1350000000000000000';
handle('GUILD_CREATE',{id:guild,member_count:128,properties:{name:en?'Maple Grove':'こもれび広場'},channels:[
  ...channels.map((name,i)=>({id:String(10+i),name})), {id:'20',name:en?'Study room':'作業通話'}]},now-60*86400000);
const author={id:'1360000000000000000',username:'sample_mugi',global_name:en?'Mugi':'むぎ'};
const message = { guild_id:guild, channel_id: '10', author,member:{joined_at:'2026-07-15T10:00:00+09:00'} };
let seed=12345;
function random(){ seed=seed*16807%2147483647; return seed/2147483647; }
const names=en?['Sora','Aoba','Minato','Chidori','Yu','Haruka','Toki','Hinata']:
  ['sora','あおば','minato','千鳥','ゆう','Haruka','とき','ひなた'];
const users=[author,...names.map((username,i)=>({id:String(101+i),username}))];
for (let i = 0; i < 60; i++) {
  const time = now - (59-i)*86400000;
  if(i%3===0) handle('GUILD_MEMBER_ADD',{guild_id:guild},time);
  if(i%8===0) handle('GUILD_MEMBER_REMOVE',{guild_id:guild},time);
  const factor=(i<30 ? 0.7 : 1)*(0.5+random()+(i===44 ? 0.8 : 0));
  for (const [index,user] of users.entries()) {
    const count=Math.floor((130-index*14)*factor*(.5+random()));
    for(let j=0;j<count;j++){
      const channel_id=String(10+Math.floor(random()**2.7*channels.length));
      const hour=Math.floor(20*((j*17+i*13+index*7)%101/101)**0.48);
      handle('MESSAGE_CREATE',{...message,author:user,channel_id},time-(20-hour)*3600000);
    }
    const state={guild_id:guild,user_id:user.id,channel_id:'20'};
    const minutes=Math.floor(random()*145*factor);
    if(minutes<8)continue;
    const finish=time-((i+index*3)%8)*3600000;
    handle('VOICE_STATE_UPDATE',state,finish-minutes*60000);
    if(random()<.5)handle('VOICE_STATE_UPDATE',{...state,self_stream:true},finish-minutes*20000);
    handle('VOICE_STATE_UPDATE',{...state,channel_id:null},finish);
  }
}
// Offline sample avatars. Leave one unset to show the initial fallback.
const avatars=new Map();
users.slice(0,-1).forEach((user,i)=>{
  const canvas=createCanvas(64,64);
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=['#4664a5','#397663','#98547b','#965c37','#615588','#37788a','#47687b','#94505a'][i];
  ctx.fillRect(0,0,64,64);
  drawIcon(ctx,['chart','calls','pulse','mic','ring','message','bars','hash'][i],12,12,40,'#fff');
  avatars.set(user.id,canvas);
});
if(en)handle('MESSAGE_CREATE',{...message,content:'fs!lang en'},now);
for (const [i, target] of ['server','top','daily','me','me daily','help','heatmap','voice','channels','privacy','lang'].entries()) {
  const name=target==='server'?'stats':['help','privacy','lang'].includes(target)?target:'stats '+target;
  const card=handle('MESSAGE_CREATE',{...message,content:'fs!'+name}, now+i*3000);
  const filename='demo-'+target.replace(' ','-')+'.png';
  writeFileSync(new URL(filename,output),render(card,undefined,avatars));
  console.log((en?'dist/demo/en/':'dist/demo/')+filename);
}
stats.db.close();
