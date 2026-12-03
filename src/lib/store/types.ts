/** 保存されたスクショ1件（サーバー内部の形。日時はすべてミリ秒） */
export type ScreenshotRow = {
  id: string;
  mime: string;
  size: number;
  memo: string;
  createdAt: number;
  remindAt: number | null;
  remindedAt: number | null;
  deletedAt: number | null;
  /** 画像から読み取った文字 */
  text: string;
  /** 読み取った文字から作った要約（改行区切り） */
  summary: string;
  /** 要約した日時。まだなら null */
  analyzedAt: number | null;
};

export type Analysis = { text: string; summary: string };

export type NewScreenshot = {
  id: string;
  mime: string;
  size: number;
  createdAt: number;
  bytes: Uint8Array;
};

export type PushSubscriptionRecord = { endpoint: string; json: string };

/** データの保存先。本番は Supabase、手元の開発では SQLite（Supabase 未設定のとき） */
export interface Store {
  readonly kind: "supabase" | "local";
  /** 削除していないものを、保存した日時の新しい順に */
  list(): Promise<ScreenshotRow[]>;
  get(id: string): Promise<ScreenshotRow | null>;
  create(input: NewScreenshot): Promise<ScreenshotRow>;
  /** remindAt を変えたら、もう一度通知の対象にする（remindedAt を空に戻す） */
  update(
    id: string,
    patch: { memo?: string; remindAt?: number | null; analysis?: Analysis },
  ): Promise<ScreenshotRow | null>;
  /** ゴミ箱へ入れる（deletedAt に日時）／戻す（null） */
  setDeleted(id: string, deletedAt: number | null): Promise<ScreenshotRow | null>;
  readFile(id: string): Promise<Uint8Array | null>;
  /** 期限が来て未通知のリマインドを「通知済み」にして返す（同時に2回動いても二重に返さない） */
  claimDueReminders(now: number): Promise<ScreenshotRow[]>;
  /** before より前にゴミ箱へ入れたものを、画像ごと完全に消す。消した件数を返す */
  purgeTrash(before: number): Promise<number>;
  listSubscriptions(): Promise<PushSubscriptionRecord[]>;
  saveSubscription(endpoint: string, json: string): Promise<void>;
  deleteSubscription(endpoint: string): Promise<void>;
}
