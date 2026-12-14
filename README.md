# status.ossmxun.net

サービスの稼働状況、障害履歴、メンテナンス予定を公開するサイトです。

| 公開先 | 役割 | 実行環境 |
| --- | --- | --- |
| [ステータス画面](https://status.ossmxun.net) | Astro で生成した HTML・CSS・JS を配信 | Cloudflare Pages |
| [公開 API](https://status-api.ossmxun.net/api/status) | Fastify で監視データを集計 | OCI VPS、Cloudflare Tunnel |

[開発・検証](#開発検証) · [監視対象](#監視対象) · [メンテナンス管理](#メンテナンス管理) · [インシデント管理](#インシデント管理)

## 構成

- UptimeRobot API v3から現在の監視状態と障害履歴、公式v2 `getMonitors`の監視ログから24時間・7日間・30日間の稼働率と日別稼働率を計算し、メモリに2分間キャッシュします。現在の12サービスでは1回の更新につき合計3リクエストです。
- Cloudflare Workers、Pages Functions、DB、GitHub Actionsによる監視同期は使いません。
- APIキーはVPSのroot限定EnvironmentFileに設定します。公開JSON、ブラウザー、Gitには含めません。未設定時もAPIは起動し、稼働状態を`unknown`として返します。
- APIが取得失敗または5分を超過した場合は監視状態を不明として返します。計画メンテナンスは`/var/lib/status-api/maintenance.json`に分けて保存します。

## 開発・検証

### ステータス画面

```sh
npm ci
npm run check
npm run build
npm test
```

### Status API

```sh
npm --prefix status-api ci
npm --prefix status-api run build
npm --prefix status-api test
```

## API

- `GET /api/status` — 公開用サービス状態、障害履歴、メンテナンス、データ鮮度。
- `GET /health` — APIプロセスとUptimeRobot接続状態。外部監視の失敗はプロセス状態と別に返します。
- 公開APIのCORSは`https://status.ossmxun.net`だけを許可します。管理APIは同じオリジンの管理画面からのみ更新できます。
- APIは`127.0.0.1:3000`にbindし、Cloudflare Tunnelだけから到達させます。

## OCIへの初回導入

`status-api/deploy/status-api.service`をsystemdへ配置し、`status-api/deploy/maintenance.example.json`を`/var/lib/status-api/maintenance.json`へコピーします。環境変数は`/etc/status-api/status-api.env`に保存し、`root:root`・`0600`にします。`UPTIMEROBOT_API_KEY`にはUptimeRobotのRead-only keyを設定します。未設定時は状態を`unknown`で返します。

導入先はOCIのWebサーバーです。APIをビルド後、systemdを起動します。Cloudflare Tunnelは既存のローカル管理Tunnel `website-api` を再利用し、`status-api.ossmxun.net`を`http://127.0.0.1:3000`へ向けます。`status-api/deploy/add-tunnel-route.py`は既存経路を保持し、404 catch-allの前にルートを加えて検証し、元設定をバックアップします。外部公開ポートは追加しません。

Cloudflare DNSにはTunnel向けのプロキシ済みCNAMEを設定します。ゾーン全体のキャッシュルールより後に、`https://status-api.ossmxun.net/*`をキャッシュ対象外にするルールを置きます。

## Pages

Cloudflare Pagesプロジェクト`status-ossmxun-net`のGit連携を維持します。ビルドコマンドは`npm run build`、出力先は`dist`です。静的アセットとして配信し、Workers/Functionsを追加しません。

`public/_headers`のCSP `connect-src`でStatus APIのオリジンを許可します。APIのHTTP 200だけでは接続検証になりません。デプロイ後はブラウザで状態・日時・履歴の反映まで確認してください。

## 稼働率と日別履歴

公式v2の`getMonitors`を`logs=1`・`logs_limit=1000`で一括取得し、UP/DOWNの遷移時刻から期間内の稼働秒数を積算します。24時間の稼働率は`稼働秒数 ÷ 86400 × 100`、日別バーは日本時間の各日（当日は取得時刻まで）の稼働率です。7日間・30日間も同じ積算を期間全体に適用します。5分だけ停止した24時間は約99.65%です。現在停止していることを理由に過去の期間を0%にしません。

監視開始前・開始日の不完全な記録・ログ欠落・休止中を含む期間は`null`にします。過去の状態が分からない時間を正常と仮定しません。期間全体をカバーする実測ログ、または現在の状態がその期間より前から続いていることを確認できる場合だけ計算します。取得上限より古い履歴は補完しません。画面では`null`を`—`で示し、その理由を稼働率の下に表示します。監視開始から30日未満の間は、過去30日間の値が`null`になります。

キーはサーバーのPOST本文にだけ含めます。現在の12サービスでは更新1回につき既存の合計3リクエストを維持します。統計取得に失敗した場合は稼働率とグラフを非表示にし、独立して取得できた現在の監視状態は表示します。カテゴリは全メンバーの値が揃った期間だけ平均を表示します。DBや定期デプロイは追加しません。[UptimeRobot公式API仕様](https://uptimerobot.com/api/legacy/#getMonitors)

## 監視対象

表示名、ホスト名、監視IDは`src/data/services.json`に定義します。監視先の追加・削除時はUptimeRobotとこの定義を合わせて変更してください。Discord Botの監視ホストはページに表示しません。

## メンテナンス管理

`https://status-api.ossmxun.net/admin/`から登録・編集・完了を操作します。Cloudflare Accessで`status-api.ossmxun.net/admin`と配下を保護し、許可した管理者だけがログインできます。公開の`/api/status`・`/health`やStatusページには認証を追加しません。

APIでもAccess JWTの署名、issuer、アプリ固有のAUD、有効期限、種別、管理者メールを検証します。設定が不足している場合、管理画面は503で閉じます。設定は`/etc/status-api/access.env`に`root:root`・`0600`で保存します。

```dotenv
ACCESS_ISSUER=https://YOUR_TEAM.cloudflareaccess.com
ACCESS_AUDIENCE=YOUR_APPLICATION_AUD
ACCESS_ALLOWED_EMAILS=YOUR_ADMIN_EMAIL
ADMIN_ORIGIN=https://status-api.ossmxun.net
```

- `GET /admin/api/maintenance` — 一覧・対象サービス・更新リビジョン。
- `POST /admin/api/maintenance` — 新規登録。
- `PATCH /admin/api/maintenance/:id` — 編集・完了。
- 更新には同じOrigin、JSON、`X-Status-Admin: 1`、取得したリビジョンの`If-Match`が必要です。競合は409として拒否し、一覧を再読み込みしてから保存します。

開始日時・終了予定は日本時間で入力します。予定は開始日時に実施中となり、終了予定だけでは完了になりません。「完了にする」で終了してください。過去の記録は履歴として残ります。監視障害と計画メンテナンスは別々に管理します。Redirect Rulesの切り替えはこの管理画面では行いません。

保存先は`/var/lib/status-api/maintenance.json`で、同じディレクトリの一時ファイルから原子的に置き換えます。所有者はサービス実行ユーザー、ディレクトリは0750、ファイルは0640にします。systemdの`ReadWritePaths`はこのディレクトリだけに限定します。更新前にファイルをバックアップし、デプロイ時に空のサンプルで上書きしないでください。管理操作はsystemd journalに記録されます。

APIの更新時は`status-api/dist`・`status-api/admin`・`package.json`・`package-lock.json`・`src/data/services.json`を配置し、APIディレクトリで`npm ci --omit=dev`を実行して`status-api`だけ再起動します。認証設定変更時も同サービスを再起動します。Tunnel・Nginx・他サービスの再起動は不要です。


## インシデント管理

管理画面は進行中のみを初期表示し、解決済みは切り替えて参照します。各一覧は10件ずつ表示し、解決済みの詳細と操作フォームは閉じた状態にします。記録を削除せず、追記・再開も保持します。

同じ`/admin/`の「インシデント登録」からタイトル・対象サービス・影響・状況を公開できます。状態は「調査中」「対応中」「経過観察中」「解決済み」です。登録済みインシデントの「更新を追加」で、状態・影響と追記を保存します。更新内容は必須で、過去の追記は上書きしません。解決後の再開も新しい更新として残します。

- `POST /admin/api/incidents` — 新規登録。`title`、`serviceIds`、`impact`（`degraded` / `down`）、`status`、`message`。
- `PATCH /admin/api/incidents/:id` — 状態・影響の変更と追記。`status`と`message`は必須、`impact`は省略時に維持します。
- 状態値は`investigating`、`identified`、`monitoring`、`resolved`です。認証・Origin・リビジョンの検証はメンテナンス管理と共通です。
- 公開APIの`managedIncidents`に手動の記録を返します。UptimeRobotの自動検知は既存の`incidents`に維持します。

データは既存の`maintenance.json`内の独立した`incidents`配列に保存し、メンテナンスと共通の書き込みキュー・リビジョンで更新競合を防ぎます。既存ファイルに配列がない場合は空として読み込み、最初の保存時に追加します。各種記録は200件、各インシデントの追記は200件、ファイル全体は1 MBを上限とします。

未解決のインシデントは現在の障害欄に、解決済みは障害履歴に表示し、更新履歴を展開できます。サービスの状態にも手動で指定した影響を反映します。解決しても監視が停止・不明なら正常には戻しません。稼働率はUptimeRobotの実測値のままで、手動記録から推計しません。ページは5分間隔、または再表示・再読み込み時に最新情報を取得します。公開の書き込みAPIや新しいAccessアプリ、Workers、定期デプロイは追加しません。

ローカルでAPI接続先を変える場合だけ`PUBLIC_STATUS_API_ORIGIN`を指定できます。未指定の本番ビルドは`https://status-api.ossmxun.net`を使います。
