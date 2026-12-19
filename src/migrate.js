import { DatabaseSync,backup } from 'node:sqlite';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { poolFor,schema,transaction } from './postgres.js';

// A read transaction gives all imported tables the same SQLite snapshot.
// Only explicitly named aggregate and preference tables are copied.
export async function migrate(path,pool){
  const source=new DatabaseSync(path,{readOnly:true});
  try{
    source.exec('BEGIN');
    const tables=new Set(source.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r=>r.name));
    if(!tables.has('activity'))throw Error('Missing SQLite activity table');
    await schema(pool);
    return await transaction(pool,async db=>{
      await db.query("INSERT INTO fl_migrations(name) VALUES ('sqlite-jst-v1')");
      for(const table of ['fl_activity','fl_members','fl_settings','fl_jst_activity','fl_jst_voice_details','fl_jst_membership','fl_jst_hourly']){
        if((await db.query('SELECT 1 FROM '+table+' LIMIT 1')).rows.length)throw Error('Destination is not empty');
      }
      const counts={};
      for(const table of ['activity','membership','hourly','voice_details','hidden','stopped','language_en']){
        if(!tables.has(table))continue;
        const flag={hidden:'hidden',stopped:'stopped',language_en:'english'}[table];
        const target=flag?'fl_settings':'fl_jst_'+table;
        const flags=flag==='stopped'?['hidden','stopped']:[flag];
        const sql=flag ? `INSERT INTO fl_settings (guild,uid,${flags.join(',')})
          SELECT guild,uid,${flags.map(()=> 'true').join(',')} FROM jsonb_to_recordset($1::jsonb) AS s(guild bigint,uid bigint)
          ON CONFLICT (guild,uid) DO UPDATE SET ${flags.map(f=>f+'=true').join(',')}` :
          `INSERT INTO ${target} SELECT * FROM jsonb_populate_recordset(NULL::${target},$1::jsonb)`;
        const statement=source.prepare('SELECT * FROM '+table);
        statement.setReadBigInts(true);
        const batch=[];
        counts[table]=0;
        async function write(){
          const json=JSON.stringify(batch,(_,v)=>typeof v==='bigint'?String(v):v);
          await db.query(sql,[json]);
          counts[table]+=batch.length;
          batch.length=0;
        }
        for(const row of statement.iterate()){
          batch.push(row);
          if(batch.length===500)await write();
        }
        if(batch.length)await write();
      }
      if(!tables.has('stopped'))await db.query('UPDATE fl_settings SET stopped=true WHERE hidden');
      return counts;
    });
  }finally{source.close();}
}

if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const pool=poolFor(process.env.DATABASE_URL);
  try{
    const path=process.argv[2] || process.env.DB_PATH || './data/stats.sqlite';
    const copy=path+'.pre-pg-'+Date.now()+'.sqlite';
    const sqlite=new DatabaseSync(path,{readOnly:true});
    try{await backup(sqlite,copy);}finally{sqlite.close();}
    console.log('SQLite backup',copy);
    console.log('Imported JST rows',await migrate(copy,pool));
  }catch(error){
    console.error('Migration failed. Check the source and use an empty destination.',error.code||error.name);
    process.exitCode=1;
  }finally{await pool.end();}
}
