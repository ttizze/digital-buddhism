# 要件・仕様（実装準拠）

本書は「現在のコードが実現している仕様」と「守るべき運用ルール」をまとめた要求仕様です。

## 目的
- ユーザー投稿テキストに翻訳・注釈・解説を付けて共有できるようにする
- 多言語対応の読みやすい閲覧体験を提供する
- 共同翻訳・評価が循環する場を提供する

## 対象ユーザー
- 読者: 既存ページの閲覧・翻訳の評価
- 投稿者: ページの作成・編集・公開
- 翻訳協力者: セグメント翻訳の追加・投票

## コア機能（現行）

### ページ/セグメント
- Tipitakaページはセグメント（文書の分割単位）で管理する
- 本文記事の境界とタイトルはTipitaka.org用 `*.toc.xml` に合わせる
- 本文ページは `MULA` / `ATTHAKATHA` / `TIKA` / `OTHER` のテキスト階層を持つ
- ルート、カテゴリ、複数記事を束ねる原典目次ページはテキスト階層を持たず、親子構造（`parentId`）と並び順（`position`）だけを持つ
- セグメントは変換元の書籍コード、段落番号、同一段落番号の出現順を保持する

### 翻訳
- 翻訳はセグメント単位で登録する
- ロケール別に翻訳を保持する
- 翻訳は point によって評価される
- 翻訳は作成者本人が削除できる
- 初期表示はサーバー側で最良翻訳を選定して返す（ページオーナー upvote → point 降順 → createdAt 降順）

### 翻訳の投票
- upVote/downVote を切り替え可能
- 投票により point が更新される
- 現在ユーザーの投票状態を返す

### 原文の語義
- 語義（内部名: gloss）は、原文の単語または語句に付ける短い意味とする
- 語義候補はセグメント・ロケール単位のセットとして保持し、選択中の1セットだけを表示する
- 各語義は原文上の開始・終了位置、原語表記、短い意味を保持する
- 選択語義と得票はKVから初期表示し、ログイン時だけ本人の投票状態を追加取得する
- 原文と訳文の既存の書体・色・表示モードを維持し、語義がある範囲だけを分割して原文の上に表示する
- 語義をクリックすると、翻訳と共通の投票UIで upVote/downVote を切り替えられる
- 投票により語義単位の point を更新し、現在ユーザーの投票状態を返す

### 注釈
- 注釈ページと対象ページの公式関係を紐づける
- 対象セグメントに解決済みの注釈セグメントを紐づける
- 注釈も翻訳対象（セグメント翻訳として扱う）

### 通知
- ページセグメント翻訳への投票をページ所有者へ通知する

### 検索
- タイトル/本文/ユーザーで検索できる

### AI 翻訳/ジョブ
- 翻訳ジョブを作成し、進捗とステータスを管理する
- ステータス: `PENDING` / `IN_PROGRESS` / `COMPLETED` / `FAILED`
- 翻訳処理は `TRANSLATION_QUEUE` Cloudflare Queue を経由して実行する
- AIには訳と一緒に原文の出だしを書き写させ、その番号の原文と一致した訳だけを保存する。空欄や番号だけの訳は保存しない。残りは未翻訳としてQueueで再試行する
- 翻訳による変更はDB triggerでread model projection jobへ積み、KVへ反映する

### ファイルアップロード
- 画像等のアップロードは R2 binding に保存する

### ユーザー/プロフィール
- handle、名前、アイコン、プロフィール等を保持する
- AI ユーザー判定フラグ、プラン、累積ポイントを保持する

## Premium（課金: Polar）
- 課金対象は Premium のみ（C2C は本フェーズ外）
- Premium はサブスクリプション（1ユーザー = 1契約）を前提とする
- 課金事業者（MoR）は Polar とし、税務・請求・返金/チャージバック責任は Polar 側が負う
- プラン種別は `free` / `premium` のみとする（将来拡張可）
- ユーザープランの更新は Polar の webhook を単一のソースとする
- キャンセル/失効は webhook で `free` へ戻す
- プレミアム特典（現行実装に合わせる）
  - 翻訳の追加ロケール上限を拡張（free: 2 / premium: 4）
  - AI 翻訳のモデル選択拡張（premium 専用モデルの選択を許可）
- UI は「アップグレード導線」と「プラン状態表示」に限定する
- 管理画面から手動で plan を変更しない（運用で触らない）
- 返金・チャージバックの一次対応は Polar の標準フローに従う

## 画面・ルート（代表）
- `/`: 言語設定またはブラウザの言語に合わせて `/[locale]` へリダイレクト
- `/[locale]`: Digital Buddhism の公式トップ。活動の目的と作品を紹介する。経典の全文でできた法輪が目次になり、線を選ぶとその場所の経典を開ける。法輪は指やマウスでつかんで回せる
- `/[locale]/tipitaka`: ティピタカの階層一覧
- `/[locale]/tipitaka/[pageSlug]`: ページ詳細
- `/[locale]/search`: 検索（title/content/user）
- `/[locale]/[handle]`: ユーザーページ
- `/[locale]/[handle]/edit`: プロフィール編集
- `/[locale]/auth/login`: ログイン
- `/[locale]/terms` / `/[locale]/privacy` / `/[locale]/maintenance`

## 並び順/ランキング（現行）
- 翻訳一覧:
  1) ページオーナーの upvote がある翻訳を最上位
  2) `point` 降順
  3) `createdAt` 降順
- 最良翻訳の選定: ページオーナー upvote → `point` 降順 → `createdAt` 降順（DISTINCT ON）

## 権限/アクセス
- 編集/管理はページ所有者のみ
- 公開ページは `PUBLIC` のみ表示
- ログインが必要な機能は認証済みユーザーのみ

## i18n/ロケール
- ルート境界は `src/routes/$locale*`、機能実装は `src/app/[locale]` を基点とする
- 翻訳はロケール単位で取得・表示する

## 生成/SEO/配信
- 公開TipiṭakaルートはKV read modelを読み、HTTP CDN cacheとRouter loader cacheを使う
- `robots.txt` / `sitemap.xml` を提供する
- OG 画像生成 API を持つ

## データ整合性（要点）
- ページは独立した主キーを持ち、セグメントはそのページへ直接紐づく
- Tipitaka本文の分割位置を変更しても、一致するセグメントの翻訳・投票・語義を保持し、対応不能な投稿データは削除しない
- 翻訳投票は翻訳ID + ユーザーIDで一意
- 語義投票は語義単位ID + ユーザーIDで一意
- 選択中の語義セットはセグメント + ロケールで一意

## 必須条件（実装前提）
- **公開データはcache可能にする**: ユーザー固有データを公開cacheへ混ぜない
- `layout` / `provider` では `useQueryState` を使わない
- 検索条件の読取とloader依存はTanStack Routerの型付きsearch paramsを使う
- URLへの書込は必要最小の操作コンポーネントに限定する

## 表示モード同期（view）
- `view` のURLへの書込はUI操作コンポーネント（例: `ViewCycle`）に限定する
- 共通routeは`view`を検証してSSR時の`data-view`へ反映する
- provider は状態共有のみを担当し、副作用（URL/クッキー同期）を持たせない

## 運用ルール
- コード配置は `docs/architecture/conventions/route-colocation.md` に従う
- 変更は最小限で、シンプルさを最優先する
- `useMemo` / `useCallback` を使用しない
- `useEffect` は必要な場合のみ
- 不要なコードは削除する

## Premium（Polar）実装タスク
### 設計
- Polar の商品/価格を 1 プラン（Premium）に絞って作成する
- Premium の entitlements は上記「プレミアム特典」に揃える

### データ/DB
- ユーザーテーブルに `plan` を保持（既存を流用）
- Polar 連携用に `polarCustomerId` / `polarSubscriptionId` を保持

### API / Webhook
- Polar の Checkout セッション作成 API を実装
- Webhook 受信で `plan` を更新（購入/更新/解約/失効）
- Webhook 署名検証を必須化
- 失敗時の再送処理を idempotent にする

### UI
- ヘッダー or 設定画面に「Premium へアップグレード」導線を追加
- プラン状態（free/premium）を表示
- Premium 限定機能の説明を最小で明示

### 権限/ガード
- Premium 特典の適用は `plan === "premium"` のみに限定
- ガードは server 側で判定し、client 側は表示制御のみにする

### 運用
- Polar 側で税務/請求/返金・チャージバックを処理
- 料金・返金ポリシーは `/[locale]/terms` / `/[locale]/privacy` に反映

### テスト（最小）
- 「Premium で翻訳ロケール上限が 4 になる」
- 「Webhook 受信で plan が premium/free に切り替わる」

## 測り方（確認方法）
- `bun run build` のclient/server出力とchunk警告を確認すること
- `bun run typecheck` / `bun run format:check` / `bun run lint` が通ること
- 変更した画面・ルートで最低限の手動動作確認を行うこと
