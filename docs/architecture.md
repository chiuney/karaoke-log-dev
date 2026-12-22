# アーキテクチャ
GitHub Pages静的フロント、Supabase Auth/PostgreSQL/Edge Functions。Google OAuth、業務スキーマkaraoke_v13。Pagesの更新はDB・Edgeの更新を意味しない。
本人: ブラウザ→owner-dashboard→本人認証付きRPC→共通集計→本人用データ。ゲスト: 共有トークン→guest-dashboard→サーバー専用RPC→共通集計→公開用projection。
取り込み: JOYSOUND本人実行→端末キャッシュ→ハッシュ照合→送信→結果画面→チャンク登録。
主要ファイル: app.js（画面）、auth.js（認証）、dashboard-core.js（集計）、analysis.js（分析）、analysis-search.js/worker（検索）、owner/guest-projection.js（返却）、server/（Edge）、import-unified.html/import-result.html。eiyomiは同梱。
SQL履歴はsql/・database-drafts/を参照するが、実環境と完全一致する移行台帳とはみなさない。Edge同梱コードとmainの差異はU02。デプロイ・キャッシュはoperations参照。

本人のゲストプレビューは取得済みの本人用集計モデルに既存guestProjectionを適用し、setGuestDashboardで描画する。戻るための本人モデルはメモリのみ。同一利用者の更新ではプレビューを継続し、ログアウト・利用者変更・外部ゲスト表示時に破棄。ゲストAPIへの通信は不要。
