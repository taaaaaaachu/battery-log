import { randomUUID } from "node:crypto";
import { sqliteTable, text, integer, index, blob } from "drizzle-orm/sqlite-core";

/** ユーザー。パスワードとパスキーのどちらか一方は必ず持つ(credentials.ts で保証)。 */
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  username: text("username").notNull().unique(),
  /** null = パスワードなし(パスキーのみ)。 */
  passwordHash: text("password_hash"),
  /** 最初に登録した1人だけ true。招待コードを発行できる。 */
  isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
});

/** セッション。id はトークンの SHA-256 ハッシュ(平文は DB に残さない)。 */
export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
  /** 最後に本人確認(ログイン)した日時。パスキーの追加・削除に直近の確認を求める。 */
  verifiedAt: integer("verified_at"),
});

/** パスキー。id はクレデンシャルID(base64url)。 */
export const passkeys = sqliteTable(
  "passkeys",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    publicKey: blob("public_key", { mode: "buffer" }).notNull(),
    counter: integer("counter").notNull(),
    /** AuthenticatorTransport の JSON 配列。 */
    transports: text("transports"),
    name: text("name").notNull(),
    createdAt: integer("created_at").notNull(),
    lastUsedAt: integer("last_used_at"),
  },
  (t) => [index("passkeys_user_idx").on(t.userId)],
);

/** パスワード検証の試行制限。値そのものは保存せず、ハッシュを id に使う。 */
export const authAttempts = sqliteTable(
  "auth_attempts",
  {
    id: text("id").primaryKey(),
    scope: text("scope").notNull().$type<"user" | "ip">(),
    failedCount: integer("failed_count").notNull(),
    windowStartedAt: integer("window_started_at").notNull(),
    blockedUntil: integer("blocked_until"),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [index("auth_attempts_scope_updated_idx").on(t.scope, t.updatedAt)],
);

/** 招待コード。1回限り。 */
export const invites = sqliteTable("invites", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: integer("created_at").notNull(),
  /** 有効期限(epoch ミリ秒)。 */
  expiresAt: integer("expires_at").notNull(),
  usedBy: text("used_by").references(() => users.id, { onDelete: "set null" }),
  usedAt: integer("used_at"),
});

/** バッテリー。ユーザーが所有する。 */
export const batteries = sqliteTable(
  "batteries",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** 型番。一覧ではこれでまとめる。 */
    model: text("model").notNull().default(""),
    /** 対応機器。 */
    device: text("device").notNull().default(""),
    /** 購入日(YYYY-MM-DD)。 */
    purchasedOn: text("purchased_on"),
    note: text("note").notNull().default(""),
    /** 寿命の目安となる充電回数。null = 設定なし。 */
    maxCycles: integer("max_cycles"),
    /** アプリで記録を始める前の充電回数。 */
    initialCount: integer("initial_count").notNull().default(0),
    /** 何日充電していないと「長く充電していない」と知らせるか。0 なら知らせない。 */
    staleDays: integer("stale_days").notNull().default(60),
    /** QR コードで記録できるか。いたずら防止に止められる(止めても URL は変わらない)。 */
    qrEnabled: integer("qr_enabled", { mode: "boolean" }).notNull().default(true),
    /**
     * QR コードの URL(/q/<qrToken>)に入れる推測できない値。作り直すと古い QR は使えなくなる。
     * 導入前からあるバッテリーは、印刷済みのラベルが使えるよう id と同じ値で移した。
     */
    qrToken: text("qr_token").notNull().unique().$defaultFn(() => randomUUID()),
    /** アーカイブした日時(寿命が来た・手放したなど)。一覧から外すが履歴は残す。null = 使用中。 */
    archivedAt: integer("archived_at"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("batteries_user_idx").on(t.userId)],
);

/** 充電の記録。1行 = 1回。 */
export const charges = sqliteTable(
  "charges",
  {
    id: text("id").primaryKey(),
    batteryId: text("battery_id")
      .notNull()
      .references(() => batteries.id, { onDelete: "cascade" }),
    chargedAt: integer("charged_at").notNull(),
  },
  (t) => [index("charges_battery_idx").on(t.batteryId, t.chargedAt)],
);

export type UserRow = typeof users.$inferSelect;
export type PasskeyRow = typeof passkeys.$inferSelect;
export type InviteRow = typeof invites.$inferSelect;
export type BatteryRow = typeof batteries.$inferSelect;

/**
 * ログインしていない人(または持ち主以外)が QR を読んだときの仮の記録。
 * 持ち主が次にログインしたとき、確定(charges へ移す)するか破棄するかを選ぶ。
 */
export const pendingCharges = sqliteTable(
  "pending_charges",
  {
    id: text("id").primaryKey(),
    batteryId: text("battery_id")
      .notNull()
      .references(() => batteries.id, { onDelete: "cascade" }),
    scannedAt: integer("scanned_at").notNull(),
  },
  (t) => [index("pending_charges_battery_idx").on(t.batteryId, t.scannedAt)],
);
