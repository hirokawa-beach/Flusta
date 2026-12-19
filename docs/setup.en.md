# Flusta setup and operations

[Overview](../README.en.md) · [Commands and reporting](usage.en.md) · [日本語](setup.md)

This guide is for developers and operators running their own instance. To use the public bot, [invite Flusta to your server](../README.en.md#invite-flusta-to-your-server). Send `fs!stats lang en` for English replies. Console messages remain in Japanese.

## Get the source

Use Node.js 22.16 or later and npm on Windows, macOS or Linux. Install dependencies on the machine that will run Flusta so npm selects the native `@napi-rs/canvas` package for that platform. The repository includes the fonts.

If you already have the source, start with `npm ci` in the directory containing `package.json`. To test a development version, switch to its branch before running `npm ci`.

```sh
git clone https://github.com/hirokawa-beach/Flusta.git
cd Flusta
npm ci
```

## Develop offline

Tests and sample images require neither a bot token nor a separate database server.

| Command | Purpose |
| --- | --- |
| `npm test` | Test aggregation, image rendering and communication logic |
| `npm run demo` | Generate sample reports in `dist/demo/` |
| `npm run demo -- --en` | Generate English sample reports in `dist/demo/en/` |
| `npm run icons` | Export [icons](../src/icons.js) as SVG and PNG in `dist/icons/` |

## Set up a Fluxer application

1. Create an application in Fluxer’s developer settings and generate a **bot token**. Keep the token private. A client secret or personal account token will not work.
2. Use your application’s OAuth2 invite link with the `bot` scope to add it to a test server.
3. Grant access to the text and voice channels you want to count. Allow **Send Messages** and **Attach Files** in reply channels. The About embed needs **Embed Links** and its 📖 and 🔒 controls need **Add Reactions**. Administrator is unnecessary.

> [!IMPORTANT]
> Review channel access before starting Flusta. A report can include channels its readers cannot see. Deny the bot access to private channels. `REPORT_CHANNELS` limits where the bot replies. Use `EXCLUDE_CHANNELS` to exclude channels from both collection and replies. Leave members a place to change their privacy settings.

## Start the bot

1. On first setup, copy [`.env.example`](../.env.example) to `.env`. Keep any existing configuration.
   - PowerShell uses `Copy-Item .env.example .env`.
   - macOS and Linux use `cp .env.example .env`.
2. Set `FLUXER_TOKEN` in `.env` to your bot token. Keep tokens and database credentials out of Git.
3. Choose a storage option below and run `npm start` from the project root. Look for `接続完了` (connected), then try `fs!stats about` and `fs!stats help` in your test server. Press Ctrl+C to stop.

| Storage | First setup |
| --- | --- |
| SQLite | Leave `DATABASE_URL` empty. Flusta creates the file automatically and uses Japan Standard Time. |
| PostgreSQL | Set `DATABASE_URL` to the connection URI of a dedicated empty database. Flusta creates tables on first start. To keep existing SQLite history, migrate before starting. |

## Configuration

Set environment variables or edit `.env`. Restart the bot after changes.

| Variable | Purpose |
| --- | --- |
| `FLUXER_TOKEN` | Required bot token. Keep it out of Git, screenshots and logs. |
| `REPORT_CHANNELS` | Comma-separated IDs of channels where commands are accepted, such as `123,456`. Leave empty to allow all eligible channels. |
| `EXCLUDE_CHANNELS` | Comma-separated IDs excluded from collection and replies. List threads separately. |
| `DB_PATH` | SQLite path. Local runs default to `./data/stats.sqlite`. |
| `DATABASE_URL` | Leave empty for SQLite. Set a PostgreSQL URI to switch storage. |
| `FLUSTA_TIMEZONE` | PostgreSQL default time zone. Defaults to `Asia/Tokyo`. |
| `FLUSTA_SERVER` | Public server label, such as `Flusta-01`. Defaults to `Linux ARM64` on Linux ARM64 hosts. |
| `FLUSTA_REGION` | Optional public region label, such as `Japan`. Leave empty to hide it. |
| `FLUXER_ORIGIN` | Defaults to `https://fluxer.com`. Use only a trusted instance because it determines where the bot sends its token. |

In `fs!stats about`, 最終更新日時 is the modification time of `src/bot.js`, as reported by the file system. 稼働時間 is the time since the bot started. Ping measures the most recent Gateway heartbeat round trip. Heap shows the memory currently used by the Node.js heap.

## Migrate SQLite history to PostgreSQL

Skip this section for a fresh installation. Before switching, let members know the bot will store 15-minute totals per user and channel.

1. Stop the bot. Keep `DB_PATH` pointing to the existing SQLite file. Its directory must be writable and have space for a backup.
2. Set `DATABASE_URL` to the connection URI of an empty destination database. Run `npm run migrate` from the project root.
3. Check the backup path after `SQLite backup` and the row counts after `Imported JST rows`. After a successful import, run `npm start` and verify totals, privacy settings and `fs!stats tz`.

The migration opens SQLite read-only, creates a timestamped backup beside it and imports that backup in one transaction. It rejects a second import or a destination containing Flusta data. If it fails, keep the bot stopped while investigating.

**Rollback.** Stop the bot, clear `DATABASE_URL` and restart with the original SQLite path. PostgreSQL activity and settings do not sync back to SQLite. Reconcile any new privacy or opt-out settings before reopening access. Manage the old database and backup separately. Automatic retention only applies to the active database.

When upgrading from a development build with personal time zones, startup removes obsolete member time zones from PostgreSQL. Server time zones, language preferences, visibility and collection settings are preserved.

## Continuous operation and updates

Run one process per bot. Collection pauses when the host sleeps or the process stops. For continuous operation, configure your service manager to run `npm start` with the project root as the working directory. Keep configuration and storage on persistent paths.

To update, stop the bot and back up configuration and data before updating the source. Run `npm ci` again, restart the bot and check the connection and replies.

Flusta uses up to five PostgreSQL connections and one PNG worker. It processes up to three servers concurrently with up to five waiting replies per server and 30 jobs overall. Excess replies are skipped. PostgreSQL report images are cached for up to 60 seconds (32 MiB), and avatars for up to five minutes (8 MiB). Privacy changes invalidate that server’s cache. Reports can lag by about a minute.

PostgreSQL writes are batched roughly every second for messages and every 30 seconds for voice sessions. Flusta flushes on normal shutdown. Power loss or a failed write can lose pending events. Flusta leaves database tuning to the operator.

## Before making a bot public

- Check [Fluxer’s application settings](https://docs.fluxer.com/http-api/oauth2/) for `bot_public` to let people other than the owner invite the bot. A private development bot can leave this disabled.
- `REPORT_CHANNELS` applies across all servers. Listing channels from just one server prevents replies in every other server.
- Test an invitation from another server without granting Administrator. Check image replies, embed reactions, private channel visibility and access to privacy commands.
- Both README files link to the public Flusta application. Replace those invitations if you distribute another bot.

## Troubleshooting

Run `npm run check` to discover endpoints and wait for a Gateway Hello without authenticating. This does not verify permissions or credentials.

Node.js 22 may print an experimental SQLite warning and continue running. For `Gateway close 4004`, check the bot token. For `返信 HTTP 403`, check the bot’s permissions in the reply channel.

[Authentication](https://docs.fluxer.com/authentication/) · [Gateway](https://docs.fluxer.com/gateway/overview/) · [Events](https://docs.fluxer.com/gateway/events/)
