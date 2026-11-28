#!/bin/sh
set -e

# 起動バナー(自動更新の確認用)。Watchtower が新イメージへ入れ替えるとこの行がログに出る。
echo "=== battery-log container started at $(date '+%Y-%m-%d %H:%M:%S %Z') ==="

echo "マイグレーションを適用します (DATABASE_PATH=$DATABASE_PATH)"
node scripts/migrate.js

echo "サーバーを起動します (PORT=$PORT, ORIGIN=$ORIGIN)"
exec node_modules/.bin/react-router-serve build/server/index.js
