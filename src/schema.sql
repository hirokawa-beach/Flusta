-- UTC slots are 15-minute intervals since the Unix epoch. IDs never pass through JS Number.
CREATE TABLE IF NOT EXISTS fl_activity (
  guild bigint NOT NULL, slot integer NOT NULL, uid bigint NOT NULL, channel bigint NOT NULL,
  messages integer NOT NULL, voice bigint NOT NULL, calls integer NOT NULL, sharing bigint NOT NULL,
  PRIMARY KEY(guild,slot,uid,channel)
);
CREATE INDEX IF NOT EXISTS fl_user_slots ON fl_activity(guild,uid,slot);
CREATE INDEX IF NOT EXISTS fl_expiry ON fl_activity(slot);
CREATE TABLE IF NOT EXISTS fl_members (
  guild bigint NOT NULL, slot integer NOT NULL, joined integer NOT NULL, left_count integer NOT NULL,
  PRIMARY KEY(guild,slot)
);
-- uid=0 holds the server time zone. User settings are independent of activity retention.
CREATE TABLE IF NOT EXISTS fl_settings (
  guild bigint NOT NULL, uid bigint NOT NULL, hidden boolean NOT NULL DEFAULT false,
  stopped boolean NOT NULL DEFAULT false, english boolean NOT NULL DEFAULT false, zone text,
  PRIMARY KEY(guild,uid), CHECK (NOT stopped OR hidden)
);
CREATE TABLE IF NOT EXISTS fl_migrations (name text PRIMARY KEY, applied timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS fl_jst_activity (
  guild bigint, day integer, uid bigint, channel bigint, messages bigint, voice bigint,
  PRIMARY KEY(guild,day,uid,channel)
);
CREATE TABLE IF NOT EXISTS fl_jst_membership (
  guild bigint, day integer, joined integer, left_count integer, PRIMARY KEY(guild,day)
);
CREATE TABLE IF NOT EXISTS fl_jst_hourly (
  guild bigint, day integer, hour integer, messages bigint, voice bigint, PRIMARY KEY(guild,day,hour)
);
CREATE TABLE IF NOT EXISTS fl_jst_voice_details (
  guild bigint, day integer, uid bigint, calls integer, sharing bigint, PRIMARY KEY(guild,day,uid)
);
