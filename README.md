# Battery Log

カメラなどのバッテリーの充電回数を記録する PWA。

- 型番ごとの一覧から「充電した」を1タップで記録(トーストで取り消し可)
- 充電の履歴・過去の日時での記録・記録の削除
- 寿命の目安(上限回数)に対して 80% で「そろそろ交換」、100% で「寿命超過」
- 購入日・対応機器・メモ、記録を始める前の充電回数
- ユーザーごとにデータを分離。パスワード+パスキー、2人目以降は招待コードで登録

React Router v8(フレームワークモード)+ shadcn/ui + drizzle + better-sqlite3。

## 開発

```powershell
mise install
pnpm install
pnpm dev        # http://localhost:5173(DB は data/app.sqlite、起動時にマイグレーション)
pnpm test
pnpm typecheck
```

スキーマ(`app/lib/server/db/schema.ts`)を変えたら `pnpm db:generate` でマイグレーションを作ります。
アイコン(`public/icon.svg`・`icon-maskable.svg`)を変えたら `node scripts/generate-icons.js`。

## デプロイ

[DEPLOY.md](DEPLOY.md) を参照。
