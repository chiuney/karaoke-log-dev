# 運用
Pagesはmainマージ後の配信結果を確認。Supabase SQL・Edgeは別管理、承認範囲のみ変更。SQL変更は根拠・適用結果をPRに記録し、sql/・database-drafts/と実環境を照合する。Edgeはデプロイ済みソース・バージョン・JWT設定を確認。フロント更新時は関連キャッシュキー・再読み込みを確認する。
監視: health-checkは日次スケジュールのうち3日周期条件でPages・認証を確認、条件外はスキップ。失敗時Issue。import-http-smoke、refactor-regressionは別目的。workflow成功と実サービス確認を区別（testing.md）。
障害時は対象SHA、Pages/Edge/DBの状態、ログ、認証、キャッシュを切り分け、影響範囲と復旧案を確認し承認後に復旧する。
取り込みは本人Safari実行。一覧変化・取得エラーで停止し保存を維持、同一条件で再開。ハッシュ照合・送信500件、結果画面は条件付き自動登録20件単位。確認待ちは本人判断、失敗は結果を確認し再試行可否を判断。完全自動取得ではない。JOYSOUND運営回答未確認。
