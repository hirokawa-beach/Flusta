import { setTimeout as sleep } from 'node:timers/promises';
import { loadImage } from '@napi-rs/canvas';
import { render } from './cards.js';
import { about } from './commands.js';
import { zoneButtons } from './zones.js';

export async function discover(origin) {
  const url = new URL('/.well-known/fluxer', origin);
  if (url.protocol !== 'https:') throw Error('HTTPS の接続先を指定してください。');
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw Error('Discovery HTTP ' + response.status);
  const { endpoints } = await response.json();
  const gateway = new URL(endpoints.gateway);
  const api = new URL(endpoints.api_public);
  if (api.protocol !== 'https:' || gateway.protocol !== 'wss:') throw Error('接続先の形式が不正です。');
  gateway.searchParams.set('v', '1');
  gateway.searchParams.set('encoding', 'json');
  gateway.searchParams.delete('compress');
  return { gateway, api: api.href.replace(/\/$/, '') + '/v1', media:endpoints.media };
}

export async function prepareCard({api,media},token,card,request=fetch,{renderer,pictures,scope=""}={}) {
  // Resolve missing names after a restart, without storing member profiles on disk.
  async function member(id) {
    if (!/^\d+$/.test(id)) return;
    const response=await request(`${api}/guilds/${card.guild}/members/${id}`,{
      headers:{Authorization:'Bot '+token},redirect:'error',signal:AbortSignal.timeout(2200)
    });
    if (!response.ok) { await response.body?.cancel(); return; }
    const m=await response.json();
    return {name:m.nick || m.user.global_name || m.user.username,username:m.user.username,avatar:m.user.avatar,joined:m.joined_at};
  }
  if (card.uid && (!card.name || (card.view==='summary' && !card.joined))) {
    const info=await member(card.uid).catch(()=>null);
    if(info) {
      card.name ||= info.name;
      card.username ||= info.username;
      card.avatar ??= info.avatar;
      card.joined ||= info.joined;
    }
  }
  async function picture(path,hash) {
    if (!media?.startsWith('https://') || !/^[a-zA-Z0-9_-]+$/.test(hash||'')) return;
    const key=scope+path+'/'+hash;
    const decode=bytes=>renderer?bytes:loadImage(bytes);
    try {
      const cached=pictures?.get(key);
      if(cached)return await decode(cached);
      const response=await request(`${media.replace(/\/$/,'')}/${path}/${hash}.png?size=128`,
        {redirect:'error',signal:AbortSignal.timeout(2500)});
      if (response.ok && response.headers.get('content-type')?.startsWith('image/png')) {
        const bytes=Buffer.from(await response.arrayBuffer());
        if (bytes.length<1048576 && bytes.subarray(1,4).toString()==='PNG') {
          pictures?.set(key,bytes);
          return await decode(bytes);
        }
      } else await response.body?.cancel();
    } catch { /* Fall back to the initial on the card. */ }
  }
  const header=card.uid ? picture('avatars/'+card.uid,card.avatar) : picture('icons/'+card.guild,card.icon);
  const people=card.uid || card.view==='channels' ? [] :
    card.rows ?? [...(card.leaders??[]),...(card.voiceLeaders??[])];
  // Both lists may include the same user. Share images only within this reply.
  const avatars=new Map();
  const ids=[...new Set(people.map(row=>row.id))];
  for(let i=0;i<ids.length;i+=3){
    await Promise.all(ids.slice(i,i+3).map(async id=>{
      const rows=people.filter(row=>row.id===id);
      const profile=rows[0];
      if(!profile.name || profile.avatar===undefined){
        const info=await member(id).catch(()=>null);
        if(info) for(const row of rows){
          row.name ||= info.name;
          row.avatar ??= info.avatar;
        }
      }
      const image=await picture('avatars/'+id,profile.avatar);
      if(image) avatars.set(id,image);
    }));
  }
  return renderer?renderer.render(card,await header,avatars):render(card,await header,avatars);
}

export async function send(api, token, channel, messageId, payload, request = fetch, current = () => true) {
  if (!messageId) throw Error('返信先のメッセージIDがありません');
  return postMessage(api,token,channel,messageId,payload,request,current);
}

export async function deliver(api,token,message,reply,payload,request=fetch,current=()=>true){
  const channel=message.channel_id;
  if(!reply.direct)return {channel,id:await send(api,token,channel,message.id,payload,request,current)};
  if(!current())return {};
  try{
    const response=await request(api+'/users/@me/channels',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(6000),
      headers:{Authorization:'Bot '+token,'Content-Type':'application/json'},
      body:JSON.stringify({recipient_id:message.author.id})
    });
    if(!response.ok){await response.body?.cancel();throw Error('DM HTTP '+response.status);}
    const dm=await response.json();
    if(dm.type!==1 || !/^\d+$/.test(dm.id) || dm.id===channel)throw Error('Invalid DM channel');
    const id=await postMessage(api,token,dm.id,null,payload,request,current);
    return {channel:dm.id,id};
  }catch{
    // Never attach the private response or its menu to a public fallback.
    const description=reply.lang==='en'?'I couldn’t send a DM. Check your DM settings.':'DMを送信できませんでした。受信設定を確認してください。';
    await send(api,token,channel,message.id,{embed:{description}},request,current);
    return {};
  }
}

async function postMessage(api,token,channel,messageId,payload,request,current){
  const headers={Authorization:'Bot '+token};
  const reply={
    message_reference:messageId?{type:0,message_id:messageId,channel_id:channel}:undefined,
    allowed_mentions:{parse:[],replied_user:false}
  };
  let body;
  if(payload.embed){
    headers['Content-Type']='application/json';
    body=JSON.stringify({...reply,embeds:[payload.embed]});
  }else{
    const filename='fluxer-stat.png';
    body=new FormData();
    body.set('payload_json',JSON.stringify({...reply,attachments:[{id:0,filename}]}));
    body.set('files[0]',new Blob([payload],{type:'image/png'}),filename);
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    if(!current())return;
    const response = await request(`${api}/channels/${channel}/messages`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers, body
    });
    if (response.ok) {
      if(payload.embed) return (await response.json()).id;
      await response.body?.cancel();
      return;
    }
    if (response.status !== 429 || attempt === 2) throw Error('返信 HTTP ' + response.status);
    const limit = await response.json();
    await sleep(Math.ceil(1000 * (Number(limit.retry_after) || 1)));
  }
}

export function aboutMenu(token, request=fetch,runtime={}) {
  const sessions=new Map();
  const buttons=new Map([['📖','usage'],['🔒','privacy']]);
  async function update(url,embed,retries=2) {
    const response=await request(url,{
      method:embed===null?'DELETE':embed?'PATCH':'PUT',redirect:'error',signal:AbortSignal.timeout(6000),
      headers:{Authorization:'Bot '+token,...(embed?{'Content-Type':'application/json'}:{})},
      body:embed?JSON.stringify({embeds:[embed]}):undefined
    });
    if(response.status===429 && retries){
      const limit=await response.json();
      await sleep(Math.ceil(1000*(Number(limit.retry_after)||1)));
      return update(url,embed,retries-1);
    }
    await response.body?.cancel();
    if(!response.ok) throw Error('メニュー HTTP '+response.status);
  }
  // Re-evaluate after each HTTP call in case the page changed during a rate limit.
  function syncControls(s){
    if(s.sync)return s.sync;
    s.sync=(async()=>{
      try{
        while(true){
          const desired=sessions.has(s.id)?s.picker.controls(s.index):[];
          const remove=[...s.shown].find(e=>!desired.includes(e));
          const emoji=remove??desired.find(e=>!s.shown.has(e));
          if(!emoji)return;
          await update(s.url+'/reactions/'+encodeURIComponent(emoji)+'/@me',remove?null:undefined);
          if(remove)s.shown.delete(emoji);
          else s.shown.add(emoji);
        }
      }catch(error){
        if(sessions.delete(s.id))await update(s.url,{...s.picker.page(s.index),footer:{text:s.picker.example}});
        throw error;
      }
    })().finally(()=>{s.sync=null;});
    return s.sync;
  }
  function prune(){
    for(const [id,s] of sessions) if(s.until<=Date.now()) sessions.delete(id);
  }
  return {
    async openZone(api,channel,id,user,picker){
      prune();
      if(sessions.size>=100)sessions.delete(sessions.keys().next().value);
      const url=`${api}/channels/${channel}/messages/${id}`;
      const s={id,channel,user,url,picker,index:0,shown:new Set(),until:Date.now()+300000};
      sessions.set(id,s);
      await syncControls(s);
    },
    async open(api,channel,id,user,page,lang='ja',zone){
      if(!id)return;
      prune();
      if(sessions.size>=100)sessions.delete(sessions.keys().next().value);
      const url=`${api}/channels/${channel}/messages/${id}`;
      const s={channel,user,page,url,lang,zone,until:Date.now()+300000,busy:false};
      sessions.set(id,s);
      try{
        for(const emoji of buttons.keys())
          await update(url+'/reactions/'+encodeURIComponent(emoji)+'/@me');
      }catch(error){
        sessions.delete(id);
        await update(url,{...about(s.page,runtime,s.lang,s.zone).embed,footer:{text:'fs!stats about usage  |  fs!stats about privacy'}});
        throw error;
      }
    },
    async react(event,d){
      prune();
      const s=sessions.get(d.message_id);
      if(!s || s.channel!==d.channel_id || s.user!==d.user_id || d.emoji?.id)return;
      if(s.picker){
        const button=zoneButtons.findIndex(e=>e.replaceAll('️','')===d.emoji?.name?.replaceAll('️',''));
        if(button<0 || !['MESSAGE_REACTION_ADD','MESSAGE_REACTION_REMOVE'].includes(event))return;
        if(s.busy || !s.picker.controls(s.index).includes(zoneButtons[button]))return;
        if(button<8 || button===9){
          const target=s.picker.navigate(s.index,button);
          if(target===s.index)return;
          s.busy=true;
          try{
            await update(s.url,s.picker.page(target));
            s.index=target;
          }finally{s.busy=false;}
          await syncControls(s);
          return;
        }
        // Only a new city reaction (or UTC on the region list) can save a setting.
        if(event!=='MESSAGE_REACTION_ADD' || (s.index===0)!==(button===8))return;
        s.busy=true;
        try{
          const next=await s.picker.select(s.index,button);
          sessions.delete(d.message_id);
          await update(s.url,next.embed);
          await syncControls(s);
        }finally{s.busy=false;}
        return;
      }
      const page=buttons.get(d.emoji?.name);
      if(!page || !['MESSAGE_REACTION_ADD','MESSAGE_REACTION_REMOVE'].includes(event))return;
      s.next=(s.next??s.page)===page?'home':page;
      if(s.busy)return;
      s.busy=true;
      try{
        while(s.next!==s.page && sessions.has(d.message_id)){
          const target=s.next;
          await update(s.url,about(target,runtime,s.lang,s.zone).embed);
          s.page=target;
        }
      }finally{s.busy=false;s.next=undefined;}
    }
  };
}

// Start a fresh session after disconnect so Guild Create restores current VC occupancy.
export function connect({ gateway, token, dispatch, onDisconnect, runtime={}, media, socket = new WebSocket(gateway) }) {
  return new Promise((resolve, reject) => {
    let sequence = null, period, nextBeat, ackTimeout, retry = 0, ready = false;
    let finished = false;
    const started = Date.now();
    const timeout = setTimeout(() => finish('Hello タイムアウト'), 20000);
    function finish(reason, code, error) {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      clearTimeout(nextBeat);
      clearTimeout(ackTimeout);
      socket.close();
      onDisconnect?.();
      if (error) return reject(error);
      if (!token && !ready) return reject(Error('Gateway Hello を受信できませんでした。'));
      if ([4004,4010,4011,4012].includes(code)) return reject(Error('Gateway close ' + code));
      resolve({ ready, retry, code, reason, elapsed: Date.now()-started });
    }
    const write = (op, d) => socket.send(JSON.stringify({ op, d }));
    let sentAt;
    runtime.pingMs=undefined;
    function beat() {
      if (finished || !period) return;
      clearTimeout(nextBeat);
      // A server-requested beat can arrive just before our scheduled one.
      // Start the next cycle now, without extending an outstanding ACK deadline.
      ackTimeout ??= setTimeout(() => finish('Heartbeat ACK タイムアウト'), period);
      sentAt ??= performance.now();
      write(1, sequence);
      nextBeat = setTimeout(beat,period);
    }
    socket.onclose = e => finish('WebSocket close '+e.code,e.code);
    socket.onerror = () => finish('WebSocket 通信エラー');
    socket.onmessage = e => {
      if (finished) return;
      try {
        const { op, d, t, s } = JSON.parse(e.data);
        switch (op) {
          case 10:
            clearTimeout(timeout);
            if (!token) {
              ready = true;
              return finish();
            }
            period = d.heartbeat_interval;
            if (!Number.isFinite(period) || period<=0) return finish('Heartbeat 間隔が不正');
            write(2, { token, properties: { os: process.platform, browser: 'Fluxer Stat', device: 'desktop' } });
            nextBeat = setTimeout(beat,Math.floor(period/2));
            break;
          case 1: beat(); break;
          case 11:
            if(sentAt!=null)runtime.pingMs=Math.round(performance.now()-sentAt);
            sentAt=undefined;
            clearTimeout(ackTimeout);
            ackTimeout=undefined;
            break;
          case 7: finish('Gateway 再接続要求 (op 7)'); break;
          case 9: finish('セッション無効 (op 9)'); break;
          case 0:
            if (t === 'RATE_LIMITED') retry = Math.ceil(d.retry_after * 1000);
            if (s != null && sequence != null && s <= sequence) return;
            if(t==='READY'){
              runtime.icon=media?.startsWith('https://') && d.user?.avatar
                ? media.replace(/\/$/,'')+'/avatars/'+d.user.id+'/'+d.user.avatar+'.png?size=128'
                : undefined;
            }
            dispatch(t, d);
            if (s != null) sequence = s;
            if (t === 'READY') ready = true;
        }
      } catch (error) { finish('受信処理エラー', undefined, error); }
    };
  });
}
