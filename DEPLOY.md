# Battery Log デプロイ手順(Synology NAS・SSH 不要)

Stockify と同じ構成です。イメージは GitHub Actions が GHCR(`ghcr.io/taaaaaaachu/battery-log`)に push し、NAS では pull するだけです。外部公開は NAS 共用の cloudflared(`cloudflare-proxy` ネットワーク)を使います。

```
インターネット ──HTTPS──► 共用 cloudflared ──http──► app (battery-log-app:3000)
                                                       └── data/app.sqlite
```

## 1. Cloudflare Tunnel に公開ホスト名を足す

Cloudflare Zero Trust → Networks → Tunnels → 共用トンネル → Public Hostname を追加します。

- Subdomain: `battery`(例)、Domain: 自分のドメイン
- Service: **HTTP** → `battery-log-app:3000`

## 2. NAS にファイルを置く

File Station で `/docker/battery-log` を作り、次の2つを置きます。

- `docker-compose.yml`(このリポジトリのもの)
- `.env`(中身は下の1行。公開 URL を書く)

```dotenv
ORIGIN=https://battery.example.com
```

`ORIGIN` は 1 で決めた公開 URL と完全に一致させてください。ずれるとパスキーが使えず、フォームの送信が 403 になります。

> GHCR のイメージが非公開の場合は、Container Manager → レジストリ で `ghcr.io` に GitHub のユーザー名と `read:packages` 権限のトークンでログインしておきます(Stockify で設定済みなら不要)。

## 3. Container Manager で起動

プロジェクト → 作成 → 名前 `battery-log`、パス `/docker/battery-log`、「既存の docker-compose.yml を使用」→ 起動。

起動時に DB のマイグレーションが自動で当たります。ログは各コンテナの「詳細 → ログ」で見られます。

## 4. 初回セットアップ

1. 起動したらすぐに `https://battery.example.com/` を開いて登録します。最初に登録した人が管理者になり、それまでは URL を知っている誰でも最初の1人になれてしまうためです。2人目からは招待コードが必要です。
2. ほかの人を招くときは、管理者が「アカウント」画面で招待コードを発行して渡します。
3. スマホでは「ホーム画面に追加」で PWA として使えます。パスキーは「アカウント」→「この端末のパスキーを追加」(ログインから5分以内)。

## 5. 更新

main に push すると CI がイメージを作り直し、Watchtower が自動で入れ替えます。

## 6. バックアップ / リストア

`/docker/battery-log/data/` の `app.sqlite`(あれば `-wal`・`-shm` も)を File Station でコピーします。リストアはプロジェクトを停止してから差し替えて起動します。

## ローカルで確かめる(Docker Desktop がある場合)

```powershell
docker compose -f docker-compose.local.yml up --build
```

→ http://localhost:3000(データは `data-local/`)
