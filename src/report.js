import { RETENTION_DAYS } from './stats.js';

// The broad UTC range keeps the index usable. Apply calendar boundaries after the
// conversion so 23/25-hour days and offsets such as +05:45 work without special cases.
const localTime='(to_timestamp(slot::bigint * 900) AT TIME ZONE $2)';
const localDate=localTime+"::date - DATE '1970-01-01'";
const range='guild=$1 AND slot >= ($3::int-1)*96 AND slot < ($4::int+2)*96';
const dateRange='day BETWEEN $3::int AND $4::int';
const sums='sum(messages)::float8 AS msgs,sum(voice)::float8 AS ms';

async function heatmap(db,params){
  const {rows}=await db.query(`WITH buckets AS (
    SELECT slot,sum(messages) messages,sum(voice) voice FROM fl_activity
    WHERE ${range} GROUP BY slot
  ), hours AS (
    SELECT ${localDate} AS day,extract(hour FROM ${localTime})::int AS hour,messages,voice,false AS legacy FROM buckets
    UNION ALL SELECT day,hour,messages,voice,true FROM fl_jst_hourly WHERE guild=$1 AND ${dateRange}
  ) SELECT (day+3)%7 AS weekday,hour,${sums},bool_or(legacy) AS legacy
    FROM hours WHERE ${dateRange} GROUP BY 1,2 ORDER BY 1,2`,params);
  return rows;
}

function ranked(rows,metric){
  const list=rows.filter(r=>r[metric]>0).sort((a,b)=>b[metric]-a[metric] || a.id.localeCompare(b.id));
  let rank=0;
  return list.map((row,i)=>{
    if(!i || row[metric]!==list[i-1][metric])rank=i+1;
    return {...row,rank};
  });
}

// Aggregate before returning data to Node. The result size depends on members,
// channels and days, not on the number of events or occupied slots.
export async function snapshot(db,{guild,zone,end,days,uid,view,hidden}){
  const start=end-days+1, prior=start-days;
  if(view==='heatmap'){
    const cells=await heatmap(db,[guild,zone,start,end]);
    return {legacy:cells.some(x=>x.legacy),report:()=>cells};
  }
  // Daily charts need neither the previous period nor server-wide rankings.
  if(view==='daily'){
    const filter=uid?' AND uid=$5':'';
    const {rows}=await db.query(`WITH activity AS (
      SELECT ${localDate} AS day,messages,voice,false AS legacy
        FROM fl_activity WHERE ${range}${filter}
      UNION ALL SELECT day,messages,voice,true FROM fl_jst_activity
        WHERE guild=$1 AND ${dateRange}${filter}
    ) SELECT day,${sums},bool_or(legacy) AS legacy FROM activity
      WHERE ${dateRange} GROUP BY day`,[guild,zone,start,end,...(uid?[uid]:[])]);
    const values=rows.reduce((a,r)=>({msgs:a.msgs+r.msgs,ms:a.ms+r.ms}),{msgs:0,ms:0});
    return {legacy:rows.some(r=>r.legacy),report:(_g,_now,_days,type)=>type==='daily'?rows:values};
  }
  const canCompare=days*2<=RETENTION_DAYS;
  const params=[guild,zone,canCompare?prior:start,end,start];
  const {rows}=await db.query(`WITH activity AS (
    SELECT ${localDate} AS day,uid,channel,messages,voice,false AS legacy
      FROM fl_activity WHERE ${range}
    UNION ALL SELECT day,uid,channel,messages,voice,true
      FROM fl_jst_activity WHERE guild=$1 AND ${dateRange}
  ), base AS (
    SELECT *, day >= $5::int AS current_period
    FROM activity WHERE ${dateRange}
  )
  SELECT grouping(uid) AS gu,grouping(channel) AS gc,uid::text AS member,channel::text AS channel_id,
    day,current_period,bool_or(legacy) AS legacy,
    sum(messages)::float8 AS msgs,
    sum(voice)::float8 AS ms
  FROM base GROUP BY GROUPING SETS ((current_period,uid),(current_period,channel),(day))`,params);
  const current=[],old=[],channels=[],oldChannels=[],daily=[];
  let legacy=false;
  for(const row of rows){
    legacy ||= row.legacy;
    if(!row.gu)(row.current_period?current:old).push({...row,id:row.member});
    else if(!row.gc)(row.current_period?channels:oldChannels).push({...row,id:row.channel_id});
    else if(row.day>=start)daily.push({day:row.day,msgs:row.msgs,ms:row.ms});
  }
  const totals=items=>items.reduce((a,r)=>({msgs:a.msgs+r.msgs,ms:a.ms+r.ms}),{msgs:0,ms:0});
  const sum=totals(current),previous=totals(old);
  const extra={};
  if(uid){
    const history=[guild,zone,end-RETENTION_DAYS+1,end,uid,start];
    const result=await db.query(`WITH data AS (
        SELECT ${localDate} AS day,channel,messages,voice,calls,sharing,false AS legacy
          FROM fl_activity WHERE ${range} AND uid=$5
        UNION ALL SELECT day,channel,messages,voice,0,0,true FROM fl_jst_activity
          WHERE guild=$1 AND ${dateRange} AND uid=$5
      ) SELECT day,CASE WHEN day >= $6 THEN channel::text END AS id,${sums},sum(calls)::float8 AS calls,
        sum(sharing)::float8 AS sharing,bool_or(legacy) AS legacy
        FROM data WHERE ${dateRange} GROUP BY 1,2`,history);
    const byDay=new Map(),byChannel=new Map();
    function add(map,key,row){
      const dest=map.get(key)??{msgs:0,ms:0};
      dest.msgs+=row.msgs;dest.ms+=row.ms;map.set(key,dest);
    }
    extra.calls=0;extra.sharing=0;
    for(const r of result.rows){
      legacy ||= r.legacy;
      add(byDay,r.day,r);
      if(r.day>=start){
        add(byChannel,r.id,r);
        extra.calls+=r.calls;extra.sharing+=r.sharing;
      }
    }
    const details=await db.query(`SELECT sum(calls)::float8 calls,sum(sharing)::float8 sharing
      FROM fl_jst_voice_details WHERE guild=$1 AND day BETWEEN $2 AND $3 AND uid=$4`,[guild,start,end,uid]);
    extra.calls+=details.rows[0].calls??0;
    extra.sharing+=details.rows[0].sharing??0;
    daily.length=0;
    for(const [day,v] of byDay)daily.push({day,...v});
    channels.length=0;
    for(const [id,v] of byChannel)channels.push({id,...v});
    Object.assign(sum,totals(channels),{days:daily.filter(d=>d.day>=start).length,channels:channels.length});
    Object.assign(previous,totals(old.filter(r=>r.id===uid)));
  }else{
    const {rows:[membership]}=await db.query(`WITH data AS (
      SELECT ${localDate} AS day,joined,left_count,false AS legacy FROM fl_members WHERE ${range}
      UNION ALL SELECT day,joined,left_count,true FROM fl_jst_membership WHERE guild=$1 AND ${dateRange}
    ) SELECT sum(joined)::float8 joins,sum(left_count)::float8 leaves,bool_or(legacy) legacy
      FROM data WHERE ${dateRange}`,[guild,zone,start,end]);
    legacy ||= membership.legacy;
    Object.assign(sum,{joins:membership.joins??0,leaves:membership.leaves??0,active:current.length,
      writers:current.filter(r=>r.msgs).length,speakers:current.filter(r=>r.ms).length});
  }
  const compare=canCompare && (await db.query(`SELECT EXISTS(
    SELECT 1 FROM fl_activity WHERE guild=$1 AND slot<($3::int+2)*96 AND ${localDate}<=$3
    UNION ALL SELECT 1 FROM fl_jst_activity WHERE guild=$1 AND day<=$3
  ) AS ok`,[guild,zone,prior])).rows[0].ok;
  const visible=rows=>rows.filter(r=>!hidden(r.id));
  const members=visible(current);
  const posts=ranked(members,'msgs'),voice=ranked(members,'ms');
  function top(list,older,metric){
    const leaders=list.slice(0,10);
    if(!compare||uid)return leaders;
    const before=new Map(ranked(older,metric).map(r=>[r.id,r.rank]));
    return leaders.map(r=>({...r,move:before.has(r.id)?before.get(r.id)-r.rank:'new'}));
  }
  return {legacy:!!legacy,report(_guild,_now,_days,type,_uid,names){
    if(type==='totals')return sum;
    if(type==='profile')return {...extra,previous:compare && previous,
      postsRank:posts.find(r=>r.id===uid)?.rank,voiceRank:voice.find(r=>r.id===uid)?.rank};
    if(type==='daily')return daily;
    if(type==='top')return top(posts,visible(old),'msgs');
    if(type==='voice')return top(voice,visible(old),'ms');
    const allowed=new Set(names);
    const named=r=>allowed.has(r.id);
    const metric=type==='channels'?'msgs':'ms';
    return top(ranked(channels.filter(named),metric),oldChannels.filter(named),metric);
  }};
}
