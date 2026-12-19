// Only UI copy belongs here. Never translate server, channel or member names.
const labels = {
  postsRank: ['投稿数ランキング', 'Message leaderboard'],
  voiceRank: ['通話時間ランキング', 'Voice leaderboard'],
  channelRank: ['チャンネル別投稿数', 'Messages by channel'],
  newEntry: ['新', 'New'],
  posts: ['投稿数', 'Messages'],
  voice: ['通話', 'Voice'],
  combined: ['延べ通話', 'Total voice'],
  minutesAxis: ['（分）', ' (min)'],
  hoursAxis: ['（時間）', ' (h)'],
  empty: ['この期間の記録はありません', 'No activity recorded for this period'],
  help: ['コマンド一覧', 'Commands'],
  daily: ['日別の活動', 'Daily activity'],
  settings: ['個人統計の公開設定', 'Privacy settings'],
  heatmap: ['曜日 × 時間帯', 'Activity by day and hour'],
  private: ['このメンバーの統計は非公開です', 'This member’s stats are private'],
  hidden: ['個人統計とランキングは非公開です', 'Your stats and rankings are hidden'],
  public: ['個人統計とランキングは公開中です', 'Your stats and rankings are public'],
  ownerOnly: ['公開設定を変更できるのは本人だけです。', 'Only this member can change their settings.'],
  stopped: ['集計停止中です。停止前の記録は保存期限まで残ります。', 'Collection is off. Earlier records remain until they expire.'],
  collecting: ['このサーバーでの活動を集計中です。', 'Flusta is counting your activity on this server.'],
  personal: ['個人統計', 'Member stats'],
  server: ['サーバー統計', 'Server stats'],
  count: ['件', ''],
  voiceTime: ['通話時間', 'Voice time'],
  combinedTime: ['延べ通話時間', 'Total voice time'],
  about: ['Flustaについて　fs!stats about', 'About Flusta   fs!stats about'],
  stats: ['統計', 'Reports'],
  overview: ['サーバー全体', 'Server overview'],
  myActivity: ['自分の活動', 'Your activity'],
  mention: [' @ユーザー', ' @member'],
  theirActivity: ['指定した人の活動', 'Member activity'],
  charts: ['グラフ', 'Charts'],
  serverDaily: ['サーバーの日別推移', 'Daily server activity'],
  myDaily: ['自分の日別推移', 'Your daily activity'],
  byHour: ['曜日と時間帯別の活動', 'By weekday and hour'],
  rankings: ['ランキング', 'Rankings'],
  privacy: ['個人統計の集計と公開', 'Privacy and collection'],
  check: ['設定を確認', 'Check settings'],
  optout: ['集計停止・非公開', 'Stop and hide'],
  hide: ['集計あり・非公開', 'Count and hide'],
  optin: ['集計あり・公開', 'Count and show'],
  daysHint: ['集計日数はコマンドの末尾に指定できます（1〜90日）', 'Add a period of 1–90 days after a report command'],
  example: ['例　fs!stats me daily 30', 'Example   fs!stats me daily 30'],
  rank: ['順位', 'Rank'],
  change: ['前期比', 'Change'],
  channel: ['チャンネル', 'Channel'],
  member: ['メンバー', 'Member'],
  active: ['活動', 'Active'],
  created: ['アカウント作成', 'Created'],
  joined: ['サーバー参加', 'Joined'],
  joins: ['参加', 'Joins'],
  people: ['人', ''],
  leaves: ['退出', 'Left'],
  serverCreated: ['サーバー作成', 'Created'],
  topVoice: ['最長通話', 'Top voice'],
  delta: ['前期比 ', 'Change '],
  sent: ['送信メッセージ数', 'Messages sent'],
  serverRank: ['サーバー ', 'Rank #'],
  place: ['位', ''],
  noPosts: ['投稿なし', 'No messages'],
  used: ['利用チャンネル数', 'Channels used'],
  noVoice: ['通話なし', 'No voice time'],
  calls: ['通話参加回数', 'Voice sessions'],
  times: ['回', ''],
  sharing: ['画面共有時間', 'Screen sharing'],
  members: ['メンバー数', 'Members'],
  messages: ['メッセージ数', 'Messages'],
  writers: ['投稿者 ', 'Senders '],
  speakers: ['通話参加 ', 'Participants '],
  activeMembers: ['アクティブメンバー', 'Active members'],
  voiceTrend: ['通話時間の推移', 'Voice time'],
  combinedTrend: ['延べ通話時間の推移', 'Total voice time'],
  messageTrend: ['メッセージ数の推移', 'Daily messages'],
  perDay: ['日別・', 'Daily · '],
  shares: ['チャンネル別の投稿割合', 'Messages by channel'],
  other: ['その他', 'Other'],
  message: ['メッセージ', 'Messages'],
  periods: ['期間別の活動', 'Activity by period'],
  today: ['今日', 'Today'],
  topPosts: ['最多投稿', 'Top text'],
  noData: ['記録なし', 'No data'],
  voiceTop: ['通話 TOP5', 'Top 5 · Voice'],
  postsTop: ['投稿 TOP5', 'Top 5 · Posts'],
  tie: ['同率首位', 'Tied'],
  gap: ['首位差 ', 'Lead '],
  heatHint: ['各マスは曜日・時間帯ごとの合計です。色が明るいほど活動が多い時間帯です。', 'Each cell totals one weekday and hour in JST. Brighter cells mean more activity.'],
  language: ['表示言語', 'Language'],
  languageStatus: ['このサーバーでの返信言語は日本語です', 'Your reply language on this server is English'],
  invalid: ['言語は ja または en を指定してください', 'Choose ja or en'],
  languageHint: ['日本語   fs!stats lang ja      •      English   fs!stats lang en', 'English   fs!stats lang en      •      Japanese   fs!stats lang ja'],
  switchLang: ['English   fs!stats lang en', '日本語   fs!stats lang ja']
};

function makeLocale(en) {
  const strings=Object.fromEntries(Object.entries(labels).map(([key,pair])=>[key,pair[Number(en)]]));
  const days=n=>en ? n+(n===1?' day':' days') : n+'日';
  const weekdays=en ? ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] : [...'月火水木金土日'];
  return {
    ...strings, en, days, weekdays,
    period:n=>en ? (n===1?'Today':'Last '+days(n)) : '過去'+n+'日間',
    streak:(n,max)=>en ? 'Active streak  '+n+(n===max?'+':'')+(n===1?' day':' days') :
      '連続アクティブ  '+n+(n===max?'日以上':'日'),
    peak:({weekday,hour})=>en ? 'Peak  '+weekdays[weekday]+' '+String(hour).padStart(2,'0')+':00 JST   ' :
      'ピーク  '+weekdays[weekday]+'曜 '+hour+'時台   ',
    unit:(voice,unit)=>voice ? (unit===3600000?(en?'hours':'時間'):(en?'minutes':'分')) : (en?'messages':'件'),
    time(ms) {
      const m=Math.floor(ms/60000);
      if(ms && !m)return en?'<1 min':'1分未満';
      const minutes=m%60+(en?'m':'分');
      if(m<60)return minutes;
      return Math.floor(m/60)+(en?'h':'時間')+(m%60?(en?' ':'')+minutes:'');
    }
  };
}

const ja=makeLocale(false), english=makeLocale(true);
export const locale=lang=>lang==='en'?english:ja;
