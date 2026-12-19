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
