const formatters=new Map();

export function canonicalZone(value) {
  if(!/^(?:utc|gmt|[a-z_+-]+(?:\/[a-z0-9_+-]+)+)$/i.test(value))return null;
  try {
    const result=new Intl.DateTimeFormat('en-US',{timeZone:value}).resolvedOptions().timeZone;
    return result==='UTC' || result.includes('/') ? result : null;
  } catch {return null;}
}

export function localDay(ms,zone='Asia/Tokyo') {
  if(!formatters.has(zone))formatters.set(zone,new Intl.DateTimeFormat('en-CA',{
    timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'
  }));
  const date=Object.fromEntries(formatters.get(zone).formatToParts(ms).map(p=>[p.type,p.value]));
  return Date.UTC(+date.year,+date.month-1,+date.day)/86400000;
}

export function timestamp(ms,zone) {
  return new Intl.DateTimeFormat('ja-JP',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(ms);
}

export const zoneLabel=zone=>!zone || zone==='Asia/Tokyo'?'JST':zone;

// The first city supplies the IANA rules. Group by regional clock schedules, not today's offset.
const regions=[
  ['北米','North America',
    'America/New_York ニューヨーク・トロント New York / Toronto','America/Chicago シカゴ',
    'America/Denver デンバー','America/Phoenix フェニックス','America/Los_Angeles ロサンゼルス'],
  ['中南米','Latin America',
    'America/Mexico_City メキシコシティ','America/Bogota ボゴタ・リマ Bogotá / Lima',
    'America/Santiago サンティアゴ','America/Sao_Paulo サンパウロ・ブエノスアイレス São Paulo / Buenos Aires'],
  ['ヨーロッパ','Europe',
    'Europe/London ロンドン・リスボン London / Lisbon','Europe/Paris パリ・ベルリン・ローマ Paris / Berlin / Rome',
    'Europe/Helsinki ヘルシンキ','Europe/Moscow モスクワ・イスタンブール Moscow / Istanbul'],
  ['アフリカ','Africa',
    'Africa/Lagos ラゴス','Africa/Cairo カイロ','Africa/Johannesburg ヨハネスブルグ','Africa/Nairobi ナイロビ'],
  ['南・西・中央アジア','South, West & Central Asia',
    'Asia/Dubai ドバイ','Asia/Karachi カラチ・タシケント Karachi / Tashkent',
    'Asia/Kolkata コルカタ・ムンバイ Kolkata / Mumbai','Asia/Kathmandu カトマンズ','Asia/Dhaka ダッカ'],
  ['東南アジア','Southeast Asia',
    'Asia/Yangon ヤンゴン','Asia/Bangkok バンコク・ジャカルタ・ホーチミン Bangkok / Jakarta / Ho Chi Minh City',
    'Asia/Singapore シンガポール・マニラ・クアラルンプール Singapore / Manila / Kuala Lumpur'],
  ['東アジア','East Asia',
    'Asia/Tokyo 東京・ソウル Tokyo / Seoul','Asia/Shanghai 上海・北京・台北・香港 Shanghai / Beijing / Taipei / Hong Kong'],
  ['オセアニア','Oceania',
    'Australia/Perth パース','Australia/Brisbane ブリスベン',
    'Australia/Sydney シドニー・メルボルン Sydney / Melbourne','Pacific/Auckland オークランド']
];
const digits=['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣'];
const cities=['🔴','🔷','⭐','🟩','💜'];
export const zoneButtons=[...digits,'⏮️',...cities];

const clocks=new Map();
function cityClock(id,now){
  if(!clocks.has(id))clocks.set(id,new Intl.DateTimeFormat('en-US',{
    timeZone:id,hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZoneName:'shortOffset'
  }));
  const parts=Object.fromEntries(clocks.get(id).formatToParts(now).map(p=>[p.type,p.value]));
  const offset=parts.timeZoneName.replace('GMT','UTC');
  return {time:parts.hour+':'+parts.minute,offset:offset==='UTC'?'UTC+0':offset};
}

export function zonePicker({server,zone,guildZone,followsServer,guildName},lang,save){
  const en=lang==='en';
  const title=server?(en?'Server time zone':'サーバーのタイムゾーン'):
    (en?'Your time zone':'個人のタイムゾーン')+(guildName?' · '+guildName:'');
  const current=(en?'You · ':'自分 · ')+zone;
  const status=followsServer?(en?'Following server · ':'サーバーに連動中 · ')+guildZone:
    [server?'':current,(en?'Server · ':'サーバー · ')+guildZone].filter(Boolean).join('  /  ');
  const example='fs!stats tz '+(server?'server ':'')+'Europe/London';
  function controls(index){
    if(index===0)return digits;
    return [digits[index-1],...cities.slice(0,regions[index-1].length-2),zoneButtons[9]];
  }
  function navigate(index,button){
    return button===9?0:index||button+1;
  }
  function page(index,now=Date.now()){
    if(index===0){
      const rows=regions.map((r,i)=>digits[i]+'  '+r[en?1:0]);
      rows.push(digits[8]+'  '+(en?'UTC':'協定世界時 (UTC)'));
      return {title,color:0x00adef,description:status+'\n\n**'+(en?'Choose a region':'地域を選択')+'**\n'+rows.join('\n'),
        footer:{text:en?'Choose a number · 9 sets UTC · 5 min':'数字で地域を選択　9 は UTC に設定　5分間有効'}};
    }
    const [ja,eng,...entries]=regions[index-1];
    const rows=entries.map((entry,i)=>{
      const [id,name,...label]=entry.split(' ');
      const city=en?(label.join(' ')||id.split('/').at(-1).replaceAll('_',' ')):name;
      const {time,offset}=cityClock(id,now);
      return cities[i]+'  `'+time+'`  **'+offset+'**\n'+city;
    });
    return {title,color:0x00adef,description:status+'\n\n**'+(en?eng:ja)+'**'+'\n'+rows.join('\n'),
      footer:{text:(en?'Symbol to save · ⏮ Regions':'マークで設定　⏮ 地域一覧へ')}};
  }
  return {page,example,controls,navigate,async select(index,button){
    const id=index===0?'UTC':regions[index-1][2+button-10].split(' ')[0];
    const ok=await save(canonicalZone(id));
    return {embed:{title,color:0x00adef,description:ok?(en?'Saved · ':'設定しました · ')+id:
      (en?'Only the owner or members with Administrator or Manage Server can change this setting.':'変更できるのは所有者、または「管理者」「サーバー管理」のいずれかの権限を持つ人です。')}};
  }};
}
