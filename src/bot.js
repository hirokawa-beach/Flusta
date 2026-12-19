import { mkdirSync } from 'node:fs';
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
  mkdirSync(dirname(path), { recursive: true });
  const stats = new Stats(path);
  const runtime={};
  const menu=aboutMenu(token,fetch,runtime);
  const handle = createHandler(stats, { runtime, reports: ids(env.REPORT_CHANNELS), excluded: ids(env.EXCLUDE_CHANNELS) });
  const disconnect = () => stats.flush(Date.now(), undefined, true);
  const timer = setInterval(() => stats.flush(Date.now()), 30000);
  function stop() {
    disconnect();
    stats.db.close();
    process.exit(0);
  }
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  let delay = 2000;
  let queue = Promise.resolve();
  let queued = 0;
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
            const reply = handle(event, data);
            if (!reply || queued >= 30) return;
            queued++;
            const version=stats.visibilityVersion.get(data.guild_id);
            const current=()=>version===stats.visibilityVersion.get(data.guild_id);
            queue = queue.then(() => current() && (reply.embed ? reply : prepareCard(endpoints,token,reply)))
              .then(payload => payload && current() && send(endpoints.api, token, data.channel_id, data.id, payload,fetch,current))
              .then(id=>{
                if(id && reply.view==='about')menu.open(endpoints.api,data.channel_id,id,data.author.id,reply.page,reply.lang)
                  .catch(error=>console.warn(error.message));
              })
              .catch(error => console.error(error.message)).finally(() => queued--);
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
    clearInterval(timer);
    disconnect();
    stats.db.close();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
