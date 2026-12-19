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

const pages=[
  ['よく使う都市','Quick picks','Asia/Tokyo 東京','Europe/London ロンドン','America/New_York ニューヨーク','America/Los_Angeles ロサンゼルス','UTC 協定世界時'],
  ['東アジア','East Asia','Asia/Tokyo 東京','Asia/Seoul ソウル','Asia/Shanghai 上海','Asia/Taipei 台北','Asia/Hong_Kong 香港'],
  ['東南アジア','Southeast Asia','Asia/Singapore シンガポール','Asia/Manila マニラ','Asia/Bangkok バンコク','Asia/Jakarta ジャカルタ','Asia/Ho_Chi_Minh ホーチミン'],
  ['南・西アジア','South & West Asia','Asia/Kolkata コルカタ','Asia/Kathmandu カトマンズ','Asia/Dhaka ダッカ','Asia/Karachi カラチ','Asia/Dubai ドバイ'],
  ['オセアニア','Oceania','Australia/Sydney シドニー','Australia/Brisbane ブリスベン','Australia/Adelaide アデレード','Australia/Perth パース','Pacific/Auckland オークランド'],
  ['ヨーロッパ','Europe','Europe/London ロンドン','Europe/Paris パリ','Europe/Berlin ベルリン','Europe/Helsinki ヘルシンキ','Europe/Moscow モスクワ'],
  ['アフリカ','Africa','Africa/Cairo カイロ','Africa/Johannesburg ヨハネスブルグ','Africa/Nairobi ナイロビ','Africa/Lagos ラゴス','Africa/Casablanca カサブランカ'],
  ['中南米','Latin America','America/Mexico_City メキシコシティ','America/Bogota ボゴタ','America/Santiago サンティアゴ','America/Sao_Paulo サンパウロ','America/Argentina/Buenos_Aires ブエノスアイレス'],
  ['北米','North America','America/New_York ニューヨーク','America/Chicago シカゴ','America/Denver デンバー','America/Los_Angeles ロサンゼルス','Pacific/Honolulu ホノルル']
];
export const zoneButtons=['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','◀️','▶️','⏮️'];

const clocks=new Map();
function cityClock(id,now){
  if(!clocks.has(id))clocks.set(id,new Intl.DateTimeFormat('en-US',{
    timeZone:id,hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZoneName:'shortOffset'
  }));
  const parts=Object.fromEntries(clocks.get(id).formatToParts(now).map(p=>[p.type,p.value]));
  const offset=parts.timeZoneName.replace('GMT','UTC');
  return {time:parts.hour+':'+parts.minute,offset:offset==='UTC'?'UTC+0':offset};
}

export function zonePicker({server,zone,guildZone},lang,save){
  const en=lang==='en';
  const title=server?(en?'Server time zone':'サーバーのタイムゾーン'):(en?'Your time zone':'個人のタイムゾーン');
  const current=(en?'You · ':'自分 · ')+zone;
  const status=[server?'':current,(en?'Server · ':'サーバー · ')+guildZone].filter(Boolean).join('  /  ');
  const example='fs!stats tz '+(server?'server ':'')+'Europe/London';
  function page(index,now=Date.now()){
    const [ja,eng,...cities]=pages[index];
    const rows=cities.map((entry,i)=>{
      const [id,name]=entry.split(' ');
      const city=en?id.split('/').at(-1).replaceAll('_',' '):name;
      const {time,offset}=cityClock(id,now);
      return zoneButtons[i]+'  `'+time+'`  '+city+(id==='UTC' && en?'':' ('+offset+')');
    });
    return {title,color:0x00adef,description:status+'\n\n**'+(en?eng:ja)+'**  '+(index+1)+' / '+pages.length+'\n'+rows.join('\n'),
      footer:{text:en?'Number to save · ◀ Back · ▶ Next · ⏮ First · 5 min':'数字で設定　◀ 前へ　▶ 次へ　⏮ 先頭へ　5分間有効'}};
  }
  function navigate(index,button){
    if(button===7)return 0;
    return (index+(button===5?-1:1)+pages.length)%pages.length;
  }
  return {page,example,navigate,async select(index,button){
    const id=pages[index][button+2].split(' ')[0];
    const ok=await save(canonicalZone(id));
    return {embed:{title,color:0x00adef,description:ok?(en?'Saved · ':'設定しました · ')+id:
      (en?'Only the server owner can change this setting.':'サーバー所有者のみ変更できます。')}};
  }};
}
