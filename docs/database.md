# データベース
2026-12-22実環境: PostgreSQL 17.12、karaoke_v13の14テーブル。以下は役割の一覧であり全カラム・制約の完全な定義ではない。

| テーブル | 役割 |
|---|---|
| memberships | 会員資格・役割 |
| profiles | 表示名・公開状態・共有トークン |
| invitations | 招待 |
| songs | 曲マスター |
| singing_records | 採点履歴・表示状態・日時 |
| scoring_details | 採点5項目、こぶし・しゃくり・ビブラート回数、速さ・深さ・タイプ |
| record_revisions | 変更履歴 |
| import_batches | 取り込み単位 |
| import_items | 個別取り込み状態 |
| import_tokens | 取り込み認証 |
| audit_logs | 監査 |
| account_deletion_challenges | 削除認証 |
| account_deletion_receipts | 削除完了 |
| account_deletion_cancellations | 削除取消 |

全14テーブルでRLS有効、anon/authenticatedの直接SELECT権限なし。public.dev_membershipsは残存。完全な制約・索引・ポリシー一覧は未確認。

## 確認済みカラム（抜粋）
- profiles: user_id, display_name, is_public, created_at, updated_at, share_token。
- memberships: role, is_active, revoked_at, deletion_requested_at, joined_at, revoked_by, updated_at。
- scoring_details: pitch, stability, long_tone, dynamics, technique（nullable numeric）、kobushi, shakuri, vibrato_count（nullable integer）、ビブラートの速さ・深さ・タイプに対応する特徴、additional_metrics（jsonb）。特徴の正確なカラム名は別途確認する。
