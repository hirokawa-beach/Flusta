import { dayOf, dateOf, RETENTION_DAYS } from './stats.js';
import pkg from '../package.json' with { type: 'json' };

import { statSync } from 'node:fs';

const updated=new Intl.DateTimeFormat('ja-JP',{
  timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'
}).format(statSync(new URL('./bot.js',import.meta.url)).mtime);

export function about(page='home',runtime={}) {
  const embed={color:0x00adef,author:{name:'Flusta',icon_url:runtime.icon}};
  if(page==='home'){
    const seconds=Math.floor(process.uptime());
    const uptime=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60]
      .map(n=>String(n).padStart(2,'0')).join(':');
    const server=process.env.FLUSTA_SERVER?.trim() ||
      (process.platform==='linux' && process.arch==='arm64'?'Linux ARM64':'未設定');
    const region=process.env.FLUSTA_REGION?.trim();
    embed.description='Fluxerのサーバーでの投稿数や通話時間などを簡単に閲覧できる統計Botです。\n\n**📖 使い方　🔒 プライバシーポリシー**';
    embed.fields=[
      {name:'Version',value:'v'+pkg.version,inline:true},
      {name:'Server',value:(server+(region?'\n('+region+')':'')).slice(0,1024),inline:true},
      {name:'稼働時間',value:uptime,inline:true},
      {name:'最終更新日時',value:updated+' (JST)',inline:false}
    ];
    const ping=runtime.pingMs==null?'計測中':runtime.pingMs+' ms';
    embed.footer={text:`Ping ${ping}, ${Math.round(process.memoryUsage().heapUsed/1048576)} MB heap`};
    embed.timestamp=new Date().toISOString();
  }else{
    if(page==='usage'){
      embed.title='使い方';
      embed.description='`st!stats` サーバー全体　•　`st!stats me` 自分の活動\n`st!stats help` コマンド一覧\n\n標準は過去14日間（日本時間）。1〜90日で指定できます。\n例　`st!stats me 30`';
    }else{
      embed.title='プライバシーポリシー';
      embed.fields=[
        {name:'集計と保存',value:`統計の表示に使うサーバー・ユーザー・チャンネルのID、投稿数、通話・画面共有時間、入退室などの集計値を直近${RETENTION_DAYS}日分保存します。投稿本文・音声・映像は保存しません。`},
        {name:'公開範囲',value:'初期設定では個人統計とランキングは公開です。返信先を見られる人には、本人が閲覧できないチャンネルの統計も表示される場合があります。'},
        {name:'集計と公開の設定',value:'`st!stats optout` 集計を停止し、個人統計とランキングを非公開にします。\n`st!stats hidden` 集計を有効にして、個人統計とランキングを非公開にします。\n`st!stats optin` 集計を有効にして、保存期間内の統計を公開します。\n`st!stats privacy` 現在の設定を確認します。'},
        {name:'停止後の扱い',value:'設定と対象IDはサーバーごとに保持します。停止前の記録は保存期限まで全体集計に残り、送信済みの画像は削除されません。停止中の活動は全体集計にも加算しません。'}
      ];
    }
    embed.footer={text:'📖 使い方　🔒 プライバシーポリシー　•　同じ絵文字でもう一度押すと概要へ'};
  }
  return {view:'about',page,embed};
}

function creationDate(id, now) {
  if (!/^\d{15,19}$/.test(id)) return;
  const timestamp = Number(BigInt(id) >> 22n) + 1420070400000;
  if (timestamp <= now) return dateOf(dayOf(timestamp));
}

export function command(stats, message, now, meta = {},runtime) {
  const args = message.content.trim().toLowerCase().split(/\s+/).slice(1);
  const guild = message.guild_id;
  if(['about','info'].includes(args[0]) && (args.length===1 ||
      (args.length===2 && ['usage','data','privacy'].includes(args[1])))) return about(args[1]==='data'?'privacy':args[1],runtime);
  if(args.length===1 && ['optout','optin','hidden','privacy'].includes(args[0])){
    const id=message.author.id;
    if(args[0]!=='privacy')stats.setPrivacy(guild,id,args[0],now);
    return {view:'privacy',hidden:stats.hidden(guild,id),stopped:stats.stopped(guild,id)};
  }
  const days = /^\d+$/.test(args.at(-1)) ? Number(args.pop()) : 14;
  const daily = args.at(-1) === 'daily';
  if (daily) args.pop();
  const target = args[0] ?? 'server';
  const uid = target === 'me' ? message.author.id : /^<@!?(\d+)>$/.exec(target)?.[1];
  const ranking = ['top','channels','voice'].includes(target);
  if (days < 1 || days > 90 || args.length > 1 || (!uid && target !== 'server' && !((ranking||target==='heatmap') && !daily)))
    return { view:'help' };
  if(uid && stats.hidden(guild,uid)) return {view:'privacy',blocked:true};
  const end = dayOf(now);
  const query = (view, n = days) => stats.report(guild, now, n, view, uid);
  let namedIds;
  function channelRows(view) {
    namedIds ??= [...(meta.channels ?? [])].filter(([,name])=>name?.trim()).map(([id])=>id);
    return stats.report(guild,now,days,view,uid,namedIds)
      .map(row=>({...row,name:meta.channels.get(row.id)}));
  }
  const base = { days, end, guild, server:meta.name || 'サーバー統計' };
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
  const points = Array.from({length:days}, (_,i) => series.get(end-days+1+i) ??
    {day:end-days+1+i,msgs:0,ms:0});
  const card = { ...base, uid, view:daily ? 'daily' : 'summary', points,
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
    created:creationDate(uid || guild,now), memberCount:meta.memberCount };
}

export function createHandler(stats, { reports = new Set(), excluded = new Set(), runtime } = {}) {
  let self;
  const guilds = new Map();
  function remember(meta, user, member) {
    if (!user?.id || !user.username) return;
    const previous = meta.users.get(user.id);
    meta.users.set(user.id, { name:member?.nick || user.global_name || user.username,
      username:user.username, avatar:user.avatar, joined:member?.joined_at ?? previous?.joined });
    if (meta.users.size > 5000) meta.users.delete(meta.users.keys().next().value);
  }
  const cooldown = new Map();
  function voice(guild, state, now, snapshot=false) {
    const { user_id, channel_id } = state;
    if (!guild || !user_id || user_id === self) return;
    stats.voice(guild, user_id, excluded.has(channel_id) || state.member?.user?.bot ? null : channel_id, now,state.self_stream,snapshot);
  }
  return (event, d, now = Date.now()) => {
    if (event === 'READY') { self = d.user.id; guilds.clear(); }
    if (['GUILD_CREATE','GUILD_SYNC','GUILD_DELETE'].includes(event)) {
      stats.flush(now, d.id, true);
      guilds.delete(d.id);
      if (event !== 'GUILD_DELETE' && !d.unavailable) {
        const meta = { name:d.properties?.name ?? d.name, icon:d.properties?.icon ?? d.icon,
          memberCount:d.member_count, channels:new Map((d.channels ?? []).map(c => [c.id,c.name])), users:new Map() };
        guilds.set(d.id,meta);
        for (const m of d.members ?? []) remember(meta,m.user,m);
        for (const state of d.voice_states ?? []) voice(d.id, state, now,true);
      }
      return;
    }
    const { guild_id: guild, channel_id: channel, author } = d;
    if (!guild) return;
    const meta = guilds.get(guild);
    if (meta) {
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
      if(!d.user?.id || !stats.stopped(guild,d.user.id))stats.member.run(guild, dayOf(now), join, 1-join);
      if (!join && d.user?.id) stats.voice(guild, d.user.id, null, now);
      return;
    }
    if (event !== 'MESSAGE_CREATE' || !channel || excluded.has(channel) ||
        !author?.id || author.bot || author.id === self || d.webhook_id || ![0,19].includes(d.type ?? 0)) return;
    let content=(d.content ?? '').trimStart();
    const mention=/^<@!?(\d+)>\s*/.exec(content);
    if (/^st!stats(?:\s|$)/i.test(content)) content=content.slice(2);
    else if (mention && mention[1]===self) content=content.slice(mention[0].length);
    else if (/^!stats(?:\s|$)/i.test(content)) return;
    if (/^!stats(?:\s|$)/i.test(content)) {
      if (reports.size && !reports.has(channel)) return;
      if (now < cooldown.get(channel) && !/^!stats\s+(optout|optin|hidden|privacy)\s*$/i.test(content)) return;
      for (const [id, until] of cooldown) if (until <= now) cooldown.delete(id);
      cooldown.set(channel, now + 2000);
      return command(stats, { ...d, content }, now, meta,runtime);
    }
    stats.message(guild,author.id,channel,now);
  };
}
