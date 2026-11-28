# Battery Log

カメラなどのバッテリーの充電回数を記録する PWA。

- 型番ごとの一覧から「充電した」を1タップで記録(トーストで取り消し可)
- 充電の履歴・過去の日時での記録・記録の削除
- 寿命の目安(上限回数)に対して 80% で「そろそろ交換」、100% で「寿命超過」
- 購入日・対応機器・メモ、記録を始める前の充電回数
- 同じ型番の中で次に使う1本の目印、長く充電していないものの警告(日数はアカウント画面で設定)
- 複製・対応機器での絞り込み・まとめて充電・まとめて編集・アーカイブ
- QR コード: 読むと充電を記録(未ログインで読まれた分は持ち主が次のログインで確定・破棄)。ラベル印刷・画像保存・URL コピー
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

スキーマ(`app/lib/server/db/schema.ts`)を変えたら `pnpm db:generate` でマイグレーションを作り、`pnpm db:migrate` で開発用の DB に当てます(`pnpm dev` の起動時にも当たります)。
アイコン(`public/icon.svg`・`icon-maskable.svg`)を変えたら `node scripts/generate-icons.js`。

## デプロイ

[DEPLOY.md](DEPLOY.md) を参照。

## ライセンス

[MIT](LICENSE)
