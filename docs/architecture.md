# アーキテクチャ
GitHub Pages静的フロント、Supabase Auth/PostgreSQL/Edge Functions。Google OAuth、業務スキーマkaraoke_v13。Pagesの更新はDB・Edgeの更新を意味しない。
本人: ブラウザ→owner-dashboard→本人認証付きRPC→共通集計→本人用データ。ゲスト: 共有トークン→guest-dashboard→サーバー専用RPC→共通集計→公開用projection。
取り込み: JOYSOUND本人実行→端末キャッシュ→ハッシュ照合→送信→結果画面→チャンク登録。
主要ファイル: app.js（画面）、auth.js（認証）、dashboard-core.js（集計）、analysis.js（分析）、analysis-search.js/worker（検索）、owner/guest-projection.js（返却）、server/（Edge）、import-unified.html/import-result.html。eiyomiは同梱。
SQL履歴はsql/・database-drafts/を参照するが、実環境と完全一致する移行台帳とはみなさない。Edge同梱コードとmainの差異はU02。デプロイ・キャッシュはoperations参照。

変更案: 公開ゲストと本人プレビューは guest-analysis.js（配備済みguest v2の曲別計算を保存）と guest-projection.js を共用。本人プレビューは既に認証済みの本人レコードから可視履歴のみ計算し、外部公開状態を変えない。


## 起動画面改善 v1.2（REV-223・候補）

初期HTMLの独立監視が最大30秒の期限・終端・失敗時の無効化を担当する。entry は起動経路選択、auth/guest は各経路の確定と完了通知を担当する。初期失敗後は新しい文書による再試行とし、旧世代の結果を破棄する。詳細は [起動画面改善 v1.2](startup-splash-v12.md)。
