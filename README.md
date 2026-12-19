<p align="center">
  <img src="assets/Flusta.png" alt="" width="88">
</p>

<h1 align="center">Flusta</h1>

<p align="center">日本語 · <a href="README.en.md" lang="en">English</a></p>

<p align="center">Fluxer の投稿数や通話時間を、サーバーと個人ごとに集計する日本語・英語対応の統計 Bot</p>

<p align="center">
  <strong><a href="https://fluxer.com/oauth2/authorize?client_id=1583086167631335425&amp;scope=bot&amp;permissions=52288">Flusta をサーバーに招待</a></strong> ·
  <a href="docs/usage.md">コマンド一覧</a> ·
  <a href="docs/usage.md#個人統計の公開設定">プライバシー設定</a>
</p>

`fs!stats` を送ると、過去14日間の投稿・通話の推移とランキングが1枚の画像で届きます。サーバーに招待するだけで使えます。ダウンロードや Bot トークンの発行は不要です。

英語で返信を受け取るには `fs!stats lang en`、日本語に戻すには `fs!stats lang ja` を送ります。設定はサーバーごとに本人だけに適用されます。時間帯は全員で共通です。

![サーバー統計のサンプル。日別の投稿数と延べ通話時間、チャンネル別の投稿割合、投稿・通話ランキング](docs/images/server.png)

| 個人統計 · `fs!stats me` | 曜日と時間帯 · `fs!stats heatmap` |
| --- | --- |
| ![個人の活動日数と順位](docs/images/member.png) | ![投稿と通話のヒートマップ](docs/images/heatmap.png) |

画像は架空のサーバーとユーザーを使ったデモです。

## Flusta を招待する

招待にはサーバーの「コミュニティを管理」権限が必要です。[Fluxer の Bot 招待ガイド](https://fluxer.com/help/bots)

> [!IMPORTANT]
> 初期設定では個人統計が公開されます。Flusta は統計を見る人ごとに閲覧権限を確認しません。非公開チャンネルの名前や活動がほかのチャンネルに表示されることがあるため、集計対象外のチャンネルは Flusta から見えないようにしてください。

1. **[Flusta を招待する](https://fluxer.com/oauth2/authorize?client_id=1583086167631335425&scope=bot&permissions=52288)** を開き、追加先のサーバーを選びます。
2. チャンネルの閲覧、メッセージの送信、ファイルの添付、リンクの埋め込み、リアクションの追加を確認して承認します。管理者権限は不要です。
3. Flusta が返信できるチャンネルで `fs!stats help` を送ってみてください。

集計は参加後に受け取ったイベントから始まります。導入前の投稿や通話は集計されないため、最初は数値がゼロでも正常です。メンバーには[集計内容と公開設定](#データと公開設定)をお知らせください。

## よく使うコマンド

| 入力 | 表示内容 |
| --- | --- |
| `fs!stats` | サーバー全体の統計 |
| `fs!stats me 30` | 自分の直近30日間の活動 |
| `fs!stats top` / `fs!stats voice` | 投稿数・通話時間のランキング |
| `fs!stats channels` | チャンネル別の投稿数 |
| `fs!stats heatmap` | 活動が多い曜日と時間帯 |
| `fs!stats about` | Bot の情報、使い方、プライバシーポリシー |

集計期間はサーバーの今日を含む1〜90日です。`fs!stats tz` で時間帯を確認できます。PostgreSQL 版では所有者・管理者・サーバー管理権限を持つ人が `fs!stats tz set` で変更できます。`@Flusta !stats` のように Bot をメンションしても呼び出せます。[全コマンドと集計方法](docs/usage.md)

## データと公開設定

サーバー・ユーザー・チャンネルの ID と活動の集計値（PostgreSQL 版は15分単位）を直近365日分保存します。投稿本文、通話音声、画面共有の映像は保存しません。個人の設定と対象 ID はサーバーごとに保持します。

| コマンド | 今後の集計 | 個人統計・ランキング |
| --- | --- | --- |
| `fs!stats optout` | 停止 | 非公開 |
| `fs!stats hidden` | 有効 | 非公開 |
| `fs!stats optin` | 有効 | 公開 |

`fs!stats privacy` で現在の設定を確認できます。停止前の記録は期限まで全体集計に残ります。すでに送った画像は削除されません。

## 開発者向け

[ソースからの起動・テスト・運用手順](docs/setup.md) · [Fluxer API ドキュメント](https://docs.fluxer.com/)

英数字には [Inter](assets/fonts/inter-OFL.txt)、日本語には [Noto Sans JP](assets/fonts/notosansjp-OFL.txt) を使用しています。Google Fonts の可変フォントから生成した標準・太字の静的 TTF と、各フォントの SIL Open Font License 1.1 を同梱しています。
