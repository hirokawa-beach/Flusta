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

const regions=[
  ['北米','North America','America/New_York ニューヨーク','America/Chicago シカゴ','America/Denver デンバー','America/Los_Angeles ロサンゼルス','Pacific/Honolulu ホノルル'],
  ['中南米','Latin America','America/Mexico_City メキシコシティ','America/Bogota ボゴタ','America/Santiago サンティアゴ','America/Sao_Paulo サンパウロ','America/Argentina/Buenos_Aires ブエノスアイレス'],
  ['ヨーロッパ','Europe','Europe/London ロンドン','Europe/Paris パリ','Europe/Berlin ベルリン','Europe/Helsinki ヘルシンキ','Europe/Moscow モスクワ'],
  ['アフリカ','Africa','Africa/Cairo カイロ','Africa/Johannesburg ヨハネスブルグ','Africa/Nairobi ナイロビ','Africa/Lagos ラゴス','Africa/Casablanca カサブランカ'],
  ['南・西アジア','South & West Asia','Asia/Kolkata コルカタ','Asia/Kathmandu カトマンズ','Asia/Dhaka ダッカ','Asia/Karachi カラチ','Asia/Dubai ドバイ'],
  ['東南アジア','Southeast Asia','Asia/Singapore シンガポール','Asia/Manila マニラ','Asia/Bangkok バンコク','Asia/Jakarta ジャカルタ','Asia/Ho_Chi_Minh ホーチミン'],
  ['東アジア','East Asia','Asia/Tokyo 東京','Asia/Seoul ソウル','Asia/Shanghai 上海','Asia/Taipei 台北','Asia/Hong_Kong 香港'],
  ['オセアニア','Oceania','Australia/Sydney シドニー','Australia/Brisbane ブリスベン','Australia/Adelaide アデレード','Australia/Perth パース','Pacific/Auckland オークランド']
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

export function zonePicker({server,zone,guildZone,followsServer},lang,save){
  const en=lang==='en';
  const title=server?(en?'Server time zone':'サーバーのタイムゾーン'):(en?'Your time zone':'個人のタイムゾーン');
  const current=(en?'You · ':'自分 · ')+zone;
  const status=followsServer?(en?'Following server · ':'サーバーに連動中 · ')+guildZone:
    [server?'':current,(en?'Server · ':'サーバー · ')+guildZone].filter(Boolean).join('  /  ');
  const example='fs!stats tz '+(server?'server ':'')+'Europe/London';
  function page(index,now=Date.now()){
    if(index===0){
      const rows=regions.map((r,i)=>digits[i]+'  '+r[en?1:0]);
      rows.push(digits[8]+'  '+(en?'UTC':'協定世界時 (UTC)'));
      return {title,color:0x00adef,description:status+'\n\n**'+(en?'Choose a region':'地域を選択')+'**\n'+rows.join('\n'),
        footer:{text:en?'Choose a number · 9 sets UTC · 5 min':'数字で地域を選択　9 は UTC に設定　5分間有効'}};
    }
    const [ja,eng,...entries]=regions[index-1];
    const rows=entries.map((entry,i)=>{
      const [id,name]=entry.split(' ');
      const city=en?id.split('/').at(-1).replaceAll('_',' '):name;
      const {time,offset}=cityClock(id,now);
      return cities[i]+'  `'+time+'`  '+city+' ('+offset+')';
    });
    return {title,color:0x00adef,description:status+'\n\n**'+(en?eng:ja)+'**\n'+rows.join('\n'),
      footer:{text:en?'React with the city symbol to save · ⏮ Regions':'都市のマークで設定　⏮ 地域一覧へ'}};
  }
  return {page,example,async select(index,button){
    const id=index===0?'UTC':regions[index-1][button-10+2].split(' ')[0];
    const ok=await save(canonicalZone(id));
    return {embed:{title,color:0x00adef,description:ok?(en?'Saved · ':'設定しました · ')+id:
      (en?'Only the owner or members with Administrator or Manage Server can change this setting.':'変更できるのは所有者、または「管理者」「サーバー管理」のいずれかの権限を持つ人です。')}};
  }};
}
