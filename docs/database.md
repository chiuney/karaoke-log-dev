# DB
2026-12-22実環境調査: PostgreSQL 17.12、karaoke_v13の14テーブル。
| テーブル | 役割 |
|---|---|
| memberships | 会員資格・役割 |
| profiles | 表示名・公開状態・共有トークン |
| invitations | 招待 |
| songs | 曲マスター |
| singing_records | 採点履歴・表示状態・日時 |
| scoring_details | 採点詳細 |
| record_revisions | 変更履歴 |
| import_batches | 取り込み単位 |
| import_items | 個別取り込み状態 |
| import_tokens | 取り込み認証 |
| audit_logs | 監査 |
| account_deletion_challenges | 削除認証 |
| account_deletion_receipts | 削除完了 |
| account_deletion_cancellations | 削除取消 |
全14テーブルRLS有効。独立レビューではanon/authenticatedの直接SELECT/INSERT/UPDATE/DELETE権限なしと確認。public.dev_memberships、karaoke_private.invitesは残存（U03）。
scoring_detailsの主要カラム: pitch, stability, long_tone, dynamics, technique, kobushi_count, shakuri_count, vibrato_count, vibrato_speed, vibrato_depth, vibrato_type, additional_metrics。profiles: user_id, display_name, is_public, share_token等。
全カラム・型・制約・索引は実環境カタログを正とし、変更時に確認する。完全な定義の手動転記は行わない。SQLファイルは履歴資料であり実環境との差異を確認する。
