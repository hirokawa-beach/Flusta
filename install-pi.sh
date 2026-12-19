#!/bin/bash
set -euo pipefail
cd -- "$(dirname -- "$0")"
if [[ $(uname -s) != Linux || $(uname -m) != aarch64 || $(getconf LONG_BIT) != 64 ]]; then
  echo 'Raspberry Pi OS 64bit 用です。' >&2
  exit 1
fi
if (( EUID != 0 )); then
  echo 'sudo bash install-pi.sh で実行してください。' >&2
  exit 1
fi
for tool in curl tar xz sha256sum systemctl; do
  command -v "$tool" >/dev/null || { echo "$tool が必要です。"; exit 1; }
done

app=/opt/fluxer-stat
config=/etc/fluxer-stat.env
version=v24.24.0
archive=node-$version-linux-arm64.tar.xz
sha=1d72b6c0f94bed300f455af7a57c373b1b899cf6768c51176b336a200db5de31
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
echo 'Bot専用のNode.jsを取得しています。'
curl --fail --silent --show-error --retry 3 "https://nodejs.org/dist/$version/$archive" -o "$tmp/$archive"
(
  cd "$tmp"
  printf '%s  %s\n' "$sha" "$archive" | sha256sum -c -
  tar -xJf "$archive" --strip-components=1 "node-$version-linux-arm64/bin/node" "node-$version-linux-arm64/lib/node_modules/npm"
  ./bin/node -e "require('node:sqlite'); if (typeof WebSocket !== 'function') process.exit(1)"
)
mkdir "$tmp/build"
cp package.json package-lock.json "$tmp/build/"
(
  cd "$tmp/build"
  "$tmp/bin/node" "$tmp/lib/node_modules/npm/bin/npm-cli.js" ci --ignore-scripts --omit=dev --no-audit --no-fund
  "$tmp/bin/node" -e "require('@napi-rs/canvas').createCanvas(2,2).toBuffer('image/png')"
)
if [[ ! -e $config ]]; then
  read -rsp 'Fluxer Botトークンを入力（非表示）: ' token
  echo
  token=${token#Bot }
  if [[ ! $token =~ ^[0-9]+\.[a-zA-Z0-9._=-]+$ ]]; then
    echo 'Botトークンの形式を確認してください。' >&2
    exit 1
  fi
  {
    printf 'FLUXER_TOKEN=%s\n' "$token"
    printf 'FLUXER_ORIGIN=https://fluxer.com\nREPORT_CHANNELS=\nEXCLUDE_CHANNELS=\nDB_PATH=./stats.sqlite\n'
  } > "$tmp/config"
  unset token
  install -m 600 "$tmp/config" "$config"
fi
install -d -m 755 "$app"
install -m 755 "$tmp/bin/node" "$app/node"
cp -R "$tmp/build/node_modules" "$app/"
chmod -R a+rX "$app/node_modules"
install -d -m 755 "$app/src" "$app/assets" "$app/assets/fonts"
install -m 644 assets/fonts/*.ttf assets/fonts/*-OFL.txt "$app/assets/fonts/"
install -m 644 assets/Flusta.svg "$app/assets/"
install -m 644 package.json "$app/"
install -m 644 src/{bot,commands,cards,icons,fonts,gateway,stats,i18n,jobs,migrate,postgres,render-worker,report,zones}.js src/schema.sql "$app/src/"
install -m 644 deploy/fluxer-stat.service /etc/systemd/system/fluxer-stat.service
install -m 644 deploy/fluxer-stat-migrate.service /etc/systemd/system/fluxer-stat-migrate.service
systemctl daemon-reload
systemctl enable fluxer-stat.service
systemctl reset-failed fluxer-stat.service || true
systemctl restart fluxer-stat.service
echo '起動を要求しました。接続結果は sudo journalctl -u fluxer-stat -n 20 --no-pager で確認してください。'
