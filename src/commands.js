import { canonicalZone, localDay, timestamp, zoneLabel, zonePicker } from './zones.js';
import { dateOf, RETENTION_DAYS } from './stats.js';
import pkg from '../package.json' with { type: 'json' };

import { statSync } from 'node:fs';

const modified=statSync(new URL('./bot.js',import.meta.url)).mtime;

export function about(page='home',runtime={},lang='ja',zone='Asia/Tokyo') {
  const updated=timestamp(modified,zone);
  const en=lang==='en';
  const embed={color:0x00adef,author:{name:'Flusta',icon_url:runtime.icon}};
  if(page==='home'){
    const seconds=Math.floor(process.uptime());
    const uptime=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60]
      .map(n=>String(n).padStart(2,'0')).join(':');
    const server=process.env.FLUSTA_SERVER?.trim() ||
      (process.platform==='linux' && process.arch==='arm64'?'Linux ARM64':en?'Not set':'未設定');
    const region=process.env.FLUSTA_REGION?.trim();
    embed.description=en?'Flusta is a statistics bot that lets you view message counts, voice activity, and more on your Fluxer server.\n\n**📖 Help   🔒 Privacy policy**':'Fluxerのサーバーでの投稿数や通話時間などを簡単に閲覧できる統計Botです。\n\n**📖 使い方　🔒 プライバシーポリシー**';
    embed.fields=[
      {name:'Version',value:'v'+pkg.version,inline:true},
      {name:'Server',value:(server+(region?'\n('+region+')':'')).slice(0,1024),inline:true},
      {name:en?'Uptime':'稼働時間',value:uptime,inline:true},
      {name:en?'Last updated':'最終更新日時',value:updated+' ('+zoneLabel(zone)+')',inline:false}
    ];
    const ping=runtime.pingMs==null?(en?'Measuring':'計測中'):runtime.pingMs+' ms';
    embed.footer={text:`Ping ${ping}, ${Math.round(process.memoryUsage().heapUsed/1048576)} MB heap`};
    embed.timestamp=new Date().toISOString();
  }else{
    if(page==='usage'){
      embed.title=en?'Help':'使い方';
      embed.description=en?'`fs!stats` Server overview   •   `fs!stats me` Your activity\n`fs!help` Commands\n`fs!lang ja` Switch to Japanese\n\nReports cover 14 days by default. Choose 1–365 days, e.g. `fs!stats me 30`.':'`fs!stats` サーバー全体　•　`fs!stats me` 自分の活動\n`fs!help` コマンド一覧\n`fs!lang en` Switch to English\n\n標準は過去14日間。1〜365日で指定できます。\n例　`fs!stats me 30`';
    }else{
      embed.title=en?'Privacy policy':'プライバシーポリシー';
      embed.fields=en?[
        {name:'Data collection',value:`Flusta stores server, member and channel IDs with message counts, voice and screen sharing time, joins and departures. Reports cover up to ${RETENTION_DAYS} days. Flusta may keep one extra day of totals to account for time zones. It does not store message text, audio or video.`},
        {name:'Visibility',value:'Member reports and rankings are public by default. Reports can include channels that viewers cannot access. Hiding your stats leaves previously posted report images in the channel.'},
        {name:'Your settings',value:'`fs!optout` Stop collection and hide your reports and rankings.\n`fs!hidden` Count activity but hide your reports and rankings.\n`fs!optin` Count activity and publish retained statistics.\n`fs!privacy` Check your settings.'},
        {name:'After opting out',value:'Privacy and language settings persist with your user and server IDs. Earlier activity stays in totals until it expires. New activity does not count toward server totals.'}
      ]:[
        {name:'集計と保存',value:`サーバー・ユーザー・チャンネルのIDと、投稿数、通話・画面共有時間、入退室などの集計値を保存します。表示期間は直近${RETENTION_DAYS}日までです。時差を考慮して最大1日分多く保存する場合があります。投稿本文・音声・映像は保存しません。`},
        {name:'公開範囲',value:'初期設定では個人統計とランキングは公開です。返信先を見られる人には、本人が閲覧できないチャンネルの統計も表示される場合があります。非公開に変更しても、過去にチャンネルへ投稿された統計画像は残ります。'},
        {name:'集計と公開の設定',value:'`fs!optout` 集計を停止し、個人統計とランキングを非公開にします。\n`fs!hidden` 集計を有効にして、個人統計とランキングを非公開にします。\n`fs!optin` 集計を有効にして、保存期間内の統計を公開します。\n`fs!privacy` 現在の設定を確認します。'},
        {name:'停止後の扱い',value:'公開設定・言語と対象IDはサーバーごとに保持します。停止前の記録は保存期限まで全体集計に残ります。停止中の活動は全体集計にも加算しません。'}
      ];
    }
    embed.footer={text:en?'📖 Help   🔒 Privacy policy   •   Select the same reaction again to go back':'📖 使い方　🔒 プライバシーポリシー　•　同じ絵文字でもう一度押すと概要へ'};
  }
  if(page==='usage')embed.description+='\n\n`fs!tz` '+(en?'Time zone':'タイムゾーン');
  return {view:'about',page,lang,zone,embed};
}

function creationDate(id, now, zone) {
  if (!/^\d{15,19}$/.test(id)) return;
  const timestamp = Number(BigInt(id) >> 22n) + 1420070400000;
  if (timestamp <= now) return dateOf(localDay(timestamp,zone));
}

const commands=new Set(['stats',
  'help','about','info','lang','tz','privacy','hidden','optout','optin']);

function commandArgs(content){
  const match=/^(?:fs)?!(\w+)(?=\s|$)/i.exec(content);
  if(!match)return;
  const name=match[1].toLowerCase();
  if(!commands.has(name))return;
  const rest=content.slice(match[0].length).trim().toLowerCase();
  const args=rest?rest.split(/\s+/):[];
  // Preserve the original fs!stats subcommands as aliases.
  if(name!=='stats')args.unshift(name);
  return args;
}

export function command(stats,message,now,meta={},runtime){
  const args=commandArgs(message.content.trimStart());
  if(args)return executeCommand(stats,message,now,meta,runtime,args);
}

function executeCommand(stats,message,now,meta,runtime,args){
  const guild = message.guild_id;
  const id=message.author.id;
  if(args[0]==='lang' && args.length===2)stats.setLanguage(guild,id,args[1]);
  const lang=stats.language(guild,id);
  const reply=buildReport(stats,message,now,meta,runtime,args,lang);
  if(reply.view==='privacy' && !reply.blocked){
    reply.direct=true;
    reply.guildName=meta.name||guild;
  }
  return {...reply,lang};
}

// Group only the plotted series. Totals, ranks, streaks and profile windows use daily data.
function chartSeries(series,end,days){
  const interval=days<=90?'daily':days<=180?'weekly':'monthly';
  const points=[];
  let last;
  for(let i=0;i<days;i++){
    const day=end-days+1+i;
    const key=interval==='monthly'?dateOf(day).slice(0,7):interval==='weekly'?Math.floor(i/7):day;
    if(key!==last)points.push({day,msgs:0,ms:0});
    last=key;
    const row=series.get(day);
    if(row){
      points.at(-1).msgs+=row.msgs;
      points.at(-1).ms+=row.ms;
    }
  }
  return {points,interval};
}

function buildReport(stats,message,now,meta,runtime,args,lang) {
  const guild=message.guild_id;
  const requester=message.author.id;
  if(args[0]==='tz'){
    const canManage=()=>meta.owner===requester || !!(meta.zoneManagerRoles?.has(guild) ||
      meta.users?.get(requester)?.roles?.some(role=>meta.zoneManagerRoles?.has(role)));
    const [,action,input]=args;
    const result={view:'timezone',zone:stats.zone?.(guild)??'Asia/Tokyo'};
    if(!action)return result;
    if(!stats.setZone)return {...result,error:'sqlite'};
    if(!canManage())return {...result,error:'owner'};
    if(action==='set' && args.length===2){
      result.picker=zonePicker(result,lang,async zone=>{
        if(!canManage())return false;
        if(!zone)throw Error('Unknown time zone');
        stats.setZone(guild,zone);
        await stats.drain();
        return true;
      });
      result.embed=result.picker.page(0,now);
      return result;
    }
    const reset=action==='reset' && args.length===2;
    const zone=action==='set' && args.length===3?canonicalZone(input):null;
    if(!reset && !zone)return {...result,error:'invalidZone'};
    stats.setZone(guild,zone);
    return {...result,zone:stats.zone(guild)};
  }
  if(args[0]==='lang')return {view:'language',invalid:args.length>2 || (args.length===2 && !['ja','en'].includes(args[1]))};
  if(['about','info'].includes(args[0]) && (args.length===1 ||
      (args.length===2 && ['usage','data','privacy'].includes(args[1])))) return about(args[1]==='data'?'privacy':args[1],runtime,lang,stats.zone?.(guild));
  if(args.length===1 && ['optout','optin','hidden','privacy'].includes(args[0])){
    const id=message.author.id;
    if(args[0]!=='privacy')stats.setPrivacy(guild,id,args[0],now);
    return {view:'privacy',hidden:stats.hidden(guild,id),stopped:stats.stopped(guild,id)};
  }
  const days = /^\d+$/.test(args.at(-1)) ? Number(args.pop()) : 14;
  const daily = args.at(-1)==='daily';
  if(daily)args.pop();
  const target = args[0] ?? 'server';
  const uid = target === 'me' ? message.author.id : /^<@!?(\d+)>$/.exec(target)?.[1];
  const ranking = ['top','channels','voice'].includes(target);
  if (days < 1 || days > RETENTION_DAYS || args.length > 1 || (!uid && target !== 'server' && !((ranking||target==='heatmap') && !daily)))
    return { view:'help' };
  if(uid && stats.hidden(guild,uid)) return {view:'privacy',blocked:true};
  const zone=stats.zone?.(guild)??'Asia/Tokyo';
  const end=localDay(now,zone);
  const view=daily?'daily':target;
  const cacheKey=JSON.stringify([guild,uid||null,uid&&!daily?'personal':view,lang,days,end,zone]);
  const assemble=source=>({...buildCard(source),zone,legacy:!!source.legacy,lang});
  if(stats.snapshot)return {view:'pending',cacheKey,load:async()=>assemble(await stats.snapshot({guild,zone,end,days,uid,view,now}))};
  return {...assemble(stats),cacheKey};

  function buildCard(stats){
    const query = (view, n = days) => stats.report(guild, now, n, view, uid);
    let namedIds;
    function channelRows(view) {
      namedIds ??= [...(meta.channels ?? [])].filter(([,name])=>name?.trim()).map(([id])=>id);
      return stats.report(guild,now,days,view,uid,namedIds)
        .map(row=>({...row,name:meta.channels.get(row.id)}));
    }
    const base = { days, end, guild, server:meta.name || (lang==='en'?'Server stats':'サーバー統計') };
    if(target==='heatmap')return {...base,view:'heatmap',cells:query('heatmap')};
    const memberRow=row=>{
      const profile=meta.users?.get(row.id);
      return {...row,name:profile?.name,avatar:profile?.avatar};
    };
    if (ranking) return { ...base, view:target, rows:target==='channels'
      ? channelRows(target) : query(target).map(memberRow) };
    const user = uid === message.author.id ? message.author : message.mentions?.find(u => u.id === uid);
    const cached = meta.users?.get(uid);
    const series = new Map(query('daily',!daily && uid ? RETENTION_DAYS : days).map(row => [row.day, row]));
    const card = { ...base, uid, view:daily ? 'daily' : 'summary', ...chartSeries(series,end,days),
      name:cached?.name || user?.global_name || user?.username, avatar:user?.avatar ?? cached?.avatar,
      username:user?.username ?? cached?.username, joined:cached?.joined, icon:meta.icon,
      totals:query('totals') };
    if (daily) return card;
    let streak=0;
    while(uid && series.has(end-streak)) streak++;
    const profile = query('profile');
    const channels=channelRows('channels').slice(0,5);
    const members=view=>query(view).slice(0,5).map(memberRow);
    const leaders=uid ? channels : members('top');
    const voiceLeaders=uid ? [] : members('voice');
    const voiceChannel=channelRows('voiceChannels')[0];
    const periods=[1,7,14].map(n=>{
      let msgs=0,ms=0;
      for(let i=0;i<n;i++){
        const row=series.get(end-i);
        if(row){ msgs+=row.msgs; ms+=row.ms; }
      }
      return {n,msgs,ms};
    });
    return { ...card, ...profile, channels, leaders, voiceLeaders, voiceChannel, periods, streak,
      created:creationDate(uid || guild,now,zone), memberCount:meta.memberCount };
  }
}

export function createHandler(stats, { reports = new Set(), excluded = new Set(), runtime } = {}) {
  let self;
  const guilds = new Map();
  const zonePermissions=(1n<<3n) | (1n<<5n); // ADMINISTRATOR or MANAGE_GUILD
  function updateRole(meta,role){
    if(!role?.id)return;
    if(/^\d+$/.test(role.permissions) && (BigInt(role.permissions)&zonePermissions))meta.zoneManagerRoles.add(role.id);
    else meta.zoneManagerRoles.delete(role.id);
  }
  function invalidate(meta){
    if(!meta)return;
    meta.owner=undefined;
    meta.zoneManagerRoles.clear();
  }
  function remember(meta, user, member) {
    if (!user?.id) return;
    const previous = meta.users.get(user.id);
    const roles=Array.isArray(member?.roles)?member.roles:previous?.roles;
    if(!user.username){
      if(previous)previous.roles=roles;
      return;
    }
    meta.users.set(user.id, { name:member?.nick || user.global_name || user.username,
      username:user.username, roles, avatar:user.avatar, joined:member?.joined_at ?? previous?.joined });
    if (meta.users.size > 5000) meta.users.delete(meta.users.keys().next().value);
  }
  const cooldown = new Map();
  function voice(guild, state, now, snapshot=false) {
    const { user_id, channel_id } = state;
    if (!guild || !user_id || user_id === self) return;
    stats.voice(guild, user_id, excluded.has(channel_id) || state.member?.user?.bot ? null : channel_id, now,state.self_stream,snapshot);
  }
  return (event, d, now = Date.now()) => {
    if (event === 'READY') {
      self = d.user.id;
      for(const meta of guilds.values())invalidate(meta);
      guilds.clear();
    }
    if (['GUILD_CREATE','GUILD_SYNC','GUILD_DELETE'].includes(event)) {
      stats.flush(now, d.id, true);
      stats.visibilityVersion.set(d.id,(stats.visibilityVersion.get(d.id)||0)+1);
      invalidate(guilds.get(d.id));
      guilds.delete(d.id);
      if (event !== 'GUILD_DELETE' && !d.unavailable) {
        const meta = { owner:d.properties?.owner_id ?? d.owner_id, name:d.properties?.name ?? d.name, icon:d.properties?.icon ?? d.icon,
          memberCount:d.member_count, channels:new Map((d.channels ?? []).map(c => [c.id,c.name])), users:new Map(),zoneManagerRoles:new Set() };
        for(const role of d.roles??[])updateRole(meta,role);
        guilds.set(d.id,meta);
        for (const m of d.members ?? []) remember(meta,m.user,m);
        for (const state of d.voice_states ?? []) voice(d.id, state, now,true);
      }
      return;
    }
    const { channel_id: channel, author } = d;
    const guild=event==='GUILD_UPDATE'?d.id:d.guild_id;
    if (!guild) return;
    const meta = guilds.get(guild);
    if (meta) {
      if(event==='GUILD_ROLE_CREATE'||event==='GUILD_ROLE_UPDATE')updateRole(meta,d.role);
      if(event==='GUILD_ROLE_UPDATE_BULK')for(const role of d.roles??[])updateRole(meta,role);
      if(event==='GUILD_ROLE_DELETE')meta.zoneManagerRoles.delete(d.role_id);
      if(event==='GUILD_MEMBER_REMOVE')meta.users.delete(d.user?.id);
      if(event==='GUILD_UPDATE'){
        meta.owner=d.properties?.owner_id ?? d.owner_id ?? meta.owner;
        meta.name=d.properties?.name ?? d.name ?? meta.name;
      }
      if(['CHANNEL_CREATE','CHANNEL_UPDATE','CHANNEL_DELETE','GUILD_UPDATE'].includes(event))
        stats.visibilityVersion.set(guild,(stats.visibilityVersion.get(guild)||0)+1);
      if (event === 'CHANNEL_CREATE' || event === 'CHANNEL_UPDATE') meta.channels.set(d.id,d.name);
      if (event === 'CHANNEL_DELETE') meta.channels.delete(d.id);
      if (event === 'MESSAGE_CREATE') remember(meta,author,d.member);
      if (event === 'VOICE_STATE_UPDATE') remember(meta,d.member?.user,d.member);
      if (event === 'GUILD_MEMBER_UPDATE') remember(meta,d.user,d);
    }
    if (event === 'VOICE_STATE_UPDATE') return voice(guild, d, now);
    if (event === 'GUILD_MEMBER_ADD' || event === 'GUILD_MEMBER_REMOVE') {
      const join = Number(event === 'GUILD_MEMBER_ADD');
      if (Number.isInteger(meta?.memberCount)) meta.memberCount=Math.max(0,meta.memberCount+(join?1:-1));
      if(!d.user?.id || !stats.stopped(guild,d.user.id))stats.membership(guild,now,join);
      if (!join && d.user?.id) stats.voice(guild, d.user.id, null, now);
      return;
    }
    if (event !== 'MESSAGE_CREATE' || !channel || excluded.has(channel) ||
        !author?.id || author.bot || author.id === self || d.webhook_id || ![0,19].includes(d.type ?? 0)) return;
    let content=(d.content ?? '').trimStart();
    const mention=/^<@!?(\d+)>\s*/.exec(content);
    const addressed=mention && mention[1]===self;
    if (addressed) content=content.slice(mention[0].length);
    else if (/^!stats(?:\s|$)/i.test(content)) return;
    const args=(addressed || /^fs!/i.test(content))?commandArgs(content):undefined;
    if (args) {
      if (reports.size && !reports.has(channel)) return;
      if (now < cooldown.get(channel) && !/^(optout|optin|hidden|privacy|lang(?: (?:en|ja))?)$/.test(args.join(' '))) return;
      for (const [id, until] of cooldown) if (until <= now) cooldown.delete(id);
      if(args[0]!=='lang')cooldown.set(channel, now + 2000);
      return executeCommand(stats,d,now,meta??{},runtime,args);
    }
    stats.message(guild,author.id,channel,now);
  };
}
