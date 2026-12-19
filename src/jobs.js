import {Worker} from 'node:worker_threads';

// Entries are evicted by both age and byte count. Only compressed images are retained.
export class ImageCache {
  entries=new Map();
  used=0;
  constructor(bytes,ttl){this.limit=bytes;this.ttl=ttl;}
  delete(key){
    const entry=this.entries.get(key);
    if(entry){this.used-=entry.data.length;this.entries.delete(key);}
  }
  get(key,now=Date.now()){
    const entry=this.entries.get(key);
    if(!entry)return;
    if(entry.until<=now){this.delete(key);return;}
    this.entries.delete(key);this.entries.set(key,entry);
    return entry.data;
  }
  set(key,data,now=Date.now()){
    this.delete(key);
    if(!data?.length || data.length>this.limit)return;
    while(this.used+data.length>this.limit || this.entries.size>=512)this.delete(this.entries.keys().next().value);
    this.entries.set(key,{data,until:now+this.ttl});
    this.used+=data.length;
  }
  invalidate(guild){
    for(const key of this.entries.keys())if(key.startsWith(guild+'/'))this.delete(key);
  }
}

// One render at a time on a Pi. Keep a separate FIFO for each server so unrelated
// servers do not block each other on remote avatar downloads or uploads.
export class GuildJobs {
  queues=new Map();
  active=0;
  size=0;
  constructor(limit=3){this.limit=limit;}
  enqueue(guild,task){
    const q=this.queues.get(guild)??{jobs:[],running:false};
    if(this.size>=30 || q.jobs.length>=5)return false;
    q.jobs.push(task);
    this.size++;
    this.queues.set(guild,q);
    this.run();
    return true;
  }
  run(){
    for(const [guild,q] of this.queues){
      if(this.active>=this.limit)return;
      if(q.running)continue;
      this.active++;q.running=true;
      const next=q.jobs.shift();
      Promise.resolve().then(next).catch(e=>console.error('Reply failed',e.message)).finally(()=>{
        this.size--;this.active--;q.running=false;
        this.queues.delete(guild);
        if(q.jobs.length)this.queues.set(guild,q);
        this.run();
      });
    }
  }
}

export class Renderer {
  tail=Promise.resolve();
  render(card,header,people){
    const result=this.tail.then(()=>new Promise((resolve,reject)=>{
      const worker=this.worker??=new Worker(new URL('./render-worker.js',import.meta.url));
      const cleanup=()=>{
        worker.off('message',message);worker.off('error',failure);worker.off('exit',exit);
      };
      const message=({error,png})=>{
        cleanup();
        if(error)reject(new Error(error));else resolve(Buffer.from(png));
      };
      const failure=e=>{cleanup();this.worker=null;reject(e);};
      const exit=()=>failure(new Error('Render worker stopped'));
      worker.once('message',message);worker.once('error',failure);worker.once('exit',exit);
      try{worker.postMessage({card,header,people});}catch(e){cleanup();reject(e);}
    }));
    this.tail=result.catch(()=>{});
    return result;
  }
  async close(){await this.tail;await this.worker?.terminate();}
}
