import { DatabaseSync } from 'node:sqlite';

const HOUR=3600000;
const hourOf=ms=>Math.floor((ms+JST)/HOUR)%24;
const visible=' AND NOT EXISTS (SELECT 1 FROM hidden h WHERE h.guild=activity.guild AND h.uid=activity.uid)';
const DAY = 86400000;
export const RETENTION_DAYS = 365;
const JST = 9 * 3600000;
export const dayOf = ms => Math.floor((ms + JST) / DAY);
export const dateOf = day => new Date(day * DAY).toISOString().slice(0, 10);

export class VoiceTracker {
  live = new Map();
  visibilityVersion = new Map();

  voice(guild, uid, channel, now, streaming, snapshot=false) {
    if(this.stopped(guild,uid))return;
    const key = guild + '/' + uid;
    const old = this.live.get(key);
    streaming = streaming ?? old?.streaming ?? false;
    if (old?.channel === channel && old?.streaming === streaming) return;
    if (old) this.flushSession(old, now);
    if (channel) {
      if (!old && !snapshot) this.startCall(guild,uid,channel,now);
      this.live.set(key, { guild, uid, channel, since: now, streaming });
    }
    else this.live.delete(key);
  }

  flushVoice(now, guild, disconnect = false) {
    for (const [key, session] of this.live) {
      if (guild && session.guild !== guild) continue;
      this.flushSession(session, now);
      if (disconnect) this.live.delete(key);
    }
  }
}

export class Stats extends VoiceTracker {
  constructor(path = ':memory:') {
    super();
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS language_en (
        guild TEXT, uid TEXT, PRIMARY KEY(guild,uid)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS hidden (
        guild TEXT, uid TEXT, PRIMARY KEY(guild,uid)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS hourly (
        guild TEXT, day INTEGER, hour INTEGER, messages INTEGER, voice INTEGER,
        PRIMARY KEY(guild,day,hour)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS activity (
        guild TEXT, day INTEGER, uid TEXT, channel TEXT,
        messages INTEGER, voice INTEGER,
        PRIMARY KEY(guild,day,uid,channel)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS membership (
        guild TEXT, day INTEGER, joined INTEGER, left_count INTEGER,
        PRIMARY KEY(guild,day)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS voice_details (
        guild TEXT, day INTEGER, uid TEXT, calls INTEGER, sharing INTEGER,
        PRIMARY KEY(guild,day,uid)
      ) WITHOUT ROWID;
    `);
    // Before separate privacy modes, every hidden row came from optout.
    if(!this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='stopped'").get()){
      this.db.exec(`BEGIN;
        CREATE TABLE stopped (guild TEXT, uid TEXT, PRIMARY KEY(guild,uid)) WITHOUT ROWID;
        INSERT INTO stopped SELECT guild,uid FROM hidden;
        COMMIT;`);
    }
    this.checkStopped=this.db.prepare('SELECT 1 FROM stopped WHERE guild=? AND uid=?');
    this.add = this.db.prepare(`INSERT INTO activity VALUES (?,?,?,?,?,?)
      ON CONFLICT DO UPDATE SET messages=messages+excluded.messages,voice=voice+excluded.voice`);
    this.member = this.db.prepare(`INSERT INTO membership VALUES (?,?,?,?)
      ON CONFLICT DO UPDATE SET joined=joined+excluded.joined,left_count=left_count+excluded.left_count`);
    this.hourly = this.db.prepare(`INSERT INTO hourly VALUES (?,?,?,?,?)
      ON CONFLICT DO UPDATE SET messages=messages+excluded.messages,voice=voice+excluded.voice`);
    this.detail = this.db.prepare(`INSERT INTO voice_details VALUES (?,?,?,?,?)
      ON CONFLICT DO UPDATE SET calls=calls+excluded.calls,sharing=sharing+excluded.sharing`);
  }

  hidden(guild,uid) {
    return !!this.db.prepare('SELECT 1 FROM hidden WHERE guild=? AND uid=?').get(guild,uid);
  }

  language(guild,uid) {
    return this.db.prepare('SELECT 1 FROM language_en WHERE guild=? AND uid=?').get(guild,uid) ? 'en' : 'ja';
  }

  setLanguage(guild,uid,lang) {
    if(lang==='en')this.db.prepare('INSERT OR IGNORE INTO language_en VALUES (?,?)').run(guild,uid);
    if(lang==='ja')this.db.prepare('DELETE FROM language_en WHERE guild=? AND uid=?').run(guild,uid);
  }

  stopped(guild,uid) {
    return !!this.checkStopped.get(guild,uid);
  }

  setPrivacy(guild,uid,mode,now) {
    const stop=mode==='optout', hide=mode!=='optin';
    if(this.stopped(guild,uid)===stop && this.hidden(guild,uid)===hide)return;
    if(stop)this.voice(guild,uid,null,now);
    this.db.exec('BEGIN');
    try {
      for(const [table,enable] of [['hidden',hide],['stopped',stop]]){
        const sql=enable ? `INSERT OR IGNORE INTO ${table} VALUES (?,?)` : `DELETE FROM ${table} WHERE guild=? AND uid=?`;
        this.db.prepare(sql).run(guild,uid);
      }
      this.db.exec('COMMIT');
    }catch(error){
      this.db.exec('ROLLBACK');
      throw error;
    }
    this.visibilityVersion.set(guild,(this.visibilityVersion.get(guild)||0)+1);
  }

  message(guild,uid,channel,now) {
    if(this.stopped(guild,uid))return;
    this.db.exec('BEGIN');
    try {
      this.add.run(guild,dayOf(now),uid,channel,1,0);
      this.hourly.run(guild,dayOf(now),hourOf(now),1,0);
      this.db.exec('COMMIT');
    } catch(error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  // Split sessions on the hour, including JST midnight.
  flushSession(session, now) {
    const { guild, uid, channel } = session;
    while (session.since < now) {
      const day = dayOf(session.since);
      const end = Math.min(now, (Math.floor(session.since/HOUR)+1)*HOUR);
      this.add.run(guild, day, uid, channel, 0, end - session.since);
      this.hourly.run(guild,day,hourOf(session.since),0,end-session.since);
      if (session.streaming) this.detail.run(guild,day,uid,0,end-session.since);
      session.since = end;
    }
  }

  startCall(guild,uid,channel,now) {
    this.detail.run(guild,dayOf(now),uid,1,0);
  }

  membership(guild,now,join) {
    this.member.run(guild,dayOf(now),join,1-join);
  }

  flush(now, guild, disconnect = false) {
    this.flushVoice(now,guild,disconnect);
    const today = dayOf(now);
    if (this.cleaned !== today) {
      const oldest = today - RETENTION_DAYS + 1;
      for (const table of ['activity','membership','voice_details','hourly']) {
        this.db.prepare(`DELETE FROM ${table} WHERE day < ?`).run(oldest);
      }
      this.cleaned = today;
    }
  }

  report(guild, now, days, view, uid, channelIds) {
    this.flush(now, guild);
    const end = dayOf(now);
    const range = [guild, end - days + 1, end];
    const filter = ' WHERE guild=? AND day BETWEEN ? AND ?';
    const totals = 'COALESCE(SUM(messages),0) AS msgs, COALESCE(SUM(voice),0) AS ms';
    const from = ' FROM activity' + filter;
    if (view==='heatmap') {
      // Monday is row zero. 1970-01-01 was Thursday.
      return this.db.prepare(`SELECT (day+3)%7 AS weekday,hour,${totals}
        FROM hourly${filter} GROUP BY weekday,hour`).all(...range);
    }
    const prior=[guild,end-2*days+1,end-days];
    const compare=()=>days*2<=RETENTION_DAYS && !!this.db.prepare('SELECT 1 FROM activity WHERE guild=? AND day<=? LIMIT 1')
      .get(guild,prior[1]);
    if (view === 'top' || view === 'voice' || view === 'channels' || view === 'voiceChannels') {
      const key = view === 'channels' || view === 'voiceChannels' ? 'channel' : 'uid';
      const metric = view === 'voice' || view === 'voiceChannels' ? 'ms' : 'msgs';
      // Apply the same name filter before ranking both periods and taking the top ten.
      const named=key==='channel' && channelIds!==undefined;
      const params=named ? [JSON.stringify(channelIds)] : [];
      const grouped=`SELECT ${key} AS id, ${totals}${from}${key==='uid'?visible:''}${uid?' AND uid=?':''}
        ${named?' AND channel IN (SELECT value FROM json_each(?))':''}
        GROUP BY ${key} HAVING ${metric}>0`;
      const rows=this.db.prepare(grouped+` ORDER BY ${metric} DESC,id LIMIT 10`).all(...range,...(uid?[uid]:[]),...params);
      if(!uid && rows.length && view!=='voiceChannels' && compare()){
        const old=this.db.prepare(`WITH ranked AS (SELECT id,rank() OVER (ORDER BY ${metric} DESC) AS place
          FROM (${grouped})) SELECT * FROM ranked WHERE id IN (${rows.map(()=>'?')})`)
          .all(...prior,...params,...rows.map(r=>r.id));
        let rank=0;
        rows.forEach((row,i)=>{
          if(!i || row[metric]!==rows[i-1][metric]) rank=i+1;
          const before=old.find(r=>r.id===row.id);
          row.move=before ? before.place-rank : 'new';
        });
      }
      return rows;
    }
    if (view === 'daily') {
      const where = uid ? ' AND uid=?' : '';
      return this.db.prepare(`SELECT day, ${totals}${from}${where} GROUP BY day ORDER BY day`)
        .all(...range, ...(uid ? [uid] : []));
    }
    if (view === 'profile') {
      const details = uid && this.db.prepare(`SELECT COALESCE(SUM(calls),0) AS calls,
        COALESCE(SUM(sharing),0) AS sharing FROM voice_details${filter} AND uid=?`).get(...range,uid);
      const previous = compare() && this.db.prepare(`SELECT ${totals}${from}${uid?' AND uid=?':''}`)
        .get(...prior,...(uid?[uid]:[]));
      const ranks = uid && this.db.prepare(`WITH totals AS (
        SELECT uid, ${totals}${from}${visible} GROUP BY uid
      ), ranked AS (
        SELECT *, rank() OVER (ORDER BY msgs DESC) AS postsRank,
          rank() OVER (ORDER BY ms DESC) AS voiceRank FROM totals
      ) SELECT * FROM ranked WHERE uid=?`).get(...range, uid);
      return { postsRank: ranks?.msgs ? ranks.postsRank : null, voiceRank: ranks?.ms ? ranks.voiceRank : null,
        ...details, previous };
    }
    if (uid) {
      return this.db.prepare(`SELECT ${totals}, COUNT(DISTINCT day) AS days,
        COUNT(DISTINCT channel) AS channels${from} AND uid=?`).get(...range, uid);
    }
    const members = this.db.prepare(`SELECT SUM(joined) AS joins,SUM(left_count) AS leaves
      FROM membership${filter}`).get(...range);
    return { ...members, ...this.db.prepare(`SELECT ${totals}, COUNT(DISTINCT uid) AS active,
      COUNT(DISTINCT CASE WHEN messages>0 THEN uid END) AS writers,
      COUNT(DISTINCT CASE WHEN voice>0 THEN uid END) AS speakers${from}`).get(...range) };
  }
}
