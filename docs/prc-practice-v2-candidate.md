# 歌唱練習 新仕様 実装候補（第1段階）

2026-12-29、基準 main `70456cdf8f6801e4bfc5844a75734b8ed719feec`。ユーザー方針：音程バー凍結、区間反復・速度・助走・同期歌詞を採用、LRCLIB API利用を前提に設計・実装、歌詞IDのみ永続保存、追加月額0円。

## 実装した責務
- `prc-practice-core.js`: メディア時刻での反復区間検証、助走、連続したB越えの判定、復帰待ち、一時停止・読み込み・区間外・時刻途切れ・動画不一致等の安全側停止。LRCの行時刻解析、現在行、連続行から区間選択、最終行の終了位置は手動指定（アウトロ末尾を推定しない）。
- `prc-youtube-session.js`: ready済み公式YT.Playerの公開メソッドだけを使うアダプター。実動画識別・利用可否・表示中状態・外部制御可否を確認。実際に利用可能な再生速度を使い、実際の速度を観測して判断する。広告状態は公式APIで明示的に識別できないため、制御可否ポリシーを既定で無効にする。未検証ポリシーで製品のseek・速度変更を有効化しない。
- `prc-lyrics-client.js`: LRCLIB v2メタデータ検索（ベータ）とv1選択IDの取得を分離。無認証・クライアント識別・端末直接GETのみ。並列要求禁止、429/503のRetry-Afterを尊重、取得失敗時に一括歌詞検索へフォールバックしない。歌詞利用許諾の方針を既定では無効。ID以外を永続化しない。権利確認・動画版確認・時間整合は呼び出し側に残す。
- `prc-practice-lyrics-view.js`: テキストとして表示し、現在行を強調、スクロール、開始・終了の歌詞行選択、普通の歌詞のフォールバック。DOMと利用可否のライフサイクルを呼び出し側と分離。候補スタイルのみで、製品UI/UX確定・接続は次段階。

## 範囲と安全策
既存の動画検索・共通登録・認可・ルート・DB・RPC・Edge・CSP・音程バーコードを変更しない。外部スクリプトを認証済みの親ページへ追加しない。既存画面は候補モジュールを未ロード。実歌詞・楽曲・認証情報・個人履歴は試験に使用しない。公開済みアプリへの変更や本番DB接続は行わない。

反復判定の暫定観測上限: サンプル間隔250ms、B越え余裕0.10秒、復帰判定0.35秒以内（短区間は長さの半分以内）、復帰待ち2秒。これは安全側の候補定数で、実音声・最終受入基準を意味しない。近接したネイティブシークと自然再生越えは時刻観測だけでは完全には識別できない。助走初期値は関数では0秒。対応速度は公式プレイヤーから得た候補との積集合。LRCの非ゼロ埋込offsetは解釈を推定せず同期不可として扱い、呼び出し側の確定したoffsetのみ使用。v2検索はベータのため実環境確認を別途実施する。

## 検証
- Node v24.24.0：新規22単体試験合格（公式プレイヤー・HTTP・DOMは合成/スタブ）、構文検査合格。
- `node --test tests/prc-practice-core.test.cjs tests/prc-youtube-session.test.cjs tests/prc-lyrics-client.test.cjs tests/prc-practice-lyrics-view.test.cjs`
- 合成DOMのChromium試験スクリプト `tests/prc-practice-lyrics-browser.cjs` を追加。環境のChromium実体がなく起動できなかったため未合格。実行環境に合わせてPlaywrightのChromiumまたはPRC_CHROMIUM_PATHを使用。
- 本番非接続のため現行の通常PR CI（live-api-smoke.cjsが本番APIへアクセスする）を起動しない。既存全体回帰は未実施。CIは隔離経路の明示確認後に実施。
- 既存のユーザー予備測定：VT-01〜07測定結果あり、VT-08実広告未確認、VT-09省略、VT-10架空検索の直接接続200。実データ取得・歌詞の権利・実製品の同期表示・保存は未検証。

## 次段階
製品用のUI/UXと実装範囲を確定・既存認可/CSPと矛盾しない隔離された公式プレイヤー接続を設計し、権利確認ポリシーおよび広告安全性を解決。同期ビューと反復操作を既存画面へ接続し、確定したDB/RPC仕様で練習区間・前回設定と歌詞IDを保存する。物理設計の完全な原文は回収できていないため、未承認のスキーマを推測で追加しない。実機、既存回帰、隔離試験を完了してからmainマージの承認を取得。

公式資料：
- https://developers.google.com/youtube/iframe_api_reference
- https://lrclib.net/docs.txt
- https://lrclib.net/developers/terms

## 第2段階（2026-12-29）隔離画面への統合候補
- 既存の動画検索・登録・認可の流れを維持し、登録済み動画を得た場合だけ隔離画面（practice-isolated.html）で練習パネルを接続する。登録前の候補プレビュー、通常の製品画面の動作、既存DB/APIは維持する。隔離候補では凍結中の音程バーをロードしない。
- 既存のsandbox（allow-scriptsのみ）公式プレイヤーブリッジにv2を追加（既存v1の経路は維持）。公開YT APIの時刻・状態・速度の観測、固定URL・送信元WindowProxy・opaque origin・ランダムセッションの照合、30ms観測、異常・古い観測の拒否。外部スクリプトは認証親ページで実行しない。自動再生や広告操作は実装しない。失敗時または本人操作で標準プレイヤーへ戻す。
- A/B現在位置の指定、反復開始/解除、助走選択（0・1・2秒は暫定UI案）、実速度候補の選択、復帰確認後の反復開始を追加。区間・オプションは一時状態であり、保存したとは表示しない。
- 歌詞は権利方針有効時のみ検索し、曲名・アーティストが一致するメタデータ候補から選択IDを取得。まずテキスト表示、本人の動画版・タイミング確認操作後に同期表示と行選択を有効化する。本人確認は客観的な同期精度の保証ではない。同期時刻が動画長を超える場合は同期を拒否する。非同期歌詞をフォールバックに使用。権利解除・画面離脱時は破棄。永続化なし。
- 実際の呼び出し元では外部プレイヤー制御と歌詞通信のポリシーを独立して既定無効に維持。現行親ページCSPにはLRCLIBの接続先が含まれないため、実接続は別途安全に設計する。広告状態の安全性、同一動画の歌詞利用条件・タイミングは未確認。表示の仕上げ、助走の最終選択肢は未確定。
- Node v24.24.0で新規候補モジュールの合成/スタブ試験28件（前段22、統合追加6）。ブリッジのCSPハッシュ、通信の送信元検証、v2命令制限、A/B、反復・速度、歌詞選択、許諾解除、登録ゲートと標準プレイヤーへの復帰を確認。実ブラウザー実行は環境のChromium実体なしのため未実施。既存全体回帰・実機・本番疎通、保存機能、公開は未実施。
- 次段階：既存の承認済みDB/API設計原文を回収して保存機能を接続。隔離環境での公式プレイヤー実動作と制御ポリシーの検証、LRCLIB接続・権利方針、UI/UX確定、回帰試験を残す。

## 第3段階（2026-12-29）保存機能の未適用候補
- 基準コミット 第2段階 `4f97fbd14de40dce1321cb76833a1c8d703a2a6a`、基準main `70456cdf8f6801e4bfc5844a75734b8ed719feec`。過去設計の検索で本人・曲単位の `practice_settings` と設定配下の複数 `practice_sections`、既存曲・動画マッピング利用、UUID、アカウント削除時連動削除までは確認。過去の詳細設計v1.1の全列・5テーブル/RPC10件の全定義・承認原文は回収できず、今回のSQLはそれを再現した確定仕様ではない。
- `database-drafts/prc-practice-settings.sql` は未適用・要レビューの新規候補。2テーブルと専用RPC（内部definer/public invoker）、本人の認証履歴から曲を解決し、会員・機能認可・匿名拒否・表示中履歴・現行動画ID・マッピングの有効期限/退役を再チェックする。直接テーブル権限なし、RLS有効、本人/曲のユニーク制約、子区間/本人削除の連動、インデックスを定義。既存テーブル、RPC、認証・権限は変更しない。DBは現行マッピングに動画長がないため動画長の上限照合は端末観測で実施、任意のクライアントが渡す数値に絶対的な動画長の保証はない。
- 候補API `prc_practice_state(record_id, video_id, action, expected_revision, payload)` は load/save_settings/create_section/update_section/delete_section の5操作。レスポンスは動画ID・revision・設定保存済みフラグ・設定（rate/leadSeconds/lyricId）・区間（id/startMs/endMs）のみ。本人ID、曲ID、歌詞本文、歌唱履歴、音程データを返さない。整数ミリ秒、助走0/1/2秒、最大100区間、速度0.25～2の公式候補8種、正のJS安全整数ID、リビジョンCASはこの候補の暫定設計。動画変更時は従来時刻を別動画に流用せず拒否する。既存行の移行/リセットは未確定。
- `prc-practice-storage.js` は隔離Supabase originに固定し既存SDKのRPC、厳格な引数・応答チェック、並行リクエスト防止、エラー/競合時はローカルrevision破棄と再読み込み要求。失敗した保存の自動再試行はしない。歌詞ID以外の歌詞データは受理しない。
- `prc-practice-storage-view.js` は候補画面の保存・読込・区間選択/更新/削除/前回設定適用を接続。変更の保存は明示操作、前回設定の読み込みは自動・適用は明示操作の暫定UI。再生速度はプレーヤーの観測値のみ保存し、復元時も利用可能速度・外部制御許可が必要。前回の歌詞IDを候補選択時に識別し、権利確認前に取得せず、権利解除で既存IDを勝手に削除しない。自動再生・自動シーク・定期/ページ終了時保存なし。
- `storageCandidate` は既定false。実際の呼び出し元では有効化していない（DB未適用・詳細設計照合未完）。本番DB、隔離DB、実歌詞、外部API、通常製品画面は変更しない。
- Node v24.24.0 合成/静的試験35件合格（前段28＋保存7）。SQLの記述に対する静的照合は実行したが、PostgreSQL本体/psqlがないため実SQL解析・実行・認可・ロック・カスケードのDB試験は未実施。`tests/prc-practice-storage-db-fixture.sql` は新規の専用ローカルクラスタ・DBだけを対象とし、実DBへの試験は禁止。実ブラウザー、既存全体回帰も未実施。
- 次工程：過去の設計原文との照合または候補契約の明示承認、隔離DBの実スキーマ確認、専用DBのSQL/RPC認可・競合・削除試験、隔離画面での実動作検証。通常PRの本番疎通CIは起動しない。

## 第4段階（2026-12-29）隔離DBレビュー・ロールバック実行試験
- リポジトリ基準候補 `a744a45308de30fac9bf8bde952c235e47b5e5d2`。SQL候補のGit blob `b808cd9d6d3d4a8454e6fff2caf285e2312ac884` を変更せず実行試験。対象Supabaseはプロジェクトメタデータで確認した `karaoke-log-test`（project ref `mpewcakridmkfwefcilm`）、PostgreSQL 17.12。通常・本番DBには接続しない。
- 実スキーマの歌唱履歴、曲、共通動画/退役、会員/機能認可、公開ラッパー、既存BCP認可をカタログ照合。想定UUID/FK/列、非公開スキーマ、authenticatedのschema usageが存在。既存 `require_active_member()` からBCP候補 `check_candidate` が有効会員行をFOR UPDATEで取得し、session_binding・session・世代・期限を照合することを確認。既存関数は変更しない。
- セキュリティレビュー：私有テーブル直接権限なし/RLS有効、内部definerと公開invoker、auth.uid()/本人履歴/機能認可/セッション制約、現行動画の同一性と期限/退役、設定行ロックとrevision CAS、外部キー連動削除、歌詞本文の列なしを確認。DBのみでは実動画長の上限保証ができない点、実HTTPでの認可経路・真の並列処理・実ログイン・ユーザー設定復元の実機動作は未確認。情報源：Supabase公式 Database functions / Securing your API（2026-12-29閲覧）、実カタログ。
- `tests/prc-practice-isolated-rollback.sql` は実スキーマ検証テンプレート。対象プロジェクトを事前確認し、候補SQLから外側BEGIN/COMMITを除いた本文だけを指定位置に差し込み、テンプレートのトランザクション/ROLLBACKを維持して実行した。テンプレートSHA256 `9af75205478bfe02b48c6662bbab9e9b12d6120eab7b721ab8446068e44b1155`、実行SQL SHA256 `4dee37fe1559fe85553a168dc21f6246230d29ae6026502a1f79b4c4338e3c33`。既存データは一切変更せず、合成ユーザー・会員・セッション・バインディング・曲/履歴のみ作成。実JWT発行・Auth hookの実行・外部ネットワーク・実曲取得は行わない。
- 結果：実PostgreSQL上のT01～T24全24シナリオ合格、追加ACL/RLS確認合格。初期、作成、設定ID保存、同一曲再利用、古いrevision拒否、余分な歌詞本文フィールド拒否、不正区間拒否、他人の履歴・非表示履歴・別動画拒否、本人間データ分離、他人の区間削除拒否、匿名/他人セッション/機能非対象/期限切れセッション拒否、更新、削除、100区間上限、動画期限/変更/退役拒否、会員停止拒否、auth.users削除連動を検証。順次CASであって実際の競合クライアント並列試験ではない。
- 実行後 `PRC_ROLLBACK_REHEARSAL_COMPLETE`、scenario_count=24、draft_removed=true、fixture_removed=true。独立した読み取り再確認でも候補テーブル/関数なし、fixtureのauth.users/auth.sessions/memberships/records/songs/mapping/BCP関係行がすべて0、機能flag=dev維持。恒久適用なし・migration履歴追加なし・本番非接続。テスト用変更はロールバック済み。
- 次段階：暫定契約の最終照合/承認、隔離DBへの正式適用とadvisors確認、実HTTP/認証クライアント・既存回帰・UI/UX実機確認。未適用のため保存ゲートは既定無効を維持。通常PRの本番疎通CIはまだ起動しない。

## 第5段階（2026-12-29）隔離DB正式適用・実HTTP試験
- ユーザー承認に基づき、前段で検証済みのSQL blob `b808cd9d6d3d4a8454e6fff2caf285e2312ac884` を変更せず `karaoke-log-test`（`mpewcakridmkfwefcilm`）に適用。migration `20261229080659_prc_practice_settings_isolated_candidate`。2テーブル、RLS、直接権限制限、authenticatedのみの公開RPC実行権限・内部/公開関数の定義照合を確認。security advisorのRLS有効・ポリシーなしINFOはRPC専用の意図した構成、performance advisorの未使用FKインデックスINFOは新設直後のため維持。指摘を無視して本番適用するものではない。
- 適用後の実DBスモーク `tests/prc-practice-isolated-postdeploy.sql`：認可済み合成状態によるロード、区間作成、設定保存、再読込を確認し、トランザクション内の試験データを除去。SQL実行結果 `PRC_POSTDEPLOY_SMOKE_COMPLETE`、deployed=true、fixture_removed=true。前段24シナリオの再実行はしていない。
- 実HTTPS `tests/prc-practice-storage-http-smoke.cjs --confirm-isolated`：匿名RPC拒否 HTTP 401/42501、GitHub Pages originからのCORS preflight HTTP 200・必要なヘッダー/POST許可を確認。
- 追加承認を得て、隔離DBのみ合成メール/パスワードの専用試験アカウント1件（既存dev機能ゲートのため合成管理者）、合成曲1件・歌唱履歴1件・合成動画マッピングを一時作成。Authのパスワードログイン実HTTP 200、既存BCP認可・Auth hookを経由する正規セッションで `tests/prc-practice-storage-auth-http-smoke.py` を実施。Google OAuthの実機検証ではない。実曲・歌詞・YouTube API・既存アカウントは使用せず、認証設定や既存アカウント権限は変更していない。
- 認証済み実HTTP 12/12合格：試験本人認証、初回ロード、区間作成、速度/助走/合成歌詞ID保存、区間更新、再読込、古いrevision拒否、同revisionでの並列HTTP 2要求（一方のみ成功・他方40001）、区間削除後再読込、所有されていない架空履歴の拒否、ログアウト、ログアウト後の旧JWT拒否。並列試験は同一合成アカウント・同一セッションの独立HTTP要求であり、2台の実端末試験ではない。
- 試験後に専用Authユーザー・合成曲と関連行・合成BCP行を削除。独立再読込でauth.users/identities/sessions/refresh_tokens、memberships、合成歌唱履歴・曲・動画マッピング/退役行、practice_settings/sections、BCP session_binding/issuance_witness/unbound_session/hook_events/fail_users/owner_generationの17確認対象がすべて0件。機能フラグ singing_practice=dev 維持。試験用のローカル資格情報ファイルも削除。通常のサービス監査ログは削除していない。
- 候補ソースでは隔離ルートに限り保存ゲートを有効化し、通常ルートには適用しない。保存対象のURLも隔離Supabase origin限定。候補単体/静的試験36件合格。候補は現在の公開Pagesには未配備、通常画面・main・本番DBを変更していない。
- 残工程：隔離画面の配備経路確定、実際のブラウザー/Google OAuth経由の画面と保存操作、公式プレイヤーの広告・読み込み安全性、歌詞の利用条件・CSP・動画版一致、必要なUI/UX仕上げと回帰確認。外部制御/歌詞通信のポリシーは既定無効を維持する。
