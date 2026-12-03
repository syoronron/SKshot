# SKshot

スクリーンショットを保存して、整理して、決めた日時にリマインドする、自分専用の Web アプリです。
スマホではホーム画面に追加して使えます（PWA）。共有メニューから直接保存でき、リマインドはプッシュ通知で届きます。

## できること

| 機能 | 内容 |
|---|---|
| 保存 | 「追加」ボタン・貼り付け（Ctrl+V / ⌘V）・ドラッグ＆ドロップ・スマホの共有メニュー・iPhone のショートカット・コピーした画像の提案バナー。4MB を超える画像はブラウザで自動的に縮めてから送る |
| 管理 | 一覧、メモ、左スワイプで削除（5秒間は元に戻せる）、ゴミ箱は30日で自動的に空になる |
| リマインド | 日時を選ぶと、その時刻にプッシュ通知。通知をタップするとそのスクショが開く |
| 要約 | 保存した画像の文字をブラウザの中で読み取り（Tesseract.js）、種類・見出し・期限や日時・金額を2〜3行にまとめる。AI や有料の API は使わない |
| 状況 | 保存数・リマインドの件数、直近7日の保存数（棒グラフ）、リマインドの状態（円グラフ） |

## 技術構成

| 役割 | 使うもの |
|---|---|
| 画面とサーバー | Next.js 16（App Router）＋ TypeScript |
| デザイン | 自前の CSS（`src/app/globals.css`）。Tailwind CSS 4 も読み込み済み |
| データ | Supabase の Postgres（表）と Storage（画像・非公開）。Zicci と同じプロジェクトに同居（名前は skshot 付き） |
| 公開 | Vercel |
| 1分ごとのリマインド確認 | Supabase の pg_cron が `/api/cron/reminders` を呼ぶ（Vercel の無料プランは1日1回しか定期実行できないため） |
| プッシュ通知 | Web Push（VAPID） |

## フォルダ構成

```
src/app/                 画面とサーバーの入口
  page.tsx               アプリ本体（ログインが必要）
  login/  setup/         ログイン画面、設定の点検画面
  api/                   保存・更新・削除・通知の登録・定期実行・ログイン
  files/[id]/            画像を返す（ログインが必要）
  share/                 共有メニューの受け口（Service Worker が動いていないとき）
src/components/          画面の部品（一覧・詳細・スワイプ・グラフ）
src/lib/                 ロジック（テストあり）
  store/                 保存先（supabase.ts＝本番、local.ts＝手元の開発用）
  reminders.ts           リマインドの送信とゴミ箱の掃除
  session.ts config.ts   ログインと設定の点検
supabase/migrations/     表と画像の保存場所を作る SQL
supabase/schedule.sql    1分ごとの定期実行を登録する SQL
public/sw.js             Service Worker（通知と共有メニュー）
```

## 公開までの手順

アカウントは3つ使います：GitHub（このリポジトリ）、Supabase（Zicci と同じプロジェクト）、Vercel。どれも無料プランで動きます。

### 1. Supabase を用意する（Zicci のプロジェクトに同居）

Supabase の無料プランはプロジェクトを2つまでしか持てないため、SKshot は **Zicci と同じプロジェクト** に入れます。
SKshot の表と画像置き場はすべて `skshot_` / `skshot-` 付きの名前なので、Zicci の表やデータには触りません。

1. https://supabase.com で **Zicci のプロジェクト** を開く（新しいプロジェクトは作らない）
2. 左メニューの **SQL Editor** で「New query」を開き、`supabase/migrations/20261202000000_init.sql` の中身を貼り付けて **Run**
   - 次の3つができます：表 `skshot_screenshots`・`skshot_push_subscriptions`、非公開の画像置き場 `skshot-screenshots`
   - 続けて、同じように `supabase/migrations/20261203000000_summary.sql` も実行します（要約を保存する欄を足します）
   - Zicci の SQL とは別のファイルです。Zicci 側の SQL を実行し直す必要はありません
3. **Project Settings** から2つを控える（Zicci の Vercel に入れたものと同じ値です）
   - **Data API → Project URL** … `SUPABASE_URL`
   - **API Keys → Secret key**（`sb_secret_` で始まる）… `SUPABASE_SECRET_KEY`

> ⚠️ Secret key はデータを何でも読み書きできる鍵です。GitHub・チャット・スクショに載せないでください。
> 同居しているので、この鍵があれば Zicci と SKshot の両方のデータを読み書きできます。どちらも自分だけが管理するアプリなので問題ありませんが、他の人に管理を任せるアプリとは同居させないでください。

### 2. 合言葉と通知の鍵を作る

手元のターミナルで次を実行し、出てきた値を控えます。

```bash
openssl rand -hex 24
```

↑ が `CRON_SECRET`（定期実行の合言葉）。

```bash
npx web-push generate-vapid-keys
```

↑ の Public Key が `VAPID_PUBLIC_KEY`、Private Key が `VAPID_PRIVATE_KEY`。

ログインのパスワード `APP_PASSWORD`（8文字以上）は自分で決めます。

### 3. Vercel で公開する

1. https://vercel.com を開く（Zicci で使ったアカウントのまま）
2. **Add New… → Project** で `SKshot` リポジトリを選んで **Import**（Zicci とは別の Vercel プロジェクトになり、URL も別になります）
3. **Environment Variables** に次を入れる（名前と意味は `env.example` にもあります）

   | 名前 | 値 |
   |---|---|
   | `SUPABASE_URL` | 手順1の Project URL |
   | `SUPABASE_SECRET_KEY` | 手順1の Secret key |
   | `APP_PASSWORD` | 自分で決めたパスワード |
   | `CRON_SECRET` | 手順2の合言葉 |
   | `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | 手順2の鍵 |
   | `VAPID_SUBJECT` | `mailto:自分のメールアドレス` |

4. **Deploy** を押すと、`https://○○○.vercel.app` の公開URLができます

### 4. 1分ごとの定期実行を登録する

1. Supabase の **SQL Editor** に `supabase/schedule.sql` の中身を貼り付ける
2. ★1 に公開URL、★2 に `CRON_SECRET` を書き換えて **Run**
3. 1〜2分後、同じファイルの最後にある確認用の SQL を実行し、`status_code` が 200 なら成功
   - pg_cron・pg_net・Vault はプロジェクト全体の機能ですが、登録するのは `skshot-reminders` という名前の予定と `skshot_` 付きの値だけです。Zicci の動きには影響しません

### 5. 動作を確認する

1. 公開URLの `/setup` を開き、必須の項目がすべて「設定済み」、データベースが「接続できました」になっているか確認
2. 公開URLを開いてログイン
3. スマホでは **ホーム画面に追加**（iPhone は Safari の共有ボタン →「ホーム画面に追加」）。追加したアプリから開くと、共有メニューに「SKshot」が出ます
4. 「通知をオンにする」を押し、テスト用に「1時間後」などのリマインドを設定して通知が届くか確認

> iPhone でプッシュ通知を受け取るには、ホーム画面に追加したアプリから開いて通知を許可する必要があります（iOS 16.4 以降）。

## 要約のしくみ（料金はかかりません）

- 保存すると、SKshot を開いている端末のブラウザが画像の文字を読み取り（Tesseract.js）、決まったルールで要約します
  - 種類：クーポン・チケット・予約・レシピ・買い物・場所・お知らせ（キーワードで判断）
  - 見出し：最初の意味のある1行
  - 期限・日時：「1/31まで」「2027年1月10日」「12/14 17:00」など
  - 金額：「¥500」「1,200円」
- iPhone のショートカットで保存したものは、次に SKshot を開いたときに要約されます
- 文字の読み取りに使うファイル（約17MB）は `npm run build` のときに `public/ocr/` へ置かれ、SKshot 自身から配ります。初回だけ端末が読み込み、以後はブラウザに残ります
- AI ではないので、文章の意味をくんだ言い換えはできません。写真が中心の画像や文字が小さい画像では、要約が「文字が読み取れませんでした」や見出しだけになることがあります。詳細画面の「もう一度読み取る」で読み直せます

## スクショしたら「SKshotに追加しますか？」と出す

スマホやパソコンの仕組み上、Web アプリは「スクショを撮った瞬間」を知ることができません。そのため、端末ごとに次の方法で近い動きにしています。

| 端末 | 方法 |
|---|---|
| iPhone | ショートカット（下の手順）。背面タップなどで、撮影 →「SKshotに追加しますか？」→ 保存 |
| Android・PC | スクショをコピーしてから SKshot を開く（または戻る）と、画面上部に「SKshotに追加しますか？」のバナーが出る。初回だけ「有効にする」を押して、貼り付けの許可を出す |
| Android（ほか） | スクショ直後に出る「共有」から SKshot を選ぶ（ホーム画面に追加したアプリから一度開いておく） |

### iPhone のショートカットを作る

**準備（Vercel）**
1. 合言葉を作る（手順2と同じ `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`）
2. Vercel の Environment Variables に `SHORTCUT_TOKEN` として入れ、**Redeploy**
3. `/setup` で `SHORTCUT_TOKEN` が「設定済み」になっていることを確認

**ショートカット（iPhone の「ショートカット」アプリ）**
iOS のバージョンによって、アクションの名前が少し違うことがあります。

1. 右上の「＋」で新しいショートカットを作り、名前を「SKshotに追加」にする
2. アクション **「スクリーンショットを撮る」** を追加
3. アクション **「メニューから選択」** を追加
   - プロンプト：`SKshotに追加しますか？`
   - 項目：`追加する` と `やめる`
4. 「追加する」の中に、次の3つを順に入れる
   1. **「画像を変換」**：形式 `JPEG`、画質 `80%` くらい（4MB を超えないようにするため）
   2. **「URLの内容を取得」**
      - URL：`https://（公開URL）/api/shortcut/upload`
      - 「詳細を表示」で、方法 `POST`
      - ヘッダを追加：キー `Authorization`、値 `Bearer （SHORTCUT_TOKEN の値）`（Bearer のあとに半角スペース）
      - 本文を要求：`ファイル` → 手順1の「変換済みの画像」を選ぶ
   3. **「通知を表示」**：本文に「URLの内容」を入れる（「SKshot に保存しました」と出ます）
5. 「やめる」の中は空のままでよい
6. スクショを写真アプリにも残したいときは、「スクリーンショットを撮る」の直後に **「写真アルバムに保存」** を入れる

**すぐ呼び出せるようにする**
- 背面タップ：設定 → アクセシビリティ → タッチ → 背面タップ → ダブルタップ →「SKshotに追加」
- または、アクションボタン（対応機種）やコントロールセンターに登録

> ⚠️ ショートカットの中に合言葉が入っています。ショートカットを人に共有しないでください。漏れたときは `SHORTCUT_TOKEN` を作り直して Vercel で Redeploy し、ショートカットのヘッダも書き換えます。

## 手元で動かす（開発用）

```bash
npm install
cp env.example .env.local   # APP_PASSWORD と CRON_SECRET だけ入れれば動きます
npm run dev                  # http://localhost:3000
```

Supabase を設定しないと、データは `data/` フォルダ（SQLite と画像ファイル）に保存されます。公開した環境（Vercel）では、Supabase の設定が必須です。

```bash
npm test          # ロジックのテスト
npm run lint      # コードの点検
npm run build     # 本番用のビルド
```

## 開発の進め方

| フェーズ | 内容 | 状態 |
|---|---|---|
| 1 | 保存・一覧・メモ・スワイプ削除・ゴミ箱 | ✅ |
| 2 | リマインド（Web プッシュ・1分ごとの確認） | ✅ |
| 3 | 共有メニューから保存・PWA・グラフ | ✅ |
| 4 | 複数人で使えるログイン（人ごとのデータ分離） | |
| 5 | 画像の文字を読み取り、締切などからリマインドを提案 | |

## イベント特設サイト

`event/` はリリース記念イベントの特設サイト（デモ）です。アプリとは別に `bash event/build.sh` で組み立てます。
