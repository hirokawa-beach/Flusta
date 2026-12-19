import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Stats} from '../src/stats.js';
import {PostgresStats} from '../src/postgres.js';
import {migrate} from '../src/migrate.js';
import {localDay,zonePicker} from '../src/zones.js';
import {command,createHandler} from '../src/commands.js';
import {ImageCache,Renderer,GuildJobs} from '../src/jobs.js';
import {prepareCard,aboutMenu} from '../src/gateway.js';

const guild='1583086167631335425',user='1583086167631335426',channel='1583086167631335427';
const meta={name:'demo',owner:user,channels:new Map([[channel,'general']])};
const msg={guild_id:guild,author:{id:user},channel_id:channel};
test('city clocks show seasonal offsets and fractional hours',()=>{
  const picker=zonePicker({zone:'UTC',guildZone:'UTC'},'en');
  const summer=Date.UTC(2026,6,1,12);
  assert.match(picker.page(0,summer).description,/Tokyo \(UTC\+9\)/);
  assert.match(picker.page(0,summer).description,/London \(UTC\+1\)/);
  assert.match(picker.page(0,Date.UTC(2026,0,1)).description,/London \(UTC\+0\)/);
  assert.match(picker.page(3,summer).description,/Kathmandu \(UTC\+5:45\)/);
});
test('city menu restricts selection to the requester and rechecks server ownership',async()=>{
  const writes=[],edits=[];
  const stats={language:()=> 'ja',setZone:(...args)=>writes.push(args),drain:async()=>{}};
  const menu=aboutMenu('test',async(url,opts)=>{
    if(opts.body)edits.push(JSON.parse(opts.body).embeds[0].description);
    return new Response(null,{status:204});
  });
  const info={owner:user};
  const open=async(content,id)=>{
    const reply=command(stats,{...msg,content},Date.UTC(2026,6,1,12),info);
    assert.match(reply.embed.description,/13:00.*ロンドン/);
    await menu.openZone('https://example.org',channel,id,user,reply.picker);
  };
  const react=(id,name,who=user,event='MESSAGE_REACTION_ADD')=>menu.react(event,{
    message_id:id,user_id:who,channel_id:channel,emoji:{name}
  });
  await open('fs!stats tz','1');
  await react('1','2️⃣','other');
  assert.equal(writes.length,0);
  await react('1','▶️');
  assert.match(edits.at(-1),/ソウル/);
  await react('1','◀');
  await Promise.all([react('1','▶️',user,'MESSAGE_REACTION_REMOVE'),react('1','▶️')]);
  assert.match(edits.at(-1),/東南アジア/);
  await react('1','⏮️');
  assert.match(edits.at(-1),/よく使う都市/);
  await react('1','2️⃣');
  await react('1','1️⃣');
  assert.deepEqual(writes,[[guild,user,'Europe/London']]);
  await open('fs!stats tz server','2');
  info.owner='other';
  await react('2','1️⃣');
  assert.match(edits.at(-1),/所有者/);
  assert.equal(writes.length,1);
});
test('PostgreSQL migration, calendar reports and privacy',async t=>{
  const db=new PGlite();
  const pool={query:(...args)=>db.query(...args),connect:async()=>({...pool,release(){}})};
  const dir=mkdtempSync(join(tmpdir(),'flusta-jst-'));
  t.after(async()=>{await db.close();rmSync(dir,{recursive:true,force:true});});
  const path=join(dir,'stats.sqlite');
  const start=Date.parse('2026-11-01T05:45:00Z');
  const old=new Stats(path);
  old.message(guild,user,channel,start-86400000);
  old.membership(guild,start-86400000,1);
  old.voice(guild,user,channel,start-86400000,true);
  old.flush(start-86400000+60000);
  old.setLanguage(guild,user,'en');
  old.setPrivacy(guild,'67','optout',start);
  old.db.close();
  const original=readFileSync(path);
  const counts=await migrate(path,pool);
  assert.equal(counts.activity,1);
  await assert.rejects(migrate(path,pool),/duplicate key/);
  assert.deepEqual(original,readFileSync(path));
  const s=await new PostgresStats(pool).init();
  assert.equal(s.stopped(guild,'67'),true);
  assert.equal(s.language(guild,user),'en');
  const run=(content,now=start,author=msg.author)=>command(s,{...msg,author,content:'fs!stats '+content},now,meta);
  assert.equal(run('tz server UTC',start,{id:'45'}).error,'owner');
  assert.equal(run('tz server UTC').zone,'UTC');
  assert.equal(run('tz America/New_York').zone,'America/New_York');
  assert.equal(run('tz bad/zone').error,'invalidZone');
  assert.equal(run('tz').zone,'America/New_York');
  assert.equal(run('tz server').zone,'UTC');
  await s.drain(start);
  const restored=await new PostgresStats(pool).init();
  assert.equal(restored.zone(guild,user),'America/New_York');
  assert.equal(restored.zone('5',user),'Asia/Tokyo');
  s.message(guild,user,channel,start);
  s.message(guild,'67',channel,start);
  s.voice(guild,user,channel,start,true);
  s.membership(guild,start,1);
  const now=start+3600000;
  s.voice(guild,user,null,now);
  const me=await run('me 2',now).load();
  assert.equal(me.legacy,true);
  assert.equal(me.zone,'America/New_York');
  assert.equal(me.totals.msgs,2);
  assert.equal(me.totals.ms,3660000);
  assert.equal(me.calls,2);
  assert.equal(me.sharing,3660000);
  assert.equal(me.postsRank,1);
  assert.equal(me.streak,2);
  assert.equal(me.channels[0].id,channel);
  assert.equal((await run('2',now).load()).totals.joins,2);
  assert.equal((await run('top 2',now).load()).rows[0].id,user);
  assert.equal((await run('channels 2',now).load()).rows[0].msgs,2);
  assert.equal((await run('heatmap 2',now).load()).cells.reduce((sum,x)=>sum+x.ms,0),3660000);
  run('tz server America/New_York',now);
  const heat=await run('heatmap 1',now).load();
  assert.equal(heat.cells.length,1);
  assert.equal(heat.cells[0].hour,1); // Two occurrences of 01:00 during fall-back.
  assert.equal(heat.cells[0].ms,3600000);
  assert.equal((await pool.query('SELECT * FROM fl_activity')).rows.length,4);
  run('hidden',now);
  assert.equal((await run('top',now).load()).rows.length,0);
  assert.equal(run('me',now).blocked,true);
  s.voice(guild,user,channel,now);
  run('optout',now+5000);
  s.message(guild,user,channel,now+6000);
  const report=await run('1',now+7000).load();
  assert.equal(report.totals.msgs,1);
  assert.equal(report.totals.ms,3605000);
  run('optin',now+8000);
  run('tz server reset',now+8000);
  assert.equal(run('tz reset',now+8000).zone,'Asia/Tokyo');
  const midnight=Date.parse('2026-11-02T18:15:00Z');
  run('tz Asia/Kathmandu',midnight);
  s.voice(guild,user,channel,midnight-120000);
  s.voice(guild,user,null,midnight+120000);
  const day=await run('me daily 1',midnight+120000).load();
  assert.equal(day.points[0].ms,120000);
  assert.equal(day.end,localDay(midnight,'Asia/Kathmandu'));
  assert.equal(day.end-1,localDay(midnight-120000,'Asia/Kathmandu'));
  await s.flush(midnight+366*86400000);
  for(const table of ['fl_activity','fl_members','fl_jst_activity','fl_jst_hourly','fl_jst_membership','fl_jst_voice_details']){
    assert.equal((await db.query('SELECT * FROM '+table)).rows.length,0);
  }
  assert.equal((await new PostgresStats(pool).init()).language(guild,user),'en');
});

test('bounded image cache and independent server queues',async()=>{
  const cache=new ImageCache(6,100);
  cache.set('a/1',Buffer.alloc(4),0);
  cache.set('b/2',Buffer.alloc(4),0);
  assert.equal(cache.get('a/1',1),undefined);
  assert.equal(cache.get('b/2',100),undefined);
  cache.set('a/1',Buffer.alloc(1));
  cache.invalidate('a');
  assert.equal(cache.used,0);
  const jobs=new GuildJobs(2);
  const order=[];
  let release;
  const barrier=new Promise(resolve=>{release=resolve;});
  jobs.enqueue('a',async()=>{await barrier;order.push('a1');});
  await new Promise(resolve=>{
    jobs.enqueue('a',async()=>{order.push('a2');resolve();});
    jobs.enqueue('b',async()=>{order.push('b');release();});
  });
  assert.deepEqual(order,['b','a1','a2']);
});

test('PNG worker decodes cached pictures and handles time zone replies',async t=>{
  const renderer=new Renderer(), pictures=new ImageCache(1048576,30000);
  const stats=new Stats();
  t.after(async()=>{await renderer.close();stats.db.close();});
  const handle=createHandler(stats);
  const report=handle('MESSAGE_CREATE',{...msg,content:'fs!stats me',author:{id:user,username:'M',avatar:'test'}});
  report.joined='2025-01-01T00:00:00Z';
  report.zone='America/Argentina/Buenos_Aires';
  report.legacy=true;
  let count=0;
  const request=async()=>{count++;return new Response(readFileSync(new URL('../assets/Flusta.png',import.meta.url)),{headers:{'Content-Type':'image/png'}});};
  for(let i=0;i<2;i++){
    const png=await prepareCard({media:'https://example.org'},'test',report,request,{renderer,pictures});
    assert.equal(png.readUInt32BE(20),1128);
  }
  assert.equal(count,1);
  const tz=command(stats,{...msg,content:'fs!stats tz UTC'},Date.now());
  assert.equal(tz.error,'sqlite');
  assert.equal((await renderer.render(tz,null,new Map())).readUInt32BE(16),1500);
});
