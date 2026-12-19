# Flusta setup and operations

[Overview](../README.en.md) · [Commands and reporting](usage.en.md) · [日本語](setup.md)

This guide is for developers and operators running their own instance. To use the public bot, [invite Flusta to your server](../README.en.md#invite-flusta-to-your-server). Send `fs!stats lang en` for English replies. Console messages remain in Japanese.

## Set up a Fluxer application

1. Create an application in Fluxer’s developer settings and generate a **bot token**. Keep the token private. A client secret or personal account token will not work.
2. Use your application’s OAuth2 invite link with the `bot` scope to add it to a test server.
3. Grant access to the text and voice channels you want to count. Allow **Send Messages** and **Attach Files** in reply channels. The About embed needs **Embed Links** and its 📖 and 🔒 controls need **Add Reactions**. Administrator is unnecessary.

> [!IMPORTANT]
> Review channel access before starting Flusta. A report can include channels its readers cannot see. Deny the bot access to private channels. `REPORT_CHANNELS` limits where the bot replies. Use `EXCLUDE_CHANNELS` to exclude channels from both collection and replies. Leave members a place to change their privacy settings.

## Run locally

Install Node.js 22.16 or later and npm. From the project root, run `npm ci`. On first setup, copy [`.env.example`](../.env.example) to `.env` using `Copy-Item .env.example .env` in PowerShell or `cp .env.example .env` on Linux and macOS.

Set `FLUXER_TOKEN` in `.env` to your bot token, then run `npm start`. Look for `接続完了` (connected) and send `fs!stats help` in Fluxer. Press Ctrl+C to stop. Run one process per bot. Collection pauses when the computer sleeps or the process stops.

## Raspberry Pi OS (64-bit)

The installer requires ARM64 and systemd. Review the [installer](../install-pi.sh) and [service unit](../deploy/fluxer-stat.service) before running them. The installer downloads [Node.js 24.24.0 for ARM64](https://nodejs.org/dist/v24.24.0/), verifies its SHA-256 checksum, installs the rendering library from npm and copies the bundled fonts. If required tools are missing, run `sudo apt update && sudo apt install curl tar xz-utils`.

**From an existing checkout on the Pi**, run `sudo bash install-pi.sh` in the project root.

**From an archive**, run `npm run package:pi` on your computer. Copy the archive to the Pi’s home directory. Replace the username and hostname in this PowerShell example.

```powershell
scp .\dist\fluxer-stat-pi.tar.gz your-user@raspberrypi.local:~/
```

On the Pi, run the following commands. When prompted, paste your bot token and press Enter. The terminal hides your input.

```bash
mkdir -p ~/fluxer-stat
tar -xzf ~/fluxer-stat-pi.tar.gz -C ~/fluxer-stat
cd ~/fluxer-stat
sudo bash install-pi.sh
sudo journalctl -u fluxer-stat -n 20 --no-pager
```

Once you see `接続完了` (connected), try `fs!stats help` in Fluxer. The service stays running after SSH disconnects and starts automatically after a reboot. Do not run a second copy with `npm start`.

Repeat the installation steps with the new source or archive to update. Reinstalling preserves the configuration and database. The application lives in `/opt/fluxer-stat` and the default database is `/var/lib/fluxer-stat/stats.sqlite`. OS package updates do not update the service’s private Node.js runtime.

| Task | Command |
| --- | --- |
| Edit the service configuration | `sudoedit /etc/fluxer-stat.env` |
| Apply changes | `sudo systemctl restart fluxer-stat` |
| Check status | `systemctl status fluxer-stat` |
| Follow logs | `sudo journalctl -fu fluxer-stat` |
| Stop and disable automatic startup | `sudo systemctl disable --now fluxer-stat` |

## Migrate an existing Pi to PostgreSQL

When upgrading from a development build with personal time zones, startup removes obsolete member time zones from PostgreSQL. Server time zones, language preferences, visibility and collection settings are preserved.

Install the updated application first. With `DATABASE_URL` empty, Flusta still uses SQLite and JST. Check your existing reports and tell members about the new 15-minute per-user and per-channel totals before switching.

1. Create an empty, dedicated database. The following setup uses local peer authentication and the systemd user `fluxer-stat`. If a role or database already exists, inspect it before proceeding.

```bash
sudo apt update
sudo apt install postgresql
sudo systemctl enable --now postgresql
sudo -u postgres createuser --no-superuser --no-createdb --no-createrole fluxer-stat
sudo -u postgres createdb --owner=fluxer-stat flusta
sudo systemctl stop fluxer-stat
sudoedit /etc/fluxer-stat.env
```

2. Set `DATABASE_URL=local-pi` and `FLUSTA_TIMEZONE=Asia/Tokyo`. Keep the existing `DB_PATH`. Run the migration service once.

```bash
sudo systemctl start fluxer-stat-migrate
sudo journalctl -u fluxer-stat-migrate -n 20 --no-pager
```

3. Check the backup path and imported row counts in the logs. Only after a successful import, run `sudo systemctl start fluxer-stat`. Check the logs for `PostgreSQL · UTC 15 min` and `接続完了`. Verify `fs!stats tz`, totals and privacy settings.

The migration opens SQLite read-only, creates a timestamped backup beside it and imports that backup in one transaction. It rejects a second import or a destination containing Flusta data. If it fails, keep the bot stopped while investigating. If peer authentication is unavailable, configure a PostgreSQL connection URI instead.

**Rollback.** Stop the service, clear `DATABASE_URL` and restart with the original SQLite path. PostgreSQL activity and settings do not sync back to SQLite. Reconcile any new privacy or opt-out settings before reopening access. Manage the old database and backup separately. Automatic retention only applies to the active database.

**Local development.** Stop the bot, point `DATABASE_URL` in `.env` at an empty database and run `npm run migrate` with the old `DB_PATH`. A fresh installation without a SQLite file can skip this step and run `npm start`.

## Configuration

Edit `.env` for local runs or `/etc/fluxer-stat.env` for the Pi service. Restart the bot after changes.

| Variable | Purpose |
| --- | --- |
| `FLUXER_TOKEN` | Required bot token. Keep it out of Git, screenshots and logs. |
| `REPORT_CHANNELS` | Comma-separated IDs of channels where commands are accepted, such as `123,456`. Leave empty to allow all eligible channels. |
| `EXCLUDE_CHANNELS` | Comma-separated IDs excluded from collection and replies. List threads separately. |
| `DB_PATH` | SQLite path. Local runs default to `./data/stats.sqlite`. |
| `DATABASE_URL` | Leave empty for SQLite. Set a PostgreSQL URI or use `local-pi` for the setup above. |
| `FLUSTA_TIMEZONE` | PostgreSQL default time zone. Defaults to `Asia/Tokyo`. |
| `FLUSTA_SERVER` | Public server label, such as `Flusta-01`. Defaults to `Linux ARM64` on the Pi. |
| `FLUSTA_REGION` | Optional public region label, such as `Japan`. Leave empty to hide it. |
| `FLUXER_ORIGIN` | Defaults to `https://fluxer.com`. Use only a trusted instance because it determines where the bot sends its token. |

In `fs!stats about`, 最終更新日時 is the modification time of `src/bot.js`, which changes on Pi installation. 稼働時間 is the time since the bot started. Ping measures the most recent Gateway heartbeat round trip. Heap shows the memory currently used by the Node.js heap.

## Before making a bot public

- Check [Fluxer’s application settings](https://docs.fluxer.com/http-api/oauth2/) for `bot_public` to let people other than the owner invite the bot. A private development bot can leave this disabled.
- `REPORT_CHANNELS` applies across all servers. Listing channels from just one server prevents replies in every other server.
- Test an invitation from another server without granting Administrator. Check image replies, embed reactions, private channel visibility and access to privacy commands.
- Both README files link to the public Flusta application. Replace those invitations if you distribute another bot.

## Raspberry Pi 5 with 4 GB RAM

Flusta uses up to five PostgreSQL connections and one PNG worker. It processes up to three servers concurrently with up to five waiting replies per server and 30 jobs overall. Excess replies are skipped. PostgreSQL report images are cached for up to 60 seconds (32 MiB), and avatars for up to five minutes (8 MiB). Privacy changes invalidate that server’s cache. Reports can lag by about a minute.

PostgreSQL writes are batched roughly every second for messages and every 30 seconds for voice sessions. Flusta flushes on normal shutdown. Power loss or a failed write can lose pending events. The installer leaves database tuning to the operator. On a dedicated Pi, consider `shared_buffers=256MB` and `work_mem=4MB`, then measure memory and latency.

## Development and troubleshooting

After `npm ci`, the following commands work without a bot token.

| Command | Purpose |
| --- | --- |
| `npm test` | Test aggregation, image rendering and communication logic |
| `npm run demo` | Generate sample reports in `dist/demo/` |
| `npm run demo -- --en` | Generate English sample reports in `dist/demo/en/` |
| `npm run icons` | Export [icons](../src/icons.js) as SVG and PNG in `dist/icons/` |
| `npm run package:pi` | Build `dist/fluxer-stat-pi.tar.gz` using the system `tar` command |
| `npm run check` | Discover the endpoints and wait for a Gateway Hello without authenticating. This does not verify permissions or credentials. |

Node.js 22 may print an experimental SQLite warning and continue running. For `Gateway close 4004`, check the bot token. For `返信 HTTP 403`, check the bot’s permissions in the reply channel.

[Authentication](https://docs.fluxer.com/authentication/) · [Gateway](https://docs.fluxer.com/gateway/overview/) · [Events](https://docs.fluxer.com/gateway/events/)
