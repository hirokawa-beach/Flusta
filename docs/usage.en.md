# Using Flusta

[Overview](../README.en.md) · [Setup and operations](setup.en.md) · [日本語](usage.md)

Send **`fs!lang en`** for English replies. Use `fs!lang` to check your current language or `fs!lang ja` to return to Japanese. For `@member`, select a real member from Fluxer’s mention list.

Flusta saves your English preference with your user and server IDs until you switch back. The setting only affects replies to your commands in that server, including reports about other members. Names and the reporting time zone stay the same. Existing messages keep their original language.

## Private replies

Flusta sends the results of `fs!privacy`, `fs!hidden`, `fs!optout` and `fs!optin` to your DMs. **Your original command stays visible in the channel.** If delivery fails, your settings stay private and any changes already made remain in effect. Server time zone settings and report images still appear in the channel.

## Time zones

The server owner and members with Administrator (`ADMINISTRATOR`) or Manage Server (`MANAGE_GUILD`) can change or reset the server time zone. Member reports, rankings and heatmaps use the same server time zone for everyone. Language and privacy settings remain personal.

| Command | Effect |
| --- | --- |
| `fs!tz` | Check the server time zone (everyone) |
| `fs!tz set` | Choose a region and city (requires permission) |
| `fs!tz set Europe/London` | Set an IANA time zone or UTC directly (requires permission) |
| `fs!tz reset` | Restore the operator’s default (requires permission) |

The menu appears in the channel. Only the person who opened it can use it, and it expires after five minutes. Select a region number, then a city symbol to save your choice.

When clocks fall back, the heatmap combines both occurrences of the repeated hour.

Flusta uses Japan Standard Time (JST) for records collected in v1.0.2 and earlier. If the server uses a different time zone, a note appears at the bottom of the report image.

## Commands

Type `fs!` followed by a command name. Try `fs!help` for the list or `fs!stats me 30` for your last 30 days. You can also mention the bot with `@Flusta !help`. Older commands such as `fs!stats help` still work. Bare commands like `!help` and `!stats` do not trigger replies. Replies suppress mention notifications.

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
| `fs!help` | Command list |
| `fs!about` or `fs!info` | Bot information and uptime |
| `fs!about usage` | Usage guide |
| `fs!about privacy` | Privacy policy. The older `fs!about data` alias also works. |

Use `fs!stats 365` for the server or `fs!stats me 365` for your activity over the last 365 days. Charts show daily totals for up to 90 days, seven-day groups starting on the first day for 91–180 days, and calendar months for 181–365 days. Partial weeks and months include only the selected dates. The enlarged `daily` charts use the same intervals.

Append a number from 1 to 365 to a report command. Reports default to 14 calendar days including today in the server time zone. The personal comparison table always shows today, the last 7 days and the last 14 days. Regular report commands have a two-second cooldown per channel.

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
| その他 / 記録なし | Other / no recorded activity |

**Channel shares.** The donut chart shows the five busiest named channels and groups the rest under その他. If a name is unavailable, the channel still contributes to totals but cannot appear in rankings or as a top channel. A valid numeric channel name can appear. Flusta does not classify message content.

**Comparisons.** Flusta compares activity and rankings with the preceding period of the same length. Comparisons appear only for periods of up to 182 days when server records go back at least to the start of the preceding period. Flusta omits percentages when the previous value was zero and does not adjust for downtime.

**Streaks and heatmaps.** A message or time in voice counts toward a streak. The streak is zero until you are active today and can show 365 days or more, regardless of the report period. Heatmaps group observed server activity by weekday and hour in the server’s time zone. Flusta does not reconstruct them from daily totals.

**Profiles.** Flusta derives account and server creation dates from Fluxer IDs. A missing join date appears as a dash. A missing username falls back to the user ID, and a missing avatar falls back to an initial.

## Privacy settings

Your activity counts toward reports and your personal statistics are public by default. Change your own settings in a channel where Flusta can reply. Each server has separate settings that persist across restarts.

| Command | Effect |
| --- | --- |
| `fs!privacy` | Check your current settings |
| `fs!optout` | Stop counting new activity and hide personal reports and rankings |
| `fs!hidden` | Enable counting while keeping personal reports and rankings hidden |
| `fs!optin` | Enable counting and make all retained personal statistics visible again |

When hidden, nobody can request your personal reports, including you. Opting out stops any active voice timer immediately. While opted out, your messages, voice time, screen sharing, joins and departures do not contribute to server totals or heatmaps. The current server member count still comes from Fluxer.

Earlier activity stays in server totals until it expires. Hiding your stats leaves previously posted report images in the channel. Resuming collection does not fill in gaps. If you resume during a call, counting starts at the next voice state update.

## Collection and visibility

> [!IMPORTANT]
> By default, members can request statistics for all channels Flusta can see. Flusta does not check each viewer’s channel permissions. Restrict access before collection starts. Later exclusions do not remove earlier activity.

- Flusta counts incoming events. It cannot recover activity from before installation or during disconnections. Days without records appear as zero.
- Regular messages and replies count. Direct messages, bot messages, webhooks and statistics commands are excluded. Deleting a message does not reduce its count.
- Voice time includes muted and solo sessions. Flusta saves progress every 30 seconds, on departure, when a report runs and during a normal shutdown. After reconnecting it resumes from the current voice state. Switching channels and reconnecting do not count as new sessions.
- Flusta tracks screen sharing duration. It does not capture audio or video. Joins and departures count events, including repeated visits. Bots can appear in membership counts and in voice totals when Flusta cannot identify them as bots.
- Flusta keeps up to 366 days of server, user and channel IDs with activity counts and durations in 15-minute intervals. The extra UTC day preserves the start of the first day in the server’s time zone. Reports cover at most 365 local calendar days. Flusta does not store message text or display names. Privacy settings and associated IDs persist separately.
