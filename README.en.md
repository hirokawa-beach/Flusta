<p align="center">
  <img src="assets/Flusta.png" alt="" width="88">
</p>

<h1 align="center">Flusta</h1>

<p align="center"><a href="README.md" lang="ja">日本語</a> · English</p>

<p align="center">Message and voice activity reports for Fluxer servers and their members</p>

<p align="center">
  <strong><a href="https://fluxer.com/oauth2/authorize?client_id=1583086167631335425&amp;scope=bot&amp;permissions=52288">Invite Flusta</a></strong> ·
  <a href="docs/usage.en.md">Commands</a> ·
  <a href="docs/usage.en.md#privacy-settings">Privacy settings</a>
</p>

Send `fs!stats` to see the last 14 days of messages, voice activity and rankings in one image. You can invite Flusta without downloading anything or creating a bot token.

**Send `fs!stats lang en` to switch to English.** Flusta remembers your choice separately for each server. Use `fs!stats lang ja` to return to Japanese, the default. Everyone uses the same server time zone.

![Server report showing daily messages, voice hours, channel shares and member rankings](docs/images/en/server.png)

| Member report · `fs!stats me` | Activity by weekday and hour · `fs!stats heatmap` |
| --- | --- |
| ![A member’s active days, rankings and trends](docs/images/en/member.png) | ![Message and voice activity heatmaps](docs/images/en/heatmap.png) |

The examples use fictional members and sample data.

## Invite Flusta to your server

You need the **Manage Community** permission. See [Fluxer’s guide to adding bots](https://fluxer.com/help/bots).

> [!IMPORTANT]
> Member reports are public within the server by default. Flusta does not check each viewer’s channel permissions. Reports can reveal the names and activity of private channels. Deny Flusta access to channels you want to keep out of reports.

1. Open [Invite Flusta](https://fluxer.com/oauth2/authorize?client_id=1583086167631335425&scope=bot&permissions=52288) and choose your server.
2. Review the permissions to view channels, send messages, attach files, embed links and add reactions. Flusta does not need Administrator.
3. Send `fs!stats lang en` in a channel where Flusta can reply, then try `fs!stats about`.

Flusta starts counting events after it joins. An empty first report is normal. Let members know [what Flusta records and how to opt out](#data-and-privacy).

## Common commands

| Command | Report |
| --- | --- |
| `fs!stats` | Server overview |
| `fs!stats me 30` | Your activity over the last 30 days |
| `fs!stats top` / `fs!stats voice` | Members ranked by messages or time in voice channels |
| `fs!stats channels` | Messages by channel |
| `fs!stats heatmap` | Busiest days and hours |
| `fs!stats about` | Bot information, help and privacy policy |

Choose 1–90 calendar days including today in the server time zone. Check it with `fs!stats tz`. The owner or members with Administrator or Manage Server can change it with `fs!stats tz set`. You can also mention the bot with `@Flusta !stats`. See [all commands and counting rules](docs/usage.en.md).

## Data and privacy

Flusta stores server, user and channel IDs with activity totals (15-minute intervals) for the most recent 365 days. It does not store message text, call audio or screen recordings. Privacy settings and the IDs needed to apply them persist separately for each server.

| Command | Count future activity | Show personal reports and rankings |
| --- | --- | --- |
| `fs!stats optout` | No | No |
| `fs!stats hidden` | Yes | No |
| `fs!stats optin` | Yes | Yes |

Check your settings with `fs!stats privacy`. Earlier activity stays in server totals until it expires. Hiding your stats leaves previously posted report images in the channel.

## For developers

[Setup, testing and operations](docs/setup.en.md) · [Fluxer API documentation](https://docs.fluxer.com/)

Flusta uses [Inter](assets/fonts/inter-OFL.txt) for Latin text and numbers and [Noto Sans JP](assets/fonts/notosansjp-OFL.txt) for Japanese. The repository includes regular and bold TTF files generated from Google Fonts variable fonts, along with the SIL Open Font License 1.1 for each family.
