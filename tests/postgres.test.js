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
test('server time zone changes require ownership, Administrator or Manage Server at save time',async()=>{
  const stats=new PostgresStats({});
  stats.flush=()=>{};
  stats.drain=async()=>{};
  const handle=createHandler(stats);
  let now=Date.now();
  const send=(suffix='',roles=['42'])=>handle('MESSAGE_CREATE',{...msg,author:{id:user,username:'member'},
    member:{roles},content:'fs!tz '+(suffix==='reset'?'reset':'set '+suffix)},now+=3000);
  handle('GUILD_CREATE',{id:guild,owner_id:'1',roles:[{id:'42',permissions:'32'}]});
  assert.equal(send('UTC').zone,'UTC');
  assert.equal(send('reset').zone,'Asia/Tokyo');
  const picker=send().picker;
  handle('GUILD_MEMBER_UPDATE',{guild_id:guild,user:{id:user},roles:[]});
  await picker.select(0,8);
  assert.equal(stats.zone(guild),'Asia/Tokyo');
  assert.equal(send('UTC',[]).error,'owner');
  await send().picker.select(0,8);
  assert.equal(stats.zone(guild),'UTC');
  handle('GUILD_ROLE_UPDATE',{guild_id:guild,role:{id:'42',permissions:'8'}});
  assert.equal(send('reset').zone,'Asia/Tokyo');
  const admin=send().picker;
  handle('GUILD_ROLE_UPDATE_BULK',{guild_id:guild,roles:[{id:'42',permissions:'16'}]});
  await admin.select(0,8);
  assert.equal(stats.zone(guild),'Asia/Tokyo');
  assert.equal(send('UTC').error,'owner');
  handle('GUILD_ROLE_CREATE',{guild_id:guild,role:{id:'42',permissions:String((1n<<55n)|32n)}});
  assert.equal(send('UTC').zone,'UTC');
  handle('GUILD_ROLE_DELETE',{guild_id:guild,role_id:'42'});
  assert.equal(send('reset').error,'owner');
});
test('one server zone for every viewer, independent of language and other servers',()=>{
  const stats=new PostgresStats({});
  const run=(args='',id='45',g=guild)=>command(stats,{...msg,guild_id:g,author:{id},content:'fs!tz '+args},Date.now(),meta);
  assert.equal(run().zone,'Asia/Tokyo');
  assert.equal(run('',user).picker,undefined);
  assert.equal(run('set').error,'owner');
  assert.equal(run('set UTC').error,'owner');
  assert.equal(run('set UTC',user).zone,'UTC');
  assert.equal(run('reset').error,'owner');
  assert.equal(run('Europe/London',user).error,'invalidZone');
  assert.equal(run('reset extra',user).error,'invalidZone');
  assert.equal(run().zone,'UTC');
  stats.setLanguage(guild,'45','en');
  assert.equal(run('set Europe/London',user).zone,'Europe/London');
  assert.equal(run().zone,'Europe/London');
  assert.equal(run('','45','5').zone,'Asia/Tokyo');
  run('reset',user);
  assert.equal(run().zone,'Asia/Tokyo');
  assert.equal(run().lang,'en');
});
test('city clocks show seasonal offsets and fractional hours',()=>{
  const picker=zonePicker({zone:'UTC'},'en');
  const summer=Date.UTC(2026,6,1,12);
  assert.match(picker.page(7,summer).description,/UTC\+9\*\*\nTokyo/);
  assert.match(picker.page(3,summer).description,/UTC\+1\*\*\nLondon/);
  assert.match(picker.page(3,Date.UTC(2026,0,1)).description,/UTC\+0\*\*\nLondon/);
  assert.match(picker.page(5,summer).description,/UTC\+5:45\*\*\nKathmandu/);
});
test('each region fits on one screen and each group saves its representative zone',async()=>{
  const zones=new Set();
  const picker=zonePicker({zone:'UTC'},'en',id=>{
    assert.ok(id);
    assert.ok(!zones.has(id),id);
    zones.add(id);
    return true;
  });
  for(let region=0;region<8;region++){
    const page=picker.navigate(0,region);
    assert.equal(picker.navigate(page,9),0);
    assert.equal(picker.navigate(page,region),page);
    const count=picker.controls(page).length-2;
    assert.ok(count>=1 && count<=5);
    assert.equal(picker.page(page).description.split('**UTC').length-1,count);
    for(let button=10;button<10+count;button++)await picker.select(page,button);
  }
  assert.equal(zones.size,31);
  assert.equal(picker.controls(8).length-2,4);
  assert.match(picker.page(1,Date.UTC(2026,6,1)).description,/UTC-7\*\*\nPhoenix/);
  assert.match(picker.page(1,Date.UTC(2026,6,1)).description,/UTC-6\*\*\nDenver/);
});
test('city menu restricts selection to the requester and rechecks server ownership',async()=>{
  const writes=[],edits=[],shown=new Set();
  const stats={language:()=> 'ja',setZone:(...args)=>writes.push(args),drain:async()=>{}};
  const menu=aboutMenu('test',async(url,opts)=>{
    if(!opts.body){
      assert.ok(url.endsWith('/@me'));
      const symbol=decodeURIComponent(url.split('/').at(-2));
      if(opts.method==='PUT')shown.add(symbol);
      else {assert.equal(opts.method,'DELETE');shown.delete(symbol);}
    }
    if(opts.body)edits.push(JSON.parse(opts.body).embeds[0].description);
    return new Response(null,{status:204});
  });
  const info={owner:user};
  const open=async(content,id)=>{
    const reply=command(stats,{...msg,content},Date.UTC(2026,6,1,12),info);
    assert.match(reply.embed.description,/地域を選択/);
    await menu.openZone('https://example.org',channel,id,user,reply.picker);
  };
  const react=(id,name,who=user,event='MESSAGE_REACTION_ADD')=>menu.react(event,{
    message_id:id,user_id:who,channel_id:channel,emoji:{name}
  });
  await open('fs!tz set','1');
  assert.equal(shown.size,9);
  await react('1','2️⃣','other');
  assert.equal(writes.length,0);
  await react('1','7️⃣');
  assert.deepEqual([...shown],['7️⃣','🔴','🔷','⏮️']);
  assert.match(edits.at(-1),/東京・ソウル/);
  await react('1','7️⃣',user,'MESSAGE_REACTION_REMOVE');
  assert.match(edits.at(-1),/上海・北京/);
  await react('1','⏮️');
  assert.match(edits.at(-1),/地域を選択/);
  assert.equal(shown.size,9);
  await react('1','1️⃣');
  await react('1','1️⃣',user,'MESSAGE_REACTION_REMOVE');
  assert.match(edits.at(-1),/フェニックス/);
  await react('1','⏮️',user,'MESSAGE_REACTION_REMOVE');
  await react('1','3️⃣');
  assert.match(edits.at(-1),/ロンドン/);
  await react('1','🔴',user,'MESSAGE_REACTION_REMOVE');
  assert.equal(writes.length,0);
  await react('1','🔴');
  await react('1','🔷');
  assert.equal(shown.size,0);
  assert.deepEqual(writes,[[guild,'Europe/London']]);
  await open('fs!tz set','2');
  info.owner='other';
  await react('2','9️⃣');
  assert.match(edits.at(-1),/所有者/);
  assert.equal(writes.length,1);
});
test('cleanup preserves the first local midnight of a 365-day report',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  const pool={query:(...args)=>db.query(...args),connect:async()=>({...pool,release(){}})};
  const stats=await new PostgresStats(pool).init();
  for(const [id,zone,instant,first] of [
    ['11','America/New_York','2026-03-09T01:00Z','2025-03-09T05:00Z'],
    ['12','America/Los_Angeles','2026-12-19T00:15Z','2025-12-19T08:00Z'],
    ['13','Asia/Tokyo','2026-12-19T12:00Z','2025-12-19T15:00Z']
  ]){
    const now=Date.parse(instant),start=Date.parse(first);
    assert.equal(localDay(start,zone),localDay(now,zone)-364);
    assert.equal(localDay(start-1,zone),localDay(now,zone)-365);
    stats.setZone(id,zone);
    for(const at of [start-1,start]){
      stats.message(id,user,channel,at);
      stats.membership(id,at,1);
      stats.membership(id,at,0);
    }
    stats.voice(id,user,channel,start-60000);
    stats.voice(id,user,null,start+60000);
    await stats.flush(now);
    const report=async args=>command(stats,{...msg,guild_id:id,content:'fs!stats '+args},now,meta).load();
    const {totals}=await report('365');
    assert.deepEqual([totals.msgs,totals.ms,totals.joins,totals.leaves],[1,60000,1,1],zone);
    assert.equal((await report('me daily 365')).points[0].ms,60000);
    assert.equal((await report('heatmap 365')).cells.reduce((n,r)=>n+r.msgs,0),1);
    assert.equal((await report('364')).totals.msgs,0);
  }
  await stats.flush(Date.parse('2026-12-20T00:00Z'));
  for(const table of ['fl_activity','fl_members']){
    assert.equal((await db.query('SELECT count(*)::int AS n FROM '+table)).rows[0].n,0);
  }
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
  assert.equal(run('tz set UTC',start,{id:'45'}).error,'owner');
  assert.equal(run('tz set UTC').zone,'UTC');
  assert.equal(run('tz set America/New_York').zone,'America/New_York');
  assert.equal(run('tz bad/zone').error,'invalidZone');
  assert.equal(run('tz').zone,'America/New_York');
  assert.equal(run('tz',start,{id:'45'}).zone,'America/New_York');
  await s.drain(start);
  await pool.query("UPDATE fl_settings SET zone='Asia/Tokyo' WHERE uid<>0");
  await pool.query("INSERT INTO fl_settings(guild,uid,zone) VALUES ($1,123,'Europe/London')",[guild]);
  const restored=await new PostgresStats(pool).init();
  assert.equal(restored.setting(guild,'123'),undefined);
  assert.equal(restored.language(guild,user),'en');
  assert.equal(restored.stopped(guild,'67'),true);
  assert.equal(restored.setting(guild,user).zone,null);
  assert.equal(restored.zone(guild),'America/New_York');
  assert.equal(restored.zone('5'),'Asia/Tokyo');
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
  const other=await run('<@'+user+'> 2',now,{id:'45'}).load();
  assert.equal(other.zone,me.zone);
  assert.equal(other.end,me.end);
  assert.equal(other.postsRank,me.postsRank);
  const year=await run('365',now).load();
  assert.equal(year.interval,'monthly');
  assert.equal(year.previous,false);
  assert.equal(year.totals.msgs,2);
  assert.equal(year.points.reduce((sum,p)=>sum+p.ms,0),me.totals.ms);
  assert.equal((await run('top 365',now).load()).rows[0].move,undefined);
  assert.equal((await run('me daily 180',now).load()).points.length,26);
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
  assert.equal(run('tz reset',now+8000).zone,'Asia/Tokyo');
  const midnight=Date.parse('2026-11-02T18:15:00Z');
  run('tz set Asia/Kathmandu',midnight);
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
  const tz=command(stats,{...msg,content:'fs!tz set UTC'},Date.now());
  assert.equal(tz.error,'sqlite');
  assert.equal((await renderer.render(tz,null,new Map())).readUInt32BE(16),1500);
});
