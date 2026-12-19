import {readFileSync} from 'node:fs';
import pg from 'pg';
import {VoiceTracker,dayOf,RETENTION_DAYS} from './stats.js';
import {snapshot} from './report.js';
import {canonicalZone} from './zones.js';

export const SLOT=900000;
const slot=ms=>Math.floor(ms/SLOT);
export function poolFor(url){
  if(!url)throw Error('DATABASE_URL required');
  const connection=url==='local-pi'
    ? {host:'/var/run/postgresql',database:'flusta',user:'fluxer-stat'}
    : {connectionString:url};
  const pool=new pg.Pool({...connection,max:5,connectionTimeoutMillis:8000,statement_timeout:30000});
  pool.on('error',e=>console.error('PostgreSQL',e.code));
  return pool;
}

export async function schema(db){
  for(const sql of readFileSync(new URL('./schema.sql',import.meta.url),'utf8').split(';')){
    if(sql.trim())await db.query(sql);
  }
}

export async function transaction(pool,work){
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const result=await work(client);
    await client.query('COMMIT');
    return result;
  }catch(error){
    await client.query('ROLLBACK').catch(()=>{});
    throw error;
  }finally{client.release();}
}

const activitySQL=`INSERT INTO fl_activity AS a
  SELECT * FROM jsonb_populate_recordset(NULL::fl_activity,$1::jsonb)
  ON CONFLICT (guild,slot,uid,channel) DO UPDATE SET
  messages=a.messages+excluded.messages,voice=a.voice+excluded.voice,
  calls=a.calls+excluded.calls,sharing=a.sharing+excluded.sharing`;
const membersSQL=`INSERT INTO fl_members AS a
  SELECT * FROM jsonb_populate_recordset(NULL::fl_members,$1::jsonb)
  ON CONFLICT (guild,slot) DO UPDATE SET
  joined=a.joined+excluded.joined,left_count=a.left_count+excluded.left_count`;
const settingsSQL=`INSERT INTO fl_settings
  SELECT * FROM jsonb_populate_recordset(NULL::fl_settings,$1::jsonb)
  ON CONFLICT (guild,uid) DO UPDATE SET hidden=excluded.hidden,stopped=excluded.stopped,
    english=excluded.english,zone=excluded.zone`;

export class PostgresStats extends VoiceTracker {
  settings=new Map();
  changes=new Map();
  activity=new Map();
  members=new Map();
  pending=Promise.resolve();

  constructor(pool,zone='Asia/Tokyo'){
    super();
    this.pool=pool;
    this.defaultZone=canonicalZone(zone);
    if(!this.defaultZone)throw Error('Invalid FLUSTA_TIMEZONE');
  }

  async init(requireMigration=false){
    await schema(this.pool);
    if(requireMigration && !(await this.pool.query("SELECT 1 FROM fl_migrations WHERE name='sqlite-jst-v1'")).rows.length)
      throw Error('SQLite detected. Stop Flusta and migrate to an empty PostgreSQL database first.');
    // Retire only the old per-member zone, preserving privacy and language settings.
    await this.pool.query(`WITH obsolete AS (
      DELETE FROM fl_settings WHERE uid<>0 AND zone IS NOT NULL AND NOT (hidden OR stopped OR english)
    ) UPDATE fl_settings SET zone=NULL WHERE uid<>0 AND zone IS NOT NULL AND (hidden OR stopped OR english)`);
    const {rows}=await this.pool.query('SELECT guild::text,uid::text,hidden,stopped,english,zone FROM fl_settings');
    for(const row of rows)this.settings.set(row.guild+'/'+row.uid,row);
    return this;
  }

  setting(guild,uid){return this.settings.get(guild+'/'+uid);}
  hidden(g,u){return !!this.setting(g,u)?.hidden;}
  stopped(g,u){return !!this.setting(g,u)?.stopped;}
  language(g,u){return this.setting(g,u)?.english?'en':'ja';}
  zone(g){return this.setting(g,'0')?.zone || this.defaultZone;}

  update(guild,uid,patch){
    const key=guild+'/'+uid;
    const next={guild,uid,hidden:false,stopped:false,english:false,zone:null,...this.settings.get(key),...patch};
    if(next.hidden||next.stopped||next.english||next.zone)this.settings.set(key,next);
    else this.settings.delete(key);
    this.changes.set(key,next);
    this.visibilityVersion.set(guild,(this.visibilityVersion.get(guild)||0)+1);
  }

  setZone(g,zone){this.update(g,'0',{zone});}
  setLanguage(g,u,lang){
    if(['ja','en'].includes(lang)&&this.language(g,u)!==lang)this.update(g,u,{english:lang==='en'});
  }
  setPrivacy(g,u,mode,now){
    const stopped=mode==='optout';
    if(stopped)this.voice(g,u,null,now);
    this.update(g,u,{hidden:mode!=='optin',stopped});
  }

  bucket(guild,uid,channel,now){
    const key=[guild,uid,channel,slot(now)].join('/');
    if(!this.activity.has(key))this.activity.set(key,{guild,uid,channel,slot:slot(now),messages:0,voice:0,calls:0,sharing:0});
    return this.activity.get(key);
  }
  message(g,u,c,now){if(!this.stopped(g,u))this.bucket(g,u,c,now).messages++;}
  startCall(g,u,c,now){this.bucket(g,u,c,now).calls++;}
  membership(guild,now,join){
    const key=guild+'/'+slot(now);
    if(!this.members.has(key))this.members.set(key,{guild,slot:slot(now),joined:0,left_count:0});
    this.members.get(key)[join?'joined':'left_count']++;
  }
  flushSession(s,now){
    while(s.since<now){
      const end=Math.min(now,(slot(s.since)+1)*SLOT);
      const row=this.bucket(s.guild,s.uid,s.channel,s.since);
      row.voice+=end-s.since;
      if(s.streaming)row.sharing+=end-s.since;
      s.since=end;
    }
  }

  // Serialize small write batches. A report waits for all earlier events.
  drain(now=Date.now()){
    const today=Math.floor(now/86400000),jst=dayOf(now);
    const clean=this.today!==today || this.jst!==jst;
    if(!clean&&!this.activity.size&&!this.members.size&&!this.changes.size)return this.pending;
    this.today=today;this.jst=jst;
    const batch=[this.activity,this.members,this.changes];
    this.activity=new Map();this.members=new Map();this.changes=new Map();
    this.pending=this.pending.then(()=>transaction(this.pool,async db=>{
      for(const [index,sql] of [activitySQL,membersSQL,settingsSQL].entries()){
        if(batch[index].size)await db.query(sql,[JSON.stringify([...batch[index].values()])]);
      }
      if(batch[2].size)await db.query(`DELETE FROM fl_settings s USING jsonb_to_recordset($1::jsonb) AS r(guild bigint,uid bigint)
        WHERE (s.guild,s.uid)=(r.guild,r.uid) AND NOT hidden AND NOT stopped AND NOT english AND zone IS NULL`,
        [JSON.stringify([...batch[2].values()])]);
      if(clean){
        // A server's first local midnight can fall on the preceding UTC date.
        // Keep that boundary day and let report.js filter the precise local dates.
        const oldestSlot=slot((today-RETENTION_DAYS)*86400000);
        for(const table of ['fl_activity','fl_members'])
          await db.query('DELETE FROM '+table+' WHERE slot < $1',[oldestSlot]);
        for(const table of ['activity','membership','hourly','voice_details'])
          await db.query('DELETE FROM fl_jst_'+table+' WHERE day < $1',[jst-RETENTION_DAYS+1]);
      }
    }));
    return this.pending;
  }
  flush(now,guild,disconnect=false){
    this.flushVoice(now,guild,disconnect);
    return this.drain(now);
  }
  async snapshot(options){
    await this.flush(options.now,options.guild);
    return transaction(this.pool,async db=>{
      await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
      return snapshot(db,{...options,hidden:id=>this.hidden(options.guild,id)});
    });
  }
  async close(){
    try{await this.flush(Date.now(),undefined,true);}
    finally{await this.pool.end();}
  }
}
