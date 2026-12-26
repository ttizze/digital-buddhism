# アーキテクチャ概要

Digital Buddhism は、Tipiṭakaの原文・翻訳・注釈を配信するCloudflare Workerです。
このドキュメントは、全体像と主要な責務を短く確認するための入口です。

## 技術スタック（現行）

- フレームワーク: TanStack Start（TanStack Router + Vite）
- 配信: Cloudflare Workers
- 言語: TypeScript
- UI: React 19 + Tailwind CSS + Radix UI 系コンポーネント
- i18n: use-intl
- DB: Turso（libSQL / SQLite）
- DB アクセス: Kysely（ランタイム）+ Drizzle（スキーマ/マイグレーション）
- 認証: better-auth（SQLite 用DB設定）

## リポジトリ構成（要約）

```
/
├── src/
│   ├── routes/              # TanStack Start のルート境界
│   ├── app/                 # 画面・機能の実装
│   ├── components/          # 共有 UI
│   ├── db/                  # Kysely 接続・型・ローカルSQLiteヘルパー
│   ├── drizzle/             # SQLite/Turso のスキーマとマイグレーション
│   ├── i18n/                # i18n 設定
│   ├── lib/                 # 汎用ユーティリティ（業務ロジック禁止）
│   └── utils/               # 共有ユーティリティ
├── docs/                    # 設計・仕様・運用ドキュメント
└── ...
```

詳細な配置ルールは `docs/architecture/conventions/route-colocation.md` を
参照してください。

## ルート（`src/routes`）

- TanStack Router のファイルベースルートを定義する
- `$locale` などの動的セグメントと、`_common` などのパスレスレイアウトを
  ファイル名で表現する
- ページの取得・更新は route loader、server function、API route の境界から
  機能モジュールを呼び出す
- ルートツリー生成物は手動編集しない

機能固有のUIや処理は `src/app` に置き、ルートファイルは入出力と境界の定義に
集中させます。

公式トップの `/$locale` は、経典の読み込みを待たずに表示します。法輪の線の長さと、
各線が指すページ・見出しは、`bun run generate:canon-wheel` が `tipitaka-md` の全文から
作ります。線の形は `wheel-lines.ts` が法輪の立体に沿わせて決め、WebGL2が光の強さを
線の太さに変えて描きます。WebGL2が使えない環境では、下書きの輪郭が経典一覧への
リンクになります。動きと、手で回す計算は `wheel-motion.ts` の純粋関数です。スマホでは、
外枠の左右から始めた動きと横の動きで法輪を回し、ほかの縦の動きはページのスクロールに
使います。線が指す場所の一覧は初めて線を選んだときに、見出しの訳は選んだページの分だけ
読みます。本文やページの分割を変えたら、法輪のデータも作り直します。作品は
`src/app/[locale]/_components/home/works.tsx` に並べ、出典の線の番号は
`canon-places.gen.json` にある同じ書物の線から選びます。

経典一覧の `/$locale/tipitaka` は一覧取得のPromiseをloaderから返し、TanStack Routerの
`Await`で解決します。一覧の取得中はヘッダー・見出しとツリー形状のスケルトンを
先に表示し、取得後の一覧をSSRでストリーミングします。メタデータは一覧を待たずに
生成します。一覧取得自体の処理時間やデータ量を減らす変更ではありません。

記事の `/$locale/tipitaka/$pageSlug` は存在確認・翻訳タイトル・説明・翻訳済み言語を
先に確定し、本文とナビゲーションをPromiseで返します。ルート翻訳の取得は並行して
開始し、メタデータの待ち合わせから外します。`Await`と`pendingComponent`は同じ
shadcn `Skeleton`を使い、本文到着後に記事へ置き換えます。存在しない記事はloaderで
404を返し、本文取得の失敗はエラー境界へ伝えます。Markdown出力は本文の解決を待ちます。
URLの見出しへの移動は、本文の到着とハイドレーションで位置が変わるため、
`ScrollToHeading`がページが落ち着くまで合わせ直します。

## 共有UI（`src/components`）

複数ルートから参照されるUIを集約します。1つのルートだけで使うUIとその処理は
`src/app` の該当機能スコープに置きます。

## DB レイヤー

- `src/db`: Kysely の接続、DB型、SQLite向けの値変換、テスト用DBヘルパー
- `src/drizzle`: スキーマとTurso用マイグレーション
- ランタイムのDB接続は `TURSO_DATABASE_URL` と `TURSO_AUTH_TOKEN` から作る
- ローカル開発は、Nix管理の`sqld`を`http://127.0.0.1:18080`で起動し、
  `.data/digital-buddshim.sqld`をDB・import・read model・ローカルWorker間で共有する
- テストはテスト単位の一時`file:` SQLite DBを使う
- 本番はTursoの共有DBを使い、ローカルテストやCIから本番DBへ接続しない
- ローカルWorkerはCloudflare Vite pluginのローカルruntimeで動かし、KV・Queue・
  Images・R2は`wrangler.jsonc`と同じbinding名・APIを使う

取得・更新ロジックは、利用するルートに近い `_db` または `db` 配下に置きます。
DB層は接続とデータの取得・更新に集中し、業務判断はdomain/service層で行います。

## 認証

`src/auth.ts` が better-auth のエントリポイントです。認証関連のDBアクセスも
現在のリクエストのTurso接続を通じて実行します。

## i18n

`src/i18n` に設定を集約し、`src/routes/$locale` を多言語ルートの基点にします。

## 代表的なデータの流れ

1. TanStack Router のルートがリクエストを受ける
2. loader、server function、またはAPI routeが機能のservice/domain/dbを呼ぶ
3. DBから取得した値をルート境界へ返す
4. Reactコンポーネントが画面を描画する

ユーザー操作が必要な箇所だけClient Componentを使用し、環境依存の接続や外部
サービス呼び出しはserver側の境界に閉じ込めます。

## 依存方向（要約）

- `service` → `domain` / `db` / `utils`
- `domain` → `utils`（`db` へ直接依存しない）
- `components` → `service` / `domain` / `db` / `utils`
- `routes` → `app` の機能モジュール

詳細な配置・依存ルールは `docs/architecture/conventions/route-colocation.md` を
参照してください。

## 記事表示の読み取りと初期描画

記事の翻訳は自ページ・root・homeのoverlayから取得する。祖先と子孫の題名は
homeから適用し、子孫ごとのpointerは読まない。通常はbase/stateを含めて最大8回の
KV getとなる。同一ページとrootは重複取得しない。KV伝播中に前revisionへ戻る場合は
該当overlayごとに1回増える。

選択中の語義と得票はページの翻訳overlayへ保存し、本文の文字列payloadへ含める。
本人の票は公開snapshotへ保存しない。匿名表示は語義APIを呼ばず、ログイン後に
選択語義の得票と本人の投票状態だけを取得する。クライアントのキャッシュキーは
ページ・言語・ユーザーIDで分け、ログアウト後は公開値へ戻す。

記事の子ページ一覧・ページツリー・目次は、閉じた枝の子を描画しない。
一覧の直下リンクと現在ページへの展開済み経路は初期HTMLに残るが、閉じた階層の
子孫リンクは展開するまでHTMLに含まれない。各親ページの直下リンクとsitemapが
探索経路となる。共有ダイアログは開くときに読み込み、ロケールメッセージは
`$locale`のserver functionが対象言語分だけ返す。
