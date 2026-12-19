import { test } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { Stats, dayOf } from '../src/stats.js';
import { about, createHandler } from '../src/commands.js';
import { aboutMenu, connect, deliver, send, prepareCard } from '../src/gateway.js';
import { render, ticks } from '../src/cards.js';
import { locale } from '../src/i18n.js';
import { createCanvas, loadImage } from '@napi-rs/canvas';

test('personal settings use DMs, while server settings and normal reports stay public',async t=>{
  const {post}=setup(t);
  const message={id:'9',channel_id:'2',author:{id:'3'}};
  const api='https://example.org/v1';
  const request=async(url,opts)=>{
    if(url===api+'/users/@me/channels'){
      assert.deepEqual(JSON.parse(opts.body),{recipient_id:'3'});
      return Response.json({id:'55',type:1});
    }
    assert.equal(url,api+'/channels/55/messages');
    const body=JSON.parse(opts.body instanceof FormData?opts.body.get('payload_json'):opts.body);
    assert.ok(!body.message_reference);
    return Response.json({id:'77'});
  };
  let time=now;
  for(const name of ['privacy','hidden','optout','optin']){
    const reply=post('fs!'+name,{},time+=3000);
    assert.equal(reply.direct,true);
    const delivered=await deliver(api,'test',message,reply,render(reply),request);
    assert.equal(delivered.channel,'55');
  }
  const delivered=await deliver(api,'test',message,{direct:true},{embed:{title:'Private'}},request);
  assert.deepEqual(delivered,{channel:'55',id:'77'});
  for(const name of ['tz','tz reset','tz set','tz set Europe/London','help','stats me','lang','about privacy']){
    assert.ok(!post('fs!'+name,{},time+=3000).direct);
  }
  assert.match(locale('ja').languageHint,/To switch to English.*fs!lang en/);
  assert.match(locale('en').languageHint,/日本語にするには、fs!lang ja/);
});

test('failed DM creation or delivery never forwards personal data or opens a public menu',async()=>{
  for(const failOpen of [true,false]){
    const notices=[];
    const result=await deliver('https://example.org/v1','test',{id:'9',channel_id:'2',author:{id:'3'}},
      {direct:true,lang:'en'},{embed:{title:'SECRET'}},async(url,opts)=>{
        if(url.endsWith('/@me/channels')&&!failOpen)return Response.json({id:'55',type:1});
        if(url.endsWith('/2/messages')){
          notices.push(opts.body);
          return Response.json({id:'88'});
        }
        return new Response(null,{status:403});
      });
    assert.equal(result.id,undefined);
    assert.equal(notices.length,1);
    assert.doesNotMatch(notices[0],/SECRET/);
    assert.match(notices[0],/DM/);
  }
});

test('返信言語は実行者とサーバー別に保持し、再起動後も復元する',t=>{
  const dir=mkdtempSync(join(tmpdir(),'flusta-lang-'));
  const path=join(dir,'lang.sqlite');
  let stats=new Stats(path);
  t.after(()=>{stats.db.close();rmSync(dir,{recursive:true,force:true});});
  let handle=createHandler(stats);
  const run=(content,extra={})=>handle('MESSAGE_CREATE',{...msg,...extra,content},now);
  handle('READY',{user:{id:'999'}},now);
  assert.equal(run('fs!lang').lang,'ja');
  assert.equal(run('<@999> !stats lang EN').lang,'en');
  assert.equal(run('fs!lang',{author:{id:'4'}}).lang,'ja');
  assert.equal(run('fs!lang',{guild_id:'7',channel_id:'8'}).lang,'ja');
  stats.db.close();
  stats=new Stats(path);
  handle=createHandler(stats);
  assert.equal(run('fs!lang').lang,'en');
  assert.equal(run('fs!lang fr').invalid,true);
  assert.equal(run('fs!lang ja extra').lang,'en');
  assert.equal(run('fs!stats <@4> daily 7').lang,'en');
  assert.equal(run('fs!lang ja').lang,'ja');
  assert.equal(stats.db.prepare('SELECT count(*) AS n FROM language_en').get().n,0);
  assert.equal(stats.report('1',now,1).msgs,0);
});

test('英語の統計画像は名前と数値を保ち、空データと全画面を描画できる',t=>{
  const {handle,post}=setup(t);
  handle('GUILD_CREATE',{id:'1',name:'投稿数',channels:[{id:'2',name:'参加'}]},now);
  post('fs!lang en');
  for(const [i,cmd] of ['','me','daily','me daily','top','voice','channels','heatmap','privacy','help','lang'].entries()){
    const card=post('fs!stats '+cmd,{},now+3000*i);
    assert.equal(card.lang,'en');
    assert.equal(render(card).readUInt32BE(1),0x504e470d);
  }
  post('hello',{},now+33000);
  const report=post('fs!stats',{},now+36000);
  assert.equal(report.server,'投稿数');
  assert.equal(report.channels[0].name,'参加');
  assert.equal(report.totals.msgs,1);
  assert.notDeepEqual(render(report),render({...report,lang:'ja'}));
  assert.equal(locale('en').period(1),'Today');
  assert.equal(locale('en').time(3660000),'1h 1m');
  assert.equal(locale('ja').time(3660000),'1時間1分');
  assert.equal(locale('en').peak({weekday:6,hour:0}).trim(),'Peak  Sun 00:00');
});

test('英語で開いたAboutは言語の再設定後も英語でページを切り替える',async t=>{
  const {post}=setup(t);
  post('fs!lang en');
  const reply=post('fs!about');
  assert.equal(reply.embed.fields[2].name,'Uptime');
  const pages=[];
  const menu=aboutMenu('test',async(url,opts)=>{
    if(opts.body)pages.push(JSON.parse(opts.body).embeds[0]);
    return new Response(null,{status:204});
  });
  await menu.open('https://example.org','2','123','3',reply.page,reply.lang);
  post('fs!lang ja');
  for(const name of ['📖','🔒','🔒']){
    await menu.react('MESSAGE_REACTION_ADD',{channel_id:'2',message_id:'123',user_id:'3',emoji:{name}});
  }
  assert.equal(pages[0].title,'Help');
  assert.equal(pages[1].title,'Privacy policy');
  assert.match(pages[1].fields[0].value,/365 days/);
  assert.equal(pages[2].fields[2].name,'Uptime');
});

test('Flustaの紹介はメンション付きでも通知なしのEmbedで返信する',async t=>{
  const {handle,post,stats}=setup(t);
  handle('READY',{user:{id:'999'}},now);
  const reply=post('<@999> !stats about');
  assert.equal(reply.view,'about');
  assert.match(reply.embed.description,/📖 使い方.*🔒 プライバシーポリシー/);
  assert.deepEqual(reply.embed.fields.map(f=>f.name),['Version','Server','稼働時間','最終更新日時']);
  assert.ok(reply.embed.fields.slice(0,3).every(f=>f.inline));
  assert.match(reply.embed.fields[2].value,/^\d+:\d\d:\d\d$/);
  assert.match(reply.embed.fields[3].value,/JST/);
  assert.match(reply.embed.footer.text,/Ping 計測中, \d+ MB heap/);
  assert.equal(post('fs!info',{},now+3000).view,'about');
  assert.equal(stats.report('1',now+3000,1).msgs,0);
  let sent=false;
  await send('https://example.org/v1','test','2','123',reply,async(url,opts)=>{
    assert.equal(opts.headers['Content-Type'],'application/json');
    const payload=JSON.parse(opts.body);
    assert.equal(payload.embeds.length,1);
    assert.match(payload.embeds[0].author.name,/Flusta/);
    assert.equal(payload.message_reference.message_id,'123');
    assert.equal(payload.allowed_mentions.replied_user,false);
    assert.equal('content' in payload,false);
    assert.equal('attachments' in payload,false);
    sent=true;
    return Response.json({});
  });
  assert.ok(sent);
});

test('紹介のリアクションで本人だけが元のEmbedを切り替えられる',async ()=>{
  const calls=[];
  const menu=aboutMenu('token',async(url,opts)=>{
    calls.push([opts.method,url,opts.body && (JSON.parse(opts.body).embeds[0].title ?? JSON.parse(opts.body).embeds[0].author.name)]);
    return new Response(null,{status:204});
  });
  await menu.open('https://example.org','2','3','4','home');
  const d={channel_id:'2',message_id:'3',user_id:'4',emoji:{name:'📖'}};
  await menu.react('MESSAGE_REACTION_ADD',{...d,user_id:'5'});
  assert.deepEqual(calls.map(c=>c[0]),['PUT','PUT']);
  await menu.react('MESSAGE_REACTION_ADD',d);
  await menu.react('MESSAGE_REACTION_REMOVE',d);
  await menu.react('MESSAGE_REACTION_ADD',{...d,emoji:{name:'🔒'}});
  assert.deepEqual(calls.slice(2).map(c=>c[2]),['使い方','Flusta','プライバシーポリシー']);
  assert.ok(calls.slice(2).every(([method,url])=>method==='PATCH' && url.endsWith('/channels/2/messages/3')));
});

test('リアクション不可なら直接コマンドを案内する',async t=>{
  const {post}=setup(t);
  assert.equal(post('fs!about usage').page,'usage');
  assert.equal(post('fs!about data',{},now+3000).page,'privacy');
  assert.equal(post('fs!about privacy',{},now+6000).embed.title,'プライバシーポリシー');
  let footer;
  const menu=aboutMenu('token',async(url,opts)=>{
    if(opts.method==='PUT') return new Response(null,{status:403});
    footer=JSON.parse(opts.body).embeds[0].footer.text;
    return new Response(null,{status:204});
  });
  await assert.rejects(menu.open('https://example.org','2','3','4','home'),/403/);
  assert.match(footer,/fs!about usage.*fs!about privacy/);
});

test('同じ人の投稿・通話ランキングは画像を共有し、取得失敗時も描画できる',async t=>{
  const {handle,post,stats}=setup(t);
  handle('GUILD_CREATE',{id:'1'},now);
  post('hello',{author:{id:'3',username:'sora',avatar:'hash3'}});
  stats.add.run('1',dayOf(now),'3','2',1,60000);
  stats.add.run('1',dayOf(now),'5','2',1,120000);
  const calls=[];
  const sample=createCanvas(32,32);
  const ctx=sample.getContext('2d');
  ctx.fillStyle='#ff0000';ctx.fillRect(0,0,32,32);
  const request=async(url,opts)=>{
    calls.push(url);
    if(url.includes('/members/'))return Response.json({user:{username:'umi',avatar:'hash5'}});
    if(url.includes('hash5'))return new Response(null,{status:404});
    return new Response(sample.toBuffer('image/png'),{headers:{'Content-Type':'image/png'}});
  };
  const endpoints={api:'https://example.org/api',media:'https://example.org/media'};
  const server=post('fs!stats');
  assert.equal(server.leaders[0].avatar,'hash3');
  await prepareCard(endpoints,'test',server,request);
  assert.equal(server.voiceLeaders[0].name,'umi');
  assert.equal(calls.filter(url=>url.includes('/avatars/3/')).length,1);
  assert.equal(calls.filter(url=>url.includes('/avatars/5/')).length,1);
  const top=post('fs!stats top',{},now+3000);
  const image=await loadImage(await prepareCard(endpoints,'test',top,request));
  ctx.drawImage(image,186,312,1,1,0,0,1,1);
  assert.deepEqual([...ctx.getImageData(0,0,1,1).data],[255,0,0,255]);
  calls.length=0;
  await prepareCard(endpoints,'test',post('fs!stats channels',{},now+6000),request);
  assert.equal(calls.length,0);
});

const now = Date.parse('2026-12-17T00:00:00+09:00');
const msg = { guild_id:'1', channel_id:'2', author:{ id:'3' }, content:'hello' };
const vc = { guild_id:'1', channel_id:'4', user_id:'3' };
test('全返信の背景を統一し、ランキングは人数に合わせて伸縮する',async t=>{
  const {post}=setup(t);
  const ctx=createCanvas(1,1).getContext('2d');
  post('x');
  const views=['','me','top','voice','channels','help','daily','me daily','heatmap','privacy'];
  for(const [i,view] of views.entries()){
    const card=post('fs!stats '+view,{},now+3000*i);
    const png=await loadImage(render(card));
    ctx.drawImage(png,0,0,1,1,0,0,1,1);
    assert.deepEqual([...ctx.getImageData(0,0,1,1).data],[25,26,28,255],view);
    if(view==='top'){
      const more=render({...card,rows:Array(10).fill(card.rows[0])});
      assert.equal(more.readUInt32BE(20)-png.height,9*56*1.5);
    }
  }
});
test('SQLiteを開き直しても投稿数と通話時間が残る', t => {
  const dir = mkdtempSync(join(tmpdir(), 'fluxer-stat-'));
  const path = join(dir, 'test.sqlite');
  t.after(() => {
    second.db.close();
    rmSync(dir,{recursive:true,force:true});
  });
  const first = new Stats(path);
  const handle = createHandler(first);
  handle('MESSAGE_CREATE',msg,now);
  handle('VOICE_STATE_UPDATE',vc,now);
  first.flush(now+90000,undefined,true);
  first.db.close();
  const second = new Stats(path);
  const result = second.report('1',now+100000,1);
  assert.deepEqual([result.msgs,result.ms,result.active],[1,90000,1]);
});
function setup(t, options) {
  const stats = new Stats();
  t.after(() => stats.db.close());
  const handle = createHandler(stats, options);
  const post = (content, extra = {}, time = now) => handle('MESSAGE_CREATE', { ...msg, content, ...extra }, time);
  return { stats, handle, post };
}

test('short commands and legacy aliases share cooldowns and never count as posts',t=>{
  const {handle,post}=setup(t);
  handle('READY',{user:{id:'999'}},now);
  let clock=now;
  const run=content=>post(content,{},clock+=3000);
  assert.equal(run('FS!HELP').view,'help');
  assert.equal(post('fs!stats help',{},clock),undefined);
  assert.equal(run('fs!stats help').view,'help');
  assert.equal(run('<@999> !help').view,'help');
  assert.equal(run('<@!999> !stats <@5> daily 7').uid,'5');
  assert.equal(run('fs!stats me daily 30').days,30);
  assert.equal(run('fs!stats me daily 30').uid,'3');
  assert.equal(run('fs!stats me').uid,'3');
  assert.equal(run('fs!stats').totals.msgs,0);
  for(const name of ['me','daily','top','voice','channels','heatmap']){
    assert.equal(run('fs!'+name),undefined);
    assert.equal(run('<@999> !'+name),undefined);
  }
  for(const text of ['!help','fs!helpful','<@888> !help','!optout'])assert.equal(run(text),undefined);
  assert.equal(run('fs!privacy').stopped,false);
});

test('DM・Bot・Webhook・システム投稿・コマンド・別サーバーを除外', t => {
  const { post, stats } = setup(t);
  for (const extra of [{guild_id:null},{guild_id:'9'},{author:{id:'4',bot:true}},{webhook_id:'5'},{type:7}])
    post('test', extra);
  post('hello', {type:19});
  assert.equal(post('fs!stats').totals.msgs,1);
  assert.equal(post('fs!stats'), undefined);
  assert.equal(stats.report('1', now, 1).msgs, 1);
});

test('同じ利用者がいる複数サーバーでも名前・集計・公開設定は独立する',t=>{
  const {handle,post}=setup(t);
  const other={guild_id:'9',channel_id:'8'};
  for(const [id,channel,name] of [['1','2','広場'],['9','8','サークル']]){
    handle('GUILD_CREATE',{id,name,channels:[{id:channel,name:name+'雑談'}]},now);
  }
  post('hello');
  post('hello',other);
  post('hello',other);
  post('fs!optout');
  const second=post('fs!stats me',other);
  assert.equal(second.server,'サークル');
  assert.equal(second.totals.msgs,2);
  assert.deepEqual(second.channels.map(row=>row.name),['サークル雑談']);
  const first=post('fs!stats',{},now+3000);
  assert.equal(first.server,'広場');
  assert.equal(first.totals.msgs,1);
  assert.equal(first.leaders.length,0);
  assert.deepEqual(first.channels.map(row=>row.name),['広場雑談']);
});

test('JST日付境界、VCの移動、ミュート、退出、集計中の二重加算防止', t => {
  const { handle, stats } = setup(t);
  handle('GUILD_CREATE', {id:'1', voice_states:[vc]}, now-60000);
  handle('VOICE_STATE_UPDATE', {...vc, self_mute:true}, now);
  assert.equal(stats.report('1',now+1000,1).ms,1000);
  handle('VOICE_STATE_UPDATE', {...vc,channel_id:'5'},now+2000);
  handle('VOICE_STATE_UPDATE', {...vc,channel_id:null},now+4000);
  assert.equal(stats.report('1',now+5000,1).ms,4000);
  assert.equal(stats.report('1',now+5000,2).ms,64000);
});

test('切断中の時間を除外し、サーバーの再同期で復元', t => {
  const { handle, stats } = setup(t);
  handle('VOICE_STATE_UPDATE', vc, now);
  stats.flush(now+5000,undefined,true);
  handle('GUILD_SYNC',{id:'1',voice_states:[vc]},now+60000);
  assert.equal(stats.report('1',now+62000,1).ms,7000);
});

test('ランキング・個人・日別・入退会', t => {
  const { handle,post,stats } = setup(t);
  handle('GUILD_CREATE',{id:'1',channels:[{id:'2',name:'雑談'}]},now-2);
  post('x',{},now-1);
  post('x',{author:{id:'5'}});
  post('x',{author:{id:'5'}});
  handle('GUILD_MEMBER_ADD',msg,now);
  handle('GUILD_MEMBER_REMOVE',msg,now);
  handle('VOICE_STATE_UPDATE',vc,now);
  const top=post('fs!stats top').rows[0];
  assert.equal(top.id,'5');
  assert.equal(top.msgs,2);
  assert.equal(post('fs!stats me 1',{},now+3000).totals.msgs,0);
  assert.equal(post('fs!stats <@5>',{},now+6000).totals.msgs,2);
  assert.equal(post('fs!stats daily 3',{},now+9000).points[0].msgs,0);
  assert.equal(post('fs!stats channels',{},now+12000).rows[0].msgs,3);
  assert.equal(post('fs!stats voice',{},now+60000).rows[0].ms,60000);
  const result = stats.report('1',now+60000,7);
  assert.deepEqual([result.active,result.joins,result.leaves],[2,1,1]);
});

test('除外チャンネルと返信先の制限', t => {
  const { handle,post,stats } = setup(t,{excluded:new Set(['4']), reports:new Set(['8'])});
  handle('VOICE_STATE_UPDATE',vc,now);
  post('x',{channel_id:'4'});
  post('x');
  assert.equal(post('fs!stats'),undefined);
  assert.equal(post('fs!stats',{channel_id:'8'}).totals.msgs,1);
  assert.equal(stats.report('1',now+100,1).ms,0);
});

test('今日を含む365日分だけを全集計テーブルに保持し、表示は365日まで', t => {
  const { stats,post } = setup(t);
  for (const days of [364,365]) {
    const day=dayOf(now)-days;
    stats.add.run('1',day,'3','2',1,0);
    stats.member.run('1',day,1,0);
    stats.detail.run('1',day,'3',1,0);
    stats.hourly.run('1',day,0,1,0);
  }
  assert.equal(post('fs!stats 366').view,'help');
  assert.equal(post('fs!stats daily 90',{},now+3000).points.length,90);
  for(const table of ['activity','membership','voice_details','hourly']){
    assert.deepEqual(stats.db.prepare(`SELECT day FROM ${table}`).all().map(r=>r.day),[dayOf(now)-364]);
  }
  stats.flush(now+86400000);
  assert.equal(stats.report('1',now+86400000,366).msgs,0);
});

test('週別・月別のグラフでも指定期間の投稿数、通話時間、比較表を維持する',t=>{
  const {stats,post}=setup(t);
  for(let i=0;i<365;i++)stats.add.run('1',dayOf(now)-i,'3','2',1,60000);
  let clock=now;
  const run=cmd=>post('fs!stats '+cmd,{},clock+=3000);
  for(const [n,interval,count] of [[90,'daily',90],[91,'weekly',13],[180,'weekly',26],[181,'monthly',7],[365,'monthly',13]]){
    const card=run('me '+n);
    assert.equal(card.interval,interval);
    assert.equal(card.points.length,count);
    assert.equal(card.points.reduce((sum,p)=>sum+p.msgs,0),n);
    assert.equal(card.points.reduce((sum,p)=>sum+p.ms,0),n*60000);
    assert.equal(card.totals.msgs,n);
    assert.deepEqual(card.periods.map(p=>p.msgs),[1,7,14]);
    assert.equal(card.streak,365);
    assert.ok(render(card).length);
  }
  const year=run('daily 365');
  assert.equal(year.points[0].msgs,14);
  assert.equal(year.points.at(-1).msgs,17);
  assert.ok(render({...year,lang:'en'}).length);
  assert.equal(run('182').previous.msgs,182);
  assert.equal(run('183').previous,false);
  assert.equal(run('top 365').rows[0].move,undefined);
  assert.equal(run('365').totals.msgs,365);
});

test('365日連続の活動と90日分の前期比を集計する',t=>{
  const {stats,post}=setup(t);
  for(let i=0;i<365;i++)stats.add.run('1',dayOf(now)-i,'3','2',1,0);
  const card=post('fs!stats me 90');
  assert.equal(card.streak,365);
  assert.equal(card.previous.msgs,90);
  assert.match(about('privacy').embed.fields[0].value,/365日/);
});

test('Identify・Heartbeat・重複イベント・再接続', async () => {
  const sent = [], seen = [];
  const socket = { send: raw => sent.push(JSON.parse(raw)), close() {} };
  const runtime={};
  const done = connect({ socket, runtime, media:'https://media.example.org/', token:'test', dispatch: event => seen.push(event) });
  const receive = data => socket.onmessage({data:JSON.stringify(data)});
  receive({op:10,d:{heartbeat_interval:40000}});
  receive({op:0,t:'READY',s:1,d:{user:{id:'123',avatar:'hash'}}});
  for (let i=0;i<2;i++) receive({op:0,t:'MESSAGE_CREATE',s:2});
  receive({op:1});
  receive({op:11});
  receive({op:7});
  assert.equal((await done).ready,true);
  assert.deepEqual(seen,['READY','MESSAGE_CREATE']);
  const {embed}=about('home',runtime);
  assert.equal(embed.author.icon_url,'https://media.example.org/avatars/123/hash.png?size=128');
  assert.match(embed.footer.text,/Ping \d+ ms/);
  assert.equal(sent[0].d.token,'test');
  assert.deepEqual(sent[1],{op:1,d:2});
});

test('臨時Heartbeatの直後に定期送信時刻が来ても切断しない',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const sent=[];
  let closes=0;
  const socket={send:raw=>sent.push(JSON.parse(raw)),close(){closes++;}};
  const done=connect({socket,token:'test',dispatch(){}});
  const receive=(op,d)=>socket.onmessage({data:JSON.stringify({op,d})});
  receive(10,{heartbeat_interval:41250});
  t.mock.timers.tick(20625);
  assert.equal(sent[1].op,1);
  receive(11);
  t.mock.timers.tick(41249);
  receive(1,null);
  t.mock.timers.tick(500);
  assert.equal(sent.length,3);
  assert.equal(closes,0);
  receive(11);
  t.mock.timers.tick(40750);
  assert.equal(sent.length,4);
  receive(11);
  socket.onclose({code:4009});
  assert.equal((await done).reason,'WebSocket close 4009');
});

test('ACKが来ないときは臨時送信があってもタイムアウトする',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const socket={send(){},close(){}};
  const done=connect({socket,token:'test',dispatch(){}});
  socket.onmessage({data:JSON.stringify({op:10,d:{heartbeat_interval:41250}})});
  t.mock.timers.tick(20625);
  t.mock.timers.tick(40000);
  socket.onmessage({data:'{"op":1}'});
  t.mock.timers.tick(1250);
  assert.equal((await done).reason,'Heartbeat ACK タイムアウト');
});

test('個人別順位、チャンネル、日別フィルター、画像のみの返信',async t=>{
  const {handle,post}=setup(t);
  handle('GUILD_CREATE',{id:'1',channels:[{id:'2',name:'雑談'}]},now);
  post('a');
  post('b',{author:{id:'5'}});
  post('c',{author:{id:'5'}});
  const me=post('fs!stats me');
  assert.equal(me.postsRank,2);
  assert.equal(me.channels[0].name,'雑談');
  assert.equal(me.channels[0].msgs,1);
  assert.equal(me.voiceRank,null);
  assert.equal(me.points.length,14);
  const daily=post('fs!stats me daily 30',{},now+3000);
  assert.equal(daily.points.length,30);
  assert.equal(daily.points.at(-1).msgs,1);
  const png=await prepareCard({api:'https://example.org'},'test',me,async()=>Response.json({user:{username:'sample'}}));
  assert.equal(png.subarray(1,4).toString(),'PNG');
  assert.equal(png.readUInt32BE(16),1920);
  assert.equal(png.readUInt32BE(20),1080);
  assert.equal(me.name,'sample');
  assert.equal(render(daily).readUInt32BE(16),1500);
});

test('通話の移動と再同期は入室に含めず、画面共有のみを日別に計測', t=>{
  const {handle,post}=setup(t);
  const update=(state,ms)=>handle('VOICE_STATE_UPDATE',{...vc,...state},now+ms);
  update({self_stream:true},-3000);
  update({channel_id:'5',self_stream:true},1000);
  update({channel_id:'5',self_stream:false},4000);
  handle('GUILD_SYNC',{id:'1',voice_states:[vc]},now+5000);
  update({channel_id:null},6000);
  const today=post('fs!stats me 1',{},now+7000);
  assert.deepEqual([today.calls,today.sharing,today.totals.ms],[0,4000,6000]);
  const both=post('fs!stats me 2',{},now+10000);
  assert.deepEqual([both.calls,both.sharing,both.totals.channels],[1,7000,2]);
});

test('サーバーの前期比較・現在人数・上位チャンネルを集計',t=>{
  const {handle,post}=setup(t);
  handle('GUILD_CREATE',{id:'1',member_count:40,
    channels:Array.from({length:7},(_,i)=>({id:String(i+10),name:'部屋'+i}))},now-86400000);
  post('old',{},now-86400000);
  handle('GUILD_MEMBER_ADD',{guild_id:'1'},now);
  for(let i=0;i<7;i++)post('post',{channel_id:String(i+10)});
  const result=post('fs!stats 1');
  assert.equal(result.memberCount,41);
  assert.equal(result.previous.msgs,1);
  assert.equal(result.channels.length,5);
  assert.equal(result.leaders[0].msgs,7);
  assert.equal(result.totals.msgs,7);
});

test('名前不明のチャンネルは順位計算から除き、合計には含める',t=>{
  const {handle,stats,post}=setup(t);
  handle('GUILD_CREATE',{id:'1',channels:[{id:'2',name:'123'},{id:'4',name:'  '}]},now);
  const day=dayOf(now);
  for(let i=0;i<12;i++)stats.add.run('1',day,'3',String(i+4),5,5000);
  for(const d of [day-1,day])stats.add.run('1',d,'3','2',1,1000);
  const rows=post('fs!stats channels 1').rows;
  assert.deepEqual(rows.map(r=>[r.name,r.move]),[['123',0]]);
  for(const cmd of ['fs!stats 1','fs!stats me 1']){
    const card=post(cmd,{},cmd==='fs!stats 1'?now+3000:now+6000);
    assert.equal(card.totals.msgs,61);
    assert.equal(card.totals.ms,61000);
    assert.deepEqual(card.channels.map(r=>r.name),['123']);
    assert.equal(card.voiceChannel.name,'123');
  }
  handle('CHANNEL_DELETE',{guild_id:'1',id:'2'},now+7000);
  assert.deepEqual(post('fs!stats channels',{},now+9000).rows,[]);
});

test('個人の比較表は指定期間と独立し、投稿と通話の対象を分ける',t=>{
  const {stats,post,handle}=setup(t);
  handle('GUILD_CREATE',{id:'1',channels:[{id:'2',name:'雑談'},{id:'4',name:'通話'}]},now);
  const day=dayOf(now);
  for(const offset of [0,6,7,13,14]) stats.add.run('1',day-offset,'3','2',2,1000);
  stats.add.run('1',day,'3','4',0,3000);
  stats.add.run('1',day,'5','4',4,2000);
  const me=post('fs!stats me 1');
  assert.equal(me.points.length,1);
  assert.deepEqual(me.periods.map(p=>[p.n,p.msgs,p.ms]),[[1,2,4000],[7,4,5000],[14,8,7000]]);
  assert.equal(me.channels[0].id,'2');
  assert.equal(me.voiceChannel.id,'4');
  assert.deepEqual([me.postsRank,me.voiceRank],[2,1]);
  const server=post('fs!stats 1',{},now+3000);
  assert.deepEqual([server.leaders[0].id,server.voiceLeaders[0].id],['5','3']);
});

test('fs!stats を優先し、単独の !stats では返信や設定変更をしない',t=>{
  const {handle,post,stats}=setup(t);
  assert.equal(post('!stats'),undefined);
  handle('READY',{user:{id:'999'}},now);
  assert.equal(post(' !stats optout'),undefined);
  assert.equal(post('st!stats'),undefined);
  assert.equal(post('st!stats optout'),undefined);
  assert.equal(stats.stopped('1','3'),false);
  assert.equal(post('!stats me <@999>'),undefined);
  assert.equal(post('fs!statsfoo'),undefined);
  assert.equal(post('  FS!stats me 30').days,30);
  assert.equal(post('fs!help'),undefined);
  assert.equal(post('fs!hidden').hidden,true);
  assert.equal(post('<@999> !stats privacy').hidden,true);
});

test('Bot宛てのメンションだけを取り除き、対象ユーザーと日数を維持する',t=>{
  const {handle,post,stats}=setup(t);
  handle('READY',{user:{id:'999'}},now);
  assert.equal(post('<@999> !stats').view,'summary');
  assert.equal(post('<@999> !stats optout').hidden,true);
  const card=post('<@!999>　!stats <@5> daily 7',{},now+3000);
  assert.equal(card.uid,'5');
  assert.equal(card.days,7);
  assert.equal(card.view,'daily');
  assert.equal(post('fs!help',{},now+6000).view,'help');
  assert.equal(stats.report('1',now+6000,1).msgs,0);
  assert.equal(post('<@888> !stats',{},now+9000),undefined);
  assert.equal(stats.report('1',now+9000,1).msgs,0);
  assert.equal(post('<@999> !stats optin',{},now+10000).stopped,false);
  assert.equal(post('<@888> !stats',{},now+12000),undefined);
  assert.equal(stats.report('1',now+12000,1).msgs,1);
});

test('コマンドへの画像返信で通知を抑止し、429の後も同じ返信先に再試行',async () => {
  let calls = 0;
  const png=render({view:'help'});
  await send('https://example.org/v1','test','2','1420000000000000012',png,async (url, options) => {
    assert.equal(url,'https://example.org/v1/channels/2/messages');
    assert.equal(options.headers.Authorization,'Bot test');
    const payload=JSON.parse(options.body.get('payload_json'));
    assert.equal('content' in payload,false);
    assert.deepEqual(payload.message_reference,{type:0,message_id:'1420000000000000012',channel_id:'2'});
    assert.deepEqual(payload.allowed_mentions,{parse:[],replied_user:false});
    assert.equal(payload.attachments[0].id,0);
    assert.equal(options.body.get('files[0]').type,'image/png');
    assert.deepEqual(Buffer.from(await options.body.get('files[0]').arrayBuffer()),png);
    return ++calls === 1 ? Response.json({retry_after:0.001},{status:429}) : Response.json({});
  });
  assert.equal(calls,2);
});

test('等間隔の日付ラベルは14日間で3日刻み',()=>{
  assert.deepEqual(ticks(14,6),[0,3,6,9,12]);
  for(let days=1;days<=90;days++){
    const indexes=ticks(days,6);
    assert.ok(indexes.length<=6 && indexes.at(-1)<days);
    assert.ok(indexes.every((n,i)=>!i || n-indexes[i-1]===indexes[1]));
  }
});

test('JSTの曜日・時間別集計は日付をまたぐ通話を分割する',t=>{
  const {handle,post}=setup(t);
  handle('VOICE_STATE_UPDATE',vc,now-600000);
  post('before',{},now-1000);
  post('after');
  post('another',{guild_id:'9'});
  handle('VOICE_STATE_UPDATE',{...vc,channel_id:null},now+600000);
  const heat=post('fs!stats heatmap 2',{},now+602000);
  assert.deepEqual(heat.cells.map(r=>[r.weekday,r.hour,r.msgs,r.ms]),[[2,23,1,600000],[3,0,1,600000]]);
  assert.equal(render(heat).subarray(1,4).toString(),'PNG');
  assert.equal(post('fs!stats heatmap 1',{},now+605000).cells.length,1);
});

test('同順位・前期からの順位変動・個人前期比と連続活動日',t=>{
  const {stats,post}=setup(t);
  const day=dayOf(now);
  for(const [offset,id,n] of [[3,'3',2],[3,'5',4],[1,'3',2],[0,'3',5],[0,'5',5],[0,'6',5]])
    stats.add.run('1',day-offset,id,'2',n,0);
  const me=post('fs!stats me 2');
  assert.equal(me.previous.msgs,2);
  assert.equal(me.streak,2);
  const rows=post('fs!stats top 2',{},now+3000).rows;
  assert.deepEqual(rows.map(r=>r.move),[1,-1,'new']);
  assert.equal(post('fs!stats top 46',{},now+6000).rows[0].move,undefined);
});

test('optoutは進行中の通話を区切り、再接続後も全体・時間別・入退室を含め集計しない',t=>{
  const {stats,handle,post}=setup(t);
  const state={guild_id:'1',user_id:'3',channel_id:'4',self_stream:true};
  handle('VOICE_STATE_UPDATE',state,now);
  post('before');
  assert.equal(post('fs!optout',{},now+1000).stopped,true);
  post('after',{},now+2000);
  handle('GUILD_CREATE',{id:'1',voice_states:[state]},now+3000);
  handle('VOICE_STATE_UPDATE',state,now+4000);
  handle('GUILD_MEMBER_REMOVE',{guild_id:'1',user:{id:'3'}},now+5000);
  assert.equal(stats.live.size,0);
  const totals=stats.report('1',now+6000,1);
  assert.equal(totals.msgs,1);
  assert.equal(totals.ms,1000);
  assert.equal(totals.leaves??0,0);
  const profile=stats.report('1',now+6000,1,'profile','3');
  assert.equal(profile.sharing,1000);
  assert.equal(profile.calls,1);
  const heat=stats.report('1',now+6000,1,'heatmap');
  assert.equal(heat[0].msgs,1);
  assert.equal(heat[0].ms,1000);
  post('other',{guild_id:'9'},now+7000);
  assert.equal(stats.report('9',now+7000,1).msgs,1);
  assert.equal(post('fs!optin',{},now+8000).stopped,false);
  post('again',{},now+9000);
  assert.equal(stats.report('1',now+9000,1).msgs,2);
});

test('旧版optoutは停止に移行し、hiddenは再起動後も集計を続ける',t=>{
  const dir=mkdtempSync(join(tmpdir(),'flusta-settings-'));
  const path=join(dir,'test.sqlite');
  let stats=new Stats(path);
  t.after(()=>{stats.db.close();rmSync(dir,{recursive:true,force:true});});
  stats.db.exec("DROP TABLE stopped; INSERT INTO hidden VALUES ('1','3')");
  stats.db.close();
  stats=new Stats(path);
  assert.equal(stats.stopped('1','3'),true);
  const handle=createHandler(stats);
  const result=handle('MESSAGE_CREATE',{...msg,content:'fs!hidden'},now);
  assert.equal(result.stopped,false);
  assert.equal(result.hidden,true);
  stats.db.close();
  stats=new Stats(path);
  assert.equal(stats.hidden('1','3'),true);
  assert.equal(stats.stopped('1','3'),false);
  stats.message('1','3','2',now);
  stats.voice('1','3','4',now);
  assert.equal(stats.report('1',now+1000,1).ms,1000);
  assert.equal(stats.report('1',now+1000,1).msgs,1);
  assert.deepEqual(stats.report('1',now+1000,1,'top'),[]);
  assert.deepEqual(stats.report('1',now+1000,1,'voice'),[]);
});

test('非公開は本人だけが設定でき、メンション・日別・両ランキングに反映する',t=>{
  const {stats,post}=setup(t);
  stats.add.run('1',dayOf(now),'3','2',5,60000);
  stats.add.run('1',dayOf(now),'4','2',2,1000);
  const other={author:{id:'4'}};
  post('fs!stats me');
  assert.equal(post('fs!optout').hidden,true);
  assert.equal(stats.hidden('9','3'),false);
  assert.equal(post('fs!stats <@3>',other,now+3000).blocked,true);
  assert.equal(post('fs!stats <@3> daily 7',other,now+6000).blocked,true);
  const server=post('fs!stats',other,now+9000);
  assert.equal(server.totals.msgs,7);
  for(const list of [server.leaders,server.voiceLeaders,post('fs!stats top',other,now+12000).rows,
    post('fs!stats voice',other,now+15000).rows])assert.deepEqual(list.map(r=>r.id),['4']);
  assert.equal(post('fs!stats me',other,now+18000).postsRank,1);
  post('fs!optin <@3>',other,now+21000);
  assert.equal(stats.hidden('1','3'),true);
  assert.equal(post('fs!optin',{},now+24000).hidden,false);
  assert.equal(post('fs!stats me',{},now+27000).totals.msgs,5);
});
