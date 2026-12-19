# 開発者向けの導入と運用

[README に戻る](../README.md) · [コマンドと集計の仕様](usage.md) · [English](setup.en.md)

このページは Flusta の開発や別インスタンスの運用をする方向けです。公開 Bot を使う場合は [Flusta を招待する](../README.md#flusta-を招待する)だけで利用できます。

## 公開 Bot の運用チェック

- [Fluxer のアプリケーション設定](https://docs.fluxer.com/http-api/oauth2/)で、所有者以外も追加できる設定（`bot_public`）を確認してください。開発用の Bot ではこの設定は不要です。
- `REPORT_CHANNELS` は全サーバー共通の許可リストです。特定のサーバー内のチャンネル ID だけを指定すると、ほかのサーバーでも返信できなくなります。全サーバーの閲覧可能なチャンネルで受け付ける場合は空欄にします。
- 管理者権限を持たない Bot で、別サーバーからの招待、画像返信、Embed のリアクション、非公開チャンネルの扱いを確認してください。参加者が公開設定を変更できる返信先を確保します。
- このリポジトリの README のリンクは公開版 Flusta 専用です。別の Bot を配布する場合はリンク先を差し替えてください。

## Fluxer 側の準備

1. Fluxer の開発者設定でアプリケーションを作り、Bot トークンを発行します。クライアントシークレットや個人アカウントのトークンは使いません。
2. アプリの招待リンク（OAuth2 の `bot` スコープ）でサーバーに追加します。
3. 集計するテキスト・ボイスチャンネルの閲覧と、返信先でのメッセージ送信・ファイル添付を許可します。紹介用の Embed には「リンクの埋め込み」、📖 と 🔒 には「リアクションの追加」も必要です。管理者権限は不要です。

**起動前に集計範囲を確認してください。** 返信を見る人ごとのチャンネル権限は確認しません。非公開チャンネルは Bot の閲覧対象から外してください。`REPORT_CHANNELS` は返信先だけを制限します。集計からも外す場合は `EXCLUDE_CHANNELS` を使います。メンバーが公開設定を変更できる返信先を残してください。

## Raspberry Pi OS 64bit

ARM64 と systemd が必要です。インストーラーは Node.js と描画ライブラリを取得します。実行前に [install-pi.sh](../install-pi.sh) と [サービス設定](../deploy/fluxer-stat.service) を確認してください。

**ソースを Pi に展開済みの場合** はプロジェクト直下で `sudo bash install-pi.sh` を実行します。

**配布用アーカイブを使う場合** は `fluxer-stat-pi.tar.gz` を Pi のホームに転送します。ソースから作るには手元の PC で `npm run package:pi` を実行します。PowerShell での転送例です。ユーザー名とホスト名は実機に合わせてください。

```powershell
scp .\dist\fluxer-stat-pi.tar.gz ユーザー名@raspberrypi.local:~/
```

ラズパイの端末で以下を実行し、Botトークンの入力を求められたら貼り付けてEnterを押します。入力は画面に表示されません。

```bash
mkdir -p ~/fluxer-stat
tar -xzf ~/fluxer-stat-pi.tar.gz -C ~/fluxer-stat
cd ~/fluxer-stat
sudo bash install-pi.sh
sudo journalctl -u fluxer-stat -n 20 --no-pager
```

「接続完了」が出たら、Fluxerで `fs!stats help` を送信します。SSHを切断しても常駐し、本体の再起動後も自動で起動します。別途 `npm start` を実行する必要はありません。

- インストーラーは [Node.js 24.24.0 ARM64](https://nodejs.org/dist/v24.24.0/) を公式サイトから取得し、SHA-256を照合します。curl、tar、xzがない場合は `sudo apt update && sudo apt install curl tar xz-utils` で追加します。
- 本体は `/opt/fluxer-stat`、DBは `/var/lib/fluxer-stat/stats.sqlite` です。専用のNode.jsはOSのパッケージ更新には含まれません。
- Pi版は `.env` の代わりに `sudoedit /etc/fluxer-stat.env` で設定を変更し、`sudo systemctl restart fluxer-stat` で反映します。再インストール時は既存の設定とDBを保持します。
- 動作確認は `systemctl status fluxer-stat`、ログの追跡は `sudo journalctl -fu fluxer-stat`、停止と自動起動の解除は `sudo systemctl disable --now fluxer-stat` です。

更新時も同じ手順です。インストーラーがnpmから描画ライブラリを取得し、同梱フォントをBotのディレクトリに配置します。返信先では「ファイルを添付」の権限も付与してください。


## PC で起動する場合

Node.js 22.13 以降と npm を使用します。プロジェクト直下で `npm ci` を実行し、初回のみ `.env.example` を `.env` にコピーします。Windows では `Copy-Item .env.example .env`、Linux と macOS では `cp .env.example .env` を使えます。

`.env` の `FLUXER_TOKEN=` に Bot トークンを設定し、`npm start` で起動します。終了は Ctrl+C です。PC のスリープ中や Bot の停止中は集計できません。同じ Bot は 1 プロセスで運用してください。

## 任意の設定

`.env` の変更は再起動で反映します。

| 項目 | 意味 |
| --- | --- |
| REPORT_CHANNELS | コマンドに返信するチャンネルID。例 `123,456`。空欄なら全対象 |
| EXCLUDE_CHANNELS | 集計と返信の両方から外すチャンネルID。カンマ区切り。スレッドは個別に指定 |
| DB_PATH | 保存先。標準は `./data/stats.sqlite` |
| FLUSTA_SERVER | 公開する稼働先の名前。例 `Flusta-01`。未設定のPi版では Linux ARM64 と表示 |
| FLUSTA_REGION | 公開する地域。例 `Japan`。空欄なら非表示 |
| FLUXER_ORIGIN | 標準は `https://fluxer.com`。トークンの送信先を決めるので信頼できるインスタンスのみ指定 |

紹介の最終更新日時は `src/bot.js` のファイル更新日時です。Pi版のインストーラーでは再インストール時に更新されます。Pingは直近のGatewayハートビートの応答時間、heapはNode.jsの使用中のヒープ容量です。稼働時間はBotの起動からの経過時間です。

## 開発と配布

Node.js 22.13 以降で `npm ci` を実行してください。以下の操作に Bot トークンは不要です。

| コマンド | 用途 |
| --- | --- |
| `npm test` | 集計・画像生成・通信処理をテスト |
| `npm run demo` → `dist/demo/` | デモ画像の生成 |
| `npm run demo -- --en` → `dist/demo/en/` | 英語版デモ画像の生成 |
| `npm run icons` → `dist/icons/` | [アイコン](../src/icons.js)を SVG と PNG に書き出す |
| `npm run package:pi` → `dist/` | 運用者用の `fluxer-stat-pi.tar.gz` を作成 |

## 動作確認

- `npm run check` は公開接続先を取得し、認証せずGatewayのHelloまで確認します。Botの権限やトークンは検証しません。
- Node.js 22でSQLiteのExperimentalWarningが表示されても起動は継続します。Gateway close 4004ならトークンを、返信 HTTP 403なら送信権限を確認してください。

[公式の認証仕様](https://docs.fluxer.com/authentication/) ・ [Gateway](https://docs.fluxer.com/gateway/overview/) ・ [イベント一覧](https://docs.fluxer.com/gateway/events/)
