# Using Flusta

[Overview](../README.en.md) · [Setup and operations](setup.en.md) · [日本語](usage.md)

Send **`fs!stats lang en`** for English replies. Use `fs!stats lang` to check your current language or `fs!stats lang ja` to return to Japanese. For `@member`, select a real member from Fluxer’s mention list.

Flusta saves your English preference with your user and server IDs until you switch back. The setting only affects replies to your commands in that server, including reports about other members. Names and the reporting time zone stay the same. Existing messages keep their original language.

## Private replies

Flusta sends the results of `fs!stats privacy`, `hidden`, `optout`, `optin` and personal `fs!stats tz` commands to your DMs. **Your original command stays visible in the channel.** Use `fs!stats tz` without a city to choose privately in DMs. If delivery fails, your settings stay private and any changes already made remain in effect. Server time zone settings and report images still appear in the channel.

## Time zones

The server owner and members with Administrator (`ADMINISTRATOR`) or Manage Server (`MANAGE_GUILD`) can change or reset the server time zone. Your personal time zone follows each server by default. Choosing a city overrides that setting for this server only. Use `fs!stats tz reset` to follow the server again.

On PostgreSQL, `fs!stats tz` lists regions from west to east. Pick a number, then react with the symbol beside a city to save. The bot keeps only the selected number, available symbols and ⏮️. Each region fits on one screen with up to five choices. Cities in a region with matching offsets and seasonal rules share a row. The first city supplies the saved time zone. Enter a specific zone directly if needed. Choose 3️⃣ → 🔴 for London or 9️⃣ on the region list for UTC. ⏮️ returns to the region list. Local times and UTC offsets reflect daylight saving time. Only the requester can use the menu, for five minutes. If your city is missing or reactions are unavailable, enter the zone directly as shown below.

PostgreSQL installations support UTC and IANA zone names. Flusta stores preferences by server and user ID independently of language and privacy settings.

| Command | Effect |
| --- | --- |
| `fs!stats tz` | Check both time zones and pick a city for personal reports on PostgreSQL |
| `fs!stats tz America/New_York` | Change the time zone for member reports you request |
| `fs!stats tz reset` | Follow the server time zone |
| `fs!stats tz server` | Check the server time zone. Authorized members can pick a city on PostgreSQL |
| `fs!stats tz server Europe/London` | Set the zone for server reports, leaderboards and heatmaps (requires permission) |
| `fs!stats tz server reset` | Restore the operator’s default (requires permission) |

Member reports use the viewer’s date boundaries for all metrics, including rank. A server leaderboard can therefore cover a different period. When clocks fall back, the heatmap combines both occurrences of the repeated hour.

SQLite and imported history use Japan Standard Time (JST). The original event times are unavailable. Flusta keeps imported dates and hours in JST and adds a note to reports that combine them with another zone. Totals and streaks across the transition may differ from a report recorded entirely in local time.

## Commands

Start with `fs!stats` or select Flusta from the mention list and type `!stats` after the mention. For example, `@Flusta !stats me 30` and `fs!stats me 30` give the same report. Flusta ignores `!stats` on its own and suppresses mention notifications in replies.

| Command | What you get |
| --- | --- |
| `fs!stats` | Active members, messages, voice time, joins, departures and the top five members for messages and voice time |
| `fs!stats 1` | Today’s server report |
| `fs!stats me` | Your ranks, activity by period, top text and voice channels, voice sessions and screen sharing time |
| `fs!stats me 30` | Your activity over 30 days |
| `fs!stats @member` | A member’s report, if public |
| `fs!stats daily 14` | Daily server activity over 14 days |
| `fs!stats me daily` | A larger daily chart of your activity |
| `fs!stats @member daily 30` | A member’s daily chart over 30 days |
| `fs!stats top` | Top 10 members by message count |
| `fs!stats voice 30` | Top 10 members by voice time over 30 days |
| `fs!stats channels` | Top 10 channels by message count |
| `fs!stats heatmap 30` | Messages and combined voice time by weekday and hour over 30 days |
| `fs!stats help` | Command list |
| `fs!stats about` or `fs!stats info` | Bot information and uptime |
| `fs!stats about usage` | Usage guide |
| `fs!stats about privacy` | Privacy policy. The older `fs!stats about data` alias also works. |

Append a number from 1 to 90 to a report command. Reports default to 14 calendar days including today in the selected time zone. The personal comparison table always shows today, the last 7 days and the last 14 days. Regular report commands have a two-second cooldown per channel.

The person who requested the About embed can switch pages for five minutes. Select 📖 for help or 🔒 for the privacy policy. Select the same reaction again to return to the overview. Flusta needs **Embed Links** for this reply and **Add Reactions** for navigation.

## Reading a report

The overview is a 1920 × 1080 PNG. These labels appear on the Japanese cards.

| Label | Meaning |
| --- | --- |
| メンバー数 | Current member count reported by Fluxer |
| アクティブメンバー | Unique members who sent a message or spent time in voice |
| メッセージ数 / 送信メッセージ数 | Messages sent |
| 利用チャンネル数 | Distinct channels used |
| 延べ通話時間 | Combined voice time. Three members connected for one hour each contribute three hours. |
| 通話時間 | One member’s time connected to voice channels |
| 通話参加回数 / 画面共有時間 | Voice sessions joined / time spent sharing a screen |
| 連続アクティブ | Consecutive active days ending today |
| 前期比 | Change from the preceding period of equal length |
| 首位差 / 同率首位 | Gap between first and second place / tie for first place |
| その他 / 記録なし | Other / no recorded activity |

**Channel shares.** The donut chart shows the five busiest named channels and groups the rest under その他. If a name is unavailable, the channel still contributes to totals but cannot appear in rankings or as a top channel. A valid numeric channel name can appear. Flusta does not classify message content.

**Comparisons.** Flusta needs records dating back to at least the first day of the previous period. It omits percentages when the previous value was zero. It does not adjust for downtime. Tied members share a rank. ▲ means up, ▼ means down, 新 means no previous record and a dash means unchanged.

**Streaks and heatmaps.** A message or time in voice counts toward a streak. The streak is zero until you are active today and can show 365 days or more, regardless of the report period. Heatmaps use observed server totals for each weekday and hour. Flusta does not reconstruct them from daily totals or display individual heatmaps.

**Profiles.** Flusta derives account and server creation dates from Fluxer IDs. A missing join date appears as a dash. A missing username falls back to the user ID, and a missing avatar falls back to an initial.

## Privacy settings

Your activity counts toward reports and your personal statistics are public by default. Change your own settings in a channel where Flusta can reply. Each server has separate settings that persist across restarts.

| Command | Effect |
| --- | --- |
| `fs!stats privacy` | Check your current settings |
| `fs!stats optout` | Stop counting new activity and hide personal reports and rankings |
| `fs!stats hidden` | Enable counting while keeping personal reports and rankings hidden |
| `fs!stats optin` | Enable counting and make all retained personal statistics visible again |

When hidden, nobody can request your personal reports, including you. Opting out stops any active voice timer immediately. While opted out, your messages, voice time, screen sharing, joins and departures do not contribute to server totals or heatmaps. The current server member count still comes from Fluxer.

Earlier activity stays in server totals until it expires. Previously posted images remain in chat. Resuming collection does not fill in gaps. If you resume during a call, counting starts at the next voice state update. Older installations migrate existing opt-outs to stopped collection on upgrade.

## Collection and visibility

> [!IMPORTANT]
> By default, members can request statistics for all channels Flusta can see. Flusta does not check each viewer’s channel permissions. Restrict access before collection starts. Later exclusions do not remove earlier activity.

- Flusta counts incoming events. It cannot recover activity from before installation or during disconnections. Days without records appear as zero.
- Regular messages and replies count. Direct messages, bot messages, webhooks and statistics commands are excluded. Deleting a message does not reduce its count.
- Voice time includes muted and solo sessions. Flusta saves progress every 30 seconds, on departure, when a report runs and during a normal shutdown. After reconnecting it resumes from the current voice state. Switching channels and reconnecting do not count as new sessions.
- Flusta tracks screen sharing duration. It does not capture audio or video. Joins and departures count events, including repeated visits. Bots can appear in membership counts and in voice totals when Flusta cannot identify them as bots.
- The database stores time intervals, server, user and channel IDs, counts and durations. It does not store message bodies or display names. While running, Flusta removes records older than the last 365 calendar days including today. New PostgreSQL data uses UTC and 15-minute totals per user and channel. Legacy records use JST. Deleted history cannot be restored. Privacy settings and associated IDs persist separately. Operators should restrict database access and explain collection and retention to members.
