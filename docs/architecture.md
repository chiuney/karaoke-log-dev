# アーキテクチャ
GitHub Pages上の静的Webアプリ、Supabase Auth/PostgreSQL/Edge Functions。Google OAuth。業務スキーマkaraoke_v13。
本人: ブラウザ→owner-dashboard→本人認証付きRPC→共通集計→本人用データ。ゲスト: 共有トークン→guest-dashboard→サーバー専用RPC→共通集計→ゲスト用データ。
取り込み: JOYSOUND上で本人実行→端末キャッシュ→ハッシュ照合→順次詳細取得→送信→取り込み結果画面→チャンク登録。
主要ファイル: app.js（画面）、auth.js（認証）、dashboard-core.js（集計）、analysis.js（分析）、analysis-search.js/worker（検索）、owner-projection.js/guest-projection.js（返却データ）、server/（Edge API）、import-unified.html/import-result.html（取り込み）。eiyomiは同梱資産を利用。
