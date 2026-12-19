import { PostgresStats, poolFor } from './postgres.js';
import { ImageCache, Renderer, GuildJobs } from './jobs.js';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { Stats } from './stats.js';
import { createHandler } from './commands.js';
import { aboutMenu, connect, discover, prepareCard, send } from './gateway.js';

const env = process.env;
const token = env.FLUXER_TOKEN?.trim().replace(/^Bot\s+/i, '');
const origin = env.FLUXER_ORIGIN || 'https://fluxer.com';
const ids = value => new Set((value || '').split(',').map(x => x.trim()).filter(Boolean));

async function main() {
  if (process.argv.includes('--check')) {
    const { gateway, api } = await discover(origin);
    await connect({ gateway });
    console.log('Gateway Hello OK', gateway.host, api);
    return;
  }
  if (!token || token.startsWith('flx_')) throw Error('.env の FLUXER_TOKEN にBotトークンを設定してください。');
  const path = env.DB_PATH || './data/stats.sqlite';
  if(!env.DATABASE_URL)mkdirSync(dirname(path), { recursive: true });
  const stats = env.DATABASE_URL
    ? await new PostgresStats(poolFor(env.DATABASE_URL),env.FLUSTA_TIMEZONE||'Asia/Tokyo').init(existsSync(path))
    : new Stats(path);
  console.log(env.DATABASE_URL?'PostgreSQL · UTC 15 min':'SQLite · JST');
  const jobs=new GuildJobs();
  const images=new ImageCache(32*1024*1024,60000);
  const pictures=new ImageCache(8*1024*1024,300000);
  const renderer=new Renderer();
  const runtime={};
  const menu=aboutMenu(token,fetch,runtime);
  const handle = createHandler(stats, { runtime, reports: ids(env.REPORT_CHANNELS), excluded: ids(env.EXCLUDE_CHANNELS) });
  let stopping=false;
  function fail(error){
    console.error('Database write failed',error.code || error.name);
    process.exit(1);
  }
  const disconnect = () => stats.flush(Date.now(), undefined, true)?.catch(fail);
  const timer = setInterval(() => stats.flush(Date.now())?.catch(fail), 30000);
  const writer = stats.drain && setInterval(()=>stats.drain().catch(fail),1000);
  async function close(){
    if(stopping)return;
    stopping=true;
    clearInterval(timer);
    clearInterval(writer);
    if(stats.close)await stats.close();
    else {disconnect();stats.db.close();}
    await renderer.close();
  }
  function stop(){close().then(()=>process.exit(0),fail);}
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  let delay = 2000;
  try {
    while (true) {
      const endpoints = await discover(origin).catch(error => {
        console.warn('接続先の取得に失敗', error.message);
      });
      let wait = delay;
      if (endpoints) {
        const result = await connect({
          ...endpoints, token, runtime, onDisconnect: disconnect,
          dispatch(event, data) {
            if(event==='MESSAGE_REACTION_ADD'||event==='MESSAGE_REACTION_REMOVE'){
              menu.react(event,data).catch(error=>console.warn(error.message));
              return;
            }
            if (event === 'READY') console.log('接続完了 ｜ サーバー数', data.guilds.length);
            if(stopping)return;
            const guild=data.guild_id??data.id;
            const before=stats.visibilityVersion.get(guild);
            const reply=handle(event,data);
            const version=stats.visibilityVersion.get(guild);
            if(before!==version){
              images.invalidate(guild);
              pictures.invalidate(guild);
            }
            if(!reply){
              if(event==='GUILD_CREATE'||event==='GUILD_SYNC'||event==='GUILD_DELETE')stats.pending?.catch(fail);
              return;
            }
            const saved=stats.drain?.();
            saved?.catch(fail);
            const current=()=>!stopping && version===stats.visibilityVersion.get(guild);
            jobs.enqueue(guild,async()=>{
              await saved;
              if(!current())return;
              const scope=guild+'/'+(version??0)+'/';
              const key=reply.cacheKey && scope+reply.cacheKey;
              let payload=reply.embed?reply:key && images.get(key);
              if(!payload){
                const card=reply.load?await reply.load():reply;
                if(!current())return;
                payload=await prepareCard(endpoints,token,card,fetch,{renderer,pictures,scope});
                if(!current())return;
                if(key)images.set(key,payload);
              }
              const id=await send(endpoints.api,token,data.channel_id,data.id,payload,fetch,current);
              if(id && reply.picker)menu.openZone(endpoints.api,data.channel_id,id,data.author.id,reply.picker)
                .catch(error=>console.warn(error.message));
              if(id && reply.view==='about')await menu.open(endpoints.api,data.channel_id,id,data.author.id,reply.page,reply.lang,reply.zone);
            });
          }
        });
        console.warn('Gateway 切断 ｜',result.reason,'｜ 接続開始から',Math.round(result.elapsed/1000),'秒');
        if (result.ready) delay = 2000;
        wait = Math.max(delay, result.retry, result.code === 4008 ? 60000 : 0);
      }
      console.log(wait / 1000, '秒後に再接続します');
      await sleep(wait);
      delay = Math.min(delay * 2, 60000);
    }
  } finally {
    await close();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
